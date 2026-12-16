// A/B tests, security (domains, audit log), conversion tracking and settings.
import { $, $$, api, auth, base, confirmDialog, copy, esc, fmt, icon, modal, origin, rangePicker, rangeQuery, toast, PALETTE } from "./lib.js";
import { retentionChart } from "./charts.js";

const STATUS = { running: ["Em andamento", "on"], paused: ["Pausado", "warn"], ended: ["Encerrado", ""] };
const codeBlock = (code, id) => `<div class="code"><pre id="${id}">${esc(code)}</pre><button class="btn sm" data-copy="${id}">${icon("copy", 14)}Copiar</button></div>`;
const bindCopy = (root) => $$("[data-copy]", root).forEach((b) => (b.onclick = () => copy(root.querySelector("#" + b.dataset.copy).textContent, "Copiado!")));

// ----------------------------------------------------------------- A/B tests

function testDialog(videos, test, done) {
  const variants = test ? test.variants : [{ video: videos[0]?.id, weight: 50 }, { video: videos[1]?.id, weight: 50 }];
  const row = (v, i) => `<div class="row" data-row><select class="input" data-video style="flex:1">${videos.map((x) => `<option value="${esc(x.id)}" ${x.id === v.video ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select>
    <input class="input" data-weight type="number" min="0" max="100" value="${v.weight}" style="width:80px" aria-label="Peso"><span class="small muted">%</span>${i > 1 ? `<button class="icon-btn" data-rm>${icon("x", 15)}</button>` : ""}</div>`;
  const { el } = modal({
    title: test ? "Editar teste A/B" : "Novo teste A/B",
    wide: true,
    body: `<label class="field"><span>Nome do teste</span><input class="input" name="name" value="${esc(test?.name || "")}" placeholder="Ex.: Gancho A vs Gancho B"></label>
      <div class="field"><span>Variantes e divisão do tráfego</span><div id="rows" style="display:grid;gap:8px">${variants.map(row).join("")}</div>
      <button class="btn sm" id="add-v" style="justify-self:start">${icon("plus", 14)}Adicionar variante</button>
      <small>Cada visitante vê sempre a mesma variante. Os pesos são proporcionais (50/50 = metade para cada).</small></div>`,
    actions: [{ label: "Cancelar" }, { label: test ? "Salvar" : "Criar teste", kind: "primary", onClick: async (m) => {
      const body = { name: m.querySelector("[name=name]").value.trim(), variants: [...m.querySelectorAll("[data-row]")].map((r) => ({ video: r.querySelector("[data-video]").value, weight: Number(r.querySelector("[data-weight]").value) })) };
      const saved = await api(test ? `/ab/${test.id}` : "/ab", { method: test ? "PATCH" : "POST", body });
      toast(test ? "Teste atualizado" : "Teste criado");
      done(saved);
    } }],
  });
  const bindRows = () => $$("[data-rm]", el).forEach((b) => (b.onclick = () => (b.closest("[data-row]").remove(), bindRows())));
  bindRows();
  $("#add-v", el).onclick = () => {
    const rows = $("#rows", el);
    if (rows.children.length >= 6) return toast("Máximo de 6 variantes", "err");
    rows.insertAdjacentHTML("beforeend", row({ video: videos[rows.children.length % videos.length]?.id, weight: 50 }, rows.children.length));
    bindRows();
  };
}

export async function abList({ main, side, mainNav }) {
  side.innerHTML = mainNav("ab");
  const [{ tests }, { videos }] = await Promise.all([api("/ab"), api("/videos")]);
  main.innerHTML = `<div class="page-head"><h1>${icon("ab", 22)}Testes A/B</h1><span class="sp"></span><button class="btn primary" id="new">${icon("plus", 16)}Novo teste</button></div>
    <div class="card">${tests.length ? `<div class="table-wrap"><table><thead><tr><th>Teste</th><th>Variantes</th><th>Status</th><th>Criado em</th><th class="num">Ações</th></tr></thead><tbody>
      ${tests.map((t) => `<tr class="click" data-test="${esc(t.id)}"><td><b>${esc(t.name)}</b><div class="small muted mono">${esc(t.id)}</div></td><td>${t.variants.length}</td>
        <td><span class="badge ${STATUS[t.status][1]}">${STATUS[t.status][0]}</span>${t.winner ? ' <span class="badge on">vencedor definido</span>' : ""}</td><td>${fmt.date(t.created_at)}</td>
        <td><div class="actions"><a class="btn sm" href="#/ab/${esc(t.id)}">Ver resultados</a></div></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">${icon("ab", 30)}Nenhum teste A/B encontrado. ${videos.length >= 2 ? "Que tal <a href='#' id='first'>criar o primeiro teste</a>?" : "Adicione pelo menos 2 vídeos para testar."}</div>`}</div>
    <div class="banner info">Um teste A/B divide os visitantes entre vídeos diferentes com o mesmo código de embed. Compare play rate, engajamento, cliques e vendas e declare o vencedor: a partir daí todos veem só ele, sem trocar o código da página.</div>`;
  const create = () => (videos.length < 2 ? toast("Adicione pelo menos 2 vídeos", "err") : testDialog(videos, null, (t) => (location.hash = `#/ab/${t.id}`)));
  $("#new").onclick = create;
  $("#first")?.addEventListener("click", (e) => (e.preventDefault(), create()));
  $$("[data-test]", main).forEach((tr) => tr.addEventListener("click", (e) => !e.target.closest("a") && (location.hash = `#/ab/${tr.dataset.test}`)));
}

export async function abDetail({ params, main, side, mainNav }) {
  side.innerHTML = mainNav("ab");
  const id = params[0];
  let dispose = null;
  const render = async () => {
    dispose?.();
    const [data, { videos }] = await Promise.all([api(`/ab/${id}`), api("/videos")]);
    const { test, variants, metric, leader } = data;
    const metricLabel = { conversions: "taxa de conversão", clicks: "taxa de cliques", completion: "taxa de conclusão" }[metric];
    const currency = (await api("/settings")).currency;
    const snippet = `<div data-openturb-ab="${test.id}"></div>\n<script src="${origin}/loader.js" defer></script>`;
    main.innerHTML = `<div class="page-head"><a class="icon-btn" href="#/ab" title="Voltar">${icon("back")}</a><h1>${esc(test.name)}</h1><span class="badge ${STATUS[test.status][1]}">${STATUS[test.status][0]}</span><span class="sp"></span>
        ${test.status === "running" ? '<button class="btn" data-status="paused">Pausar</button>' : test.status === "paused" ? '<button class="btn" data-status="running">Retomar</button>' : ""}
        ${test.status !== "ended" ? '<button class="btn" data-status="ended">Encerrar</button>' : ""}
        <button class="btn" id="edit">${icon("edit", 15)}Editar</button><button class="btn" id="code">${icon("code", 15)}Embed</button><button class="icon-btn" id="del" title="Excluir teste">${icon("trash")}</button></div>
      ${test.winner ? `<div class="banner ok">Vencedor: <b>${esc(variants.find((v) => v.video === test.winner)?.title || test.winner)}</b>. Todos os visitantes veem só este vídeo.</div>`
        : test.status !== "running" ? `<div class="banner">Teste ${test.status === "paused" ? "pausado" : "encerrado"}: os visitantes veem apenas a primeira variante e as métricas não são marcadas como do teste.</div>` : ""}
      <div class="card"><div class="card-head"><h2 style="margin:0">Resultados</h2><span class="small muted">Métrica principal: ${metricLabel} · desde ${fmt.date(test.created_at)}</span></div>
        <div class="table-wrap"><table><thead><tr><th>Variante</th><th class="num">Peso</th><th class="num">Visualizações</th><th class="num">Plays únicos</th><th class="num">Play rate</th><th class="num">Engajamento</th><th class="num">Retenção ao pitch</th><th class="num">Cliques</th><th class="num">Conversões</th><th class="num">Taxa conv.</th><th class="num">Receita</th><th class="num">Confiança</th><th></th></tr></thead><tbody>
        ${variants.map((v, i) => `<tr class="${v.video === leader ? "winner" : ""}"><td><span class="row" style="flex-wrap:nowrap"><i class="dot" style="background:${PALETTE[i]}"></i><a href="#/video/${esc(v.video)}"><b>${esc(v.title)}</b></a>${v.video === leader ? ' <span class="badge on">líder</span>' : ""}</span></td>
          <td class="num">${v.weight}</td><td class="num">${fmt.n(v.totals.views)}</td><td class="num">${fmt.n(v.totals.unique_plays)}</td><td class="num">${fmt.pct(v.totals.play_rate)}</td><td class="num">${fmt.pct(v.totals.engagement)}</td>
          <td class="num">${fmt.pct(v.totals.pitch_retention)}</td><td class="num">${fmt.n(v.totals.clicks)}</td><td class="num">${fmt.n(v.totals.conversions)}</td><td class="num">${fmt.pct(v.totals.conversion_rate)}</td>
          <td class="num">${fmt.money(v.totals.revenue?.[currency] || 0, currency)}</td><td class="num">${v.confidence == null ? "—" : `<b style="color:${v.confidence >= 0.95 ? "var(--accent)" : "var(--muted)"}">${fmt.pct1(v.confidence)}</b>`}</td>
          <td>${test.winner ? "" : `<button class="btn sm" data-winner="${esc(v.video)}">Declarar vencedor</button>`}</td></tr>`).join("")}
        </tbody></table></div>
        <p class="small muted" style="margin:0;padding:10px 18px 14px">Confiança: probabilidade de o líder realmente superar as outras variantes na ${metricLabel} (teste de proporções). Espere passar de 95% antes de decidir.</p></div>
      <div class="card card-pad"><h2>Retenção por variante</h2><p class="small muted" style="margin:0 0 10px">Eixo em % do vídeo, para comparar vídeos de durações diferentes.</p><div id="chart"></div>
        <div class="legend">${variants.map((v, i) => `<span><i class="dot" style="background:${PALETTE[i]}"></i>${esc(v.title)}</span>`).join("")}</div></div>`;
    dispose = variants.some((v) => v.totals.plays)
      ? retentionChart($("#chart"), { series: variants.map((v, i) => ({ name: v.title, color: PALETTE[i], data: v.retention })), duration: 100, percentAxis: true })
      : (($("#chart").innerHTML = '<div class="empty">Sem plays ainda. Publique o código de embed do teste.</div>'), null);
    $$("[data-status]", main).forEach((b) => (b.onclick = async () => {
      await api(`/ab/${id}`, { method: "PATCH", body: { status: b.dataset.status } });
      render();
    }));
    $$("[data-winner]", main).forEach((b) => (b.onclick = async () => {
      const v = variants.find((x) => x.video === b.dataset.winner);
      if (!(await confirmDialog("Declarar vencedor", `A partir de agora todos os visitantes veem <b>${esc(v.title)}</b> e o teste é encerrado.`, { confirm: "Declarar vencedor" }))) return;
      await api(`/ab/${id}`, { method: "PATCH", body: { winner: v.video } });
      toast("Vencedor declarado");
      render();
    }));
    $("#edit").onclick = () => testDialog(videos, test, () => render());
    $("#del").onclick = async () => {
      if (!(await confirmDialog("Excluir teste", "O código de embed deste teste deixa de carregar vídeos. As métricas dos vídeos continuam.", { danger: true, confirm: "Excluir" }))) return;
      await api(`/ab/${id}`, { method: "DELETE" });
      location.hash = "#/ab";
    };
    $("#code").onclick = () => {
      const { el } = modal({ title: "Embed do teste A/B", wide: true, body: `<p class="muted" style="margin:0">Use este código no lugar do embed de um vídeo. O loader sorteia a variante para cada visitante.</p>${codeBlock(snippet, "ab-code")}` });
      bindCopy(el);
    };
  };
  await render();
  return () => dispose?.();
}

// ------------------------------------------------------------------ security

export async function security({ params, main, side, mainNav }) {
  side.innerHTML = mainNav("security");
  const tab = params[0] || "domains";
  main.innerHTML = `<div class="page-head"><h1>${icon("shield", 22)}Segurança</h1><span class="sp"></span>${tab === "domains" ? `<button class="btn primary" id="add">${icon("plus", 16)}Adicionar domínio</button>` : ""}</div>
    <div class="tabs"><a href="#/security" class="${tab === "domains" ? "on" : ""}">Domínios</a><a href="#/security/audit" class="${tab === "audit" ? "on" : ""}">Logs de auditoria</a></div><div id="sec"></div>`;
  if (tab === "audit") {
    const { entries } = await api("/audit");
    $("#sec").innerHTML = `<div class="card">${entries.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Ação</th><th>Alvo</th><th>Detalhes</th></tr></thead><tbody>
      ${entries.map((e) => `<tr><td>${fmt.datetime(e.at)}</td><td><b>${esc(e.action)}</b></td><td>${esc(e.target)}</td><td class="muted small">${esc(e.detail)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Nenhuma ação registrada.</div>`}</div>`;
    return;
  }
  const load = async () => {
    const { domains, detected, env_origins } = await api("/domains");
    $("#sec").innerHTML = `<div class="banner ${domains.length || env_origins ? "ok" : ""}">${domains.length || env_origins
      ? "<b>Proteção ativa:</b> só os domínios abaixo (e seus subdomínios) podem registrar métricas neste collector."
      : "<b>Proteção desligada:</b> qualquer site pode carregar seus vídeos e enviar métricas. Adicione os domínios das suas páginas para bloquear o resto."}
      ${env_origins ? ` Também valem ${env_origins} origem(ns) definidas em <code>OPENTURB_ORIGINS</code>.` : ""}</div>
      <div class="card">${domains.length ? `<div class="table-wrap"><table><thead><tr><th>Domínio</th><th class="num">Tráfego (30 dias)</th><th>Última sessão</th><th>Adicionado em</th><th class="num">Ações</th></tr></thead><tbody>
        ${domains.map((d) => `<tr><td><b>${esc(d.domain)}</b></td><td class="num">${fmt.n(d.sessions)}</td><td>${fmt.ago(d.last_session)}</td><td>${fmt.date(d.created_at)}</td><td><div class="actions"><button class="icon-btn" data-del="${esc(d.domain)}" title="Remover">${icon("trash")}</button></div></td></tr>`).join("")}
        </tbody></table></div>` : `<div class="empty">${icon("shield", 30)}Nenhum domínio cadastrado.</div>`}</div>
      ${detected.length ? `<div class="card"><div class="card-head"><b>Origens detectadas fora da lista</b><span class="small muted">Sites que carregaram seus vídeos nos últimos 30 dias.</span></div>
        <div class="table-wrap"><table><tbody>${detected.map((d) => `<tr><td>${esc(d.origin)}</td><td class="num">${fmt.n(d.sessions)} sessões</td><td>${fmt.ago(d.last_session)}</td><td><div class="actions"><button class="btn sm" data-allow="${esc(d.host)}">Adicionar</button></div></td></tr>`).join("")}</tbody></table></div></div>` : ""}`;
    $$("[data-del]", main).forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog("Remover domínio", `<b>${esc(b.dataset.del)}</b> deixará de registrar métricas${domains.length === 1 ? ". Como é o último domínio, a proteção será desligada" : ""}.`, { danger: true, confirm: "Remover" }))) return;
      await api(`/domains/${encodeURIComponent(b.dataset.del)}`, { method: "DELETE" });
      load();
    }));
    $$("[data-allow]", main).forEach((b) => (b.onclick = async () => {
      await api("/domains", { method: "POST", body: { domain: b.dataset.allow } });
      toast("Domínio adicionado");
      load();
    }));
  };
  $("#add").onclick = () => modal({
    title: "Adicionar domínio",
    body: `<label class="field"><span>Domínio</span><input class="input" name="d" placeholder="minhaoferta.com.br"><small>Subdomínios (www, lp., checkout.) são incluídos automaticamente.</small></label>`,
    actions: [{ label: "Cancelar" }, { label: "Adicionar", kind: "primary", onClick: async (m) => {
      await api("/domains", { method: "POST", body: { domain: m.querySelector("[name=d]").value } });
      toast("Domínio adicionado");
      load();
    } }],
  });
  await load();
}

// --------------------------------------------------------------- conversions

const PLATFORMS = ["Hotmart", "Kiwify", "Eduzz", "Monetizze", "Braip", "Ticto", "Perfect Pay", "Cakto", "Kirvano", "Greenn", "Payt", "Yampi", "Shopify", "Stripe", "Outra plataforma"];
const slug = (p) => p.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function conversions({ params, main, side, mainNav }) {
  side.innerHTML = mainNav("conversions");
  const tab = params[0] || "platforms";
  const TABS = [["platforms", "1. Plataformas"], ["parameters", "2. Parâmetro"], ["webhooks", "3. Webhooks"], ["sales", "Vendas recebidas"]];
  main.innerHTML = `<div class="page-head"><h1>${icon("cart", 22)}Rastreamento de conversões</h1></div>
    <div class="tabs">${TABS.map(([k, l]) => `<a href="#/conversions/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}</div><div id="conv"></div>`;
  const box = $("#conv");
  let s = await api("/settings");
  if (tab === "platforms") {
    const chosen = new Set(s.platforms);
    const draw = () => {
      box.innerHTML = `<div class="card card-pad"><h2>Selecione suas plataformas de vendas</h2><p class="small muted" style="margin:2px 0 16px">Escolha até 4. Cada uma recebe seu próprio endereço de webhook.</p>
        <div class="platforms">${PLATFORMS.map((p) => `<button class="platform${chosen.has(p) ? " on" : ""}" data-p="${esc(p)}">${esc(p)}</button>`).join("")}</div>
        <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn primary" id="next">Continuar</button></div></div>`;
      $$("[data-p]", box).forEach((b) => (b.onclick = () => {
        if (chosen.has(b.dataset.p)) chosen.delete(b.dataset.p);
        else if (chosen.size >= 4) return toast("Selecione no máximo 4 plataformas", "err");
        else chosen.add(b.dataset.p);
        draw();
      }));
      $("#next", box).onclick = async () => {
        if (!chosen.size) return toast("Selecione pelo menos 1 plataforma", "err");
        await api("/settings", { method: "PUT", body: { platforms: [...chosen] } });
        location.hash = "#/conversions/parameters";
      };
    };
    draw();
  } else if (tab === "parameters") {
    box.innerHTML = `<div class="card card-pad" style="display:grid;gap:14px;max-width:760px"><h2>Parâmetro de rastreamento</h2>
      <p class="small muted" style="margin:0">Quando o visitante clica num botão de compra, o <code>loader.js</code> acrescenta este parâmetro ao link do checkout com o ID da sessão (e repassa as UTMs da página). A plataforma devolve o valor no webhook e a venda é atribuída ao vídeo, à campanha e ao segundo do vídeo em que o visitante estava.</p>
      <label class="field"><span>Nome do parâmetro</span><input class="input mono" name="param" value="${esc(s.param)}" style="max-width:260px"><small>Hotmart e Kiwify repassam <code>sck</code> e <code>src</code>. Escolha um parâmetro que suas fontes de tráfego não usem.</small></label>
      <div class="banner info">Links que recebem o parâmetro: botões de ação do player, elementos com <code>data-openturb-cta</code> e links com <code>data-openturb-checkout</code>.<br>Exemplo: <code>&lt;a href="https://pay.hotmart.com/X123" data-openturb-checkout&gt;Comprar&lt;/a&gt;</code></div>
      <div class="row" style="justify-content:space-between"><a class="btn" href="#/conversions/platforms">Voltar</a><button class="btn primary" id="save">Salvar e continuar</button></div></div>`;
    $("#save", box).onclick = async () => {
      s = await api("/settings", { method: "PUT", body: { param: box.querySelector("[name=param]").value.trim() } });
      toast("Parâmetro salvo");
      location.hash = "#/conversions/webhooks";
    };
  } else if (tab === "webhooks") {
    const list = s.platforms.length ? s.platforms : ["Outra plataforma"];
    const url = (p) => `${origin}/webhooks/conversions/${s.webhook_key}?platform=${slug(p)}`;
    box.innerHTML = `<div class="card card-pad" style="display:grid;gap:16px"><div><h2>Endereços de webhook</h2><p class="small muted" style="margin:2px 0 0">Cadastre o endereço na sua plataforma para o evento de <b>compra aprovada</b>. Reembolsos, boletos pendentes e cancelamentos são ignorados.</p></div>
      ${list.map((p, i) => `<div class="field"><span>${esc(p)}</span>${codeBlock(url(p), "wh" + i)}</div>`).join("")}
      <details><summary class="small" style="cursor:pointer">Webhook genérico / integração própria</summary><div style="display:grid;gap:10px;margin-top:10px"><p class="small muted" style="margin:0">Envie um POST em JSON. O ID da sessão pode estar em qualquer campo (por exemplo, no parâmetro que voltou do checkout).</p>
        ${codeBlock(`curl -X POST '${url("api")}' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"session":"<id da sessão>","value":197.00,"currency":"BRL","status":"approved","transaction":"PED-123"}'`, "wh-curl")}</div></details>
      <div class="row" style="justify-content:space-between"><button class="btn" id="rotate">${icon("restore", 15)}Gerar nova chave</button><a class="btn primary" href="#/conversions/sales">Ver vendas recebidas</a></div></div>`;
    bindCopy(box);
    $("#rotate", box).onclick = async () => {
      if (!(await confirmDialog("Gerar nova chave", "Os endereços atuais param de funcionar. Você terá de atualizar o webhook em todas as plataformas.", { danger: true, confirm: "Gerar nova chave" }))) return;
      await api("/settings", { method: "PUT", body: { rotate_webhook_key: true } });
      location.reload();
    };
  } else {
    const { conversions: rows } = await api("/conversions");
    box.innerHTML = `<div class="card">${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Vídeo</th><th class="num">Valor</th><th>Plataforma</th><th>Status</th><th>Pedido</th><th>Atribuição</th><th></th></tr></thead><tbody>
      ${rows.map((c) => `<tr><td>${fmt.datetime(c.at)}</td><td>${c.vsl ? `<a href="#/video/${esc(c.vsl)}/analytics">${esc(c.title || c.vsl)}</a>` : '<span class="muted">—</span>'}</td><td class="num">${fmt.money(c.value, c.currency || s.currency)}</td>
        <td>${esc(c.platform)}</td><td>${esc(c.status || "—")}</td><td class="mono small">${esc(c.external_id || "—")}</td>
        <td>${c.session_id ? '<span class="badge on">sessão</span>' : c.vsl ? '<span class="badge blue">vídeo</span>' : '<span class="badge warn">não atribuída</span>'}</td>
        <td><button class="icon-btn" data-del="${esc(c.id)}" title="Remover">${icon("trash", 15)}</button></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">${icon("cart", 30)}Nenhuma venda recebida ainda. Configure o webhook na sua plataforma.</div>`}</div>`;
    $$("[data-del]", box).forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog("Remover venda", "A venda sai das métricas de conversão e receita.", { danger: true, confirm: "Remover" }))) return;
      await api(`/conversions/${b.dataset.del}`, { method: "DELETE" });
      conversions({ params, main, side, mainNav });
    }));
  }
}

// ------------------------------------------------------------------ settings

export async function settings({ params, main, side, mainNav, state }) {
  side.innerHTML = mainNav("settings");
  const tab = params[0] || "account";
  const s = await api("/settings");
  main.innerHTML = `<div class="page-head"><h1>${icon("gear", 22)}Configurações</h1></div>
    <div class="tabs"><a href="#/settings" class="${tab === "account" ? "on" : ""}">Conta</a><a href="#/settings/api" class="${tab === "api" ? "on" : ""}">API do Analytics</a></div><div id="set"></div>`;
  const box = $("#set");
  if (tab === "api") {
    const ex = `curl -H "Authorization: Bearer $OPENTURB_ADMIN_TOKEN" \\\n  "${origin}/api/panel/analytics/<video>?${rangeQuery()}&breakdown=traffic&utm=utm_campaign"`;
    box.innerHTML = `<div class="card card-pad" style="display:grid;gap:14px"><h2>API do Analytics</h2><p class="small muted" style="margin:0">Todos os números do painel vêm desta API. Autentique com o token de administrador no cabeçalho <code>Authorization: Bearer</code>.</p>
      <table><tbody>${[
        ["GET /api/panel/library", "Vídeos e pastas"],
        ["GET /api/panel/analytics/:id", "Totais e curva de retenção · breakdown=country|device|os|browser|traffic|domain"],
        ["GET /api/panel/analytics/:id/daily", "Métricas por dia (tz)"],
        ["GET /api/panel/analytics/:id/heatmap", "Dia da semana × faixa de 2h"],
        ["GET /api/panel/analytics/:id/live", "Espectadores ao vivo"],
        ["GET /api/panel/analytics/:id/export", "CSV das métricas"],
        ["GET /api/panel/ab/:id", "Resultados de um teste A/B"],
        ["GET /api/stats", "API clássica do collector (compatível)"],
      ].map(([a, b]) => `<tr><td class="mono">${a}</td><td class="muted">${b}</td></tr>`).join("")}</tbody></table>
      ${codeBlock(ex, "api-ex")}</div>`;
    bindCopy(box);
    return;
  }
  const currencies = ["BRL", "USD", "EUR", "GBP", "MXN", "ARS", "COP", "CLP", "PEN"];
  box.innerHTML = `<div class="grid2"><div class="card card-pad" style="display:grid;gap:14px;align-content:start"><h2>Preferências</h2>
      <label class="field"><span>Moeda padrão das métricas</span><select class="input" name="currency">${currencies.map((c) => `<option ${c === s.currency ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <button class="btn primary" id="save" style="justify-self:start">Salvar</button></div>
    <div class="card card-pad" style="display:grid;gap:10px;align-content:start"><h2>Collector</h2><dl class="info-grid">
      <dt>Endereço público</dt><dd class="mono">${esc(state.me?.public_url || origin)}</dd>
      <dt>Versão</dt><dd>${esc(state.me?.version || "—")}</dd>
      <dt>Uploads</dt><dd>${state.me?.uploads ? "ativados (pasta de mídia do collector)" : "desativados"}</dd>
      <dt>Token</dt><dd>definido por <code>OPENTURB_ADMIN_TOKEN</code> (ou gerado e guardado no banco)</dd></dl>
      <div class="row"><a class="btn sm" href="${esc(base)}/dashboard" target="_blank">${icon("chart", 15)}Dashboard clássico</a><button class="btn sm" id="logout">${icon("logout", 15)}Sair</button></div></div></div>
    <div class="card card-pad"><h2>Privacidade</h2><p class="small muted" style="margin:4px 0 0">O OpenTurb não usa cookies nem guarda endereços IP. O país vem do cabeçalho de geolocalização do seu CDN (Cloudflare, Vercel, CloudFront) ou, sem ele, da região do idioma do navegador. Um ID aleatório de visitante fica no <code>localStorage</code> para contar visitantes únicos.</p></div>`;
  $("#save", box).onclick = async () => {
    await api("/settings", { method: "PUT", body: { currency: box.querySelector("[name=currency]").value } });
    sessionStorage.removeItem("openturb-currency");
    toast("Preferências salvas");
  };
  $("#logout", box).onclick = () => {
    auth.clear();
    location.hash = "#/login";
  };
}
