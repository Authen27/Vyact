// The installed app's launch screen (vite.config.ts injects it into index.html): the mark draws itself, each stroke grows
// on from its own tip in colour, "Vyact" rises, and the app opens out of the dot. The Android app has the same motion in
// its index.html, where Android's own splash draws the mark first.
//
// It opens once the app has something to show and the colour has finished, and holds a ready app back HOLD_MS at most.
// React's first element can be an empty canvas (App.tsx's Suspense fallback), so "something to show" is more than 20
// elements in #root, or BLANK_MS after the first one. Everything before the opening moves by transform or opacity alone (to
// uncover a shape, a clipping box goes one way and its drawing the other), so it keeps running while the app's start-up
// keeps the page busy. A stroke-dashoffset or clip-path animation freezes there: the mark stood half drawn under its colour.
// The full motion plays once per launch: a reload, or coming back from Google sign-in, shows the mark and goes at once.
//
// Injected at build rather than written into index.html and main.tsx, because Vyact-Android merges those two files and
// carries its own #vyact-boot. Installed web app only (display-mode: standalone); a browser tab paints as before.
// landingHtml.mjs takes it out of the landing page, where the app waits for a tap.
import { FULL } from '../api/_mark.js';

const MARK = 144;
/** The longest a ready app waits for the colour to finish. */
export const HOLD_MS = 700;
const BLANK_MS = 1500;

const px = (v) => Number(v.toFixed(1));
const [DOT_X, DOT_Y, DOT_R] = [px((FULL.dot[0] - 50) * MARK / 100), px((FULL.dot[1] - 50) * MARK / 100), px(FULL.dot[2] * MARK / 100)];
const STROKES = FULL.strokes.map((s, i) => `<div class="vb-stroke" style="--i:${i}"><svg viewBox="0 0 100 100"><path d="${s.d}" fill="currentColor"/></svg></div>`).join('');

// One beam per stroke, in px from the dot with the mark at MARK px: the stroke's tip and half its width there, then
// where it leaves the top.
const TOP_Y = -620;
const BEAMS = [
  { x: 46.6, y: -38.8, half: 4.3, topX: -34, topHalf: 30, color: '#EC8474' },
  { x: 69.5, y: -61.2, half: 4.9, topX: 62, topHalf: 36, color: '#F2C978' },
  { x: 92.6, y: -83.5, half: 5.5, topX: 164, topHalf: 42, color: '#4FD9AE' },
  { x: 116.6, y: -107, half: 6, topX: 276, topHalf: 48, color: '#63D6EA' },
];

function beamSvg({ x, y, half, topX, topHalf, color }, i) {
  const mid = (y + TOP_Y) / 2;
  const [l, r, tl, tr, low, high] = [x - half, x + half, topX - topHalf, topX + topHalf, mid + 60, mid + 40].map(px);
  const d = `M${l} ${y}C${l} ${low} ${tl} ${high} ${tl} ${TOP_Y}L${tr} ${TOP_Y}C${tr} ${high} ${r} ${low} ${r} ${y}Z`;
  return `<div class="vb-beam" style="--i:${i}"><svg viewBox="-160 -620 520 640"><defs><linearGradient id="vb-g${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${y}" x2="0" y2="${TOP_Y}"><stop offset="0" stop-color="#F6F1E8"/><stop offset=".15" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d}" fill="url(#vb-g${i})"/></svg></div>`;
}

const NAME = `<div class="vb-name"><div class="vb-word">${[...'Vyact'].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</div><div class="vb-sub">Family budget app</div></div>`;

/** Here and not in index.css, because this paints before the stylesheet. Always dark, like the manifest's background_color
 *  that Android paints just before it, whatever the theme. */
export const BOOT_CSS = '#vyact-boot{display:none}'
  + `@media (display-mode:standalone){#vyact-boot{--dx:calc(50% + ${DOT_X}px);--dy:calc(50% + ${DOT_Y}px);display:block;position:fixed;inset:0;overflow:hidden;background:#0F181B;color:#F6F1E8;z-index:9999}}`
  + '@property --vb-hole{syntax:"<length>";inherits:false;initial-value:0px}'
  + `#vyact-boot .vb-stroke{position:absolute;left:calc(50% - ${MARK / 2}px);top:calc(50% - ${MARK / 2}px);width:${MARK}px;height:${MARK}px;overflow:hidden}#vyact-boot .vb-stroke svg{display:block;width:100%;height:100%}`
  + `#vyact-boot .vb-dot{position:absolute;left:var(--dx);top:var(--dy);width:${2 * DOT_R}px;height:${2 * DOT_R}px;margin:-${DOT_R}px;border-radius:50%;background:#EC8474}`
  + '#vyact-boot .vb-beam{position:absolute;width:520px;height:640px;left:calc(var(--dx) - 160px);top:calc(var(--dy) - 620px);overflow:hidden}#vyact-boot .vb-beam svg{display:block;width:520px;height:640px}'
  + '#vyact-boot .vb-ring{position:absolute;left:var(--dx);top:var(--dy);width:220px;height:220px;margin:-110px;border-radius:50%;border:1.5px solid #EC8474;opacity:0}'
  + '#vyact-boot .vb-name{position:absolute;top:calc(50% + 96px);left:0;right:0;text-align:center}'
  + '#vyact-boot .vb-word{overflow:hidden;font:700 34px/1.2 Outfit,system-ui,sans-serif;letter-spacing:-.01em;color:#E9F1F0}'
  + '#vyact-boot .vb-word span{display:inline-block}'
  + "#vyact-boot .vb-sub{margin-top:8px;font:10px 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.22em;text-transform:uppercase;color:#8FA5A2}"
  + 'html[data-boot="again"] #vyact-boot :is(.vb-beam,.vb-ring,.vb-name){display:none}'
  + '@media (prefers-reduced-motion:no-preference){'
  + '#vyact-boot .vb-dot{animation:vb-land .24s cubic-bezier(.22,.61,.36,1) both,vb-breathe 1.4s ease-in-out 1.6s infinite}'
  + '#vyact-boot .vb-stroke{animation:vb-draw .42s cubic-bezier(.22,.61,.36,1) calc(.14s + var(--i)*.08s) both}'
  + '#vyact-boot .vb-stroke svg{animation:vb-still .42s cubic-bezier(.22,.61,.36,1) calc(.14s + var(--i)*.08s) both}'
  + '#vyact-boot .vb-beam{animation:vb-grow .49s cubic-bezier(.3,.1,.2,1) calc(.5s + var(--i)*.08s) both}'
  + '#vyact-boot .vb-beam svg{animation:vb-hold .49s cubic-bezier(.3,.1,.2,1) calc(.5s + var(--i)*.08s) both}'
  + '#vyact-boot .vb-ring{animation:vb-ring .7s cubic-bezier(0,0,.2,1) .5s both}'
  + '#vyact-boot .vb-word span{animation:vb-rise .34s cubic-bezier(0,0,.2,1) calc(.64s + var(--i)*.04s) both}'
  + '#vyact-boot .vb-sub{animation:vb-fade .3s ease-out .9s both}'
  + '#vyact-boot.is-open{pointer-events:none;-webkit-mask:radial-gradient(circle var(--vb-hole) at var(--dx) var(--dy),transparent 98%,#000);mask:radial-gradient(circle var(--vb-hole) at var(--dx) var(--dy),transparent 98%,#000);animation:vb-open .46s cubic-bezier(.5,0,.25,1) both}}'
  + '@keyframes vb-land{from{transform:scale(0)}}@keyframes vb-draw{from{transform:translate(-100%,100%)}}@keyframes vb-still{from{transform:translate(100%,-100%)}}'
  + '@keyframes vb-breathe{0%,60%,100%{transform:scale(1)}20%{transform:scale(1.18)}}'
  + '@keyframes vb-grow{from{transform:translateY(94%)}}@keyframes vb-hold{from{transform:translateY(-94%)}}'
  + '@keyframes vb-ring{from{transform:scale(.1);opacity:.9}to{transform:scale(1);opacity:0}}'
  + '@keyframes vb-rise{from{transform:translateY(105%)}}@keyframes vb-fade{from{opacity:0}}'
  + '@keyframes vb-open{from{--vb-hole:0px}to{--vb-hole:80vmax}}';

// The saved theme first (as syncSlice.applyTheme sets it), so a Mist user does not see Nocturne flash.
const THEME = "try{var t=(localStorage.getItem('vt_theme')||localStorage.getItem('ff_theme')||'').replace(/\"/g,'');if(t){var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':t==='system'?'warm':t}}catch(e){}";
const ONCE = "try{if(sessionStorage.getItem('vt_boot'))document.documentElement.dataset.boot='again';sessionStorage.setItem('vt_boot','1')}catch(e){}";
const LEAVE = "(function(){var b=document.getElementById('vyact-boot'),r=document.getElementById('root');if(!b||!r)return;"
  + 'function drop(){b.remove()}'
  + "function open(){b.classList.add('is-open');setTimeout(drop,520)}"
  + "function ready(){if(!o)return;o.disconnect();o=0;if(getComputedStyle(b).display==='none'||document.documentElement.dataset.boot==='again'||matchMedia('(prefers-reduced-motion:reduce)').matches)return drop();"
  + "var w=[];b.querySelectorAll('.vb-beam').forEach(function(e){e.getAnimations().forEach(function(a){w.push(a.finished)})});"
  + `Promise.race([Promise.all(w),new Promise(function(f){setTimeout(f,${HOLD_MS})})]).then(open,drop)}`
  + `var t,o=new MutationObserver(function(){if(r.getElementsByTagName('*').length>20)ready();else if(r.childElementCount&&!t)t=setTimeout(ready,${BLANK_MS})});`
  + 'o.observe(r,{childList:true,subtree:true});setTimeout(drop,8000)})()';

const START = '<!--vyact:boot-->';
const END = '<!--/vyact:boot-->';

/** index.html with the launch screen beside #root. Left alone when the page already has one (the Android fork). */
export function withBootMark(html) {
  if (html.includes('id="vyact-boot"')) return html;
  const root = '<div id="root"></div>';
  if (!html.includes(root)) throw new Error('index.html lost its empty #root; the launch screen sits beside it');
  const screen = `${BEAMS.map(beamSvg).join('')}<i class="vb-ring"></i>${STROKES}<i class="vb-dot"></i>${NAME}`;
  return html.replace(root, () => `${START}<style>${BOOT_CSS}</style><script>${THEME}${ONCE}</script><div id="vyact-boot" aria-hidden="true">${screen}</div>${END}${root}${START}<script>${LEAVE}</script>${END}`);
}
