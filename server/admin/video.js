// Video details, embed codes and the player editor with live preview.
import { $, $$, api, confirmDialog, copy, esc, fmt, icon, mediaUrl, modal, origin, parseTime, rangeQuery, toast, uploadFile, PRESETS } from "./lib.js";
import { state } from "./app.js";

// ------------------------------------------------------------------ shared

export function videoSide(video, active) {
  const uploaded = /^\/.*\/media\/|^\/media\//.test(video.src);
  return `<a class="back" href="#/videos${video.folder_id ? "/folder/" + esc(video.folder_id) : ""}">${icon("back", 16)}Meus vídeos</a>
    <a class="nav${active === "details" ? " on" : ""}" href="#/video/${esc(video.id)}">${icon("video")}Detalhes</a>
    <a class="nav${active === "edit" ? " on" : ""}" href="#/video/${esc(video.id)}/edit">${icon("edit")}Editar</a>
    <a class="nav${active === "analytics" ? " on" : ""}" href="#/video/${esc(video.id)}/analytics">${icon("chart")}Analytics</a>
    <div class="sep"></div>
    <button class="nav" data-side="duplicate">${icon("copy")}Duplicar</button>
    ${uploaded ? `<a class="nav" href="${esc(mediaUrl(video.src))}" download>${icon("download")}Download</a>` : ""}
    <button class="nav" data-side="remove">${icon("trash")}Remover</button>
    <div class="grow"></div><div class="foot mono">${esc(video.id)}</div>`;
}

function bindSide(side, video) {
  side.querySelector('[data-side="duplicate"]').onclick = async () => {
    const copyOf = await api(`/videos/${video.id}/duplicate`, { method: "POST", body: {} });
    toast("Vídeo duplicado");
    location.hash = `#/video/${copyOf.id}`;
  };
  side.querySelector('[data-side="remove"]').onclick = async () => {
    if (!(await confirmDialog("Remover vídeo", `<b>${esc(video.title)}</b> vai para a lixeira e para de carregar nos sites. Você pode restaurá-lo depois.`, { danger: true, confirm: "Mover para a lixeira" }))) return;
    await api(`/videos/${video.id}`, { method: "DELETE" });
    toast("Vídeo movido para a lixeira");
    location.hash = "#/videos";
  };
}

const defaults = () => window.OpenTurb?.defaults || {};

/** Mount the real player in preview mode (no storage, no tracking). */
async function mountPreview(host, video, config, previous) {
  if (previous) {
    try {
      (await previous).destroy();
    } catch { /* already gone */ }
  }
  if (!window.OpenTurb) {
    host.innerHTML = `<div class="empty">O player não foi encontrado em <code>/openturb.min.js</code>. Rode <code>npm run build</code> e reinicie o collector.</div>`;
    return null;
  }
  if (!video.src) {
    host.innerHTML = `<div class="empty">Este vídeo ainda não tem uma fonte. Defina a URL em Detalhes.</div>`;
    return null;
  }
  const el = document.createElement("div");
  host.replaceChildren(el);
  const resolved = { ...config, poster: mediaUrl(config.poster || video.poster), pauseImage: mediaUrl(config.pauseImage), endImage: mediaUrl(config.endImage), autoplayImage: mediaUrl(config.autoplayImage),
    overlays: (config.overlays || []).map((o) => ({ ...o, image: mediaUrl(o.image) })) };
  const player = window.OpenTurb.mount(el, { id: video.id, src: mediaUrl(video.src), title: video.title, duration: video.duration || undefined, config: resolved, messages: config.messages, preview: true });
  player.catch((error) => (host.innerHTML = `<div class="empty">${esc(error.message)}</div>`));
  return player;
}

function viewToggle(stage) {
  const wrap = document.createElement("div");
  wrap.className = "seg";
  wrap.innerHTML = `<button class="on" data-v="desktop" title="Visualização para desktop">${icon("desktop", 16)}</button><button data-v="mobile" title="Visualização para celular">${icon("phone", 16)}</button>`;
  wrap.querySelectorAll("button").forEach((b) => (b.onclick = () => {
    wrap.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    stage.classList.toggle("mobile", b.dataset.v === "mobile");
  }));
  return wrap;
}

// ---------------------------------------------------------------- details

export async function details({ params, main, side }) {
  const video = await api(`/videos/${params[0]}`);
  side.innerHTML = videoSide(video, "details");
  bindSide(side, video);
  main.innerHTML = `<div class="page-head"><input class="title-edit" id="title" value="${esc(video.title)}" aria-label="Título do vídeo"><span class="sp"></span><span id="vt"></span><button class="btn primary" id="embed">${icon("code", 16)}Embed</button></div>
    <div class="stage" id="stage"><div class="preview"><div class="preview-host" id="host"></div></div></div>
    <div class="grid2">
      <div class="card card-pad"><h2>Informações</h2><dl class="info-grid" style="margin-top:12px">
        <dt>ID</dt><dd class="mono">${esc(video.id)} <button class="icon-btn" id="copy-id" title="Copiar ID">${icon("copy", 15)}</button></dd>
        <dt>Fonte</dt><dd class="mono small">${esc(video.src || "—")}</dd>
        <dt>Duração</dt><dd>${video.duration ? fmt.time(video.duration) : "detectada pelas métricas"}</dd>
        <dt>Tempo do pitch</dt><dd>${video.pitch_time ? fmt.time(video.pitch_time) : "não definido"}</dd>
        <dt>Criado em</dt><dd>${fmt.datetime(video.created_at)}</dd>
        <dt>Atualizado</dt><dd>${fmt.datetime(video.updated_at)}</dd></dl>
        <div class="row" style="margin-top:14px"><button class="btn sm" id="change-src">${icon("link", 15)}Trocar fonte do vídeo</button><a class="btn sm" href="#/video/${esc(video.id)}/edit">${icon("edit", 15)}Personalizar player</a></div></div>
      <div class="card card-pad" id="quick"><h2>Últimos 7 dias</h2><div class="muted small">Carregando…</div></div>
    </div>`;
  const stage = $("#stage");
  $("#vt").replaceWith(viewToggle(stage));
  let player = mountPreview($("#host"), video, video.config);
  $("#embed").onclick = () => embedDialog(video);
  $("#copy-id").onclick = () => copy(video.id, "ID copiado");
  $("#title").onchange = async (e) => {
    const title = e.target.value.trim();
    if (!title) return (e.target.value = video.title);
    await api(`/videos/${video.id}`, { method: "PATCH", body: { title } });
    video.title = title;
    toast("Título atualizado");
  };
  $("#change-src").onclick = () => modal({
    title: "Trocar fonte do vídeo",
    body: `<label class="field"><span>URL do vídeo (HLS ou MP4)</span><input class="input" name="src" value="${esc(video.src)}"></label>
      <label class="field"><span>Duração (mm:ss, opcional)</span><input class="input" name="d" value="${video.duration ? fmt.time(video.duration) : ""}" placeholder="detectar automaticamente"></label>
      <p class="small muted" style="margin:0">As métricas continuam no mesmo vídeo. Se a duração mudar, a curva de retenção passa a usar a nova duração.</p>`,
    actions: [{ label: "Cancelar" }, { label: "Salvar", kind: "primary", onClick: async (m) => {
      const src = m.querySelector("[name=src]").value.trim();
      const d = m.querySelector("[name=d]").value.trim();
      const body = { src };
      if (d) body.duration = parseTime(d);
      await api(`/videos/${video.id}`, { method: "PATCH", body });
      toast("Fonte atualizada");
      location.reload();
    } }],
  });
  const quick = await api(`/analytics/${video.id}?${rangeQuery({ from: PRESETS["7d"].make()[0], to: PRESETS["7d"].make()[1] })}`);
  const t = quick.totals;
  $("#quick").innerHTML = `<div class="page-head"><h2 style="margin:0">Últimos 7 dias</h2><span class="sp"></span><a class="btn sm" href="#/video/${esc(video.id)}/analytics">${icon("chart", 15)}Ver analytics</a></div>
    <div class="kpis" style="margin-top:12px">${[["Visualizações", fmt.n(t.views)], ["Plays", fmt.n(t.plays)], ["Play rate", fmt.pct(t.play_rate)], ["Engajamento", fmt.pct(t.engagement)], ["Cliques no botão", fmt.n(t.clicks)], ["Conversões", fmt.n(t.conversions)]]
      .map(([l, v]) => `<div class="kpi"><b>${v}</b><small>${l}</small></div>`).join("")}</div>`;
  return () => player?.then((p) => p?.destroy()).catch(() => {});
}

// ------------------------------------------------------------------ embed

export function embedDialog(video) {
  const loader = `${origin}/loader.js`;
  const js = `<div data-openturb-video="${video.id}"></div>\n<script src="${loader}" defer></script>`;
  const head = `<link rel="preconnect" href="${location.origin}">\n<link rel="preload" href="${origin}/openturb.min.js" as="script">\n<link rel="preload" href="${origin}/p/${video.id}.json" as="fetch" crossorigin="anonymous">`;
  const ratio = (video.config?.aspectRatio || "16/9").replace("/", " / ");
  const iframe = `<iframe src="${origin}/embed/${video.id}" style="width:100%;aspect-ratio:${ratio};border:0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="eager" title="${esc(video.title)}"></iframe>`;
  const block = (code, id) => `<div class="code"><pre id="${id}">${esc(code)}</pre><button class="btn sm" data-copy="${id}">${icon("copy", 14)}Copiar</button></div>`;
  const { el } = modal({
    title: "Embed",
    wide: true,
    body: `<p class="muted" style="margin:0">Incorpore o vídeo em qualquer página. As alterações feitas no editor chegam ao site em até 30 segundos, sem trocar o código.</p>
      <div class="seg" id="emb-tabs"><button class="on" data-t="js">JavaScript (recomendado)</button><button data-t="iframe">iframe</button></div>
      <div data-pane="js" style="display:grid;gap:12px">
        <div class="field"><span>Cole onde o vídeo deve aparecer</span>${block(js, "code-js")}</div>
        <label class="toggle-row check"><span class="switch"><input type="checkbox" id="opt-speed" checked><i></i></span> Otimizar velocidade de carregamento</label>
        <div class="field" id="speed-box"><span>Cole dentro do <code>&lt;head&gt;</code> da página</span>${block(head, "code-head")}</div>
        <div class="banner info"><b>Conversões:</b> adicione <code>data-openturb-checkout</code> aos links de compra da página (ou <code>data-openturb-cta</code> para contar como clique no botão). O loader acrescenta o parâmetro <code>${esc(state.me?.settings?.param || "sck")}</code> com a sessão do visitante para atribuir a venda.</div>
      </div>
      <div data-pane="iframe" hidden style="display:grid;gap:12px"><div class="field"><span>Código do iframe</span>${block(iframe, "code-iframe")}</div>
        <div class="banner">No iframe, as UTMs da página não chegam ao player e o domínio registrado é o do collector. Prefira o JavaScript.</div></div>`,
  });
  el.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copy(el.querySelector("#" + b.dataset.copy).textContent, "Código copiado")));
  el.querySelectorAll("#emb-tabs button").forEach((b) => (b.onclick = () => {
    el.querySelectorAll("#emb-tabs button").forEach((x) => x.classList.toggle("on", x === b));
    el.querySelectorAll("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== b.dataset.t));
  }));
  el.querySelector("#opt-speed").onchange = (e) => (el.querySelector("#speed-box").hidden = !e.target.checked);
}

// ----------------------------------------------------------------- editor

const surge = (c) => c.progressMode === "surge";
const SECTIONS = [
  { id: "estilo", label: "Estilo", icon: "edit", fields: [
    { h: "Cores" },
    { k: "colorMode", t: "seg", label: "Estilo de cor", options: [["solid", "Sólido"], ["gradient", "Gradiente"]] },
    { k: "color", t: "color", label: "Cor principal" },
    { k: "colorEnd", t: "color", label: "Cor final do gradiente", show: (c) => c.colorMode === "gradient" },
    { k: "textColor", t: "color", label: "Cor dos ícones e textos" },
    { k: "background", t: "color", label: "Fundo do player" },
    { k: "radius", t: "range", label: "Cantos arredondados", min: 0, max: 40, unit: "px" },
    { h: "Formato" },
    { k: "aspectRatio", t: "select", label: "Proporção do vídeo", options: [["16/9", "16:9 · horizontal"], ["9/16", "9:16 · vertical"], ["4/3", "4:3"], ["3/4", "3:4"], ["1/1", "1:1 · quadrado"]] },
    { k: "maxWidth", t: "number", label: "Largura máxima (px)", min: 0, max: 4000, help: "0 = ocupa toda a largura disponível." },
    { h: "Controles" },
    { k: "largePlay", t: "check", label: "Botão de play grande" },
    { k: "smallPlay", t: "check", label: "Botão de play pequeno" },
    { k: "pause", t: "check", label: "Permitir pausar" },
    { k: "timeline", t: "check", label: "Barra de tempo (permite avançar)", help: "Desligada, o visitante não consegue pular para o preço." },
    { k: "showTime", t: "check", label: "Tempo do vídeo" },
    { k: "backward", t: "check", label: "Voltar 10s" },
    { k: "forward", t: "check", label: "Avançar 10s" },
    { k: "volume", t: "check", label: "Volume" },
    { k: "fullscreen", t: "check", label: "Tela cheia" },
    { k: "quality", t: "check", label: "Menu de qualidade (HLS)" },
    { k: "speedControl", t: "check", label: "Controle de velocidade" },
    { k: "pip", t: "check", label: "Picture-in-Picture" },
  ] },
  { id: "progresso", label: "Progresso inteligente", icon: "summary", toggle: "progress", intro: "A barra anda rápido no começo, quando a maioria decide se fica, e termina exatamente em 100%.", fields: [
    { k: "progressMode", t: "seg", label: "Comportamento", options: [["surge", "Inteligente"], ["linear", "Linear"]] },
    { k: "progressColor", t: "color", optional: "Usar a cor principal", label: "Cor da barra" },
    { k: "progressHeight", t: "range", label: "Altura da barra", min: 2, max: 30, unit: "px" },
    { k: "progressTrackOpacity", t: "range", label: "Opacidade do trilho", min: 0, max: 100, unit: "%" },
    { k: "progressSurgeSeconds", t: "range", label: "Duração da aceleração inicial", min: 1, max: 600, unit: "s", show: surge },
    { k: "progressSurgeTarget", t: "range", label: "Barra preenchida ao fim da aceleração", min: 1, max: 99, unit: "%", show: surge },
    { k: "progressAdaptive", t: "check", label: "Adaptar à retenção real do público", help: "Ajusta a curva com os dados do collector a partir de 100 visitantes.", show: surge },
  ] },
  { id: "autoplay", label: "Smart Autoplay", icon: "play", toggle: "autoplay", intro: "O vídeo começa sem som com um aviso chamativo. Um clique reinicia do zero, com som.", fields: [
    { k: "autoplayTitle", t: "text", label: "Mensagem superior", msg: "autoplayTitle", max: 100 },
    { k: "autoplaySubtitle", t: "text", label: "Mensagem inferior", msg: "autoplaySubtitle", max: 100 },
    { k: "autoplayColor", t: "color", label: "Cor do texto" },
    { k: "autoplayBackground", t: "color", label: "Cor de fundo" },
    { k: "autoplayFontSize", t: "range", label: "Tamanho da fonte", min: 12, max: 64, unit: "px" },
    { k: "autoplayBorderWidth", t: "range", label: "Borda", min: 0, max: 12, unit: "px" },
    { k: "autoplayPulse", t: "check", label: "Animação de pulso" },
    { k: "autoplayPulseSeconds", t: "range", label: "Intervalo do pulso", min: 0.5, max: 10, step: 0.5, unit: "s", show: (c) => c.autoplayPulse },
    { k: "autoplayImage", t: "image", label: "Imagem no lugar do aviso (opcional)" },
    { k: "autoplayInteraction", t: "check", label: "Ativar o som em qualquer interação com a página" },
    { h: "Prévia em loop" },
    { k: "autoplayStart", t: "time", label: "Início do trecho" },
    { k: "autoplayEnd", t: "time", label: "Fim do trecho", help: "00:00 = repete o vídeo inteiro sem som." },
  ] },
  { id: "headlines", label: "Headlines", icon: "edit", list: ["headline", "hook", "image"], intro: "Textos, contagens regressivas e imagens em segundos exatos, acima, sobre ou abaixo do vídeo." },
  { id: "botoes", label: "Botões de ação", icon: "cart", list: ["cta"], intro: "Botões de compra que aparecem no momento da oferta. Cada clique conta como “Clique no botão” no analytics." },
  { id: "revelar", label: "Revelar elementos", icon: "eye", list: ["reveal"], intro: "Mostra seções da sua página (ex.: o checkout) quando o pitch começa. Deixe-as com display:none no seu HTML." },
  { id: "continuar", label: "Continuar assistindo", icon: "restore", toggle: "resume", intro: "Quem volta à página escolhe continuar de onde parou ou recomeçar.", fields: [
    { k: "resumeMessage", t: "text", label: "Mensagem", msg: "resumeMessage", max: 100 },
    { k: "resumeContinue", t: "text", label: "Botão continuar", msg: "resumeContinue", max: 40 },
    { k: "resumeRestart", t: "text", label: "Botão reiniciar", msg: "resumeRestart", max: 40 },
    { k: "resumeFinished", t: "text", label: "Mensagem para quem já assistiu", msg: "resumeFinished", max: 100 },
    { k: "resumeReplay", t: "text", label: "Botão assistir novamente", msg: "resumeReplay", max: 40 },
    { h: "Cores" },
    { k: "resumeColor", t: "color", label: "Cor do texto" },
    { k: "resumeBackground", t: "color", label: "Fundo" },
  ] },
  { id: "capitulos", label: "Capítulos", icon: "book", toggle: "chaptersEnabled", custom: "chapters", intro: "Marcadores de capítulo para ajudar o espectador a navegar." },
  { id: "legendas", label: "Legendas", icon: "summary", toggle: "captionsEnabled", fields: [
    { k: "captionsDefault", t: "check", label: "Legendas ligadas por padrão" },
    { k: "captionsLanguage", t: "text", label: "Idioma (código)", placeholder: "pt-BR", max: 35 },
    { k: "captionsLabel", t: "text", label: "Nome da faixa", msg: "captionsLabel", max: 60 },
    { k: "captionsSrc", t: "text", label: "URL do arquivo .vtt", placeholder: "https://…/legendas.vtt", max: 500 },
    { k: "captionsVtt", t: "vtt", label: "Ou cole / envie o conteúdo WebVTT" },
  ] },
  { id: "imagens", label: "Capa e imagens", icon: "eye", fields: [
    { k: "poster", t: "image", label: "Capa (antes do play)", fallback: (v) => v.poster },
    { k: "pauseImage", t: "image", label: "Imagem ao pausar" },
    { k: "endImage", t: "image", label: "Imagem ao terminar" },
  ] },
  { id: "textos", label: "Textos do player", icon: "edit", custom: "messages", intro: "Textos dos botões e avisos do player. Todos os visitantes veem os mesmos textos." },
  { id: "pixels", label: "Pixels", icon: "chart", custom: "pixels", intro: "Dispara eventos no Meta Pixel, GA4 ou Google Tag Manager já instalados na sua página." },
  { id: "marcos", label: "Marcos (eventos)", icon: "live", custom: "markers", intro: "Eventos openturb:milestone em segundos exatos, para integrações próprias." },
  { id: "reproducao", label: "Opções de reprodução", icon: "gear", fields: [
    { k: "smartPause", t: "check", label: "Smart Pause", help: "Pausa quando a aba fica oculta e retoma ao voltar." },
    { k: "loop", t: "check", label: "Recomeçar o vídeo após o fim" },
    { k: "initialQuality", t: "seg", label: "Qualidade inicial do vídeo", options: [["auto", "Automático"], ["low", "Baixa"], ["medium", "Média"], ["high", "Alta"]] },
    { k: "playbackRate", t: "select", label: "Velocidade inicial", options: [[0.75, "0,75×"], [1, "1×"], [1.25, "1,25×"], [1.5, "1,5×"], [2, "2×"]], number: true },
    { h: "Experiência na página" },
    { k: "expandOnPlay", t: "check", label: "Expandir ao reproduzir" },
    { k: "minimizeOnPause", t: "check", label: "Minimizar ao pausar" },
    { k: "scrollOnPlay", t: "check", label: "Ir para seu elemento ao dar play" },
    { k: "scrollTarget", t: "text", label: "Seletor do elemento", placeholder: "#video", max: 300, show: (c) => c.scrollOnPlay },
  ] },
];

const PT_MESSAGES = {
  watch: "Assistir ao vídeo", continueVideo: "Continuar o vídeo", play: "Reproduzir", pause: "Pausar", playing: "Reproduzindo", replay: "Assistir novamente",
  clickToPlay: "Clique para assistir", unmute: "Ativar som", mute: "Silenciar", volume: "Volume", position: "Posição", fullscreen: "Tela cheia",
  fullscreenUnavailable: "Tela cheia indisponível", quality: "Qualidade", automatic: "Automática", speed: "Velocidade", chapters: "Capítulos", goToChapter: "Ir para o capítulo",
  pip: "Picture-in-Picture", captions: "Legendas", backward: "Voltar 10 segundos", forward: "Avançar 10 segundos", progress: "Progresso do vídeo", paused: "Pausado",
  ended: "Vídeo encerrado", playbackFailed: "Não foi possível reproduzir o vídeo", unsupported: "Seu navegador não reproduz este vídeo",
  autoplayTitle: "Seu vídeo já começou", autoplaySubtitle: "Clique para ouvir", resumeMessage: "Você já começou a assistir a este vídeo",
  resumeContinue: "Continuar assistindo?", resumeRestart: "Assistir do início?", resumeFinished: "Você já assistiu a este vídeo", resumeReplay: "Assistir novamente", captionsLabel: "Português",
};
const MESSAGE_FIELDS = [
  ["watch", "Botão de play inicial"], ["clickToPlay", "Aviso para tocar"], ["play", "Reproduzir"], ["pause", "Pausar"], ["replay", "Assistir novamente"],
  ["unmute", "Ativar som"], ["paused", "Pausado"], ["ended", "Vídeo encerrado"], ["continueVideo", "Continuar o vídeo"], ["playbackFailed", "Erro de reprodução"],
  ["quality", "Qualidade"], ["automatic", "Automática"], ["speed", "Velocidade"], ["chapters", "Capítulos"], ["captions", "Legendas"], ["fullscreen", "Tela cheia"],
];

const KIND_LABEL = { headline: "Texto", hook: "Contagem regressiva", image: "Imagem", cta: "Botão", reveal: "Revelar elementos" };
const PLACEMENT = [["above", "Acima do vídeo"], ["inside", "Sobre o vídeo"], ["below", "Abaixo do vídeo"]];

export async function editor({ params, main, side, state: appState }) {
  const video = await api(`/videos/${params[0]}`);
  const draft = structuredClone(video.config || {});
  const pixels = structuredClone(video.pixels || {});
  let pitch = video.pitch_time || 0;
  const snapshot = () => JSON.stringify([draft, pixels, pitch]);
  let baseline = snapshot();
  let section = params[1] || "";
  let editing = null; // index of the overlay being edited, or "new"
  let player = null;
  let previewTimer = 0;

  const val = (k) => (k in draft ? draft[k] : defaults()[k]);
  const merged = () => ({ ...defaults(), ...draft });
  const dirty = () => snapshot() !== baseline;
  const msgDefault = (k) => window.OpenTurb?.defaultMessages?.[k] || "";

  main.innerHTML = `<div class="page-head"><h1>${esc(video.title)}</h1><span class="sp"></span><span class="dirty" id="dirty" hidden>Alterações não salvas</span>
      <button class="btn" id="discard" hidden>Descartar</button><button class="btn primary" id="save" disabled>Salvar alterações</button><span id="vt"></span><button class="btn" id="embed">${icon("code", 16)}Embed</button></div>
    <div class="stage" id="stage"><div class="preview"><div class="preview-host" id="host"></div></div></div>
    <p class="small muted" style="text-align:center;margin:0">Pré-visualização real do player. Métricas e armazenamento ficam desligados aqui.</p>`;
  const stage = $("#stage");
  $("#vt").replaceWith(viewToggle(stage));
  $("#embed").onclick = () => embedDialog(video);

  const refresh = (remount = true) => {
    const isDirty = dirty();
    $("#dirty").hidden = !isDirty;
    $("#discard").hidden = !isDirty;
    $("#save").disabled = !isDirty;
    appState.guard = isDirty ? true : null;
    if (remount) {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => (player = mountPreview($("#host"), video, draft, player)), 350);
    }
  };
  const save = async () => {
    if (!dirty()) return;
    $("#save").disabled = true;
    try {
      const saved = await api(`/videos/${video.id}`, { method: "PATCH", body: { config: draft, pixels, pitch_time: pitch } });
      video.config = saved.config;
      video.pixels = saved.pixels;
      video.pitch_time = saved.pitch_time;
      baseline = snapshot();
      refresh(false);
      toast("Alterações salvas · o site recebe em até 30 s");
    } catch (error) {
      toast(error.message, "err");
      $("#save").disabled = false;
    }
  };
  $("#save").onclick = save;
  $("#discard").onclick = async () => {
    if (!(await confirmDialog("Descartar alterações", "Todas as mudanças desde o último salvamento serão perdidas.", { danger: true, confirm: "Descartar" }))) return;
    appState.guard = null;
    location.reload();
  };
  const onKey = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "s") {
      e.preventDefault();
      save();
    }
  };
  document.addEventListener("keydown", onKey);

  // ---- sidebar rendering
  const badge = (s) => {
    if (s.toggle) return val(s.toggle) ? '<span class="badge on">On</span>' : '<span class="badge off">Off</span>';
    if (s.list) {
      const n = (draft.overlays || []).filter((o) => s.list.includes(o.kind)).length;
      return n ? `<span class="badge on">${n}</span>` : '<span class="badge off">Off</span>';
    }
    if (s.custom === "pixels") return pixels.meta || pixels.ga4 || pixels.gtm ? '<span class="badge on">On</span>' : '<span class="badge off">Off</span>';
    if (s.custom === "markers") return (draft.markers || []).length ? `<span class="badge on">${draft.markers.length}</span>` : "";
    return "";
  };

  function renderSide() {
    side.classList.add("editor-side");
    if (!section) {
      side.innerHTML = `<a class="back" href="#/video/${esc(video.id)}">${icon("back", 16)}Voltar ao vídeo</a><h4>Configurações do vídeo</h4>
        <button class="btn sm" id="load-cfg" style="margin:0 6px 8px">${icon("upload", 15)}Carregar configurações</button>
        ${SECTIONS.map((s) => `<button class="sec" data-sec="${s.id}">${icon(s.icon, 17)}${esc(s.label)}${badge(s)}</button>`).join("")}
        <div class="grow"></div><div class="foot">Atalho: ⌘/Ctrl + S salva</div>`;
      $$("[data-sec]", side).forEach((b) => (b.onclick = () => open(b.dataset.sec)));
      $("#load-cfg", side).onclick = loadFrom;
      return;
    }
    const s = SECTIONS.find((x) => x.id === section);
    if (!s) return open("");
    side.innerHTML = `<button class="back" id="sec-back">${icon("back", 16)}${editing != null ? "Voltar para " + esc(s.label) : "Voltar para customização"}</button>
      <div class="row" style="justify-content:space-between;padding:4px 8px"><h4 style="margin:0">${esc(s.label)}</h4>
      ${s.toggle && editing == null ? `<label class="switch" title="Ativar/desativar"><input type="checkbox" id="sec-toggle" ${val(s.toggle) ? "checked" : ""}><i></i></label>` : ""}</div>
      ${s.intro && editing == null ? `<p class="small muted" style="margin:2px 8px 8px">${esc(s.intro)}</p>` : ""}
      <div class="form" id="form"></div>`;
    $("#sec-back", side).onclick = () => (editing != null ? ((editing = null), renderSide()) : open(""));
    $("#sec-toggle", side)?.addEventListener("change", (e) => {
      draft[s.toggle] = e.target.checked;
      refresh();
      renderForm(s);
    });
    renderForm(s);
  }

  function open(id) {
    section = id;
    editing = null;
    history.replaceState(null, "", `#/video/${video.id}/edit${id ? "/" + id : ""}`);
    renderSide();
  }

  async function loadFrom() {
    const { videos } = await api("/videos");
    const others = videos.filter((v) => v.id !== video.id);
    if (!others.length) return toast("Não há outro vídeo para copiar", "err");
    modal({
      title: "Carregar configurações",
      body: `<p class="small muted" style="margin:0">Copia todas as personalizações (estilo, autoplay, botões, pixels…) de outro vídeo para este. Nada é salvo até você clicar em Salvar.</p>
        <label class="field"><span>Copiar de</span><select class="input" name="v">${others.map((v) => `<option value="${esc(v.id)}">${esc(v.title)}</option>`).join("")}</select></label>`,
      actions: [{ label: "Cancelar" }, { label: "Carregar", kind: "primary", onClick: async (m) => {
        const source = await api(`/videos/${m.querySelector("[name=v]").value}`);
        for (const k of Object.keys(draft)) delete draft[k];
        Object.assign(draft, structuredClone(source.config));
        for (const k of Object.keys(pixels)) delete pixels[k];
        Object.assign(pixels, structuredClone(source.pixels));
        refresh();
        renderSide();
        toast("Configurações carregadas. Revise e salve.");
      } }],
    });
  }

  // ---- generic field rendering
  const fieldHtml = (f, value) => {
    const id = "f-" + f.k;
    const help = f.help ? `<small>${esc(f.help)}</small>` : "";
    switch (f.t) {
      case "check":
        return `<label class="toggle-row"><span>${esc(f.label)}${f.help ? `<br><small class="subtle">${esc(f.help)}</small>` : ""}</span><span class="switch"><input type="checkbox" id="${id}" ${value ? "checked" : ""}><i></i></span></label>`;
      case "color":
        return `<div class="field"><span>${esc(f.label)}</span>${f.optional ? `<label class="check"><input type="checkbox" data-optional="${f.k}" ${value ? "" : "checked"}> ${esc(f.optional)}</label>` : ""}
          <div class="color" ${f.optional && !value ? "hidden" : ""}><input type="color" id="${id}" value="${esc((value || "#000000").slice(0, 7))}"><input class="input" data-hex="${f.k}" value="${esc(value || "")}" maxlength="9"></div>${help}</div>`;
      case "range":
        return `<div class="field"><span>${esc(f.label)}</span><div class="range-row"><input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${value}"><output>${value}${f.unit || ""}</output></div>${help}</div>`;
      case "number":
        return `<label class="field"><span>${esc(f.label)}</span><input class="input" type="number" id="${id}" min="${f.min}" max="${f.max}" value="${value}">${help}</label>`;
      case "seg":
        return `<div class="field"><span>${esc(f.label)}</span><div class="seg" id="${id}">${f.options.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(value) === String(v) ? "on" : ""}">${esc(l)}</button>`).join("")}</div>${help}</div>`;
      case "select":
        return `<label class="field"><span>${esc(f.label)}</span><select class="input" id="${id}">${f.options.map(([v, l]) => `<option value="${v}" ${String(value) === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>${help}</label>`;
      case "time":
        return `<label class="field"><span>${esc(f.label)}</span><input class="input" id="${id}" value="${fmt.time(value)}" placeholder="mm:ss">${help}</label>`;
      case "image":
        return `<div class="field"><span>${esc(f.label)}</span><div class="row"><input class="input" id="${id}" value="${esc(value || "")}" placeholder="https://… ou envie" style="flex:1"><button type="button" class="btn sm" data-upload="${f.k}">${icon("upload", 14)}Enviar</button></div>
          ${value ? `<img src="${esc(mediaUrl(value))}" alt="" style="max-width:100%;max-height:90px;border-radius:8px;border:1px solid var(--line)">` : ""}${help}</div>`;
      case "vtt":
        return `<div class="field"><span>${esc(f.label)}</span><textarea class="input" id="${id}" placeholder="WEBVTT&#10;&#10;00:00.000 --> 00:04.000&#10;Olá!">${esc(value || "")}</textarea><button type="button" class="btn sm" data-vtt>${icon("upload", 14)}Abrir arquivo .vtt</button></div>`;
      default:
        return `<label class="field"><span>${esc(f.label)}</span><input class="input" id="${id}" value="${esc(value ?? "")}" maxlength="${f.max || 300}" placeholder="${esc(f.placeholder || (f.msg ? msgDefault(f.msg) : ""))}">${help}</label>`;
    }
  };

  function renderFields(container, fields, get, set, rerender) {
    container.innerHTML = fields.filter((f) => !f.show || f.show(merged())).map((f) => (f.h ? `<h5>${esc(f.h)}</h5>` : fieldHtml(f, get(f)))).join("");
    for (const f of fields) {
      if (f.h) continue;
      const el = container.querySelector("#f-" + f.k);
      if (!el) continue;
      const commit = (v, again = false) => {
        set(f, v);
        refresh();
        if (again || fields.some((o) => o.show)) rerender();
      };
      if (f.t === "check") el.onchange = () => commit(el.checked, true);
      else if (f.t === "range") el.oninput = () => {
        el.nextElementSibling.textContent = el.value + (f.unit || "");
        set(f, Number(el.value));
        refresh();
      };
      else if (f.t === "number") el.onchange = () => commit(Math.max(f.min, Math.min(f.max, Number(el.value) || 0)));
      else if (f.t === "seg") el.querySelectorAll("button").forEach((b) => (b.onclick = () => commit(b.dataset.v, true)));
      else if (f.t === "select") el.onchange = () => commit(f.number ? Number(el.value) : el.value);
      else if (f.t === "time") el.onchange = () => {
        const s = parseTime(el.value);
        if (!Number.isFinite(s)) return toast("Use o formato mm:ss", "err");
        commit(s);
      };
      else if (f.t === "color") {
        const hex = container.querySelector(`[data-hex="${f.k}"]`);
        el.oninput = () => {
          hex.value = el.value.toUpperCase();
          set(f, hex.value);
          refresh();
        };
        hex.onchange = () => {
          if (!/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex.value)) return toast("Cor inválida, use #RRGGBB", "err");
          set(f, hex.value);
          refresh();
          rerender();
        };
        container.querySelector(`[data-optional="${f.k}"]`)?.addEventListener("change", (e) => commit(e.target.checked ? "" : get(f) || val("color"), true));
      } else if (f.t === "vtt") {
        el.onchange = () => commit(el.value);
        container.querySelector("[data-vtt]").onclick = () => {
          const input = Object.assign(document.createElement("input"), { type: "file", accept: ".vtt,text/vtt" });
          input.onchange = async () => input.files[0] && commit(await input.files[0].text(), true);
          input.click();
        };
      } else el.onchange = () => commit(el.value.trim());
      if (f.t === "image") container.querySelector(`[data-upload="${f.k}"]`).onclick = () => pickImage((url) => commit(url, true));
    }
  }

  function pickImage(done) {
    if (!state.me?.uploads) return toast("Uploads desativados neste collector; cole uma URL", "err");
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/jpeg,image/png,image/webp" });
    input.onchange = async () => {
      if (!input.files[0]) return;
      toast("Enviando imagem…");
      try {
        done((await uploadFile(input.files[0])).url);
      } catch (error) {
        toast(error.message, "err");
      }
    };
    input.click();
  }

  function renderForm(s) {
    const form = $("#form", side);
    if (s.fields) {
      const fieldsGet = (f) => (f.fallback && !val(f.k) ? f.fallback(video) : val(f.k));
      renderFields(form, s.fields, fieldsGet, (f, v) => (draft[f.k] = v), () => renderForm(s));
      return;
    }
    if (s.list) return editing != null ? renderOverlay(s) : renderList(s);
    if (s.custom === "chapters") return renderPairs(form, "chapters", "title", "Título do capítulo");
    if (s.custom === "markers") return renderPairs(form, "markers", "name", "Nome do evento");
    if (s.custom === "messages") return renderMessages(form);
    if (s.custom === "pixels") return renderPixels(form);
  }

  // ---- overlays (headlines, buttons, reveals)
  function renderList(s) {
    const form = $("#form", side);
    const items = (draft.overlays || []).map((o, i) => [o, i]).filter(([o]) => s.list.includes(o.kind));
    form.innerHTML = `${items.map(([o, i]) => `<div class="list-item"><div class="grow"><div><b>${esc(o.text || o.selector || KIND_LABEL[o.kind])}</b></div>
        <div class="small muted">${KIND_LABEL[o.kind]} · ${fmt.time(o.start)} → ${o.end ? fmt.time(o.end) : "fim"}${o.placement && o.kind !== "reveal" ? " · " + PLACEMENT.find((p) => p[0] === o.placement)?.[1] : ""}</div></div>
        <button class="icon-btn" data-edit="${i}" title="Editar">${icon("edit", 16)}</button><button class="icon-btn" data-del="${i}" title="Remover">${icon("trash", 16)}</button></div>`).join("")}
      <button class="btn primary" id="add">${icon("plus", 16)}${s.list[0] === "cta" ? "Adicionar botão" : s.list[0] === "reveal" ? "Adicionar elemento" : "Adicionar headline"}</button>`;
    form.querySelector("#add").onclick = () => {
      const kind = s.list[0];
      const item = { id: `${kind}-${Math.random().toString(36).slice(2, 8)}`, kind, placement: kind === "cta" ? "below" : kind === "reveal" ? "below" : "above",
        text: kind === "cta" ? "Comprar agora" : kind === "headline" ? "Assista até o final" : "", start: kind === "cta" ? pitch || 0 : 0, end: 0,
        url: "", image: "", selector: "", newTab: kind === "cta", persist: false, scroll: false, pulse: kind === "cta", shadow: false };
      if (kind === "cta") Object.assign(item, { color: "#0A0A0B", background: val("color") || "#C4F542", fontSize: 20, radius: 10, padding: 16 });
      if (kind !== "cta") Object.assign(item, { color: "#FFFFFF", background: "#00000000", fontSize: 24, radius: 8, padding: 8 });
      draft.overlays = [...(draft.overlays || []), item];
      editing = draft.overlays.length - 1;
      refresh();
      renderSide();
    };
    form.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => ((editing = Number(b.dataset.edit)), renderSide())));
    form.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      draft.overlays.splice(Number(b.dataset.del), 1);
      refresh();
      renderSide();
    }));
  }

  function renderOverlay(s) {
    const form = $("#form", side);
    const o = draft.overlays[editing];
    if (!o) return (editing = null), renderSide();
    const kindFields = s.list.length > 1 ? [{ k: "kind", t: "seg", label: "Tipo", options: s.list.map((k) => [k, KIND_LABEL[k]]) }] : [];
    const isCta = o.kind === "cta", isReveal = o.kind === "reveal";
    const fields = [
      ...kindFields,
      ...(!isReveal ? [{ k: "placement", t: "select", label: "Posição", options: PLACEMENT }] : []),
      { h: "Conteúdo" },
      ...(isReveal ? [{ k: "selector", t: "text", label: "Seletor CSS dos elementos", placeholder: "#oferta, .checkout", max: 300, help: "Elementos da sua página que ficam ocultos até este momento." }] : []),
      ...(!isReveal && o.kind !== "image" ? [{ k: "text", t: "text", label: isCta ? "Texto do botão" : o.kind === "hook" ? "Texto (use {5:00} para a contagem)" : "Texto", max: 2000 }] : []),
      ...(o.kind === "image" || isCta ? [{ k: "image", t: "image", label: isCta ? "Usar imagem como botão (opcional)" : "Imagem" }] : []),
      ...(isCta ? [{ k: "url", t: "text", label: "Link", placeholder: "https://checkout.exemplo.com/…", max: 2000 }, { k: "newTab", t: "check", label: "Abrir em uma nova aba" }] : []),
      { h: "Tempo" },
      { k: "start", t: "time", label: "Início" },
      { k: "end", t: "time", label: "Término", help: "00:00 = fica até o fim." },
      { h: "Exibição" },
      { k: "scroll", t: "check", label: "Auto-scroll até o elemento" },
      { k: "persist", t: "check", label: "Manter exibição em visitas futuras" },
      ...(!isReveal ? [
        { k: "pulse", t: "check", label: "Animação de destaque" },
        { k: "shadow", t: "check", label: "Sombra" },
        { k: "fontSize", t: "range", label: "Tamanho da fonte", min: 10, max: 72, unit: "px" },
        { k: "color", t: "color", label: "Cor do texto" },
        { k: "background", t: "color", label: "Cor de fundo" },
        { k: "radius", t: "range", label: "Borda arredondada", min: 0, max: 60, unit: "px" },
        { k: "padding", t: "range", label: "Espaçamento interno", min: 0, max: 80, unit: "px" },
      ] : []),
    ];
    renderFields(form, fields, (f) => o[f.k] ?? "", (f, v) => {
      // A button whose start is the pitch keeps the pitch in step when it moves.
      if (f.k === "start" && isCta && pitch && Math.abs(pitch - (o.start || 0)) < 0.5) pitch = v;
      o[f.k] = v;
    }, () => renderOverlay(s));
    if (isCta) {
      const start = form.querySelector("#f-start").closest(".field");
      start.insertAdjacentHTML("afterend", `<label class="check"><input type="checkbox" id="as-pitch" ${pitch && Math.abs(pitch - o.start) < 0.5 ? "checked" : ""}> Definir como tempo do pitch</label>`);
      form.querySelector("#as-pitch").onchange = (e) => {
        pitch = e.target.checked ? o.start || 0 : 0;
        refresh(false);
        toast(e.target.checked ? `Pitch definido em ${fmt.time(pitch)}` : "Tempo do pitch removido");
      };
    }
    form.insertAdjacentHTML("beforeend", `<div class="row"><button class="btn primary" id="done">Concluir</button><button class="btn ghost" id="remove" style="color:var(--danger)">${icon("trash", 15)}Remover</button></div>`);
    form.querySelector("#done").onclick = () => ((editing = null), renderSide());
    form.querySelector("#remove").onclick = () => {
      draft.overlays.splice(editing, 1);
      editing = null;
      refresh();
      renderSide();
    };
  }

  // ---- chapters & markers: [{ <label>, at }]
  function renderPairs(form, key, labelKey, placeholder) {
    const items = draft[key] || [];
    form.innerHTML = `${items.map((it, i) => `<div class="row" data-i="${i}"><input class="input" data-time value="${fmt.time(it.at)}" style="width:76px;flex:none" aria-label="Tempo"><input class="input" data-label value="${esc(it[labelKey])}" placeholder="${esc(placeholder)}" style="flex:1"><button class="icon-btn" data-del title="Remover">${icon("trash", 15)}</button></div>`).join("")}
      <button class="btn" id="add">${icon("plus", 15)}Adicionar</button>`;
    form.querySelectorAll("[data-i]").forEach((row) => {
      const i = Number(row.dataset.i);
      row.querySelector("[data-time]").onchange = (e) => {
        const s = parseTime(e.target.value);
        if (!Number.isFinite(s)) return toast("Use o formato mm:ss", "err");
        items[i].at = s;
        draft[key] = [...items].sort((a, b) => a.at - b.at);
        refresh();
        renderPairs(form, key, labelKey, placeholder);
      };
      row.querySelector("[data-label]").onchange = (e) => ((items[i][labelKey] = e.target.value.trim()), (draft[key] = items), refresh());
      row.querySelector("[data-del]").onclick = () => {
        items.splice(i, 1);
        draft[key] = items;
        refresh();
        renderPairs(form, key, labelKey, placeholder);
      };
    });
    form.querySelector("#add").onclick = () => {
      const last = items.at(-1);
      draft[key] = [...items, { [labelKey]: key === "markers" ? `marco-${items.length + 1}` : `Capítulo ${items.length + 1}`, at: last ? last.at + 30 : 0 }];
      refresh();
      renderPairs(form, key, labelKey, placeholder);
    };
  }

  function renderMessages(form) {
    const messages = draft.messages || {};
    form.innerHTML = `<button class="btn sm" id="pt">Preencher em português</button>
      ${MESSAGE_FIELDS.map(([k, label]) => `<label class="field"><span>${esc(label)}</span><input class="input" data-k="${k}" value="${esc(messages[k] || "")}" placeholder="${esc(msgDefault(k))}" maxlength="120"></label>`).join("")}
      <p class="small muted" style="margin:0">Campos vazios usam o texto padrão do player (em inglês). Os textos do autoplay e do “continuar assistindo” ficam nas suas seções.</p>`;
    form.querySelectorAll("[data-k]").forEach((input) => (input.onchange = () => {
      const next = { ...(draft.messages || {}) };
      if (input.value.trim()) next[input.dataset.k] = input.value.trim();
      else delete next[input.dataset.k];
      draft.messages = next;
      refresh();
    }));
    form.querySelector("#pt").onclick = () => {
      draft.messages = { ...PT_MESSAGES, ...(draft.messages || {}) };
      for (const k of ["autoplayTitle", "autoplaySubtitle", "resumeMessage", "resumeContinue", "resumeRestart", "resumeFinished", "resumeReplay", "captionsLabel"]) if (!draft[k]) draft[k] = PT_MESSAGES[k];
      refresh();
      renderMessages(form);
      toast("Textos preenchidos em português");
    };
  }

  function renderPixels(form) {
    const milestones = pixels.milestones || [];
    form.innerHTML = `<h5>Destinos</h5>
      <label class="toggle-row"><span>Meta Pixel (fbq)</span><span class="switch"><input type="checkbox" data-p="meta" ${pixels.meta ? "checked" : ""}><i></i></span></label>
      <label class="toggle-row"><span>Google Analytics 4 (gtag)</span><span class="switch"><input type="checkbox" data-p="ga4" ${pixels.ga4 ? "checked" : ""}><i></i></span></label>
      <label class="toggle-row"><span>Google Tag Manager (dataLayer)</span><span class="switch"><input type="checkbox" data-p="gtm" ${pixels.gtm ? "checked" : ""}><i></i></span></label>
      <h5>Eventos</h5>
      <label class="check"><input type="checkbox" data-e="play" ${pixels.play !== false ? "checked" : ""}> Play do vídeo · <code>VideoPlay</code></label>
      <label class="check"><input type="checkbox" data-e="cta" ${pixels.cta !== false ? "checked" : ""}> Clique no botão · <code>VideoCTA</code></label>
      <label class="check"><input type="checkbox" data-e="pitch" ${pixels.pitch ? "checked" : ""}> Chegou ao pitch · <code>VideoPitch</code></label>
      <div class="field"><span>Percentual assistido · <code>VideoWatched25</code>…</span><div class="chips">${[10, 25, 50, 75, 90, 100].map((p) => `<label class="chip"><input type="checkbox" data-m="${p}" ${milestones.includes(p) ? "checked" : ""}> ${p}%</label>`).join("")}</div></div>
      <p class="small muted" style="margin:0">Os eventos são disparados pelo <code>loader.js</code> uma vez por visita, usando o pixel que já está instalado na página. ${video.duration ? "" : "<b>Percentuais exigem a duração do vídeo</b> (defina em Detalhes)."}</p>`;
    form.querySelectorAll("[data-p]").forEach((i) => (i.onchange = () => ((pixels[i.dataset.p] = i.checked), refresh(false))));
    form.querySelectorAll("[data-e]").forEach((i) => (i.onchange = () => ((pixels[i.dataset.e] = i.checked), refresh(false))));
    form.querySelectorAll("[data-m]").forEach((i) => (i.onchange = () => {
      pixels.milestones = [...form.querySelectorAll("[data-m]:checked")].map((x) => Number(x.dataset.m));
      refresh(false);
    }));
  }

  renderSide();
  player = mountPreview($("#host"), video, draft, null);
  return () => {
    document.removeEventListener("keydown", onKey);
    side.classList.remove("editor-side");
    clearTimeout(previewTimer);
    appState.guard = null;
    player?.then((p) => p?.destroy()).catch(() => {});
  };
}
