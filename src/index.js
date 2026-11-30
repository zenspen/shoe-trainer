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
        const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'admin_key'").first();
        if (!row || req.headers.get('x-admin-key') !== row.value) return json({ error: 'Wrong key' }, 401);
        const { results } = await env.DB.prepare('SELECT * FROM feedback ORDER BY id DESC LIMIT 1000').all();
        return json({ items: results });
      }
      return json({ error: 'Method not allowed' }, 405);
    }
    return env.ASSETS.fetch(req);
  },
};
