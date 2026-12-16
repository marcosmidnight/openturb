// Video library: folders, upload, top videos and trash.
import { $, $$, api, confirmDialog, esc, fmt, icon, mediaUrl, menu, modal, promptDialog, toast, uploadFile } from "./lib.js";
import { embedDialog } from "./video.js";

const tabs = (active) => `<div class="tabs">
  <a href="#/videos" class="${active === "lib" ? "on" : ""}">Biblioteca</a>
  <a href="#/videos/top" class="${active === "top" ? "on" : ""}">Top vídeos</a>
  <a href="#/videos/trash" class="${active === "trash" ? "on" : ""}">Lixeira</a></div>`;

export const thumb = (v) => {
  const poster = v.poster || v.config?.poster;
  if (poster) return `<div class="thumb" style="background-image:url('${esc(mediaUrl(poster))}')"></div>`;
  if (v.src && !/\.m3u8/i.test(v.src)) return `<div class="thumb"><video src="${esc(mediaUrl(v.src))}#t=1" preload="metadata" muted playsinline></video></div>`;
  return `<div class="thumb">${icon("play", 16)}</div>`;
};

function header(title, active, extra = "") {
  return `<div class="page-head"><h1>${icon("video", 22)}${title}</h1><span class="sp"></span>${extra}</div>${tabs(active)}`;
}

export async function view({ params, main, side, mainNav }) {
  side.innerHTML = mainNav("videos");
  const folderId = params[0] || "";
  let query = "";
  const load = async () => {
    const data = await api(`/library?folder=${encodeURIComponent(folderId)}&q=${encodeURIComponent(query)}`);
    render(data);
  };
  const render = (data) => {
    const rows = [
      ...data.folders.map((f) => `<tr class="click" data-folder="${esc(f.id)}"><td><div class="name-cell"><div class="thumb folder">${icon("folder")}</div><div><b>${esc(f.name)}</b><div class="small muted">${f.videos} vídeo(s)</div></div></div></td>
        <td>${fmt.date(f.created_at)}</td><td class="num">—</td><td><div class="actions"><button class="icon-btn" data-folder-menu="${esc(f.id)}" aria-label="Opções da pasta">${icon("dots")}</button></div></td></tr>`),
      ...data.videos.map((v) => `<tr class="click" data-video="${esc(v.id)}"><td><div class="name-cell">${thumb(v)}<div><b>${esc(v.title)}</b><div class="small muted">${v.duration ? fmt.time(v.duration) : "duração desconhecida"} · <span class="mono">${esc(v.id)}</span></div></div></div></td>
        <td>${fmt.date(v.created_at)}</td><td class="num">${fmt.n(v.plays)}</td>
        <td><div class="actions">
          <a class="icon-btn" href="#/video/${esc(v.id)}/analytics" title="Analytics">${icon("chart")}</a>
          <button class="icon-btn" data-embed="${esc(v.id)}" title="Embed">${icon("code")}</button>
          <button class="icon-btn" data-video-menu="${esc(v.id)}" aria-label="Mais opções">${icon("dots")}</button></div></td></tr>`),
    ];
    $("#lib-body").innerHTML = rows.length
      ? `<div class="table-wrap"><table><thead><tr><th>Nome</th><th>Criado em</th><th class="num">Plays</th><th class="num">Ações</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`
      : `<div class="empty">${icon("video", 30)}${query ? "Nenhum vídeo encontrado." : "Nenhum vídeo por aqui. Que tal <a href='#' id='first-upload'>adicionar o primeiro vídeo</a>?"}</div>`;
    $("#first-upload")?.addEventListener("click", (e) => (e.preventDefault(), uploadDialog(folderId, load)));
    if (data.detected?.length)
      $("#lib-body").insertAdjacentHTML("beforeend", `<div class="card-head" style="border-top:1px solid var(--line-soft)"><b>Vídeos com métricas e sem cadastro</b><span class="small muted">Players que já reportam ao collector com <code>data-openturb-player</code>. Cadastre para editar e ver o analytics completo.</span></div>
        <div class="table-wrap"><table><tbody>${data.detected.map((d) => `<tr><td class="mono">${esc(d.vsl)}</td><td class="muted">${fmt.n(d.views)} visualizações · última ${fmt.ago(d.last_seen)}</td><td><div class="actions"><button class="btn sm" data-register="${esc(d.vsl)}">Cadastrar</button></div></td></tr>`).join("")}</tbody></table></div>`);
    bind(data);
  };
  const bind = (data) => {
    $$("[data-folder]", main).forEach((tr) => tr.addEventListener("click", (e) => !e.target.closest("button") && (location.hash = `#/videos/folder/${tr.dataset.folder}`)));
    $$("[data-video]", main).forEach((tr) => tr.addEventListener("click", (e) => !e.target.closest("button,a") && (location.hash = `#/video/${tr.dataset.video}`)));
    $$("[data-embed]", main).forEach((b) => (b.onclick = async () => embedDialog(await api(`/videos/${b.dataset.embed}`))));
    $$("[data-register]", main).forEach((b) => (b.onclick = () => uploadDialog(folderId, load, b.dataset.register)));
    $$("[data-folder-menu]", main).forEach((b) => (b.onclick = () => {
      const f = data.folders.find((x) => x.id === b.dataset.folderMenu);
      menu(b, [
        { label: "Renomear", icon: "edit", onClick: async () => {
          const name = await promptDialog("Renomear pasta", "Nome", f.name);
          if (name) await api(`/folders/${f.id}`, { method: "PATCH", body: { name } }), load();
        } },
        { label: "Excluir pasta", icon: "trash", danger: true, onClick: async () => {
          if (await confirmDialog("Excluir pasta", `Os vídeos de <b>${esc(f.name)}</b> voltam para a biblioteca. Nenhum vídeo é apagado.`, { danger: true, confirm: "Excluir pasta" }))
            await api(`/folders/${f.id}`, { method: "DELETE" }), load();
        } },
      ]);
    }));
    $$("[data-video-menu]", main).forEach((b) => (b.onclick = () => videoMenu(b, b.dataset.videoMenu, load)));
  };

  main.innerHTML = `${header("Meus vídeos", "lib", `
      <div class="search">${icon("search", 16)}<input class="input" id="q" placeholder="Pesquisar vídeos" aria-label="Pesquisar vídeos"></div>
      ${folderId ? "" : `<button class="btn" id="new-folder">${icon("folder", 16)}Nova pasta</button>`}
      <button class="btn primary" id="upload">${icon("upload", 16)}Adicionar vídeo</button>`)}
    <div id="crumbs"></div><div class="card" id="lib-body"><div class="empty">Carregando…</div></div>`;
  let timer;
  $("#q").oninput = (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => ((query = e.target.value.trim()), load()), 250);
  };
  $("#upload").onclick = () => uploadDialog(folderId, load);
  $("#new-folder")?.addEventListener("click", async () => {
    const name = await promptDialog("Nova pasta", "Nome da pasta", "", { confirm: "Criar" });
    if (name) await api("/folders", { method: "POST", body: { name } }), load();
  });
  const data = await api(`/library?folder=${encodeURIComponent(folderId)}`);
  if (folderId) $("#crumbs").innerHTML = `<div class="row small"><a href="#/videos">Biblioteca</a> › <b>${esc(data.folder?.name || "Pasta")}</b></div>`;
  render(data);
}

async function videoMenu(anchor, id, reload) {
  const go = (h) => (location.hash = h);
  menu(anchor, [
    { label: "Detalhes", icon: "info", onClick: () => go(`#/video/${id}`) },
    { label: "Editar player", icon: "edit", onClick: () => go(`#/video/${id}/edit`) },
    { label: "Renomear", icon: "edit", onClick: async () => {
      const v = await api(`/videos/${id}`);
      const title = await promptDialog("Renomear vídeo", "Título", v.title);
      if (title) await api(`/videos/${id}`, { method: "PATCH", body: { title } }), reload();
    } },
    { label: "Mover para pasta", icon: "folder", onClick: () => moveDialog(id, reload) },
    { label: "Duplicar", icon: "copy", onClick: async () => {
      await api(`/videos/${id}/duplicate`, { method: "POST", body: {} });
      toast("Vídeo duplicado");
      reload();
    } },
    "-",
    { label: "Mover para a lixeira", icon: "trash", danger: true, onClick: async () => {
      await api(`/videos/${id}`, { method: "DELETE" });
      toast("Vídeo movido para a lixeira");
      reload();
    } },
  ]);
}

async function moveDialog(id, reload) {
  const [{ folders }, video] = await Promise.all([api("/library"), api(`/videos/${id}`)]);
  modal({
    title: "Mover para pasta",
    body: `<label class="field"><span>Pasta</span><select class="input" name="f"><option value="">Biblioteca (sem pasta)</option>${folders.map((f) => `<option value="${esc(f.id)}" ${f.id === video.folder_id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}</select></label>`,
    actions: [{ label: "Cancelar" }, { label: "Mover", kind: "primary", onClick: async (m) => {
      await api(`/videos/${id}`, { method: "PATCH", body: { folder_id: m.querySelector("[name=f]").value || null } });
      toast("Vídeo movido");
      reload();
    } }],
  });
}

/** Read duration (and a poster frame for files) from a video URL in the browser. */
function probe(src, capture) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "metadata";
    v.crossOrigin = "anonymous";
    v.src = src;
    const done = (value) => {
      v.removeAttribute("src");
      v.load();
      resolve(value);
    };
    const timer = setTimeout(() => done({}), 15000);
    v.onerror = () => (clearTimeout(timer), done({}));
    v.onloadedmetadata = () => {
      const duration = Number.isFinite(v.duration) ? v.duration : 0;
      if (!capture) return clearTimeout(timer), done({ duration });
      v.currentTime = Math.min(1, duration / 3);
      v.onseeked = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, 960 / (v.videoWidth || 960));
          canvas.width = Math.round((v.videoWidth || 960) * scale);
          canvas.height = Math.round((v.videoHeight || 540) * scale);
          canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => done({ duration, poster: blob, ratio: v.videoWidth / v.videoHeight }), "image/jpeg", 0.82);
        } catch {
          done({ duration });
        }
      };
    };
  });
}

const aspectOf = (ratio) => {
  if (!ratio) return "";
  const options = { "16/9": 16 / 9, "9/16": 9 / 16, "4/3": 4 / 3, "3/4": 3 / 4, "1/1": 1 };
  return Object.entries(options).sort((a, b) => Math.abs(a[1] - ratio) - Math.abs(b[1] - ratio))[0][0];
};

export function uploadDialog(folderId, reload, presetId = "") {
  let file = null, tab = presetId ? "url" : "file";
  const { el, close } = modal({
    title: presetId ? "Cadastrar vídeo" : "Adicionar vídeo",
    wide: true,
    body: `<div class="seg" id="up-tabs"><button data-t="file">Enviar arquivo</button><button data-t="url">Usar link (HLS ou MP4)</button></div>
      <div data-pane="file"><div class="drop" id="drop">${icon("upload", 28)}<div><b>Arraste o vídeo aqui</b> ou clique para escolher</div><small>MP4, WebM ou MOV · o arquivo fica no seu servidor</small><input type="file" accept="video/mp4,video/webm,video/quicktime,.m4v" hidden></div>
        <div id="file-name" class="small muted"></div></div>
      <div data-pane="url"><label class="field"><span>URL do vídeo</span><input class="input" name="src" placeholder="https://cdn.exemplo.com/vsl/master.m3u8"><small>Playlist HLS (.m3u8) ou arquivo MP4/WebM no seu CDN.</small></label></div>
      <label class="field"><span>Título</span><input class="input" name="title" placeholder="Ex.: VSL Black Friday" value="${esc(presetId)}"></label>
      <details ${presetId ? "open" : ""}><summary class="small muted" style="cursor:pointer">Avançado</summary><div style="display:grid;gap:12px;margin-top:10px">
        <label class="field"><span>ID do vídeo</span><input class="input mono" name="id" value="${esc(presetId)}" placeholder="gerado automaticamente"><small>Usado no embed e nas métricas. Use o mesmo ID de um <code>data-openturb-player</code> existente para manter o histórico.</small></label>
        <label class="field"><span>Imagem de capa (opcional)</span><input class="input" name="poster" placeholder="https://…/capa.jpg"></label></div></details>
      <div class="progress" hidden><i></i></div><div class="small muted" id="up-status"></div>`,
    actions: [{ label: "Cancelar" }, { label: "Adicionar", kind: "primary", onClick: async (m) => {
      const title = m.querySelector("[name=title]").value.trim() || (file ? file.name.replace(/\.[^.]+$/, "") : "");
      const id = m.querySelector("[name=id]").value.trim();
      let src = m.querySelector("[name=src]").value.trim();
      let poster = m.querySelector("[name=poster]").value.trim();
      if (!title) throw Error("Informe um título");
      const status = m.querySelector("#up-status"), bar = m.querySelector(".progress");
      let probed = {};
      if (tab === "file") {
        if (!file) throw Error("Escolha um arquivo");
        bar.hidden = false;
        status.textContent = "Enviando…";
        const uploaded = await uploadFile(file, (p) => {
          bar.firstElementChild.style.width = `${p * 100}%`;
          status.textContent = `Enviando… ${Math.round(p * 100)}%`;
        });
        src = uploaded.url;
        status.textContent = "Gerando capa…";
        probed = await probe(URL.createObjectURL(file), !poster);
        if (probed.poster) {
          const img = new File([probed.poster], "capa.jpg", { type: "image/jpeg" });
          poster = (await uploadFile(img)).url;
        }
      } else {
        if (!/^https?:\/\/|^\//.test(src)) throw Error("Informe a URL do vídeo");
        status.textContent = "Lendo o vídeo…";
        probed = /\.m3u8/i.test(src) ? {} : await probe(src, false);
      }
      const config = probed.ratio ? { aspectRatio: aspectOf(probed.ratio) } : {};
      const video = await api("/videos", { method: "POST", body: { id: id || undefined, title, src, poster, folder_id: folderId || null, duration: probed.duration || 0, config } });
      toast("Vídeo adicionado");
      close();
      location.hash = `#/video/${video.id}`;
      reload?.();
      return true;
    } }],
  });
  const setTab = (t) => {
    tab = t;
    el.querySelectorAll("#up-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    el.querySelectorAll("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== t));
  };
  el.querySelectorAll("#up-tabs button").forEach((b) => (b.onclick = () => setTab(b.dataset.t)));
  setTab(tab);
  const drop = el.querySelector("#drop"), input = drop.querySelector("input");
  const pick = (f) => {
    if (!f) return;
    file = f;
    el.querySelector("#file-name").textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`;
    const t = el.querySelector("[name=title]");
    if (!t.value) t.value = f.name.replace(/\.[^.]+$/, "");
  };
  drop.onclick = () => input.click();
  input.onchange = () => pick(input.files[0]);
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add("over"));
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => (e.preventDefault(), drop.classList.remove("over"), pick(e.dataTransfer.files[0]));
}

export async function top({ main, side, mainNav }) {
  side.innerHTML = mainNav("videos");
  let days = 30;
  main.innerHTML = `${header("Meus vídeos", "top", `<div class="seg" id="days">${[7, 30, 90].map((d) => `<button data-d="${d}" class="${d === days ? "on" : ""}">${d} dias</button>`).join("")}</div>`)}<div class="card" id="top-body"></div>`;
  const load = async () => {
    const { videos } = await api(`/top?days=${days}`);
    const currency = (await api("/settings")).currency;
    $("#top-body").innerHTML = videos.length
      ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Vídeo</th><th class="num">Visualizações</th><th class="num">Plays</th><th class="num">Play rate</th><th class="num">Cliques</th><th class="num">Conversões</th><th class="num">Receita</th></tr></thead><tbody>
        ${videos.map((v, i) => `<tr class="click" data-video="${esc(v.id)}"><td><b>${i + 1}</b></td><td><div class="name-cell">${thumb(v)}<b>${esc(v.title)}</b></div></td><td class="num">${fmt.n(v.views)}</td><td class="num">${fmt.n(v.plays)}</td><td class="num">${fmt.pct(v.play_rate)}</td><td class="num">${fmt.n(v.clicks)}</td><td class="num">${fmt.n(v.n)}</td><td class="num">${fmt.money(v.revenue, currency)}</td></tr>`).join("")}
        </tbody></table></div>`
      : `<div class="empty">${icon("chart", 30)}Nenhum play nos últimos ${days} dias.</div>`;
    $$("[data-video]", main).forEach((tr) => (tr.onclick = () => (location.hash = `#/video/${tr.dataset.video}/analytics`)));
  };
  $$("#days button").forEach((b) => (b.onclick = () => {
    days = Number(b.dataset.d);
    $$("#days button").forEach((x) => x.classList.toggle("on", x === b));
    load();
  }));
  await load();
}

export async function trash({ main, side, mainNav }) {
  side.innerHTML = mainNav("videos");
  main.innerHTML = `${header("Meus vídeos", "trash")}<div class="banner info">Vídeos na lixeira não carregam nos sites. Restaure para voltar a exibi-los; excluir definitivamente apaga também as métricas e o arquivo enviado.</div><div class="card" id="trash-body"></div>`;
  const load = async () => {
    const { videos } = await api("/library?trash=1");
    $("#trash-body").innerHTML = videos.length
      ? `<div class="table-wrap"><table><thead><tr><th>Nome</th><th>Removido em</th><th class="num">Plays</th><th class="num">Ações</th></tr></thead><tbody>
        ${videos.map((v) => `<tr><td><div class="name-cell">${thumb(v)}<b>${esc(v.title)}</b></div></td><td>${fmt.datetime(v.deleted_at)}</td><td class="num">${fmt.n(v.plays)}</td>
          <td><div class="actions"><button class="btn sm" data-restore="${esc(v.id)}">${icon("restore", 15)}Restaurar</button><button class="btn sm ghost" style="color:var(--danger)" data-purge="${esc(v.id)}" data-title="${esc(v.title)}">${icon("trash", 15)}Excluir</button></div></td></tr>`).join("")}
        </tbody></table></div>`
      : `<div class="empty">${icon("trash", 30)}A lixeira está vazia.</div>`;
    $$("[data-restore]", main).forEach((b) => (b.onclick = async () => {
      await api(`/videos/${b.dataset.restore}/restore`, { method: "POST", body: {} });
      toast("Vídeo restaurado");
      load();
    }));
    $$("[data-purge]", main).forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog("Excluir definitivamente", `<b>${esc(b.dataset.title)}</b>, suas métricas, conversões e o arquivo enviado serão apagados. Isso não pode ser desfeito.`, { danger: true, confirm: "Excluir para sempre" }))) return;
      await api(`/videos/${b.dataset.purge}?purge=1`, { method: "DELETE" });
      toast("Vídeo excluído");
      load();
    }));
  };
  await load();
}
