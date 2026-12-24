import { PEG, fcfa, inCurrency, exact, ago, day, fold, parseNumber } from './format.js';
import { ZONES, REGIONS, COUNTRIES, inZone } from './countries.js';
import * as push from './push.js';

const THEMES = { 'gros-coup': 'Rachats et levées', assurance: 'Assurance', bourse: 'Bourse', dette: 'Dette et obligations', monnaie: 'Monnaie et taux', banque: 'Banque et crédit', matieres: 'Matières premières', entreprises: 'Entreprises et économie' };
const SIGNS = { plus: 'Favorable', moins: 'Défavorable', suivre: 'À suivre' };
const RATE_NAMES = { USD: 'Dollar américain', GBP: 'Livre sterling', CNY: 'Yuan chinois', NGN: 'Naira nigérian', GHS: 'Cedi ghanéen' };

// Version sans serveur (GitHub Pages) : les nouvelles sont dans un fichier, et il n'y a pas de notifications.
const STATIC = document.documentElement.hasAttribute('data-static');
const main = document.getElementById('contenu');
const notice = document.getElementById('notice');
let data = null, failed = false;
const noFilter = () => ({ zone: '', country: '', theme: '', media: '', q: '', shown: 30 });
let filters = noFilter();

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
  });
  return b;
}

// ---------- Morceaux ----------
const NAMES = Object.fromEntries(COUNTRIES);
const place = (a) => (a.countries?.length ? a.countries.slice(0, 2).map((c) => NAMES[c]).join(' et ') : a.zone === 'afrique' ? 'Afrique' : ZONES[a.zone]);
const meta = (a) => h('p', { class: 'meta' }, `${place(a)}, ${a.source}, ${ago(a.time)}`);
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
  return h('article', { class: 'story' }, meta(a), h('h3', {}, link(a)),
    a.excerpt && !(open && repeats(a)) && h('p', { class: 'excerpt' }, a.excerpt), amount(a),
    h('div', { class: 'acts' },
      explained(a) && h('details', { open }, h('summary', {}, label(a)), h('div', { class: 'panel' }, a.impact && h('p', { class: 'ptitle' }, a.impact.title), explain(a))),
      link(a, `Lire sur ${a.source}`),
      withReminder && !STATIC && reminder(a), keepButton(a)));
}
const dealsOf = () => data.articles.filter((a) => a.deal).sort((x, y) => y.amount.xof - x.amount.xof);
function dealList(deals) {
  const max = deals[0]?.amount.xof;
  return h('ol', {}, deals.map((a) => h('li', { class: 'deal' }, h('p', { class: 'big' }, fcfa(a.amount.xof)),
    h('div', { class: 'bar', 'aria-hidden': 'true' }, Object.assign(h('i'), { style: `width:${(a.amount.xof / max) * 100}%` })),
    link(a), h('p', { class: 'meta' }, `${a.amount.cur !== 'XOF' ? inCurrency(a.amount.value, a.amount.cur) + ', ' : ''}${place(a)}, ${a.source}, ${ago(a.time)}`))));
}
const empty = (title, text, btn) => h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text), btn);

// ---------- Rubriques ----------
const views = {
  une() {
    const byUrl = new Map(data.articles.map((a) => [a.url, a]));
    const [top, ...rest] = data.briefing.map((u) => byUrl.get(u)).filter(Boolean);
    if (!top) return h('div', { class: 'wrap section' }, empty("Aucune nouvelle ces trois derniers jours", "Les sources n'ont rien publié de récent, ou elles ne répondent pas. Leur état est en bas de page.", retryButton()));
    const deals = dealsOf().slice(0, 3);
    return [
      h('section', { class: 'lead wrap' },
        h('p', { class: 'day' }, `${day(Date.now()).replace(/^./, (c) => c.toUpperCase())}. À jour ${ago(data.updatedAt)}.`),
        h('div', { class: 'lead-grid' },
          h('div', {}, meta(top), h('h1', {}, link(top)), top.excerpt && !repeats(top) && h('p', { class: 'excerpt' }, top.excerpt), amount(top), h('div', { class: 'acts' }, link(top, `Lire sur ${top.source}`), keepButton(top))),
          explained(top) && h('div', { class: 'lead-why' }, h('h2', {}, label(top)), explain(top)))),
      h('div', { class: 'wrap section cols' },
        h('section', {}, h('h2', {}, 'À retenir aussi'), rest.map((a) => story(a, false, true)), h('div', { class: 'acts' }, h('a', { href: '#fil' }, `Lire tout le fil (${data.articles.length})`), h('a', { href: '#medias' }, 'Voir les médias'))),
        h('section', {}, h('h2', {}, 'Gros coups, en FCFA'), deals.length ? [dealList(deals), h('a', { class: 'more', href: '#coups' }, 'Voir le classement')] : h('p', { class: 'lede' }, "Aucune opération chiffrée au-dessus de 5 milliards de FCFA ces dix derniers jours."))),
    ];
  },

  fil() {
    const list = h('div', { 'aria-live': 'polite' });
    const draw = () => {
      const q = fold(filters.q.trim());
      const found = data.articles.filter((a) => inZone(a.zone, filters.zone) && (!filters.country || a.countries?.includes(filters.country)) && (!filters.theme || a.themes.includes(filters.theme)) && (!filters.media || a.source === filters.media) && (!q || fold(`${a.title} ${a.excerpt} ${a.source}`).includes(q)));
      if (!found.length) return list.replaceChildren(empty('Rien avec ces filtres', 'Essaie un autre pays, un autre thème ou un mot plus court.', h('button', { class: 'btn', type: 'button', onclick: () => { filters = noFilter(); render(); } }, 'Effacer les filtres')));
      list.replaceChildren(...found.slice(0, filters.shown).map((a) => story(a)),
        ...(found.length > filters.shown ? [h('button', { class: 'btn', type: 'button', style: 'margin-top:20px', onclick: () => { filters.shown += 30; draw(); } }, 'Afficher 30 articles de plus')] : []));
    };
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Zone' }, [['', 'Toutes'], ...Object.entries(ZONES)].map(([id, name]) => h('button', { type: 'button', 'aria-pressed': String(filters.zone === id), onclick: (e) => {
      filters.zone = id; filters.shown = 30; filters.country = country.value = '';
      for (const b of chips.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      draw();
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
    const q = h('input', { id: 'q', type: 'search', placeholder: 'Ex. eurobond', oninput: (e) => { filters.q = e.target.value; filters.shown = 30; draw(); } });
    q.value = filters.q;
    draw();
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Le fil'), h('p', { class: 'lede' }, 'Les dix derniers jours, du plus récent au plus ancien. Trois mois pour la BCEAO et la BRVM, qui publient moins.'),
      h('div', { class: 'tools' }, chips, h('div', { class: 'filters' }, h('label', { class: 'field' }, 'Pays', country), h('label', { class: 'field' }, 'Thème', theme), h('label', { class: 'field' }, 'Média', media), h('label', { class: 'field' }, 'Mot cherché', q))), list);
  },

  medias() {
    const row = (s) => {
      const last = data.articles.find((a) => a.source === s.name);
      return h('li', { class: 'media' }, h('div', {}, h('h2', {}, s.name), h('p', {}, s.about)),
        h('div', {}, last ? [h('p', { class: 'meta' }, `${s.ok ? '' : 'Ne répond pas en ce moment. '}Dernier article, ${ago(last.time)}`), link(last)] : h('p', { class: 'meta' }, s.ok ? 'Rien de récent sur la finance.' : 'Ne répond pas en ce moment.')),
        h('div', { class: 'acts' }, last && h('a', { href: '#fil', onclick: () => { filters = { ...noFilter(), media: s.name }; } }, `Voir ses articles (${data.articles.filter((a) => a.source === s.name).length})`), ext(s.site, 'Ouvrir le site')));
    };
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Les médias'), h('p', { class: 'lede' }, `${data.sources.length} médias lus toutes les 30 minutes. L’app reprend le titre, un court extrait et le lien. Certains articles sont réservés aux abonnés du média.`), h('ul', {}, data.sources.map(row)));
  },

  coups() {
    const deals = dealsOf();
    return h('div', { class: 'wrap section wide' }, h('h1', {}, 'Les gros coups'),
      h('p', { class: 'lede' }, 'Rachats, levées de fonds, emprunts et investissements de plus de 5 milliards de FCFA, du plus gros au plus petit. Le montant est lu automatiquement dans le titre ou l’extrait : vérifie-le dans l’article.'),
      deals.length ? dealList(deals.slice(0, 40)) : empty('Pas de gros coup pour le moment', 'Aucune opération chiffrée dans les dix derniers jours.'));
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

  gardes() {
    return h('div', { class: 'wrap section' }, h('h1', {}, 'Gardés'), kept.length ? [h('p', { class: 'lede' }, 'Enregistrés sur cet appareil seulement.'), kept.map((a) => story(a, true))] : empty('Rien de gardé', 'Appuie sur « Garder » sous un article pour le retrouver ici, même hors connexion.'));
  },

  alertes() {
    if (STATIC) return h('div', { class: 'wrap section' }, h('h1', {}, 'Alertes'), h('p', { class: 'lede' }, 'Les notifications ne sont pas disponibles sur cette version du site.'));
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
let prefs = { daily: true, time: '07:00', deals: true, themes: [], words: [], ...load('alertes', {}) };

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
  const themes = Object.entries(THEMES).map(([id, n]) => [id, ...check(n, null, prefs.themes.includes(id))]);
  const words = h('input', { id: 'mots', value: prefs.words.join(', '), placeholder: 'Ex. CIMA, Sonatel, hévéa', autocomplete: 'off' });
  const collect = () => {
    prefs = { daily: daily.checked, time: time.value, tz: push.tz(), deals: deals.checked, themes: themes.filter(([, i]) => i.checked).map(([id]) => id), words: words.value.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 10) };
    save('alertes', prefs);
    return prefs;
  };
  const form = h('form', { class: 'alerts', onsubmit: async (e) => {
    e.preventDefault();
    const ok = await run(submit, () => (on ? push.savePrefs(collect()) : push.turnOn(collect())), on ? 'Réglages enregistrés.' : '');
    if (ok && !on) repaint();
  } },
    h('fieldset', {}, h('legend', {}, 'Chaque jour'), dailyRow, h('label', { class: 'field' }, 'Heure', time)),
    h('fieldset', {}, h('legend', {}, 'Dès que ça sort'), dealsRow, h('div', { class: 'checks' }, themes.map(([, , row]) => row)),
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

function render() {
  const id = Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'une';
  for (const a of document.querySelectorAll('#nav a, .bell')) a.hash === `#${id}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (!data && id !== 'gardes' && id !== 'alertes') {
    main.replaceChildren(h('div', { class: 'wrap section' }, failed
      ? empty('Les nouvelles ne chargent pas', 'Vérifie ta connexion, puis réessaie. Tes articles gardés restent lisibles.', retryButton())
      : [h('p', { class: 'meta', role: 'status' }, 'Chargement des nouvelles'), ...['82%', '60%', '94%', '70%', '88%'].map((w) => h('div', { class: 'sk', style: `width:${w}` }))]));
    return;
  }
  main.replaceChildren(...[views[id]()].flat());
}

function status() {
  const msg = data?.demo ? 'Démonstration : ces nouvelles et ces taux sont inventés.' : failed && data ? `Hors connexion : nouvelles de ${ago(data.updatedAt)}.`.replace('de il', "d'il").replace("de à l'instant", "d'à l'instant") : data && Date.now() - data.updatedAt > 6 * 36e5 ? 'Les sources ne répondent plus depuis plusieurs heures. Ces nouvelles peuvent dater.' : '';
  notice.textContent = msg; notice.hidden = !msg;
  document.getElementById('sources').replaceChildren(...(data?.sources ?? []).map((s) => h('li', {}, s.site ? ext(s.site, s.name) : s.name, ` : ${s.ok ? s.count === 0 ? 'rien de récent' : `${s.count} article${s.count > 1 ? 's' : ''} récent${s.count > 1 ? 's' : ''}` : 'ne répond pas'}`)));
}

async function refresh(force) {
  if (force) { failed = false; if (!data) render(); }
  const hadData = Boolean(data), before = data?.updatedAt;
  try {
    const res = await fetch(STATIC ? 'news.json' : '/api/news', STATIC ? { cache: 'no-cache' } : {});
    if (!res.ok) throw new Error(res.status);
    data = await res.json(); failed = false;
    if (!data.demo) save('dernier', data);
  } catch { failed = true; }
  status();
  // Pendant une saisie ou une lecture, on ne redessine pas l'écran sous les doigts.
  const busy = hadData && (/^(INPUT|SELECT)$/.test(document.activeElement?.tagName) || scrollY > 200 || location.hash === '#alertes' || (location.hash.length > 1 && location.hash !== '#une' && main.querySelector('details[open]')));
  if (force || !hadData || (data?.updatedAt !== before && !busy)) render();
}

addEventListener('hashchange', () => {
  if (location.hash === '#contenu') return;
  render(); scrollTo(0, 0); main.focus({ preventScroll: true });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && (!data || Date.now() - data.updatedAt > 30 * 6e4)) refresh(); });
addEventListener('online', () => refresh());

data = load('dernier', null);
status(); render(); refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(syncPush).catch(() => {});
