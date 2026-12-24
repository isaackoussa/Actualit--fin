// Les mouvements de l'app. Chacun dit quelque chose : où l'on est, d'où l'on vient, ce qui vient de changer.
export const TABS = ['une', 'montages', 'notes', 'fil', 'plus'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 999px)');
const EASE = 'cubic-bezier(.3,0,.1,1)';
export const animate = (el, frames, ms = 200, delay = 0) => (calm.matches || !el?.animate ? null : el.animate(frames, { duration: ms, delay, easing: EASE, fill: 'backwards' }));

// Le repère jaune glisse d'un onglet à l'autre et s'étire pendant le trajet.
const nav = document.getElementById('nav'), mark = nav.querySelector('.mark');
let at = null;
export function moveMark(instant) {
  const link = [...nav.querySelectorAll('a[aria-current]')].find((a) => a.offsetParent);
  mark.hidden = !link;
  if (!link) { at = null; return; }
  const x = link.offsetLeft + (link.offsetWidth - mark.offsetWidth) / 2, y = link.offsetTop + (small.matches ? 7 : 0), from = at;
  mark.style.transform = `translate(${x}px,${y}px)`;
  at = { x, y };
  if (instant || !from || (from.x === x && from.y === y)) return;
  const wide = small.matches ? 1.35 : 1;
  animate(mark, [{ transform: `translate(${from.x}px,${from.y}px)` }, { transform: `translate(${(from.x + x) / 2}px,${(from.y + y) / 2}px) scale(${wide},${small.matches ? 0.8 : 1})` }, { transform: `translate(${x}px,${y}px)` }], 280);
  link.classList.remove('play'); void link.offsetWidth; link.classList.add('play'); // relance le dessin de l'icône
}
addEventListener('resize', () => moveMark(true));

// La nouvelle page arrive du côté de son onglet.
const rank = (id) => { const i = TABS.indexOf(id); return i < 0 ? TABS.length : i; };
let last = null, seen = null;
export function turnPage(id, draw) {
  const way = rank(id) - rank(seen ?? id); seen = id;
  if (!document.startViewTransition || calm.matches) return draw();
  last?.skipTransition();
  document.documentElement.dataset.way = way < 0 ? 'back' : 'next';
  last = document.startViewTransition(draw);
  last.finished.catch(() => {}); last.ready.catch(() => {});
}
export const landed = (id) => { seen = id; };

// Balayer du doigt pour passer à l'onglet voisin (sauf sur ce qui défile déjà de côté, et sur les bords du système).
let start = null;
const main = document.getElementById('contenu');
main.addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  start = e.touches.length === 1 && small.matches && !document.body.classList.contains('locked') && !e.target.closest('.chips,input,select') && t.clientX > 28 && t.clientX < innerWidth - 28 ? { x: t.clientX, y: t.clientY, at: e.timeStamp } : null;
}, { passive: true });
main.addEventListener('touchend', (e) => {
  if (!start) return;
  const t = e.changedTouches[0], dx = t.clientX - start.x, dy = t.clientY - start.y, quick = e.timeStamp - start.at < 600;
  start = null;
  const i = TABS.indexOf(location.hash.slice(1) || 'une');
  if (i < 0 || !quick || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) / 2 || !getSelection().isCollapsed) return;
  const next = TABS[i + (dx < 0 ? 1 : -1)];
  if (next) location.hash = next;
}, { passive: true });

// Petits retours : article gardé, liste filtrée, barres qui poussent.
export function keptIn() {
  const icon = nav.querySelector(small.matches ? 'a[href="#plus"] svg' : 'a[href="#gardes"]');
  animate(icon, [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)' }, { transform: 'translateY(0)' }], 240);
}
export const filtered = (list) => animate(list, [{ opacity: 0.35, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 180);
export const grow = (root) => root.querySelectorAll('.bar i').forEach((b, i) => i < 12 && animate(b, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 300, i * 25));
