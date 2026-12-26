const menuEl = document.querySelector('#menu');
const bar = document.querySelector('#orderBar');
const countEl = document.querySelector('#count');
const invitation = document.querySelector('#invitation');
const envelope = document.querySelector('#inviteEnvelope');
const chosen = new Set();
let toastTimer;

function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function imagePath(name) {
  const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `/images/menu/${slug}.png`;
}

function render(menu) {
  menuEl.replaceChildren();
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
      const button = document.createElement('button');
      button.className = 'item';
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      const photo = document.createElement('img');
      photo.className = 'item-photo';
      photo.src = imagePath(name);
      photo.alt = '';
      photo.loading = 'lazy';
      photo.onerror = () => photo.remove();
      const row = document.createElement('span');
      row.className = 'item-row';
      const label = document.createElement('span');
      label.className = 'item-label';
      label.textContent = name;
      const check = document.createElement('span');
      check.className = 'item-check';
      check.textContent = '✓';
      row.append(label, check);
      button.append(photo, row);
      button.addEventListener('click', () => {
        if (chosen.has(name)) chosen.delete(name); else chosen.add(name);
        button.classList.toggle('selected', chosen.has(name));
        button.setAttribute('aria-pressed', chosen.has(name));
        countEl.textContent = chosen.size;
        bar.hidden = chosen.size === 0;
      });
      items.append(button);
    }
    section.append(items);
    menuEl.append(section);
  }
}

fetch('/api/menu').then(r => r.json()).then(render).catch(() => {
  menuEl.textContent = 'Die Speisekarte konnte nicht geladen werden. Bitte lade die Seite neu.';
});

document.querySelector('#confirm').addEventListener('click', async e => {
  const button = e.currentTarget;
  button.disabled = true;
  button.firstChild.textContent = 'Wird gesendet … ';
  try {
    const r = await fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [...chosen] }) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Die Bestellung konnte nicht gesendet werden.');
    chosen.clear();
    renderSelectionReset();
    toast('Geschafft! Die Bestellung ist unterwegs zu Telegram 💌');
  } catch (err) {
    toast(err.message);
  } finally {
    button.disabled = false;
    button.firstChild.textContent = 'Auswahl bestätigen ';
  }
});

document.querySelector('#openMenu').addEventListener('click', () => {
  invitation.classList.add('leaving');
  document.body.classList.remove('invitation-open');
  setTimeout(() => { invitation.hidden = true; }, 520);
});

document.body.classList.add('invitation-open');
setTimeout(() => envelope.classList.add('opened'), 1050);

function renderSelectionReset() {
  document.querySelectorAll('.item.selected').forEach(b => {
    b.classList.remove('selected');
    b.setAttribute('aria-pressed', 'false');
  });
  countEl.textContent = '0';
  bar.hidden = true;
}
