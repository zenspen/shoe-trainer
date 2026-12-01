// Shoe Trainer Worker: serves the static app and a small feedback API backed by D1.
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (v, n) => (v == null || v === '' ? null : String(v).slice(0, n));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/feedback') {
      if (req.method === 'POST') {
        let b;
        try { b = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
        if (b.website) return json({ ok: true }); // honeypot: bots fill hidden fields
        const message = String(b.message || '').trim().slice(0, 4000);
        if (!message) return json({ error: 'Message is empty' }, 400);
        const rating = Number.isInteger(b.rating) && b.rating >= 1 && b.rating <= 5 ? b.rating : null;
        const level = Number.isInteger(b.level) ? b.level : null;
        await env.DB.prepare(
          'INSERT INTO feedback (name, kind, rating, message, level, settings, device) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).bind(clip(b.name, 60), clip(b.kind, 20), rating, message, level, clip(b.settings, 1000), clip(b.device, 200)).run();
        return json({ ok: true });
      }
      if (req.method === 'GET') {
        if (!(await isAdmin(req, env))) return json({ error: 'Wrong key' }, 401);
        const { results } = await env.DB.prepare('SELECT * FROM feedback ORDER BY id DESC LIMIT 1000').all();
        return json({ items: results });
      }
      return json({ error: 'Method not allowed' }, 405);
    }
    if (url.pathname === '/api/leaderboard' && req.method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT display, net, bank, level, hands, graded, correct, checks, exact, drill_ms, updated_at FROM players ORDER BY net DESC LIMIT 200'
      ).all();
      return json({ players: results });
    }
    if (url.pathname === '/api/player' && req.method === 'POST') return player(req, env);
    if (url.pathname === '/api/ping' && req.method === 'POST') return ping(req, env);
    if (url.pathname === '/api/stats' && req.method === 'GET') {
      if (!(await isAdmin(req, env))) return json({ error: 'Wrong key' }, 401);
      return stats(env);
    }
    return env.ASSETS.fetch(req);
  },
};

// ---------- leaderboard players: username + 4-digit PIN ----------
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const hashPin = async (salt, pin) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)));
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const PUBLIC = 'display, net, bank, level, hands, graded, correct, checks, exact, drill_ms';

async function player(req, env) {
  let b;
  try { b = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const display = String(b.username || '').trim().replace(/\s+/g, ' ');
  const pin = String(b.pin || '');
  if (!/^[A-Za-z0-9 _.-]{3,16}$/.test(display)) return json({ error: 'Username: 3–16 letters, numbers, spaces, _ . -' }, 400);
  if (!/^\d{4}$/.test(pin)) return json({ error: 'PIN must be 4 digits' }, 400);
  const uname = display.toLowerCase();
  const now = Date.now();
  let row = await env.DB.prepare('SELECT * FROM players WHERE uname = ?').bind(uname).first();

  if (!row) {
    if (b.action !== 'join') return json({ error: 'Player not found' }, 404);
    const salt = hex(crypto.getRandomValues(new Uint8Array(12)));
    await env.DB.prepare('INSERT INTO players (uname, display, salt, pin_hash, updated_at) VALUES (?, ?, ?, ?, datetime(\'now\'))')
      .bind(uname, display, salt, await hashPin(salt, pin)).run();
    if (b.stats) await saveStats(env, uname, b.stats);
    row = await env.DB.prepare(`SELECT ${PUBLIC} FROM players WHERE uname = ?`).bind(uname).first();
    return json({ ok: true, created: true, player: row });
  }

  if (row.locked_until > now) return json({ error: 'Too many wrong PINs. Try again in a few minutes.' }, 429);
  if ((await hashPin(row.salt, pin)) !== row.pin_hash) {
    const fails = row.fails + 1;
    await env.DB.prepare('UPDATE players SET fails = ?, locked_until = ? WHERE uname = ?')
      .bind(fails >= 8 ? 0 : fails, fails >= 8 ? now + 15 * 60 * 1000 : 0, uname).run();
    return json({ error: b.action === 'join' ? 'That username is taken (or the PIN is wrong)' : 'Wrong PIN' }, 401);
  }
  if (row.fails) await env.DB.prepare('UPDATE players SET fails = 0 WHERE uname = ?').bind(uname).run();
  if (b.stats) await saveStats(env, uname, b.stats);
  const out = await env.DB.prepare(`SELECT ${PUBLIC} FROM players WHERE uname = ?`).bind(uname).first();
  return json({ ok: true, player: out });
}

async function saveStats(env, uname, s) {
  const graded = Math.round(num(s.graded, 0, 1e7)), checks = Math.round(num(s.checks, 0, 1e6));
  await env.DB.prepare(
    'UPDATE players SET net = ?, bank = ?, level = ?, hands = ?, graded = ?, correct = ?, checks = ?, exact = ?, drill_ms = ?, updated_at = datetime(\'now\') WHERE uname = ?'
  ).bind(
    Math.round(num(s.net, -1e8, 1e8) * 100) / 100, Math.round(num(s.bank, 0, 1e8) * 100) / 100,
    Math.round(num(s.level, 1, 10)), Math.round(num(s.hands, 0, 1e7)),
    graded, Math.min(graded, Math.round(num(s.correct, 0, 1e7))),
    checks, Math.min(checks, Math.round(num(s.exact, 0, 1e6))),
    s.drill_ms ? Math.round(num(s.drill_ms, 1000, 36e5)) : null, uname
  ).run();
}

// ---------- anonymous usage: one random id per phone, no personal data ----------
async function isAdmin(req, env) {
  const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'admin_key'").first();
  return !!row && req.headers.get('x-admin-key') === row.value;
}
const etDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

async function ping(req, env) {
  let b;
  try { b = JSON.parse(await req.text()); } catch { return json({ error: 'Bad request' }, 400); } // sendBeacon posts text/plain
  const device = String(b.d || '');
  if (!/^[a-z0-9-]{8,40}$/i.test(device)) return json({ error: 'Bad id' }, 400);
  const day = etDay(), inst = b.inst ? 1 : 0;
  const n = Math.round(num(b.n, 0, 500));
  await env.DB.prepare(
    'INSERT INTO devices (device, first_day, src, installed, last_day) VALUES (?, ?, ?, ?, ?) ' +
    'ON CONFLICT(device) DO UPDATE SET last_day = excluded.last_day, installed = MAX(installed, excluded.installed)'
  ).bind(device, day, clip(b.src, 40), inst, day).run();
  const col = b.ev === 'hands' ? 'hands' : b.ev === 'drill' ? 'drills' : 'opens';
  const inc = col === 'opens' ? 1 : n;
  await env.DB.prepare(
    `INSERT INTO daily (day, device, ${col}) VALUES (?, ?, ?) ON CONFLICT(day, device) DO UPDATE SET ${col} = ${col} + excluded.${col}`
  ).bind(day, device, inc).run();
  return json({ ok: true });
}

async function stats(env) {
  const today = etDay(), since = etDay(new Date(Date.now() - 20 * 864e5));
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then(r => r.results);
  const [tot, active, fresh, back, spread, srcs, players, fb] = await Promise.all([
    q('SELECT COUNT(*) devices, COALESCE(SUM(installed),0) installed FROM devices'),
    q('SELECT day, COUNT(*) active, SUM(hands) hands, SUM(drills) drills FROM daily WHERE day >= ? GROUP BY day ORDER BY day', since),
    q('SELECT first_day day, COUNT(*) n FROM devices WHERE first_day >= ? GROUP BY first_day', since),
    q('SELECT d.day, COUNT(*) n FROM daily d JOIN devices v ON v.device = d.device WHERE d.day >= ? AND v.first_day < d.day GROUP BY d.day', since),
    q('SELECT c days, COUNT(*) n FROM (SELECT device, COUNT(*) c FROM daily GROUP BY device) GROUP BY c ORDER BY c'),
    q("SELECT COALESCE(src, 'direct') src, COUNT(*) n FROM devices GROUP BY 1 ORDER BY n DESC LIMIT 12"),
    q('SELECT COUNT(*) n FROM players'),
    q('SELECT COUNT(*) n FROM feedback'),
  ]);
  const wk = await q('SELECT COUNT(DISTINCT device) n FROM daily WHERE day >= ?', etDay(new Date(Date.now() - 6 * 864e5)));
  return json({ today, totals: tot[0], week: wk[0].n, active, fresh, back, spread, srcs, players: players[0].n, feedback: fb[0].n });
}
