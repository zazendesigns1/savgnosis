// Adds a contact-form sender to MailerLite as a subscriber.
// Needs the env var MAILERLITE_API_KEY on the Vercel project.
// Optional: MAILERLITE_GROUP_ID to also put them in a specific group.

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const apiKey = process.env.MAILERLITE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'MailerLite is not configured' });
  }

  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }

  // Spam checks. Bots get a fake "ok" so they don't learn they were caught.
  const origin = String(req.headers.origin || req.headers.referer || '');
  const allowedOrigin = /^https:\/\/(savgnosis(-[a-z0-9-]+)?\.vercel\.app|(www\.)?savannahgnosis\.com)(\/|$)/i;
  if (origin && !allowedOrigin.test(origin)) {
    return res.status(403).json({ ok: false });
  }
  if (body.website) {
    return res.status(200).json({ ok: true }); // honeypot field was filled in
  }
  if (body.t !== undefined) {
    const elapsed = Number(body.t);
    if (!Number.isFinite(elapsed) || elapsed < 3000) {
      return res.status(200).json({ ok: true }); // submitted faster than a person could
    }
  }

  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || '').trim().slice(0, 100);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ ok: false, error: 'Invalid email' });
  }

  const payload = { email, fields: {} };
  if (name) payload.fields.name = name;
  if (process.env.MAILERLITE_GROUP_ID) payload.groups = [process.env.MAILERLITE_GROUP_ID];

  try {
    const r = await fetch('https://connect.mailerlite.com/api/subscribers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: 'Bearer ' + apiKey,
      },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const text = await r.text();
      console.error('MailerLite error', r.status, text.slice(0, 500));
      return res.status(502).json({ ok: false });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('MailerLite request failed', err);
    return res.status(502).json({ ok: false });
  }
};
