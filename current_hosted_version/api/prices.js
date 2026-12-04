const SYMBOL_RE = /^[A-Za-z0-9.\-=^]{1,20}$/;
const PERIOD_RE = /^\d{1,12}$/;
const ALLOWED_INTERVALS = new Set(['1m', '2m', '5m', '15m', '30m', '60m', '90m', '1h', '1d', '5d', '1wk', '1mo', '3mo']);

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { url: rawUrl, symbol, period1, period2, interval = '1d' } = req.query;

  if (rawUrl !== undefined) {
    return res.status(400).json({ error: 'Arbitrary url parameter is not allowed' });
  }

  if (typeof symbol !== 'string' || !SYMBOL_RE.test(symbol)) {
    return res.status(400).json({ error: 'Invalid or missing symbol parameter' });
  }

  if (period1 !== undefined && (typeof period1 !== 'string' || !PERIOD_RE.test(period1))) {
    return res.status(400).json({ error: 'Invalid period1 parameter' });
  }
  if (period2 !== undefined && (typeof period2 !== 'string' || !PERIOD_RE.test(period2))) {
    return res.status(400).json({ error: 'Invalid period2 parameter' });
  }
  if (typeof interval !== 'string' || !ALLOWED_INTERVALS.has(interval)) {
    return res.status(400).json({ error: 'Invalid interval parameter' });
  }

  const params = new URLSearchParams();
  if (period1) params.append('period1', period1);
  if (period2) params.append('period2', period2);
  params.append('interval', interval);
  params.append('includePrePost', 'false');
  params.append('events', 'div|split');

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${params.toString()}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
        'Accept': 'application/json,text/plain,*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    });

    if (!response.ok) {
      // Return error status and body if Yahoo returns an error (e.g. 404 for invalid symbol)
      const errData = await response.json().catch(() => ({}));
      return res.status(response.status).json({ error: `Yahoo API error: ${response.status}`, details: errData });
    }

    const data = await response.json();

    // Mimic AllOrigins format: { contents: "stringified_json" }
    // This maintains backward compatibility with the existing client logic.
    return res.status(200).json({
      contents: JSON.stringify(data)
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      return res.status(504).json({ error: 'Upstream Yahoo API request timed out' });
    }
    console.error('Fetch error:', error);
    return res.status(500).json({ error: error.message });
  } finally {
    clearTimeout(timeoutId);
  }
}
