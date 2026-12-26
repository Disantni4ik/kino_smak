const form = document.querySelector('#loginForm');
const editor = document.querySelector('#editor');
const categoriesEl = document.querySelector('#categories');
function addCategory(category = { category: '', items: [''] }) {
  const wrap = document.createElement('section'); wrap.className = 'editor-category';
  const label = document.createElement('label'); label.className = 'admin-label'; label.textContent = 'Kategoriename';
  const title = document.createElement('input'); title.className = 'admin-input category-name'; title.value = category.category; title.placeholder = 'Zum Beispiel: Getränke'; wrap.append(label, title);
  const rows = document.createElement('div'); rows.className = 'item-rows';
  (category.items.length ? category.items : ['']).forEach(name => rows.append(makeItemRow(name)));
  const add = document.createElement('button'); add.type = 'button'; add.className = 'add-button add-item'; add.textContent = '＋ Artikel hinzufügen'; add.onclick = () => rows.append(makeItemRow(''));
  const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-category'; remove.textContent = 'Kategorie löschen'; remove.onclick = () => wrap.remove();
  wrap.append(rows, add, remove); categoriesEl.append(wrap);
}
function makeItemRow(value) { const row = document.createElement('div'); row.className = 'item-edit-row'; const input = document.createElement('input'); input.className = 'admin-input item-name'; input.value = value; input.placeholder = 'Artikelname'; const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-button'; remove.textContent = '×'; remove.setAttribute('aria-label', 'Artikel löschen'); remove.onclick = () => row.remove(); row.append(input, remove); return row; }
form.addEventListener('submit', async e => { e.preventDefault(); const error = document.querySelector('#loginError'); error.textContent = '';
  try { const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: document.querySelector('#password').value }) }); const d = await r.json(); if (!r.ok) throw Error(d.error); const menu = await fetch('/api/menu').then(x => x.json()); categoriesEl.replaceChildren(); menu.forEach(addCategory); form.hidden = true; editor.hidden = false; }
  catch (err) { error.textContent = err.message; }
});
document.querySelector('#addCategory').onclick = () => addCategory();
document.querySelector('#save').onclick = async e => { const button = e.currentTarget; button.disabled = true; document.querySelector('#saveMessage').textContent = '';
  const menu = [...categoriesEl.querySelectorAll('.editor-category')].map(section => ({ category: section.querySelector('.category-name').value.trim(), items: [...section.querySelectorAll('.item-name')].map(i => i.value.trim()).filter(Boolean) })).filter(c => c.category && c.items.length);
  try { const r = await fetch('/api/menu', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(menu) }); const d = await r.json(); if (!r.ok) throw Error(d.error); document.querySelector('#saveMessage').style.color = '#41845a'; document.querySelector('#saveMessage').textContent = 'Speisekarte gespeichert ✨'; }
  catch (err) { document.querySelector('#saveMessage').style.color = ''; document.querySelector('#saveMessage').textContent = err.message; }
  finally { button.disabled = false; }
};
