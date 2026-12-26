const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
// Load local settings from .env without a third-party package.
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}
const dataDir = process.env.MENU_DATA_DIR ? path.resolve(root, process.env.MENU_DATA_DIR) : root;
fs.mkdirSync(dataDir, { recursive: true });
const dataFile = path.join(dataDir, 'menu.json');
const sessions = new Set();
const initialMenu = [
  { category: 'Getr\u00e4nke', items: ['Cola', 'Wasser', 'Saft'] },
  { category: 'Snacks', items: ['Popcorn', 'Nachos', 'Schokolade'] },
];
if (!fs.existsSync(dataFile)) fs.writeFileSync(dataFile, JSON.stringify(initialMenu, null, 2), 'utf8');
const readMenu = () => JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
};
const bodyOf = req => new Promise((resolve, reject) => {
  let data = ''; req.on('data', chunk => { data += chunk; if (data.length > 100000) req.destroy(); });
  req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
});
const isAdmin = req => (req.headers.cookie || '').split(';').some(x => x.trim().startsWith('cinema_admin=') && sessions.has(x.trim().slice(13)));

function publicOrigin(req) {
  if (process.env.PUBLIC_URL) {
    try {
      const configured = new URL(process.env.PUBLIC_URL);
      if (configured.protocol === 'https:' || configured.protocol === 'http:') return configured.origin;
    } catch (_) {}
  }
  const host = String(process.env.RAILWAY_PUBLIC_DOMAIN || req.headers.host || 'localhost:3000');
  if (!/^(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\])(?::\d{1,5})?$/.test(host)) return 'https://localhost';
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
  const protocol = forwarded === 'https' || forwarded === 'http' ? forwarded : local ? 'http' : 'https';
  return `${protocol}://${host}`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/menu' && req.method === 'GET') return send(res, 200, readMenu());
    if (url.pathname === '/api/login' && req.method === 'POST') {
      const { password } = await bodyOf(req);
      if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) return send(res, 401, { error: 'Falsches Passwort' });
      const token = crypto.randomBytes(24).toString('hex'); sessions.add(token);
      res.setHeader('Set-Cookie', `cinema_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/menu' && req.method === 'PUT') {
      if (!isAdmin(req)) return send(res, 401, { error: 'Bitte zuerst anmelden' });
      const menu = await bodyOf(req);
      if (!Array.isArray(menu) || menu.length > 12 || menu.some(c => typeof c.category !== 'string' || !Array.isArray(c.items) || c.items.length > 40 || c.items.some(i => typeof i !== 'string'))) return send(res, 400, { error: 'Bitte u\u00fcberpr\u00fcfe die Speisekarte' });
      fs.writeFileSync(dataFile, JSON.stringify(menu, null, 2), 'utf8'); return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/order' && req.method === 'POST') {
      const { items } = await bodyOf(req);
      if (!Array.isArray(items) || !items.length || items.length > 80) return send(res, 400, { error: 'Bitte w\u00e4hle mindestens einen Artikel aus' });
      const quantities = new Map();
      for (const item of items) {
        const { name, quantity } = typeof item === 'string' ? { name: item, quantity: 1 } : (item || {});
        if (typeof name !== 'string' || !name.length || name.length > 100 || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return send(res, 400, { error: 'Bitte überprüfe die ausgewählten Mengen' });
        const total = (quantities.get(name) || 0) + quantity;
        if (total > 99) return send(res, 400, { error: 'Maximal 99 Stück pro Artikel' });
        quantities.set(name, total);
      }
      const allowed = new Set(readMenu().flatMap(c => c.items));
      if ([...quantities.keys()].some(name => !allowed.has(name))) return send(res, 400, { error: 'Die Speisekarte wurde aktualisiert. Bitte lade die Seite neu.' });
      if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return send(res, 503, { error: 'Telegram ist noch nicht eingerichtet. Bitte sag deinem Freund Bescheid.' });
      const message = `\ud83c\udfac Neue Bestellung:\n\n${[...quantities].map(([name, quantity]) => `\u2022 ${name} \u00d7 ${quantity}`).join('\n')}`;
      const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: message }) });
      if (!response.ok) return send(res, 502, { error: 'Die Bestellung konnte nicht gesendet werden. Bitte versuche es noch einmal.' });
      return send(res, 200, { ok: true });
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Nicht gefunden' });
    const file = url.pathname === '/admin' ? 'admin.html' : url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const publicFiles = new Set(['index.html', 'admin.html', 'style.css', 'app.js', 'admin.js']);
    const isPublicImage = /^images\/[a-zA-Z0-9_/-]+\.(png|jpe?g|webp|gif|svg)$/.test(file);
    if (!publicFiles.has(file) && !isPublicImage) return send(res, 404, 'Not found', 'text/plain');
    const full = path.resolve(root, file);
    if (!full.startsWith(root + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
    const ext = path.extname(full); const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return send(res, 404, 'Not found', 'text/plain');
    if (file === 'index.html') {
      const html = fs.readFileSync(full, 'utf8').replaceAll('__SHARE_IMAGE_URL__', `${publicOrigin(req)}/images/share-preview.png`);
      return send(res, 200, html, types['.html']);
    }
    send(res, 200, fs.readFileSync(full), types[ext] || 'application/octet-stream');
  } catch (e) { send(res, 500, { error: 'Ein Serverfehler ist aufgetreten' }); }
});
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log(`Kino & Knabberei l\u00e4uft auf http://localhost:${port}`));
