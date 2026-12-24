import { PEG, fcfa, inCurrency, exact, ago, day, fold, parseNumber } from './format.js';
import { ZONES, REGIONS, COUNTRIES, inZone } from './countries.js';
import { KINDS } from './kinds.js';
import * as push from './push.js';
import * as session from './identity.js';
import * as motion from './motion.js';
import { gate, explain as authError } from './gate.js';

const THEMES = { 'gros-coup': 'Rachats et levées', assurance: 'Assurance', bourse: 'Bourse', dette: 'Dette et obligations', monnaie: 'Monnaie et taux', banque: 'Banque et crédit', matieres: 'Matières premières', entreprises: 'Entreprises et économie' };
const SIGNS = { plus: 'Favorable', moins: 'Défavorable', suivre: 'À suivre' };
const RATE_NAMES = { USD: 'Dollar américain', GBP: 'Livre sterling', CNY: 'Yuan chinois', NGN: 'Naira nigérian', GHS: 'Cedi ghanéen' };

const main = document.getElementById('contenu');
const notice = document.getElementById('notice');
let data = null, failed = false, entered = false;
let deals = null, dealsFailed = false; // financements et notations, chargés à part
const months = new Map(); // archives du fil, par mois
const noFilter = () => ({ zone: '', country: '', theme: '', media: '', q: '', month: '', shown: 30 });
let filters = noFilter();
let dealView = { kind: 'montages', zone: '', q: '', sort: 'date', shown: 25 };
let noteView = { agency: '', shown: 30 };

// ---------- Outils ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  return el;
}
const link = (a, text = a.title) => h('a', { href: /^https?:/.test(a.url) ? a.url : '#une', target: '_blank', rel: 'noopener' }, text);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(`actu-${k}`)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(`actu-${k}`, JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } };

// ---------- Articles gardés ----------
let kept = load('gardes', []);
function keepButton(a) {
  const label = (on) => (on ? 'Gardé, retirer' : 'Garder');
  const isKept = () => kept.some((k) => k.url === a.url);
  const b = h('button', { class: 'keep', type: 'button', 'aria-pressed': String(isKept()), 'aria-label': `${label(isKept())} : ${a.title}` }, label(isKept()));
  b.addEventListener('click', () => {
    kept = isKept() ? kept.filter((k) => k.url !== a.url) : [a, ...kept].slice(0, 200);
    save('gardes', kept);
    b.setAttribute('aria-pressed', String(isKept()));
    b.setAttribute('aria-label', `${label(isKept())} : ${a.title}`);
    b.textContent = label(isKept());
    if (isKept()) { motion.keptIn(); navigator.vibrate?.(8); }
  });
  return b;
}

// ---------- Morceaux ----------
const NAMES = Object.fromEntries(COUNTRIES);
const place = (a) => (a.countries?.length ? a.countries.slice(0, 2).map((c) => NAMES[c]).join(' et ') : a.zone === 'afrique' ? 'Afrique' : ZONES[a.zone]);
const meta = (a) => h('p', { class: 'meta' }, `${place(a)}, ${a.source}, ${ago(a.time)}`);
// Photo fournie par le flux du média ; si elle ne charge pas, elle disparaît sans laisser de trou.
const photo = (a, cls) => a.image && h('img', { class: cls, src: a.image, alt: '', loading: cls === 'thumb' ? 'lazy' : null, decoding: 'async', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() });
const amount = (a) => a.amount && h('p', { class: 'amount' }, fcfa(a.amount.xof), a.amount.cur !== 'XOF' && h('small', {}, ` pour ${inCurrency(a.amount.value, a.amount.cur)}`));
const effects = (list) => h('ul', {}, list.map((e) => h('li', {}, h('span', { class: `sign ${e.sign}` }, SIGNS[e.sign]), h('p', {}, h('b', {}, e.who), ' : ', e.why))));

// Rappels proposés : 19 h ce soir (s'il est encore temps), 7 h demain, 7 h dans une semaine.
function reminderTimes(now = new Date()) {
  const at = (days, hour) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();
  return [['Ce soir à 19 h', at(0, 19)], ['Demain à 7 h', at(1, 7)], ['Dans une semaine', at(7, 7)]].filter(([, t]) => t > now.getTime());
}
function reminder(a) {
  const out = h('p', { role: 'status' });
  return h('details', {}, h('summary', {}, 'Me le rappeler'), h('div', { class: 'panel' }, h('div', { class: 'row' }, reminderTimes().map(([label, at]) => h('button', { class: 'ghost', type: 'button', onclick: async () => {
    try {
      if (!(await push.current())) return out.replaceChildren('Allume d’abord les notifications dans ', h('a', { href: '#alertes' }, 'Alertes'), '.');
      await push.remind(a, at); out.textContent = `Rappel noté : ${label.toLowerCase()}.`;
    } catch (e) { out.textContent = `Rappel non enregistré. ${e.message}.`; }
  } }, label))), out));
}

// L'explication complète : pourquoi, conséquences, à surveiller, sources.
const ext = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener' }, text);
const label = (a) => a.impact?.label ?? (a.impact ? 'Pourquoi, et ce que ça change' : 'Pourquoi, selon l’article');
const quote = (a, text) => h('blockquote', {}, `« ${text.replace(/^[«"]\s?|\s?[»"]$/g, '')} » `, h('cite', {}, link(a, a.source)));
function explain(a) {
  const i = a.impact, s = a.said;
  return h('div', { class: 'why effects' },
    (s?.why || i?.why) && [h('h4', {}, s?.why ? 'Pourquoi, selon l’article' : 'Pourquoi, en général'), s?.why && quote(a, s.why), i?.why && h('p', {}, s?.why && h('b', {}, 'En général : '), i.why)],
    (i || s?.then) && [h('h4', {}, i?.label ? 'À regarder' : 'Conséquences possibles'), s?.then && quote(a, s.then), i && effects(i.effects)],
    i?.next && [h('h4', {}, 'La suite à surveiller'), h('p', {}, i.next)],
    h('p', { class: 'refs' }, 'Sources : ', link(a, a.source), i?.ref && [', ', ext(i.ref[1], i.ref[0])], '.'));
}
const explained = (a) => Boolean(a.impact || a.said);
// La citation est déjà sous les yeux : pas la peine de répéter l'extrait.
const repeats = (a) => Boolean(a.said?.why && a.excerpt.slice(0, 60) === a.said.why.slice(0, 60));

function story(a, withReminder, open) {
  return h('article', { class: 'story' }, h('div', { class: 'story-top' }, h('div', {}, meta(a), h('h3', {}, link(a))), photo(a, 'thumb')),
    a.excerpt && !(open && repeats(a)) && h('p', { class: 'excerpt' }, a.excerpt), amount(a),
    h('div', { class: 'acts' },
      explained(a) && h('details', { open }, h('summary', {}, label(a)), h('div', { class: 'panel' }, a.impact && h('p', { class: 'ptitle' }, a.impact.title), explain(a))),
      link(a, `Lire sur ${a.source}`),
      withReminder && reminder(a), keepButton(a)));
}
const dealsOf = () => data.articles.filter((a) => a.deal).sort((x, y) => y.amount.xof - x.amount.xof);
function dealList(deals) {
  const max = deals[0]?.amount.xof;
  return h('ol', {}, deals.map((a) => h('li', { class: 'deal' }, h('p', { class: 'big' }, fcfa(a.amount.xof)),
    h('div', { class: 'bar', 'aria-hidden': 'true' }, Object.assign(h('i'), { style: `width:${(a.amount.xof / max) * 100}%` })),
    link(a), h('p', { class: 'meta' }, `${a.amount.cur !== 'XOF' ? inCurrency(a.amount.value, a.amount.cur) + ', ' : ''}${place(a)}, ${a.source}, ${ago(a.time)}`))));
}
const empty = (title, text, btn) => h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text), btn);

// ---------- Montages ----------
const structured = (a) => KINDS[a.fin.kind].structured !== false;
const termText = (f) => [f.rate && `${exact(f.rate, 3)} %`, f.years && `${f.years} ans`].filter(Boolean).join(' sur ');
const MOVES = { up: ['Relevée', 'plus'], down: ['Abaissée', 'moins'], hold: ['Maintenue', 'suivre'], new: ['Nouvelle note', 'suivre'] };
const monthName = (t) => new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(t);
const span = (list) => (list.length ? `Articles publiés depuis ${monthName(Math.min(...list.map((a) => a.time)))}.` : '');
const manual = (k) => h('div', { class: 'panel manual' }, h('p', {}, k.how), h('dl', {}, [['À quoi ça sert', k.why], ['Qui porte le risque', k.risk], ['À vérifier', k.watch]].map(([t, d]) => h('div', {}, h('dt', {}, t), h('dd', {}, d)))));
// La fiche d'une opération : le montant d'abord, puis les conditions, comme en tête d'un contrat de prêt.
function sheet(a) {
  const f = a.fin, k = KINDS[f.kind], facts = [['Taux', f.rate && `${exact(f.rate, 3)} %`], ['Durée', f.years && `${f.years} ans`]].filter(([, v]) => v);
  return h('article', { class: 'sheet' },
    h('div', { class: 'sum' }, h('p', { class: 'kind' }, k.name), a.amount ? [h('p', { class: 'num' }, fcfa(a.amount.xof)), a.amount.cur !== 'XOF' && h('small', {}, inCurrency(a.amount.value, a.amount.cur))] : h('p', { class: 'none' }, 'Montant non précisé')),
    h('div', { class: 'what' }, meta(a), h('h3', {}, link(a)),
      facts.length > 0 && h('dl', { class: 'facts' }, facts.map(([t, v]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
      h('div', { class: 'acts' }, h('details', {}, h('summary', {}, 'Comprendre l’opération'), h('div', { class: 'panel' }, a.excerpt && h('p', {}, a.excerpt), f.lead && [h('h4', {}, 'Qui a monté l’opération'), quote(a, f.lead)], k.how && [h('h4', {}, k.name), manual(k)], explained(a) && explain(a))), keepButton(a)),
      h('p', { class: 'refs' }, 'Lire : ', [{ source: a.source, url: a.url }, ...(a.also ?? [])].map((x, i) => [i > 0 && ', ', ext(x.url, x.source)]))));
}

// ---------- Rubriques ----------
const views = {
  une() {
    const byUrl = new Map(data.articles.map((a) => [a.url, a]));
    const [top, ...rest] = data.briefing.map((u) => byUrl.get(u)).filter(Boolean);
    if (!top) return h('div', { class: 'wrap section' }, empty("Aucune nouvelle ces trois derniers jours", "Les sources n'ont rien publié de récent, ou elles ne répondent pas. Leur état est dans la page Médias.", retryButton()));
    const recent = (deals?.financings ?? data.articles.filter((a) => a.fin)).filter((a) => structured(a) && a.amount).slice(0, 5);
    const notes = (deals?.ratings ?? data.articles.filter((a) => a.rating)).filter((a) => a.rating.grades).slice(0, 5);
    return h('div', { class: 'wrap section' },
      h('p', { class: 'day' }, `${day(Date.now()).replace(/^./, (c) => c.toUpperCase())}. À jour ${ago(data.updatedAt)}.`),
      h('div', { class: 'home' },
        h('div', {},
          h('article', { class: 'lead' }, photo(top, 'cover'), meta(top), h('h1', {}, link(top)), top.excerpt && !repeats(top) && h('p', { class: 'excerpt' }, top.excerpt), amount(top),
            explained(top) && h('div', { class: 'panel' }, h('h2', {}, label(top)), explain(top)),
            h('div', { class: 'acts' }, link(top, `Lire sur ${top.source}`), keepButton(top))),
          h('section', { class: 'after' }, h('h2', {}, 'À retenir aussi'), rest.map((a) => story(a)), h('a', { class: 'more', href: '#fil' }, `Lire tout le fil (${data.articles.length} articles)`))),
        h('div', { class: 'aside' },
          h('section', {}, h('h2', {}, 'Derniers montages'), recent.length ? [h('ul', { class: 'mini' }, recent.map((a) => h('li', {}, h('p', { class: 'kind' }, KINDS[a.fin.kind].name), h('b', { class: 'num' }, fcfa(a.amount.xof)), link(a), h('p', { class: 'meta' }, [termText(a.fin), a.source, ago(a.time)].filter(Boolean).join(', '))))), h('a', { class: 'more', href: '#montages' }, 'Voir tous les montages')] : h('p', { class: 'lede' }, 'Aucun montage chiffré ces derniers jours.')),
          notes.length > 0 && h('section', {}, h('h2', {}, 'Dernières notations'), h('ul', { class: 'mini notes' }, notes.map((a) => h('li', {}, h('b', { class: 'num' }, a.rating.grades[0]), h('div', {}, link(a), h('p', { class: 'meta' }, `${a.rating.agency}, ${ago(a.time)}`))))), h('a', { class: 'more', href: '#notes' }, 'Voir toutes les notations')))));
  },

  montages() {
    const list = h('div', { class: 'ledger', 'aria-live': 'polite' }), how = h('div', {});
    const all = deals.financings;
    const inKind = (a, k) => (k === 'montages' ? structured(a) : a.fin.kind === k);
    const draw = () => {
      const q = fold(dealView.q.trim()), k = KINDS[dealView.kind];
      const found = all.filter((a) => inKind(a, dealView.kind) && inZone(a.zone, dealView.zone) && (!q || fold(`${a.title} ${a.excerpt} ${a.fin.lead ?? ''} ${place(a)}`).includes(q)));
      if (dealView.sort === 'montant') found.sort((x, y) => (y.amount?.xof ?? 0) - (x.amount?.xof ?? 0));
      how.replaceChildren(k?.how ? h('details', { class: 'howto', open: true }, h('summary', {}, `${k.name} : comment ça marche`), manual(k)) : '');
      list.replaceChildren(...(found.length ? [h('p', { class: 'meta count' }, `${found.length} opération${found.length > 1 ? 's' : ''}`), ...found.slice(0, dealView.shown).map(sheet),
        found.length > dealView.shown ? h('button', { class: 'ghost', type: 'button', onclick: () => { dealView.shown += 25; draw(); } }, 'Afficher 25 opérations de plus') : '']
        : [empty('Aucune opération avec ces filtres', 'Choisis un autre type, une autre zone ou un mot plus court.', h('button', { class: 'btn', type: 'button', onclick: () => { dealView = { kind: 'montages', zone: '', q: '', sort: 'date', shown: 25 }; render(); } }, 'Effacer les filtres'))]));
    };
    const count = (k) => all.filter((a) => inKind(a, k)).length;
    const kinds = ['montages', ...Object.keys(KINDS)].filter((k) => count(k));
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Type de financement' }, kinds.map((k) => h('button', { type: 'button', 'aria-pressed': String(dealView.kind === k), onclick: (e) => { dealView.kind = k; dealView.shown = 25; for (const b of chips.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); motion.filtered(list); } }, k === 'montages' ? 'Tous les montages' : KINDS[k].short, h('small', {}, count(k)))));
    const pick = (label, key, options) => { const s = h('select', { onchange: (e) => { dealView[key] = e.target.value; dealView.shown = 25; draw(); motion.filtered(list); } }, options.map(([v, n]) => h('option', { value: v }, n))); s.value = dealView[key]; return h('label', { class: 'field' }, label, s); };
    const q = h('input', { id: 'mq', type: 'search', placeholder: 'Ex. BOAD, FCTC, solaire', oninput: (e) => { dealView.q = e.target.value; dealView.shown = 25; draw(); } }); q.value = dealView.q;
    draw();
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Montages et financements'),
      h('p', { class: 'lede' }, `Qui emprunte, combien, à quel taux et sur combien de temps. ${span(all)}`),
      chips, h('div', { class: 'filters three' }, pick('Zone', 'zone', [['', 'Toutes les zones'], ...Object.entries(ZONES)]), pick('Classer par', 'sort', [['date', 'Date'], ['montant', 'Montant']]), h('label', { class: 'field' }, 'Mot cherché', q)), how, list);
  },

  notes() {
    const all = deals.ratings, list = h('div', { 'aria-live': 'polite' });
    const draw = () => {
      const found = all.filter((a) => !noteView.agency || a.rating.agency === noteView.agency);
      list.replaceChildren(h('ul', { class: 'rating-list' }, found.slice(0, noteView.shown).map((a) => { const r = a.rating; return h('li', {},
        h('p', { class: 'grade' }, h('b', {}, r.grades?.[0] ?? 'Sans note'), r.grades?.[1] && h('small', {}, `et ${r.grades[1]}`)),
        h('div', {}, meta(a), h('h3', {}, link(a)), (r.move || r.outlook) && h('p', { class: 'moves' }, r.move && h('span', { class: `sign ${MOVES[r.move][1]}` }, MOVES[r.move][0]), r.outlook && `Perspective ${r.outlook}`),
          h('div', { class: 'acts' }, a.excerpt && h('details', {}, h('summary', {}, 'Ce que dit l’article'), h('div', { class: 'panel' }, h('p', {}, a.excerpt), explained(a) && explain(a))), link(a, `Lire sur ${a.source}`), keepButton(a)))); })),
        found.length > noteView.shown ? h('button', { class: 'ghost', type: 'button', onclick: () => { noteView.shown += 30; draw(); } }, 'Afficher 30 notations de plus') : '');
    };
    const n = (x) => all.filter((a) => !x || a.rating.agency === x).length;
    const names = [...new Set(all.map((a) => a.rating.agency))].sort((x, y) => (y === 'Bloomfield') - (x === 'Bloomfield') || n(y) - n(x));
    if (noteView.agency && !names.includes(noteView.agency)) noteView.agency = '';
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Agence' }, ['', ...names].map((x) => h('button', { type: 'button', 'aria-pressed': String(noteView.agency === x), onclick: (e) => { noteView = { agency: x, shown: 30 }; for (const b of chips.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); motion.filtered(list); } }, x || 'Toutes', h('small', {}, n(x)))));
    draw();
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Notations'), h('p', { class: 'lede' }, `Les avis de Bloomfield, l’agence d’Abidjan, et des autres agences, tels que la presse les rapporte. ${all.length ? span(all) : ''}`),
      h('details', { class: 'howto' }, h('summary', {}, 'Lire une note sans se tromper'), h('div', { class: 'panel manual' },
        h('p', {}, 'Une note mesure la capacité à rembourser une dette. AAA est la meilleure. De AAA à BBB-, on parle de catégorie investissement ; en dessous, de catégorie spéculative. Moody’s écrit Baa3 pour BBB-.'),
        h('p', {}, 'Bloomfield, GCR et WARA notent surtout en monnaie locale, sur une échelle propre à la région. Un A+ de Bloomfield ne se compare donc pas à un A+ de S&P, donné à l’échelle du monde et souvent en devises.'),
        h('p', {}, 'La note de court terme (A1, par exemple) concerne les dettes de moins d’un an. La perspective dit dans quel sens la note pourrait bouger.'))),
      chips, all.length ? list : empty('Pas encore de notation', 'Les prochaines notes publiées apparaîtront ici.'));
  },

  fil() {
    const list = h('div', { 'aria-live': 'polite' });
    const draw = () => {
      const q = fold(filters.q.trim());
      const pool = filters.month ? months.get(filters.month) : data.articles;
      if (!pool) { list.replaceChildren(...skeleton('Chargement du mois')); loadMonth(filters.month).then(draw, () => list.replaceChildren(empty('Ce mois ne charge pas', 'Vérifie ta connexion, puis réessaie.', h('button', { class: 'btn', type: 'button', onclick: draw }, 'Réessayer')))); return; }
      const found = pool.filter((a) => inZone(a.zone, filters.zone) && (!filters.country || a.countries?.includes(filters.country)) && (!filters.theme || a.themes.includes(filters.theme)) && (!filters.media || a.source === filters.media) && (!q || fold(`${a.title} ${a.excerpt} ${a.source}`).includes(q)));
      if (!found.length) return list.replaceChildren(empty('Rien avec ces filtres', 'Essaie un autre pays, un autre thème ou un mot plus court.', h('button', { class: 'btn', type: 'button', onclick: () => { filters = noFilter(); render(); } }, 'Effacer les filtres')));
      list.replaceChildren(...found.slice(0, filters.shown).map((a) => story(a)),
        ...(found.length > filters.shown ? [h('button', { class: 'btn', type: 'button', style: 'margin-top:20px', onclick: () => { filters.shown += 30; draw(); } }, 'Afficher 30 articles de plus')] : []));
    };
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Zone' }, [['', 'Toutes'], ...Object.entries(ZONES)].map(([id, name]) => h('button', { type: 'button', 'aria-pressed': String(filters.zone === id), onclick: (e) => {
      filters.zone = id; filters.shown = 30; filters.country = country.value = '';
      for (const b of chips.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      draw(); motion.filtered(list);
    } }, name)));
    const press = () => { for (const b of chips.children) b.setAttribute('aria-pressed', String(b === chips.children[0])); chips.scrollLeft = 0; };
    const total = (code) => data.articles.filter((a) => a.countries?.includes(code)).length;
    // Les huit pays de l'UMOA restent toujours visibles, les autres seulement s'ils ont des nouvelles.
    const country = h('select', { id: 'pays', onchange: (e) => { filters.country = e.target.value; filters.zone = ''; filters.shown = 30; press(); draw(); } }, h('option', { value: '' }, 'Tous les pays'),
      Object.entries(REGIONS).map(([id, name]) => {
        const options = COUNTRIES.filter(([code, , region]) => region === id && (id === 'umoa' || code === filters.country || total(code))).map(([code, n]) => h('option', { value: code }, `${n} (${total(code)})`));
        return options.length && h('optgroup', { label: name }, options);
      }));
    country.value = filters.country;
    const theme = h('select', { id: 'theme', onchange: (e) => { filters.theme = e.target.value; filters.shown = 30; draw(); } }, h('option', { value: '' }, 'Tous les thèmes'), Object.entries(THEMES).map(([id, n]) => h('option', { value: id }, n)));
    theme.value = filters.theme;
    const media = h('select', { id: 'media', onchange: (e) => { filters.media = e.target.value; filters.shown = 30; draw(); } }, h('option', { value: '' }, 'Tous les médias'), [...new Set([...data.sources.map((s) => s.name), filters.media])].filter(Boolean).map((n) => h('option', { value: n }, n)));
    media.value = filters.media;
    const past = Array.from({ length: 5 }, (_, i) => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1, 12)); });
    const when = h('select', { id: 'mois', onchange: (e) => { filters.month = e.target.value; filters.shown = 30; draw(); } }, h('option', { value: '' }, 'Dix derniers jours'), past.map((d) => h('option', { value: d.toISOString().slice(0, 7) }, monthName(d))));
    when.value = filters.month;
    const q = h('input', { id: 'q', type: 'search', placeholder: 'Ex. eurobond', oninput: (e) => { filters.q = e.target.value; filters.shown = 30; draw(); } });
    q.value = filters.q;
    draw();
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Le fil'), h('p', { class: 'lede' }, 'Choisis une période : les dix derniers jours, ou un mois entier jusqu’à quatre mois en arrière.'),
      h('div', { class: 'tools' }, chips, h('div', { class: 'filters' }, h('label', { class: 'field' }, 'Période', when), h('label', { class: 'field' }, 'Pays', country), h('label', { class: 'field' }, 'Thème', theme), h('label', { class: 'field' }, 'Média', media), h('label', { class: 'field wide' }, 'Mot cherché', q))), list);
  },

  medias() {
    const row = (s) => {
      const last = data.articles.find((a) => a.source === s.name);
      return h('li', { class: 'media' }, h('div', {}, h('h2', {}, s.name), h('p', {}, s.about)),
        h('div', {}, last ? [h('p', { class: 'meta' }, `${s.ok ? '' : 'Ne répond pas en ce moment. '}Dernier article, ${ago(last.time)}`), link(last)] : h('p', { class: 'meta' }, s.ok ? 'Rien de récent sur la finance.' : 'Ne répond pas en ce moment.')),
        h('div', { class: 'acts' }, last && h('a', { href: '#fil', onclick: () => { filters = { ...noFilter(), media: s.name }; } }, `Voir ses articles (${data.articles.filter((a) => a.source === s.name).length})`), ext(s.site, 'Ouvrir le site')));
    };
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Les médias'), h('p', { class: 'lede' }, `${data.sources.length} médias lus toutes les heures. L’app reprend le titre, un court extrait et le lien. Certains articles sont réservés aux abonnés du média.`), h('ul', {}, data.sources.map(row)));
  },

  coups() {
    const big = dealsOf();
    return h('div', { class: 'wrap section wide' }, h('h1', {}, 'Les plus gros montants'),
      h('p', { class: 'lede' }, 'Dans le monde entier, ces dix derniers jours : rachats, levées de fonds, emprunts et investissements de plus de 5 milliards de FCFA. Le montant est lu automatiquement dans le titre ou l’extrait : vérifie-le dans l’article.'),
      big.length ? dealList(big.slice(0, 40)) : empty('Pas de gros coup pour le moment', 'Aucune opération chiffrée dans les dix derniers jours.'));
  },

  fcfa() {
    const eur = data.rates?.eur ?? {};
    const list = Object.keys(RATE_NAMES).filter((c) => eur[c]);
    const perEuro = (c) => (c === 'EUR' ? 1 : eur[c]);
    const out = h('p', { class: 'result', role: 'status' });
    const input = h('input', { id: 'montant', inputmode: 'decimal', autocomplete: 'off' });
    const cur = h('select', { id: 'devise' }, h('option', { value: 'EUR' }, 'Euro'), list.map((c) => h('option', { value: c }, RATE_NAMES[c])));
    const unit = h('select', { id: 'unite' }, h('option', { value: '1' }, 'unités'), h('option', { value: '1e6' }, 'millions'), h('option', { value: '1e9' }, 'milliards'));
    const last = load('conversion', { v: '1', c: 'EUR', u: '1e9' });
    input.value = last.v; cur.value = last.c === 'EUR' || eur[last.c] ? last.c : 'EUR'; unit.value = last.u;
    const run = () => {
      const v = parseNumber(input.value);
      out.textContent = v === null ? 'Écris un montant en chiffres' : fcfa((v * Number(unit.value) / perEuro(cur.value)) * PEG);
      save('conversion', { v: input.value, c: cur.value, u: unit.value });
    };
    for (const e of [input, cur, unit]) e.addEventListener('input', run);
    run();
    const before = data.history?.at(-2);
    const change = (c) => {
      if (!before?.eur?.[c]) return null;
      const pct = (before.eur[c] / eur[c] - 1) * 100;
      const since = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(before.day));
      return Math.abs(pct) < 0.005 ? `stable depuis le ${since}` : `${pct > 0 ? '+' : ''}${exact(pct)} % depuis le ${since}`;
    };
    const row = (name, code, value, note) => h('li', {}, h('span', {}, name), h('b', {}, `${exact(value, value < 10 ? 3 : 2)} FCFA`), h('small', {}, `1 ${code}`), h('small', {}, note));
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Combien en FCFA ?'), h('p', { class: 'lede' }, 'Pour mesurer un montant lu dans la presse étrangère.'),
      h('div', { class: 'conv' }, h('label', { class: 'field' }, 'Montant', input), h('div', { class: 'pair' }, h('label', { class: 'field' }, 'Devise', cur), h('label', { class: 'field' }, 'En', unit)), out),
      h('section', { class: 'rates' }, h('h2', {}, 'Les devises aujourd’hui'), h('ul', {}, row('Euro', 'EUR', PEG, 'parité fixe'), list.map((c) => row(RATE_NAMES[c], c, PEG / eur[c], change(c)))),
        h('p', { class: 'meta', style: 'margin-top:12px' }, data.rates ? [`Taux indicatifs du ${day(data.rates.at)}, `, h('a', { href: 'https://www.exchangerate-api.com', target: '_blank', rel: 'noopener' }, 'Rates By Exchange Rate API'), '. Ta banque applique les siens.'] : 'Les autres devises sont indisponibles pour le moment.')));
  },

  plus() {
    const rows = [['coups', 'Les plus gros montants', 'Le classement mondial des dix derniers jours'], ['fcfa', 'Convertir en FCFA', 'Et les devises du jour'], ['gardes', 'Gardés', kept.length ? `${kept.length} article${kept.length > 1 ? 's' : ''} sur cet appareil` : 'Tes articles mis de côté'], ['alertes', 'Alertes et rappels', 'Briefing du matin, mots suivis'], ['medias', 'Médias lus', `${data.sources.length} sources et leur état`], ['compte', 'Mon compte', 'Mot de passe et déconnexion']];
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Plus'), h('ul', { class: 'menu' }, rows.map(([id, t, d]) => h('li', {}, h('a', { href: `#${id}` }, h('b', {}, t), h('span', {}, d))))));
  },

  compte() {
    const out = h('p', { role: 'status', class: 'lede' });
    const pass = h('input', { id: 'nouveau', type: 'password', minlength: 10, required: true, autocomplete: 'new-password' });
    const btn = h('button', { class: 'btn', type: 'submit' }, 'Changer le mot de passe');
    const form = h('form', { class: 'conv', onsubmit: async (e) => { e.preventDefault(); btn.disabled = true; out.textContent = ''; try { await session.newPassword(pass.value); pass.value = ''; out.textContent = 'Mot de passe changé.'; } catch (err) { out.textContent = authError(err); } btn.disabled = false; } }, h('label', { class: 'field' }, 'Nouveau mot de passe, 10 caractères au moins', pass), h('div', { class: 'row' }, btn), out);
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Mon compte'), h('p', { class: 'lede' }, 'Ton adresse sert seulement à ouvrir l’app.'), form,
      h('section', { class: 'leave' }, h('h2', {}, 'Quitter cet appareil'), h('p', { class: 'lede' }, 'Les nouvelles enregistrées ici seront effacées. Tes articles gardés restent sur l’appareil.'), h('button', { class: 'ghost', type: 'button', onclick: quit }, 'Me déconnecter')));
  },

  gardes() {
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Gardés'), kept.length ? [h('p', { class: 'lede' }, 'Enregistrés sur cet appareil seulement.'), kept.map((a) => story(a, true))] : empty('Rien de gardé', 'Appuie sur « Garder » sous un article pour le retrouver ici, même hors connexion.'));
  },

  alertes() {
    const box = h('div', {});
    const paint = async () => {
      const state = push.support();
      let on = false;
      try { on = Boolean(await push.current()); } catch { /* service worker absent */ }
      box.replaceChildren(...alertsForm(state, on, paint));
    };
    paint();
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Alertes et rappels'), h('p', { class: 'lede' }, 'Choisis ce qui mérite de te déranger. Pas d’alerte entre 21 h et 7 h, et cinq par jour au maximum. Le briefing et les rappels arrivent à l’heure que tu as fixée.'), box);
  },
};

// ---------- Réglages des notifications ----------
let prefs = { daily: true, time: '07:00', deals: true, struct: true, notes: false, themes: [], words: [], ...load('alertes', {}) };

function alertsForm(state, on, repaint) {
  if (state === 'install') return [empty("Ajoute d'abord l'app à l'écran d'accueil", 'Sur iPhone et iPad, les notifications marchent seulement avec l’app installée : bouton Partager de Safari, puis « Sur l’écran d’accueil ». Ouvre ensuite l’app depuis son icône.')];
  if (state === 'none') return [empty('Ce navigateur ne gère pas les notifications', 'Essaie avec une version récente de Chrome, Edge, Firefox ou Safari.')];
  if (state === 'denied') return [empty('Les notifications sont bloquées', 'Autorise-les pour ce site dans les réglages du navigateur, puis recharge la page.')];
  const out = h('p', { role: 'status', class: 'lede' });
  const run = async (btn, job, done) => {
    btn.disabled = true; out.textContent = '';
    try { await job(); if (done) out.textContent = done; return true; } catch (e) { out.textContent = `Ça n'a pas marché. ${e.message}`; return false; } finally { btn.disabled = false; }
  };
  const check = (label, note, checked) => { const i = h('input', { type: 'checkbox', checked }); return [i, h('label', { class: 'check' }, i, h('span', {}, h('b', {}, label), note && h('small', {}, note)))]; };
  const [daily, dailyRow] = check('Le briefing du jour', 'Les nouvelles à retenir, une fois par jour.', prefs.daily);
  const time = h('select', { id: 'heure' }, Array.from({ length: 48 }, (_, i) => { const v = `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`; return h('option', { value: v }, v.replace(':', ' h ')); }));
  time.value = prefs.time;
  const [deals, dealsRow] = check('Les très gros coups', 'Au-dessus de 100 milliards de FCFA, partout dans le monde.', prefs.deals);
  const [struct, structRow] = check('Les montages structurés', 'Titrisation, prêt syndiqué, sukuk, financement de projet, garantie.', prefs.struct);
  const [notes, notesRow] = check('Les notations', 'Bloomfield, Moody’s, Fitch, S&P et les autres.', prefs.notes);
  const themes = Object.entries(THEMES).map(([id, n]) => [id, ...check(n, null, prefs.themes.includes(id))]);
  const words = h('input', { id: 'mots', value: prefs.words.join(', '), placeholder: 'Ex. CIMA, Sonatel, hévéa', autocomplete: 'off' });
  const collect = () => {
    prefs = { daily: daily.checked, time: time.value, tz: push.tz(), deals: deals.checked, struct: struct.checked, notes: notes.checked, themes: themes.filter(([, i]) => i.checked).map(([id]) => id), words: words.value.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 10) };
    save('alertes', prefs);
    return prefs;
  };
  const form = h('form', { class: 'alerts', onsubmit: async (e) => {
    e.preventDefault();
    const ok = await run(submit, () => (on ? push.savePrefs(collect()) : push.turnOn(collect())), on ? 'Réglages enregistrés.' : '');
    if (ok && !on) repaint();
  } },
    h('fieldset', {}, h('legend', {}, 'Chaque jour'), dailyRow, h('label', { class: 'field' }, 'Heure', time)),
    h('fieldset', {}, h('legend', {}, 'Dès que ça sort'), dealsRow, structRow, notesRow, h('div', { class: 'checks' }, themes.map(([, , row]) => row)),
      h('label', { class: 'field' }, 'Mots suivis, séparés par des virgules (10 au plus)', words)));
  const submit = h('button', { class: 'btn', type: 'submit' }, on ? 'Enregistrer' : 'Allumer les notifications');
  const actions = h('div', { class: 'row' }, submit);
  if (on) {
    const test = h('button', { class: 'ghost', type: 'button', onclick: () => run(test, push.test, 'Essai envoyé. Il arrive dans quelques secondes.') }, 'Envoyer un essai');
    const off = h('button', { class: 'ghost', type: 'button', onclick: async () => { if (await run(off, push.turnOff)) repaint(); } }, 'Tout éteindre');
    actions.append(test, off);
  }
  form.append(actions, out);
  return [form];
}

// Le navigateur peut changer d'abonnement : on le renvoie au serveur une fois par jour.
async function syncPush() {
  const today = new Date().toDateString();
  if (load('abonnement', '') === today) return;
  try { if (await push.current()) { await push.savePrefs({ ...prefs, tz: push.tz() }); save('abonnement', today); } } catch { /* on réessaiera demain */ }
}

// ---------- Chargement ----------
const retryButton = () => h('button', { class: 'btn', type: 'button', onclick: () => refresh(true) }, 'Réessayer');

const skeleton = (text) => [h('p', { class: 'meta', role: 'status' }, text), ...['82%', '60%', '94%', '70%', '88%'].map((w) => h('div', { class: 'sk', style: `width:${w}` }))];
const OFFLINE = ['gardes', 'alertes', 'compte'], ARCHIVE = ['montages', 'notes'];

function render() {
  if (!entered) return;
  document.getElementById('entete').hidden = document.getElementById('pied').hidden = false;
  document.body.classList.remove('locked');
  const id = Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'une';
  for (const a of document.querySelectorAll('#nav a, .bell')) a.hash === `#${id}` || (a.hash === '#plus' && ['coups', 'fcfa', 'gardes', 'medias', 'compte'].includes(id)) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  motion.moveMark();
  if (ARCHIVE.includes(id) && !deals) {
    main.replaceChildren(h('div', { class: 'wrap section' }, dealsFailed ? empty('Les opérations ne chargent pas', 'Vérifie ta connexion, puis réessaie.', h('button', { class: 'btn', type: 'button', onclick: () => { dealsFailed = false; render(); loadDeals(); } }, 'Réessayer')) : skeleton('Chargement des opérations')));
    return;
  }
  if (!data && !OFFLINE.includes(id) && !ARCHIVE.includes(id)) {
    main.replaceChildren(h('div', { class: 'wrap section' }, failed
      ? empty('Les nouvelles ne chargent pas', 'Vérifie ta connexion, puis réessaie. Tes articles gardés restent lisibles.', retryButton())
      : skeleton('Chargement des nouvelles')));
    return;
  }
  main.replaceChildren(...[views[id]()].flat());
  if (id === 'coups') motion.grow(main);
}

function status() {
  const msg = data?.demo ? 'Démonstration : ces nouvelles et ces taux sont inventés.' : failed && data ? `Hors connexion : nouvelles de ${ago(data.updatedAt)}.`.replace('de il', "d'il").replace("de à l'instant", "d'à l'instant") : data && Date.now() - data.updatedAt > 6 * 36e5 ? 'Les sources ne répondent plus depuis plusieurs heures. Ces nouvelles peuvent dater.' : '';
  notice.textContent = msg; notice.hidden = !msg;
}

// Toute réponse 401 renvoie à l'entrée, après un essai de renouvellement de la session.
async function api(path) {
  let res = await fetch(path);
  if (res.status === 401 && (await session.renew().catch(() => false))) res = await fetch(path);
  if (res.status === 401) { lock('Ta session est terminée. Connecte-toi pour continuer.'); throw new Error('401'); }
  if (!res.ok) throw new Error(res.status);
  return res.json();
}
async function loadDeals() {
  try { deals = await api('/api/archive'); dealsFailed = false; save('dossiers', deals); } catch { deals ??= load('dossiers', null); dealsFailed = !deals; }
  const id = location.hash.slice(1);
  if (entered && (ARCHIVE.includes(id) || ((id === '' || id === 'une') && scrollY < 200 && !main.querySelector('details[open]')))) render();
}
async function loadMonth(m) { months.set(m, (await api(`/api/archive?mois=${m}`)).articles); }

async function refresh(force) {
  if (force) { failed = false; if (!data) render(); }
  const hadData = Boolean(data), before = data?.updatedAt;
  try {
    data = await api('/api/news'); failed = false;
    if (!data.demo) save('dernier', data);
  } catch { if (!entered) return; failed = true; }
  status();
  // Pendant une saisie ou une lecture, on ne redessine pas l'écran sous les doigts.
  const busy = hadData && (/^(INPUT|SELECT)$/.test(document.activeElement?.tagName) || scrollY > 200 || ['#alertes', '#compte'].includes(location.hash) || (location.hash.length > 1 && location.hash !== '#une' && main.querySelector('details[open]')));
  if (force || !hadData || (data?.updatedAt !== before && !busy)) render();
}

// ---------- Entrée et sortie ----------
const forget = () => { for (const k of ['dernier', 'dossiers', 'membre']) localStorage.removeItem(`actu-${k}`); data = deals = null; months.clear(); };
function lock(message, extra = {}) {
  entered = false; forget();
  notice.hidden = true;
  document.getElementById('entete').hidden = document.getElementById('pied').hidden = true;
  document.body.classList.add('locked');
  main.replaceChildren(gate({ h, message, ...extra, onEnter: open }));
}
function open() {
  entered = true; save('membre', true); failed = false;
  data = load('dernier', null); deals = load('dossiers', null);
  if (/_token=|^#error/.test(location.hash)) history.replaceState(null, '', location.pathname);
  motion.landed(location.hash.slice(1) || 'une');
  status(); render(); scrollTo(0, 0); refresh(); loadDeals();
}
async function quit() {
  // On coupe aussi les notifications de cet appareil.
  try { await push.turnOff(); } catch { /* pas abonné, ou hors connexion */ }
  try { await session.leave(); } catch { /* hors connexion : la session locale est effacée quand même */ }
  localStorage.removeItem('gotrue.user');
  for (const c of ['nf_jwt', 'nf_refresh']) document.cookie = `${c}=; path=/; secure; samesite=lax; max-age=0`;
  history.replaceState(null, '', location.pathname); lock('');
}

addEventListener('hashchange', () => {
  if (location.hash === '#contenu' || !entered) return;
  motion.turnPage(location.hash.slice(1) || 'une', () => { render(); scrollTo(0, 0); main.focus({ preventScroll: true }); });
});
// Toucher l'onglet déjà ouvert remonte en haut et cherche les nouveautés.
document.getElementById('nav').addEventListener('click', (e) => {
  const a = e.target.closest('a[aria-current]');
  if (!a || a.hash !== (location.hash || '#une')) return;
  e.preventDefault(); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); refresh();
});
document.addEventListener('visibilitychange', () => { if (entered && !document.hidden && (!data || Date.now() - data.updatedAt > 60 * 6e4)) refresh(); });
addEventListener('online', () => entered && refresh());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => entered && syncPush()).catch(() => {});

let back = null, problem = '';
try { back = await session.start(); } catch (e) { problem = authError(e); }
if (back?.type === 'recovery') lock('', { mode: 'reset' });
else if (back?.type === 'invite') lock('', { mode: 'invite', token: back.token });
else if (back || (load('membre', false) && !problem)) open();
else lock(problem);
