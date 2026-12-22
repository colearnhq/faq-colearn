const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { UAParser } = require('ua-parser-js');

const supabase = createClient(process.env.SUPABASE_BASE_URL, process.env.SUPABASE_ANON_KEY, {
  db: { schema: process.env.SUPABASE_SCHEMA || 'faq' },
});

const VALID_OUTCOMES = ['opened', 'viewed', 'viewed_category', 'solved', 'not_solved', 'no_response', 'wa_click'];

// Topics (FAQ inside Live Chat) rows are sent by Odoo, not by the visitor's browser. Odoo proves
// itself with a shared secret; only then are user_id and the forwarded client details accepted.
const PLATFORMS = ['web', 'visitor', 'mobile android', 'mobile ios', 'mobile app'];

function secretMatches(given) {
  const expected = process.env.TOPICS_LOG_SECRET;
  if (!expected || typeof given !== 'string') return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};

  if (!body.session_id || !VALID_OUTCOMES.includes(body.outcome)) {
    res.status(400).json({ error: 'session_id and a valid outcome are required' });
    return;
  }

  const secret = req.headers['x-topics-secret'];
  const fromTopics = secret !== undefined;
  if (fromTopics && (!secretMatches(secret) || !PLATFORMS.includes(body.page_url))) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  // For Topics rows the request comes from the Odoo server: the visitor's details are in the
  // body, and Vercel's geo headers would describe Odoo, so they are left empty.
  const userAgent = (fromTopics ? body.user_agent : req.headers['user-agent']) || '';
  const acceptLanguage = (fromTopics ? body.accept_language : req.headers['accept-language']) || null;
  const geo = name => (fromTopics ? null : req.headers[name] || null);
  const ua = new UAParser(userAgent).getResult();
  const forwardedFor = req.headers['x-forwarded-for'];
  const ip = fromTopics
    ? body.ip_address || null
    : forwardedFor ? forwardedFor.split(',')[0].trim() : req.socket?.remoteAddress || null;

  const row = {
    session_id: body.session_id,
    category: body.category || null,
    question: body.question || null,
    outcome: body.outcome,
    processing_time_seconds: Number.isFinite(body.processing_time) ? body.processing_time : null,
    page_url: body.page_url || null,
    breadcrumb: Array.isArray(body.breadcrumb) ? body.breadcrumb : null,

    ip_address: ip,
    country: geo('x-vercel-ip-country'),
    region: geo('x-vercel-ip-country-region'),
    city: geo('x-vercel-ip-city') ? decodeURIComponent(geo('x-vercel-ip-city')) : null,
    timezone: geo('x-vercel-ip-timezone'),
    user_agent: userAgent || null,
    browser: ua.browser.name || null,
    browser_version: ua.browser.version || null,
    os: ua.os.name || null,
    os_version: ua.os.version || null,
    device_type: ua.device.type || 'desktop',
    accept_language: acceptLanguage,
  };
  // Only set for Topics, so web FAQ logging does not depend on the new column.
  if (fromTopics && body.user_id) row.user_id = String(body.user_id);

  const { error } = await supabase.from('faq_logs').insert(row);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.status(204).end();
};
