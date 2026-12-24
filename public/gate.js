// L'entrée : connexion, inscription, mot de passe oublié. Rien d'autre n'est visible sans compte.
import * as id from './identity.js';

// Les messages du service arrivent en anglais : on dit ce qui se passe et quoi faire.
function explain(e) {
  const m = String(e?.message ?? '').toLowerCase(), s = e?.status;
  if (s === 429 || /rate|limit|too many/.test(m)) return 'Trop de demandes en peu de temps. Attends 15 minutes, puis réessaie.';
  if (/not confirmed/.test(m)) return 'Ton adresse n’est pas encore confirmée. Ouvre l’e-mail reçu et appuie sur le lien.';
  if (/no user|invalid.*password|invalid_grant|invalid login/.test(m)) return 'Adresse ou mot de passe incorrect.';
  if (/already|registered/.test(m)) return 'Un compte existe déjà avec cette adresse. Connecte-toi, ou demande un nouveau mot de passe.';
  if (/signups? not allowed|disabled/.test(m)) return 'Les inscriptions sont fermées. Demande une invitation au responsable de l’app.';
  if (/token|expired/.test(m)) return 'Ce lien a expiré ou a déjà servi. Demandes-en un nouveau.';
  if (s === 404) return 'La connexion par e-mail n’est pas encore activée sur ce site.';
  if (!s || s >= 500) return 'Le service de connexion ne répond pas. Vérifie ta connexion internet, puis réessaie.';
  return 'Ça n’a pas marché. Vérifie ton adresse et réessaie.';
}

const MODES = {
  login: { title: 'Connexion', button: 'Entrer', wait: 'Connexion en cours', fields: ['email', 'current'] },
  signup: { title: 'Créer un compte', button: 'Créer mon compte', wait: 'Création en cours', fields: ['email', 'new'], note: 'Tu recevras un e-mail pour confirmer ton adresse.' },
  forgot: { title: 'Mot de passe oublié', button: 'Recevoir le lien', wait: 'Envoi en cours', fields: ['email'], note: 'On t’envoie un lien pour en choisir un autre.' },
  reset: { title: 'Nouveau mot de passe', button: 'Enregistrer et entrer', wait: 'Enregistrement', fields: ['new'] },
  invite: { title: 'Bienvenue', button: 'Enregistrer et entrer', wait: 'Enregistrement', fields: ['new'], note: 'Choisis un mot de passe pour ouvrir ton compte.' },
};

export function gate({ h, mode = 'login', token, message = '', email = '', onEnter }) {
  const root = h('div', { class: 'gate' });
  const side = h('div', { class: 'gate-side' },
    h('p', { class: 'gate-brand' }, h('img', { src: 'icons/icon.svg', width: 44, height: 44, alt: '' }), 'Actualité Fin'),
    h('h1', {}, 'Qui finance quoi en Afrique, et à quel prix'),
    h('ul', {}, ['Titrisations, prêts syndiqués, sukuk et financements de projet, avec le taux et la durée quand ils sont publiés', 'Notations de Bloomfield, Moody’s, Fitch et S&P', 'Actualité de l’UMOA et de l’Afrique, expliquée et convertie en FCFA'].map((t) => h('li', {}, t))));
  const box = h('div', { class: 'gate-form' });
  root.append(side, box);

  const show = (name, info = '') => {
    const m = MODES[name];
    const out = h('p', { class: 'gate-error', role: 'alert' }), said = h('p', { class: 'gate-info', role: 'status' }, info);
    const mail = h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'username', inputmode: 'email', required: true, placeholder: 'prenom@exemple.com' });
    mail.value = email;
    const pass = h('input', { id: 'passe', name: 'password', type: 'password', required: true, minlength: m.fields.includes('new') ? 10 : null, autocomplete: m.fields.includes('new') ? 'new-password' : 'current-password' });
    const peek = h('button', { type: 'button', class: 'peek', 'aria-pressed': 'false', onclick: () => { const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; peek.textContent = on ? 'Masquer' : 'Afficher'; peek.setAttribute('aria-pressed', String(on)); } }, 'Afficher');
    const btn = h('button', { class: 'btn', type: 'submit' }, m.button);
    const go = async (e) => {
      e.preventDefault(); email = mail.value.trim();
      btn.disabled = true; btn.textContent = m.wait; out.textContent = ''; said.textContent = '';
      try {
        if (name === 'login') { await id.enter(email, pass.value); return onEnter(); }
        if (name === 'reset') { await id.newPassword(pass.value); return onEnter(); }
        if (name === 'invite') { await id.acceptWith(token, pass.value); return onEnter(); }
        if (name === 'signup') { if (await id.register(email, pass.value)) return onEnter(); return sent('Confirme ton adresse', `Un e-mail est parti vers ${email}. Ouvre-le et appuie sur le lien : tu entreras directement.`); }
        await id.forgot(email); sent('Regarde tes e-mails', `Si un compte existe pour ${email}, un lien vient de partir. Il sert à choisir un nouveau mot de passe.`);
      } catch (err) { out.textContent = explain(err); }
      btn.disabled = false; btn.textContent = m.button;
    };
    const swap = (to, text) => h('button', { type: 'button', class: 'textbtn', onclick: () => { email = mail.value.trim(); show(to); } }, text);
    box.replaceChildren(h('form', { onsubmit: go },
      h('h2', {}, m.title), m.note ? h('p', { class: 'lede' }, m.note) : '', said,
      m.fields.includes('email') ? h('label', { class: 'field' }, 'Adresse e-mail', mail) : '',
      m.fields.some((f) => f !== 'email') ? h('div', { class: 'field' }, h('label', { for: 'passe' }, m.fields.includes('new') ? 'Mot de passe, 10 caractères au moins' : 'Mot de passe'), h('div', { class: 'pass' }, pass, peek)) : '',
      out, btn,
      h('div', { class: 'gate-links' }, name === 'login' ? [swap('signup', 'Créer un compte'), swap('forgot', 'Mot de passe oublié')] : ['signup', 'forgot'].includes(name) ? swap('login', 'J’ai déjà un compte') : ''),
      h('p', { class: 'small' }, 'Ton adresse sert seulement à ouvrir l’app. Elle n’est ni affichée ni partagée.')));
    if (matchMedia('(min-width:900px)').matches) (m.fields.includes('email') ? mail : pass).focus();
  };
  const sent = (title, text) => { box.replaceChildren(h('div', { role: 'status' }, h('h2', {}, title), h('p', { class: 'lede' }, text), h('p', { class: 'lede' }, 'Rien reçu après quelques minutes ? Regarde dans les courriers indésirables.'), h('button', { class: 'ghost', type: 'button', onclick: () => show('login') }, 'Revenir à la connexion'))); };
  show(mode, message);
  return root;
}
export { explain };
