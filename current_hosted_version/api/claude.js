const PROD_ORIGIN = 'https://basic-journal.vercel.app';
const PREVIEW_ORIGIN_RE = /^https:\/\/basic-journal(?:-[a-z0-9-]+)+\.vercel\.app$/;
const MAX_MESSAGES = 20;
const MAX_BODY_BYTES = 50 * 1024;
const ALLOWED_ROLES = new Set(['user', 'assistant']);

// Best-effort rate limit: per-serverless-instance memory only (does not share state across instances or cold starts)
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 10;
const rateLimitStore = new Map();

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (origin === PROD_ORIGIN || PREVIEW_ORIGIN_RE.test(origin)) return true;
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return true;
  if (process.env.VERCEL_BRANCH_URL && origin === `https://${process.env.VERCEL_BRANCH_URL}`) return true;
  return false;
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  const allowed = isAllowedOrigin(origin);
  if (origin && allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  return allowed;
}

function checkRateLimit(req) {
  const now = Date.now();
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || req.socket?.remoteAddress || 'unknown';

  if (rateLimitStore.size > 1000) {
    for (const [key, entry] of rateLimitStore.entries()) {
      if (now >= entry.resetAt) rateLimitStore.delete(key);
    }
  }

  const current = rateLimitStore.get(ip);
  if (!current || now >= current.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_LIMIT_MAX) {
    return false;
  }
  current.count += 1;
  return true;
}

export default async function handler(req, res) {
  const originAllowed = applyCors(req, res);

  if (req.method === 'OPTIONS') {
    return originAllowed ? res.status(204).end() : res.status(403).json({ error: 'Origin not allowed' });
  }

  if (!originAllowed) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  if (req.method !== 'POST') return res.status(405).end();

  if (!checkRateLimit(req)) {
    return res.status(429).json({ error: 'Rate limit exceeded. Maximum 10 requests per minute.' });
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }

  const serializedSize = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
  if (serializedSize > MAX_BODY_BYTES) {
    return res.status(400).json({ error: 'Request payload exceeds 50KB limit' });
  }

  const { messages } = req.body;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return res.status(400).json({ error: 'messages must be an array of 1 to 20 items' });
  }

  const cleanMessages = [];
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (!msg || typeof msg !== 'object' || !ALLOWED_ROLES.has(msg.role) || typeof msg.content !== 'string') {
      return res.status(400).json({ error: 'Each message must have role (user|assistant) and string content' });
    }
    cleanMessages.push({ role: msg.role, content: msg.content });
  }

  // KEY GUARD — fail fast with clear actionable message
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({
      error: 'ANTHROPIC_API_KEY environment variable is not set in Vercel. Go to Project Settings \u2192 Environment Variables \u2192 add ANTHROPIC_API_KEY, then redeploy.'
    });
  }

  try {
    const sysPrompt = "You are a ruthless but constructive trading coach.\nAnalyze this trader's data and identify:\n(1) top 3 recurring mistakes with specific evidence from the trades,\n(2) which setups are profitable vs which they should stop doing,\n(3) one specific rule they must add to their system immediately.\nBe direct. No fluff. Use bullet points. Reference specific trades by ticker and date.";

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1000,
        system: sysPrompt,
        messages: cleanMessages
      })
    });

    const data = await response.json();
    // Pass through full response including Anthropic error objects
    return res.status(response.ok ? 200 : response.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
