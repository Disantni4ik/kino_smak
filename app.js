const menuEl = document.querySelector('#menu');
const bar = document.querySelector('#orderBar');
const countEl = document.querySelector('#count');
const invitation = document.querySelector('#invitation');
const envelope = document.querySelector('#inviteEnvelope');
const chosen = new Map();
const controls = new Map();
const maxQuantity = 99;
let sending = false;
let toastTimer;

function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function render(menu) {
  menuEl.replaceChildren();
  controls.clear();
  if (!menu.length) {
    menuEl.innerHTML = '<div class="empty">Die Speisekarte ist noch leer. Bald gibt es hier leckere Snacks.</div>';
    return;
  }
  for (const group of menu) {
    const section = document.createElement('section');
    section.className = 'category';
    const heading = document.createElement('h2');
    heading.className = 'category-title';
    heading.textContent = group.category;
    section.append(heading);
    const items = document.createElement('div');
    items.className = 'items';
    for (const name of group.items) {
      const card = document.createElement('div');
      card.className = 'item';
      const label = document.createElement('span');
      label.className = 'item-label';
      label.textContent = name;
      const stepper = document.createElement('div');
      stepper.className = 'quantity-stepper';
      const minus = document.createElement('button');
      const value = document.createElement('output');
      const plus = document.createElement('button');
      minus.type = plus.type = 'button';
      minus.className = plus.className = 'quantity-button';
      minus.textContent = '\u2212';
      plus.textContent = '+';
      minus.setAttribute('aria-label', `${name}: Menge verringern`);
      plus.setAttribute('aria-label', `${name}: Menge erh\u00f6hen`);
      value.className = 'quantity-value';
      value.setAttribute('aria-label', `${name}: Menge`);
      minus.addEventListener('click', () => changeQuantity(name, -1));
      plus.addEventListener('click', () => changeQuantity(name, 1));
      stepper.append(minus, value, plus);
      card.append(label, stepper);
      if (!controls.has(name)) controls.set(name, []);
      controls.get(name).push({ card, value, minus, plus });
      updateControls(name);
      items.append(card);
    }
    section.append(items);
    menuEl.append(section);
  }
  updateOrderBar();
}

function changeQuantity(name, delta) {
  if (sending) return;
  const quantity = Math.min(maxQuantity, Math.max(0, (chosen.get(name) || 0) + delta));
  if (quantity) chosen.set(name, quantity); else chosen.delete(name);
  updateControls(name);
  updateOrderBar();
}

function updateControls(name) {
  const quantity = chosen.get(name) || 0;
  for (const { card, value, minus, plus } of controls.get(name) || []) {
    card.classList.toggle('selected', quantity > 0);
    value.textContent = quantity;
    minus.disabled = sending || quantity === 0;
    plus.disabled = sending || quantity >= maxQuantity;
  }
}

function updateOrderBar() {
  const total = [...chosen.values()].reduce((sum, quantity) => sum + quantity, 0);
  countEl.textContent = total;
  bar.hidden = total === 0;
}

fetch('/api/menu').then(r => r.json()).then(render).catch(() => {
  menuEl.textContent = 'Die Speisekarte konnte nicht geladen werden. Bitte lade die Seite neu.';
});

document.querySelector('#confirm').addEventListener('click', async e => {
  const button = e.currentTarget;
  if (!chosen.size || sending) return;
  sending = true;
  button.disabled = true;
  controls.forEach((_, name) => updateControls(name));
  button.firstChild.textContent = 'Wird gesendet … ';
  try {
    const items = [...chosen].map(([name, quantity]) => ({ name, quantity }));
    const r = await fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Die Bestellung konnte nicht gesendet werden.');
    chosen.clear();
    renderSelectionReset();
    toast('Geschafft! Die Bestellung ist unterwegs zu Telegram 💌');
  } catch (err) {
    toast(err.message);
  } finally {
    sending = false;
    controls.forEach((_, name) => updateControls(name));
    button.disabled = false;
    button.firstChild.textContent = 'Auswahl bestätigen ';
  }
});

document.querySelector('#openMenu').addEventListener('click', () => {
  try { localStorage.setItem('kino-invitation-opened', 'yes'); } catch (_) {}
  invitation.classList.add('leaving');
  document.body.classList.remove('invitation-open');
  setTimeout(() => { invitation.hidden = true; }, 520);
});

let showInvitation = true;
try { showInvitation = localStorage.getItem('kino-invitation-opened') !== 'yes'; } catch (_) {}
if (showInvitation) {
  invitation.hidden = false;
  const surprisePhoto = new Image();
  surprisePhoto.alt = 'Eine geheime Kino-Fotomail';
  surprisePhoto.src = '/images/secret/surprise-card.png';
  document.querySelector('#photoSurprise').prepend(surprisePhoto);
  document.body.classList.add('invitation-open');
  setTimeout(() => envelope.classList.add('opened'), 1050);
} else {
  invitation.hidden = true;
}

function renderSelectionReset() {
  controls.forEach((_, name) => updateControls(name));
  updateOrderBar();
}
