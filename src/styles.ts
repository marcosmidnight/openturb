import type { PlayerConfig } from "./config";

/** Hex color with an alpha percentage applied (`#rrggbb` → `#rrggbbaa`). */
export function withAlpha(color: string, percent: number) {
  const hex = color.length === 4 ? "#" + [...color.slice(1)].map((c) => c + c).join("") : color.slice(0, 7);
  const alpha = Math.round((Math.min(100, Math.max(0, percent)) * 255) / 100);
  return hex + alpha.toString(16).padStart(2, "0");
}

/**
 * Shadow DOM styles. Every interpolated value was validated by
 * `normalizeConfig` (hex colors, clamped numbers, enumerated ratios).
 */
export function playerStyles(c: PlayerConfig) {
  const fill = c.colorMode === "gradient" ? `linear-gradient(135deg,${c.color},${c.colorEnd})` : c.color;
  const bar = c.progressColor || c.color;
  return `
:host{display:block;width:100%;min-width:0;contain:layout}
*{box-sizing:border-box}[hidden]{display:none!important}
.wrap{position:relative;container-type:inline-size;width:100%;margin-inline:auto;max-width:${c.maxWidth ? `${c.maxWidth}px` : "none"};background:${c.background};border-radius:${c.radius}px;overflow:hidden;color:${c.textColor};font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.stage{position:relative;min-width:0;overflow:hidden}
video{display:block;width:100%;aspect-ratio:${c.aspectRatio};object-fit:contain;background:transparent;cursor:pointer}
button,select,.content a{color:${c.textColor};background:${fill};min-height:40px;cursor:pointer}
button:focus-visible,input:focus-visible,select:focus-visible,video:focus-visible,a:focus-visible{outline:2px solid ${c.textColor};outline-offset:2px}
.controls{position:absolute;inset:auto 0 ${c.progress ? c.progressHeight : 0}px;z-index:3;display:flex;align-items:center;gap:6px;padding:20px 12px 8px;background:linear-gradient(transparent,#0009);flex-wrap:wrap;color:${c.textColor};transition:opacity .2s}
.controls:empty,.status:empty{display:none}
.stage.idle .controls{opacity:0}
.stage:has(> .overlay:not([hidden]) > .autoplay) .controls,.stage:has(> .overlay:not([hidden]) > .autoplay) .inside{opacity:0;pointer-events:none}
.controls button{display:grid;place-items:center;border:0;border-radius:6px;padding:8px;min-width:40px;flex-shrink:0}
.controls button:hover{filter:brightness(1.15)}.controls button:disabled{opacity:.5;cursor:default}
.controls svg{width:24px;height:24px}
.controls select{border:1px solid currentColor;border-radius:6px;font:inherit;padding:5px 8px;max-width:145px}
.controls select option{background:${c.color};color:${c.textColor}}
.controls input{accent-color:${c.color};height:24px;width:80px;min-width:40px;max-width:100%;cursor:pointer}
.controls input.timeline{flex:1;max-width:none}
.start{position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:clamp(64px,18cqw,104px);height:clamp(64px,18cqw,104px);min-height:0;padding:18px;border:0;border-radius:50%;z-index:4;box-shadow:0 2px 12px #0003;transition:transform .15s}
.start:hover{transform:translate(-50%,-50%) scale(1.06)}
.start svg{width:100%;height:100%;margin-left:6%}
.status{position:absolute;inset:12px 12px auto;z-index:5;background:#000b;color:#fff;border-radius:6px;padding:8px 12px}
.progress{height:${c.progressHeight}px;background:${withAlpha("#ffffff", c.progressTrackOpacity)};overflow:hidden;position:absolute;inset:auto 0 0;z-index:3;pointer-events:none}
.progress span{display:block;height:100%;background:${bar};width:0;transition:width .25s linear}
.overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0;z-index:4;text-align:center}
.resume{background:${c.resumeBackground};color:${c.resumeColor}}
.card{display:flex;flex-direction:column;align-items:center;gap:clamp(20px,5.5cqw,32px);width:100%;padding:5cqw;color:inherit}
.card p{margin:0;font-size:clamp(14px,5cqw,28px);font-weight:700;line-height:1.25;overflow-wrap:anywhere}
.resume-actions{display:grid;gap:clamp(12px,3cqw,18px);text-align:left}
.card button{display:flex;align-items:center;gap:clamp(12px,3.6cqw,22px);padding:0;border:0;border-radius:0;background:transparent;color:inherit;font-weight:700;font-size:clamp(13px,4cqw,23px);line-height:1.3;font-family:inherit;text-align:left;min-height:0}
.card button:hover{opacity:.8}
.resume-icon{display:grid;place-items:center;width:clamp(32px,8.2cqw,48px);height:clamp(32px,8.2cqw,48px);border:1.5px solid currentColor;border-radius:50%;flex-shrink:0}
.resume-icon svg{width:60%;height:60%}
.autoplay{border:${c.autoplayBorderWidth}px solid #ffffff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(8px,2.2cqw,13px);color:${c.autoplayColor};background:${c.autoplayBackground};font:700 clamp(12px,${(c.autoplayFontSize / 5.84).toFixed(2)}cqw,${c.autoplayFontSize}px)/1.2 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;padding:clamp(14px,3.4cqw,20px);border-radius:16px;width:70%;max-width:864px;aspect-ratio:864/488;backdrop-filter:blur(2px)}
.autoplay strong,.autoplay span{font:inherit;overflow-wrap:anywhere}
.autoplay .sound{width:30%;height:auto;flex-shrink:0}
.autoplay img{width:min(100%,400px);max-height:60cqh;object-fit:contain}
.autoplay:has(img){padding:0;width:auto;max-width:90%;aspect-ratio:auto;border:0;background:transparent}
.pulse{animation:ot-pulse ${c.autoplayPulseSeconds}s ease-in-out infinite}
@keyframes ot-pulse{50%{scale:1.035}}
.time{color:#fff;text-shadow:0 1px 2px #0008;font-variant-numeric:tabular-nums;white-space:nowrap;padding-inline:4px}
.above,.below{display:grid;gap:12px}
.above:empty,.below:empty{display:none}
.above:not(:empty){padding-bottom:12px}.below:not(:empty){padding-top:12px}
.inside{position:absolute;inset:auto 12px 16px;z-index:2;display:grid;gap:8px;pointer-events:none}
.content{text-align:center;overflow-wrap:anywhere;line-height:1.4;white-space:pre-line;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.content img{max-width:100%;max-height:240px;object-fit:contain;display:block;margin:auto}
.content a{display:block;text-decoration:none;pointer-events:auto;font-weight:700}
.cover{position:absolute;inset:0;object-fit:contain;width:100%;height:100%;pointer-events:none;z-index:2;background:#000}
.expanded{max-width:none!important}.expanded video{max-height:90vh}
@media(max-width:400px){.controls{gap:2px;padding-inline:6px}.controls input.volume{width:48px}.controls select{max-width:105px}}
@media(prefers-reduced-motion:reduce){.pulse{animation:none}.progress span{transition:none}.start{transition:none}}
`;
}
