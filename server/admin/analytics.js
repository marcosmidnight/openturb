// Per-video analytics: retention (with breakdowns and comparisons), daily summary, funnel, best times and live viewers.
import { $, $$, api, base, auth, confirmDialog, esc, flag, fmt, getRange, icon, modal, parseTime, rangePicker, rangeQuery, toast, COUNTRY, PALETTE } from "./lib.js";
import { funnelChart, heatmap, lineChart, retentionChart } from "./charts.js";

const hours = (s) => (s >= 3600 ? `${(s / 3600).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h` : fmt.time(s));
export const METRICS = [
  { k: "views", label: "Visualizações", f: fmt.n, help: "Páginas em que o player carregou." },
  { k: "unique_views", label: "Visualizações únicas", f: fmt.n, help: "Visitantes distintos que carregaram o player." },
  { k: "plays", label: "Plays", f: fmt.n, help: "Sessões em que o vídeo foi reproduzido (inclui autoplay sem som)." },
  { k: "unique_plays", label: "Plays únicos", f: fmt.n, help: "Visitantes distintos que reproduziram." },
  { k: "play_rate", label: "Play rate", f: fmt.pct, help: "Plays únicos ÷ visualizações únicas." },
  { k: "pitch_retention", label: "Retenção ao pitch", f: fmt.pct, pitch: true, help: "Plays que chegaram ao tempo do pitch." },
  { k: "pitch_audience", label: "Audiência do pitch", f: fmt.n, pitch: true, help: "Quantidade de plays que viram o pitch." },
  { k: "engagement", label: "Engajamento", f: fmt.pct, help: "Média da porcentagem do vídeo assistida por play." },
  { k: "clicks", label: "Cliques no botão", f: fmt.n, help: "Sessões com clique em botão de ação ou [data-openturb-cta]." },
  { k: "conversions", label: "Conversões", f: fmt.n, help: "Vendas recebidas pelo webhook de conversões." },
  { k: "conversion_rate", label: "Taxa de conversão", f: fmt.pct, help: "Conversões ÷ plays únicos." },
  { k: "revenue", label: "Receita", money: true, help: "Soma das vendas na moeda selecionada." },
  { k: "avg_watch_time", label: "Tempo médio assistido", f: fmt.time, help: "Tempo real de reprodução por play." },
  { k: "completion_rate", label: "Conclusão", f: fmt.pct, help: "Plays que assistiram até 95% do vídeo." },
  { k: "click_rate", label: "Taxa de cliques", f: fmt.pct, help: "Cliques ÷ plays únicos." },
  { k: "watch_time", label: "Tempo total assistido", f: hours, help: "Soma do tempo real assistido." },
];
const DEFAULT_CARDS = ["views", "unique_views", "plays", "unique_plays", "play_rate", "pitch_retention", "pitch_audience", "engagement", "clicks", "conversions", "conversion_rate", "revenue"];
const CARDS_KEY = "openturb-cards";
const visibleCards = () => JSON.parse(localStorage.getItem(CARDS_KEY) || "null") || DEFAULT_CARDS;

const PAGES = [
  ["retention", "retention", "Retenção"],
  ["summary", "summary", "Resumo"],
  ["funnel", "funnel", "Visualização do funil"],
  ["best-times", "calendar", "Melhores horários"],
  ["live", "live", "Ao vivo"],
];
const TABS = [
  ["general", "Retenção geral"],
  ["country", "Países"],
  ["device", "Dispositivos"],
  ["os", "Sistema operacional"],
  ["browser", "Navegadores"],
  ["traffic", "Origem do tráfego"],
  ["domain", "Domínios"],
];
const UTMS = ["utm_campaign", "utm_source", "utm_medium", "utm_content", "utm_term", "utm_id"];

const value = (m, totals, currency) => (m.money ? fmt.money(totals.revenue?.[currency] || 0, currency) : m.f(totals[m.k]));
const raw = (m, totals, currency) => (m.money ? totals.revenue?.[currency] || 0 : totals[m.k]);
const segName = (tab, name) => (tab === "country" ? `${flag(name)} ${COUNTRY(name)}` : name);

export async function view({ params, main, side, state }) {
  const id = params[0];
  const page = params[1] || "retention";
  const tab = params[2] || "general";
  const video = await api(`/videos/${id}`);
  const settings = state.me?.settings || (await api("/settings"));
  let currency = sessionStorage.getItem("openturb-currency") || settings.currency || "BRL";
  let timer = 0;

  side.innerHTML = `<a class="back" href="#/video/${esc(id)}">${icon("back", 16)}Voltar para o vídeo</a><h4>Analytics</h4>
    ${PAGES.map(([k, ic, label]) => `<a class="nav${k === page ? " on" : ""}" href="#/video/${esc(id)}/analytics/${k}">${icon(ic)}${label}</a>`).join("")}
    <div class="grow"></div><button class="btn sm" id="reset">${icon("restore", 15)}Resetar métricas</button>`;
  $("#reset", side).onclick = async () => {
    if (!(await confirmDialog("Resetar métricas", `Todas as sessões, eventos e conversões de <b>${esc(video.title)}</b> serão apagados. O vídeo e as configurações continuam. Isso não pode ser desfeito.`, { danger: true, confirm: "Apagar métricas" }))) return;
    const { removed } = await api(`/videos/${id}/reset-metrics`, { method: "POST", body: {} });
    toast(`${fmt.n(removed)} sessões apagadas`);
    location.reload();
  };

  main.innerHTML = `<div class="page-head"><h1>${esc(video.title)}</h1><span class="sp"></span><span id="compare-slot"></span><span id="range-slot"></span></div><div id="content"></div>`;
  const content = $("#content");
  if (page !== "live") $("#range-slot").replaceWith(rangePicker(() => render()));
  else $("#range-slot").remove();

  const setPitch = () => modal({
    title: "Definir tempo do pitch",
    body: `<p class="small muted" style="margin:0">Momento em que a oferta começa. Libera “Retenção ao pitch”, “Audiência do pitch” e a linha vermelha no gráfico.</p>
      <label class="field"><span>Tempo do pitch (mm:ss)</span><input class="input" name="t" value="${video.pitch_time ? fmt.time(video.pitch_time) : ""}" placeholder="00:00"></label>`,
    actions: [{ label: "Cancelar" }, ...(video.pitch_time ? [{ label: "Remover", onClick: async () => {
      await api(`/videos/${id}`, { method: "PATCH", body: { pitch_time: 0 } });
      video.pitch_time = 0;
      render();
    } }] : []), { label: "Salvar", kind: "primary", onClick: async (m) => {
      const t = parseTime(m.querySelector("[name=t]").value);
      if (!Number.isFinite(t) || t <= 0) throw Error("Use o formato mm:ss");
      await api(`/videos/${id}`, { method: "PATCH", body: { pitch_time: t } });
      video.pitch_time = t;
      toast(`Pitch definido em ${fmt.time(t)}`);
      render();
    } }],
  });

  // ------------------------------------------------------------ retention
  let compare = null;
  let selected = null;
  let utm = sessionStorage.getItem("openturb-utm") || "utm_campaign";
  let filter = "";

  const compareButton = () => {
    const slot = $("#compare-slot");
    if (!slot) return;
    slot.innerHTML = `<button class="btn" id="cmp">${icon("compare", 16)}${compare ? "Comparando: " + esc(compare.label) : "Comparar"}</button>`;
    $("#cmp").onclick = async (e) => {
      const { menu } = await import("./lib.js");
      menu(e.currentTarget, [
        { label: "Com outro vídeo", icon: "video", onClick: async () => {
          const { videos } = await api("/videos");
          const others = videos.filter((v) => v.id !== id);
          if (!others.length) return toast("Não há outro vídeo para comparar", "err");
          modal({ title: "Comparar com vídeo", body: `<label class="field"><span>Vídeo</span><select class="input" name="v">${others.map((v) => `<option value="${esc(v.id)}">${esc(v.title)}</option>`).join("")}</select></label>`,
            actions: [{ label: "Cancelar" }, { label: "Comparar", kind: "primary", onClick: (m) => {
              const v = others.find((o) => o.id === m.querySelector("[name=v]").value);
              compare = { type: "video", id: v.id, label: v.title };
              render();
            } }] });
        } },
        { label: "Com o período anterior", icon: "calendar", onClick: () => {
          const r = getRange();
          const span = r.to - r.from;
          compare = { type: "period", from: new Date(+r.from - span), to: new Date(+r.from), label: "período anterior" };
          render();
        } },
        ...(compare ? ["-", { label: "Parar de comparar", icon: "x", onClick: () => ((compare = null), render()) }] : []),
      ]);
    };
  };

  async function retention() {
    const breakdown = tab === "general" ? "" : tab;
    const q = `${rangeQuery()}${breakdown ? `&breakdown=${breakdown}&utm=${utm}` : ""}`;
    const data = await api(`/analytics/${id}?${q}`);
    let other = null;
    if (compare && tab === "general") {
      const r = getRange();
      other = compare.type === "video"
        ? await api(`/analytics/${compare.id}?${rangeQuery(r)}`)
        : await api(`/analytics/${id}?${rangeQuery({ from: compare.from, to: compare.to })}`);
    }
    const currencies = [...new Set([settings.currency, currency, ...Object.keys(data.totals.revenue || {})])];
    content.innerHTML = `<div class="card"><div class="tabs" style="padding:0 14px">${TABS.map(([k, l]) => `<a href="#/video/${esc(id)}/analytics/retention/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}
        <span style="flex:1"></span><button class="btn ghost sm" id="refresh" style="align-self:center" title="Atualizar">${icon("restore", 14)}Atualizado agora mesmo</button></div>
      <div class="card-pad"><div id="chart"></div><div class="legend" id="legend" style="margin-top:8px"></div></div>
      <div id="below" class="card-pad" style="border-top:1px solid var(--line-soft)"></div></div>`;
    $("#refresh").onclick = () => render();
    const series = [];
    if (tab === "general") {
      series.push({ name: "Retenção", color: PALETTE[0], data: data.retention });
      if (other) series.push({ name: compare.type === "video" ? compare.label : "Período anterior", color: PALETTE[1], data: other.retention, dashed: true });
    }
    const segments = (data.segments || []).filter((s) => !filter || s.name.toLowerCase().includes(filter.toLowerCase()));
    if (breakdown) {
      if (!selected || !selected.tab || selected.tab !== tab + utm) selected = { tab: tab + utm, names: new Set((data.segments || []).slice(0, 5).map((s) => s.name)) };
      (data.segments || []).forEach((s, i) => {
        s.color = PALETTE[i % PALETTE.length];
        if (selected.names.has(s.name)) series.push({ name: segName(tab, s.name), color: s.color, data: s.retention });
      });
    }
    const dispose = data.totals.plays
      ? retentionChart($("#chart"), { series, duration: data.duration || 1, pitch: data.pitch_time, src: video.src, poster: video.poster || video.config?.poster })
      : (($("#chart").innerHTML = `<div class="empty">${icon("chart", 30)}Nenhum play neste período.</div>`), null);
    $("#legend").innerHTML = series.length > 1 ? series.map((s) => `<span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}${s.dashed ? " (tracejado)" : ""}</span>`).join("") : "";

    const below = $("#below");
    const cards = visibleCards();
    const toolbar = (extra) => `<div class="row" style="margin-bottom:14px"><h2 style="margin:0">${tab === "general" ? "Métricas" : "Detalhamento"}</h2>
      <select class="input" id="cur" style="width:auto">${currencies.map((c) => `<option ${c === currency ? "selected" : ""}>${c}</option>`).join("")}</select>${extra}<span style="flex:1"></span>
      <button class="btn sm" id="cols">${icon("eye", 15)}${tab === "general" ? "Visualização de métricas" : "Visualização de colunas"}</button>
      <a class="btn sm" id="csv">${icon("download", 15)}Baixar métricas</a></div>`;
    if (tab === "general") {
      below.innerHTML = toolbar("") + `<div class="kpis">${METRICS.filter((m) => cards.includes(m.k)).map((m) => {
        const needsPitch = m.pitch && !data.pitch_time;
        let delta = "";
        if (other && !needsPitch) {
          const a = raw(m, data.totals, currency), b = raw(m, other.totals, currency);
          if (b) {
            const d = (a - b) / Math.abs(b);
            delta = `<span class="delta ${d >= 0 ? "up" : "down"}">${d >= 0 ? "▲" : "▼"} ${fmt.pct1(Math.abs(d))} vs ${esc(m.money ? fmt.money(b, currency) : m.f(b))}</span>`;
          }
        }
        return `<div class="kpi" title="${esc(m.help)}">${needsPitch ? '<button class="link" data-pitch>Definir tempo do pitch</button>' : `<b>${value(m, data.totals, currency)}</b>`}<small>${m.label}</small>${delta}</div>`;
      }).join("")}</div>
      ${data.pitch_time ? `<p class="small muted" style="margin:10px 0 0">Pitch em ${fmt.time(data.pitch_time)} · <button class="link" data-pitch style="border:0;background:none;color:var(--blue);cursor:pointer;padding:0">alterar</button></p>` : ""}`;
    } else {
      const cols = METRICS.filter((m) => cards.includes(m.k));
      below.innerHTML = toolbar(`${tab === "traffic" ? `<select class="input" id="utm" style="width:auto">${UTMS.map((u) => `<option ${u === utm ? "selected" : ""}>${u}</option>`).join("")}</select>` : ""}
        <div class="search">${icon("search", 16)}<input class="input" id="seg-q" placeholder="Buscar" value="${esc(filter)}"></div>`)
        + (segments.length ? `<div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="all" ${segments.every((s) => selected.names.has(s.name)) ? "checked" : ""} aria-label="Selecionar todos"></th><th>${TABS.find((t) => t[0] === tab)[1]}</th>
          ${cols.map((m) => `<th class="num" title="${esc(m.help)}">${m.label}</th>`).join("")}</tr></thead><tbody>
          ${segments.map((s) => `<tr><td><input type="checkbox" data-seg="${esc(s.name)}" ${selected.names.has(s.name) ? "checked" : ""}></td><td><span class="row" style="flex-wrap:nowrap;gap:8px"><i class="dot" style="background:${s.color}"></i><span title="${esc(s.name)}" style="max-width:340px;overflow:hidden;text-overflow:ellipsis">${esc(segName(tab, s.name))}</span></span></td>
            ${cols.map((m) => `<td class="num">${m.pitch && !data.pitch_time ? '<button class="link" data-pitch style="border:0;background:none;color:var(--blue);cursor:pointer;text-decoration:underline;padding:0">Definir pitch</button>' : value(m, s, currency)}</td>`).join("")}</tr>`).join("")}
          </tbody></table></div>` : `<div class="empty">Nenhum dado para este detalhamento.</div>`);
      $("#utm")?.addEventListener("change", (e) => {
        utm = e.target.value;
        sessionStorage.setItem("openturb-utm", utm);
        render();
      });
      let t;
      $("#seg-q").oninput = (e) => {
        clearTimeout(t);
        t = setTimeout(() => ((filter = e.target.value), render()), 300);
      };
      $$("[data-seg]", below).forEach((c) => (c.onchange = () => {
        c.checked ? selected.names.add(c.dataset.seg) : selected.names.delete(c.dataset.seg);
        render();
      }));
      $("#all")?.addEventListener("change", (e) => {
        selected.names = new Set(e.target.checked ? segments.map((s) => s.name) : []);
        render();
      });
    }
    $("#cur").onchange = (e) => {
      currency = e.target.value;
      sessionStorage.setItem("openturb-currency", currency);
      render();
    };
    $$("[data-pitch]", below).forEach((b) => (b.onclick = setPitch));
    $("#cols").onclick = () => modal({
      title: tab === "general" ? "Visualização de métricas" : "Visualização de colunas",
      body: `<div style="display:grid;gap:4px">${METRICS.map((m) => `<label class="check"><input type="checkbox" value="${m.k}" ${cards.includes(m.k) ? "checked" : ""}> ${m.label} <span class="small subtle">· ${esc(m.help)}</span></label>`).join("")}</div>`,
      actions: [{ label: "Restaurar padrão", onClick: () => (localStorage.removeItem(CARDS_KEY), render()) }, { label: "Aplicar", kind: "primary", onClick: (m) => {
        localStorage.setItem(CARDS_KEY, JSON.stringify([...m.querySelectorAll("input:checked")].map((i) => i.value)));
        render();
      } }],
    });
    $("#csv").onclick = async () => {
      const response = await fetch(`${base}/api/panel/analytics/${id}/export?${q}`, { headers: { Authorization: "Bearer " + auth.token } });
      const blob = await response.blob();
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `openturb-${id}-${tab}.csv` });
      a.click();
      URL.revokeObjectURL(a.href);
    };
    return dispose;
  }

  // -------------------------------------------------------------- summary
  let chosen = JSON.parse(sessionStorage.getItem("openturb-summary") || '["plays"]');
  async function summary() {
    const data = await api(`/analytics/${id}/daily?${rangeQuery()}`);
    const r = getRange();
    const byDay = new Map(data.days.map((d) => [d.day, d]));
    const days = [];
    for (let d = new Date(r.from); d < r.to && days.length < 800; d.setDate(d.getDate() + 1)) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (r.preset === "all" && !days.length && !byDay.has(key) && data.days.length && key < data.days[0].day) continue;
      days.push(key);
    }
    const options = METRICS.filter((m) => !m.pitch && m.k !== "watch_time");
    content.innerHTML = `<div class="card"><div class="card-head"><div class="chips">${options.map((m, i) => `<button class="chip${chosen.includes(m.k) ? " on" : ""}" data-m="${m.k}" style="${chosen.includes(m.k) ? `background:${PALETTE[i % PALETTE.length]}` : ""}">${m.label}</button>`).join("")}</div></div>
      <div class="card-pad"><div id="chart"></div></div></div>`;
    $$("[data-m]", content).forEach((b) => (b.onclick = () => {
      chosen = chosen.includes(b.dataset.m) ? chosen.filter((k) => k !== b.dataset.m) : [...chosen, b.dataset.m];
      if (!chosen.length) chosen = ["plays"];
      sessionStorage.setItem("openturb-summary", JSON.stringify(chosen));
      render();
    }));
    const empty = { revenue: {} };
    return lineChart($("#chart"), {
      labels: days.map((d) => d.split("-").reverse().slice(0, 2).join("/")),
      series: options.map((m, i) => [m, i]).filter(([m]) => chosen.includes(m.k)).map(([m, i]) => ({
        name: m.label, color: PALETTE[i % PALETTE.length],
        values: days.map((d) => raw(m, byDay.get(d) || empty, currency) || 0),
        format: (v) => (m.money ? fmt.money(v, currency) : m.f(v)),
      })),
    });
  }

  // --------------------------------------------------------------- funnel
  async function funnel() {
    const data = await api(`/analytics/${id}?${rangeQuery()}`);
    const t = data.totals;
    const all = [
      ["unique_views", "Visualizações únicas", t.unique_views],
      ["unique_plays", "Plays únicos", t.unique_plays],
      ...(data.pitch_time ? [["pitch_audience", "Audiência do pitch", t.pitch_audience]] : []),
      ["clicks", "Cliques no botão", t.clicks],
      ["conversions", "Conversões", t.conversions],
    ];
    const saved = JSON.parse(sessionStorage.getItem("openturb-funnel") || "null");
    const steps = all.filter(([k]) => !saved || saved.includes(k));
    content.innerHTML = `<div class="card"><div class="card-head"><div class="chips">${all.map(([k, l]) => `<label class="chip"><input type="checkbox" data-step="${k}" ${steps.some((s) => s[0] === k) ? "checked" : ""}> ${l}</label>`).join("")}</div>
      <span class="sp"></span>${data.pitch_time ? "" : '<button class="btn sm" id="pitch">Definir tempo do pitch</button>'}</div><div class="card-pad"><div id="funnel"></div></div></div>`;
    funnelChart($("#funnel"), steps.map(([, label, value]) => ({ label, value })));
    $$("[data-step]", content).forEach((c) => (c.onchange = () => {
      sessionStorage.setItem("openturb-funnel", JSON.stringify([...content.querySelectorAll("[data-step]:checked")].map((x) => x.dataset.step)));
      render();
    }));
    $("#pitch")?.addEventListener("click", setPitch);
  }

  // ------------------------------------------------------------ best times
  let heatMetric = sessionStorage.getItem("openturb-heat") || "plays";
  async function bestTimes() {
    const data = await api(`/analytics/${id}/heatmap?${rangeQuery()}`);
    const options = [["plays", "Plays"], ["unique_plays", "Plays únicos"], ["views", "Visualizações"], ["engagement", "Engajamento"], ["play_rate", "Play rate"], ["clicks", "Cliques no botão"], ["conversions", "Conversões"]];
    const m = METRICS.find((x) => x.k === heatMetric);
    content.innerHTML = `<div class="card"><div class="card-head"><select class="input" id="hm" style="width:auto">${options.map(([k, l]) => `<option value="${k}" ${k === heatMetric ? "selected" : ""}>${l}</option>`).join("")}</select>
      <span class="sp"></span><span class="legend heat-legend"><span><i style="background:#ECFCCB"></i>Baixo</span><span><i style="background:#BEF264"></i>Médio</span><span><i style="background:#84CC16"></i>Alto</span><span><i style="background:#3F6212"></i>Pico</span></span></div>
      <div class="card-pad"><div id="heat"></div><p class="small muted" style="margin:12px 0 0">Horários no fuso ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. Passe o mouse sobre um bloco para ver o valor.</p></div></div>`;
    heatmap($("#heat"), data.cells.map((row) => row.map((c) => c[heatMetric] || 0)), m.f);
    $("#hm").onchange = (e) => {
      heatMetric = e.target.value;
      sessionStorage.setItem("openturb-heat", heatMetric);
      render();
    };
  }

  // ------------------------------------------------------------------ live
  async function live() {
    const draw = async () => {
      const { viewers } = await api(`/analytics/${id}/live`);
      const duration = video.duration || Math.max(60, ...viewers.map((v) => v.position));
      const buckets = new Array(24).fill(0);
      viewers.forEach((v) => buckets[Math.min(23, Math.floor((v.position / duration) * 24))]++);
      const max = Math.max(1, ...buckets);
      const countries = [...viewers.reduce((m, v) => m.set(v.country, (m.get(v.country) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
      content.innerHTML = `<div class="card card-pad"><div class="live-big"><span class="live-pill ${viewers.length ? "on" : ""}"><i></i></span><b>${fmt.n(viewers.length)}</b> assistindo agora</div>
          <p class="small muted" style="margin:6px 0 0">Visitantes com o vídeo tocando nos últimos 35 segundos. Atualiza a cada 5 segundos.</p></div>
        <div class="grid2"><div class="card card-pad"><h2>Onde estão no vídeo</h2><div class="hist">${buckets.map((n, i) => `<i style="height:${(n / max) * 100}%" title="${fmt.time((i / 24) * duration)}–${fmt.time(((i + 1) / 24) * duration)}: ${n}"></i>`).join("")}</div>
          <div class="row small muted" style="justify-content:space-between"><span>00:00</span>${video.pitch_time ? `<span style="color:var(--danger)">pitch ${fmt.time(video.pitch_time)}</span>` : ""}<span>${fmt.time(duration)}</span></div></div>
          <div class="card card-pad"><h2>Países</h2>${countries.length ? countries.slice(0, 8).map(([c, n]) => `<div class="row" style="justify-content:space-between;padding:4px 0"><span>${flag(c)} ${esc(COUNTRY(c))}</span><b>${n}</b></div>`).join("") : '<p class="muted">Nenhum espectador ao vivo no momento.</p>'}</div></div>
        <div class="card">${viewers.length ? `<div class="table-wrap"><table><thead><tr><th>Sessão</th><th>País</th><th>Dispositivo</th><th>Sistema</th><th>Navegador</th><th>Origem</th><th class="num">Posição</th><th>Início</th></tr></thead><tbody>
          ${viewers.map((v) => `<tr><td class="mono">${esc(v.id)}</td><td>${flag(v.country)} ${esc(COUNTRY(v.country))}</td><td>${esc(v.device)}</td><td>${esc(v.os)}</td><td>${esc(v.browser)}</td><td>${esc(v.source || "direto")}</td><td class="num">${fmt.time(v.position)}</td><td>${fmt.ago(v.started_at)}</td></tr>`).join("")}</tbody></table></div>`
          : `<div class="empty">${icon("live", 30)}Nenhum espectador ao vivo no momento.</div>`}</div>`;
    };
    await draw();
    timer = setInterval(() => draw().catch(() => {}), 5000);
  }

  let dispose = null;
  async function render() {
    dispose?.();
    dispose = null;
    if (page === "retention") compareButton();
    try {
      if (page === "retention") dispose = await retention();
      else if (page === "summary") dispose = await summary();
      else if (page === "funnel") await funnel();
      else if (page === "best-times") await bestTimes();
      else if (page === "live") await live();
    } catch (error) {
      content.innerHTML = `<div class="card empty">${esc(error.message)}</div>`;
    }
  }
  await render();
  return () => {
    clearInterval(timer);
    dispose?.();
  };
}
