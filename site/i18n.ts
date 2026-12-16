// Landing page translations. English lives in index.html; other languages
// replace [data-i18n] text and [data-i18n-html] markup (static, trusted strings).
export type SiteLang = "en" | "pt-BR";

const pt: Record<string, string> = {
  "k.features": "Recursos",
  "k.metrics": "Métricas",
  "k.progress": "Barra inteligente",
  "k.install": "Instalação",
  "metrics.title": "Veja o segundo exato em que eles saem.",
  "metrics.lead": "O coletor real, agregando visitas simuladas à VSL de 16 segundos acima. A retenção é dividida pelos capítulos do próprio vídeo, então toda queda tem uma causa.",
  "metrics.retention": "Retenção da audiência",
  "metrics.retentionHint": "Parcela das reproduções que ainda assistia em cada momento",
  "metrics.daily": "Sessões por dia",
  "metrics.dailyHint": "Sessões e reproduções, dias em UTC",
  "metrics.sources": "Origens",
  "metrics.sourcesHint": "Quem assiste, e quem clica",
  "metrics.full": "Abrir o painel completo →",
  "metrics.p7": "7 dias", "metrics.p30": "30 dias", "metrics.p90": "90 dias",
  "metrics.all": "Todas",
  "metrics.direct": "Direto",
  "metrics.watching": "ainda assistindo",
  "metrics.ch.intro": "Abertura", "metrics.ch.hook": "Gancho", "metrics.ch.problem": "Problema", "metrics.ch.solution": "Solução", "metrics.ch.offer": "Oferta",
  "metrics.k.sessions": "Sessões", "metrics.k.visitors": "visitantes", "metrics.k.playRate": "Taxa de play", "metrics.k.watch": "Tempo médio",
  "metrics.k.perPlay": "por reprodução", "metrics.k.watched": "Média assistida", "metrics.k.of": "de", "metrics.k.completion": "Conclusão",
  "metrics.k.reached": "chegaram a 95%", "metrics.k.clicks": "Cliques no CTA", "metrics.k.ofPlays": "das reproduções",
  "metrics.t.source": "Origem", "metrics.k.plays": "reproduções",
  "pg.title": "Do seu jeito.",
  "install.lead": "Escolha a que combina com o seu projeto. Todas são o mesmo player.",
  "nav.features": "Recursos",
  "nav.progress": "Barra inteligente",
  "nav.install": "Instalar",
  "nav.metrics": "Métricas",
  "nav.docs": "Docs",
  "hero.eyebrow": "Código aberto · MIT",
  "hero.title": "O player de vídeo feito para <em>cartas de vendas</em>.",
  "hero.lead": "Barra de progresso inteligente, gancho de autoplay sem som, retomada de onde parou, chamadas para ação no segundo certo e métricas de retenção honestas. Uma tag de script. Seus vídeos, seus dados, sem mensalidade.",
  "hero.start": "Começar",
  "hero.star": "Estrela no GitHub",
  "hero.cta": "Sim, eu quero →",
  "hero.revealed": "Este botão foi revelado pelo vídeo aos 0:12.",
  "features.title": "Tudo o que uma VSL precisa. Nada que ela não precisa.",
  "features.lead": "Nasceu de um player que roda funis de resposta direta de verdade, e depois foi extraído, limpo e aberto.",
  "f1.title": "Barra de progresso inteligente",
  "f1.text": "Anda rápido enquanto a pessoa decide se fica e depois desacelera. Matematicamente suave, sempre termina em 100% e pode aprender a curva com o seu público real.",
  "f2.title": "Gancho de autoplay sem som",
  "f2.text": "Começa em silêncio com um aviso pulsando “seu vídeo já começou, clique para ouvir” e, no primeiro clique, volta para 0:00 com som.",
  "f3.title": "Continue de onde parou",
  "f3.text": "Quem volta escolhe entre continuar e começar de novo. Quem já terminou recebe a opção de assistir outra vez.",
  "f4.title": "Conteúdo no tempo certo",
  "f4.text": "Títulos, contagens regressivas, imagens e botões que aparecem no segundo exato, ou revelam a seção de checkout da sua própria página.",
  "f5.title": "Linha do tempo travada",
  "f5.text": "Esconda a barra de busca, bloqueie avanços pelo teclado e pelas teclas de mídia do sistema e mantenha a narrativa em ordem. Todo controle é opcional.",
  "f6.title": "Métricas de retenção honestas",
  "f6.text": "Conta só o que foi realmente assistido. Pular não é visualização e replay não infla a retenção. Coletor auto-hospedado com painel incluso.",
  "f7.title": "HLS + MP4",
  "f7.text": "Streaming adaptativo com hls.js (qualidade inicial pela velocidade da conexão, menu de qualidade), HLS nativo no iOS ou um MP4 simples de qualquer CDN.",
  "f8.title": "Funciona em qualquer lugar",
  "f8.text": "Tag de script, web component <code>&lt;openturb-player&gt;</code> ou módulo ES. O Shadow DOM isola o CSS da sua página. Vários players por página, SPAs incluídas.",
  "f9.title": "Eventos de conversão",
  "f9.text": "Dispare o Pixel da Meta, o GA4 ou qualquer tag no play, nos marcos, nos cliques do CTA e na conclusão. Qualquer botão com <code>data-openturb-cta</code> conta como conversão.",
  "f10.title": "Acessível por padrão",
  "f10.text": "Funciona pelo teclado, controles com rótulo e respeito ao movimento reduzido. Legendas, menu de capítulos, picture-in-picture e velocidade, todos opcionais.",
  "f11.title": "Nenhuma visualização perdida",
  "f11.text": "Envia em lotes com a página aberta, por beacon quando ela fecha, e guarda localmente para reenviar na próxima visita se a rede falhar.",
  "f12.title": "Configuração segura",
  "f12.text": "Toda opção é validada e limitada, e URLs <code>javascript:</code> são descartadas. Carregue as opções de um JSON e use a prévia com segurança dentro de editores de página.",
  "d.title": "Também incluso",
  "d1.t": "Telas de pausa e de fim", "d1.d": "Sua própria imagem sobre o vídeo quando ele é pausado ou termina, como a oferta.",
  "d2.t": "Contagem regressiva", "d2.d": "<code>A oferta acaba em {5:00}</code> conta para trás enquanto o vídeo roda.",
  "d3.t": "Revelações que ficam", "d3.d": "Uma seção revelada pelo vídeo continua visível nas próximas visitas e pode rolar até aparecer.",
  "d4.t": "Trecho em loop", "d4.d": "Repita um trecho curto enquanto está sem som, ou use sua própria imagem no aviso de autoplay.",
  "d5.t": "Pausa inteligente", "d5.d": "Pausa quando a aba fica oculta e continua quando a pessoa volta.",
  "d6.t": "Expandir no play", "d6.d": "Ocupa a largura toda no play, volta ao tamanho na pausa, ou rola até ficar visível.",
  "d7.t": "Qualquer formato", "d7.d": "16:9, vertical 9:16, 4:3, 3:4 e 1:1, com cor de destaque sólida ou em degradê.",
  "d8.t": "Retomada segura", "d8.d": "Posições salvas são ignoradas quando você troca o vídeo por outro de duração diferente.",
  "d9.t": "Progresso estável", "d9.d": "A curva adaptativa é fixada no primeiro play, então a barra nunca pula.",
  "d10.t": "Coletor protegido", "d10.d": "Token de admin, lista de origens permitidas, sessões assinadas, limite de requisições e expiração automática dos dados.",
  "d11.t": "Todas as UTMs, sozinho", "d11.d": "Source, campaign, medium, content, term e id ficam guardados em cada sessão.",
  "d12.t": "Seus próprios textos", "d12.d": "Um único conjunto de textos da interface, que você reescreve em cada embed. Nunca muda por visitante.",
  "progress.title": "Por que a barra acelera no começo",
  "progress.lead": "A maioria das pessoas sai no primeiro minuto. Uma barra que se arrasta nesse trecho mostra quanto ainda falta. A curva do OpenTurb preenche <b id=\"pv-target\">60%</b> da barra nos primeiros <b id=\"pv-seconds\">30 s</b> e depois avança em ritmo constante até exatamente 100% no fim. A emenda é C²-contínua, então ninguém percebe a mudança de velocidade.",
  "progress.window": "Janela de aceleração",
  "progress.target": "Barra ao fim da aceleração",
  "progress.surge": "Curva OpenTurb",
  "progress.linear": "Linear (tempo do vídeo)",
  "progress.caption": "Progresso visual de um vídeo de 10 minutos. Passe o mouse para comparar.",
  "pg.lead": "Mude as opções e copie o código. A prévia nunca grava dados nem envia métricas.",
  "pg.look": "Visual",
  "pg.accent": "Cor de destaque",
  "pg.radius": "Arredondamento",
  "pg.ratio": "Proporção",
  "pg.pip": "Picture-in-picture",
  "pg.smartPause": "Pausar com a aba oculta",
  "pg.hooks": "Ganchos",
  "pg.autoplay": "Autoplay sem som",
  "pg.progress": "Barra de progresso",
  "pg.mode": "Modo da barra",
  "pg.resume": "Retomar de onde parou",
  "pg.cta": "Botão aos 0:12",
  "pg.controls": "Controles",
  "pg.pause": "Permitir pausa",
  "pg.play": "Botão de play",
  "pg.seek": "Barra de busca",
  "pg.time": "Tempo",
  "pg.volume": "Volume",
  "pg.fullscreen": "Tela cheia",
  "pg.speed": "Velocidade",
  "pg.code": "Código para incorporar",
  "pg.copy": "Copiar",
  "pg.copied": "Copiado",
  "install.title": "Três caminhos.",
  "install.script": "Cole em qualquer lugar. Todo <code>[data-openturb-player]</code> é montado, inclusive os adicionados depois.",
  "install.npm": "Módulo ES com tipos. O hls.js só é carregado para fontes HLS.",
  "install.analytics": "Métricas",
  "install.collector": "Hospede o coletor você mesmo: Node ≥ 22, sem dependências, SQLite. Painel incluso.",
  "install.demo": "Abrir a demo interativa de métricas →",
  "footer.text": "Licença MIT. Feito por <a href=\"https://marcosmidnight.com\">Marcos Midnight</a>. Sem vínculo com nenhuma plataforma comercial de VSL.",
  "meta.title": "OpenTurb · o player de VSL de código aberto",
  "chart.surge": "Curva",
  "chart.linear": "Linear",
  "cta.text": "Quero agora →",
};
const en: Record<string, string> = {
  "pg.copy": "Copy", "pg.copied": "Copied", "chart.surge": "Surge", "chart.linear": "Linear", "cta.text": "Get instant access →",
  "metrics.retention": "Audience retention", "metrics.daily": "Sessions per day",
  "metrics.p7": "7 days", "metrics.p30": "30 days", "metrics.p90": "90 days",
  "metrics.all": "All", "metrics.direct": "Direct", "metrics.watching": "still watching",
  "metrics.ch.intro": "Intro", "metrics.ch.hook": "Hook", "metrics.ch.problem": "Problem", "metrics.ch.solution": "Solution", "metrics.ch.offer": "Offer",
  "metrics.k.sessions": "Sessions", "metrics.k.visitors": "visitors", "metrics.k.playRate": "Play rate", "metrics.k.watch": "Avg. watch time",
  "metrics.k.perPlay": "per play", "metrics.k.watched": "Avg. watched", "metrics.k.of": "of", "metrics.k.completion": "Completion",
  "metrics.k.reached": "reached 95%", "metrics.k.clicks": "CTA clicks", "metrics.k.ofPlays": "of plays", "metrics.t.source": "Source", "metrics.k.plays": "plays",
};

const KEY = "openturb-site-lang";
const original = new Map<Element, string>();

/** Language picked on the toggle, otherwise the system language. */
export function currentLang(): SiteLang {
  const saved = localStorage.getItem(KEY);
  if (saved === "en" || saved === "pt-BR") return saved;
  return (navigator.languages?.[0] || navigator.language || "en").toLowerCase().startsWith("pt") ? "pt-BR" : "en";
}

export function setLang(lang: SiteLang | null) {
  if (lang) localStorage.setItem(KEY, lang);
  else localStorage.removeItem(KEY);
}

export const t = (key: string) => (currentLang() === "pt-BR" ? pt[key] : undefined) ?? en[key] ?? key;

export function applyLang() {
  const lang = currentLang();
  document.documentElement.lang = lang;
  if (!original.has(document.head)) original.set(document.head, document.title);
  document.title = lang === "pt-BR" ? pt["meta.title"] : original.get(document.head)!;
  for (const el of document.querySelectorAll("[data-i18n], [data-i18n-html]")) {
    const key = el.getAttribute("data-i18n") || el.getAttribute("data-i18n-html")!;
    if (!original.has(el)) original.set(el, el.innerHTML);
    const value = lang === "pt-BR" ? pt[key] : undefined;
    if (value === undefined) el.innerHTML = original.get(el)!;
    else if (el.hasAttribute("data-i18n-html")) el.innerHTML = value;
    else el.textContent = value;
  }
  document.querySelectorAll<HTMLElement>("#lang [data-l]").forEach((s) => s.classList.toggle("on", s.dataset.l === lang));
}
