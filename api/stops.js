// Server-side proxy for the national bus stop location dataset (data.go.kr / odcloud).
// The service key is read from the encrypted Vercel env var DATA_GO_KR_KEY and never sent to the browser.
// Supports paging (page, perPage up to 1000) and odcloud condition filters such as cond[위도::GTE]=37.4.
const UPSTREAM = 'https://api.odcloud.kr/api/15067528/v1/uddi:ed6af349-4869-4c9a-82e1-82ecc32c686e';
const COND_KEY = /^cond\[[^\]]{1,40}\]$/;

export default async function handler(req, res) {
  const key = process.env.DATA_GO_KR_KEY;
  if (!key) {
    res.status(500).json({ error: 'DATA_GO_KR_KEY is not set' });
    return;
  }
  const url = new URL(UPSTREAM);
  const page = Math.max(1, Number(req.query.page) || 1);
  const perPage = Math.min(1000, Math.max(1, Number(req.query.perPage) || 10));
  url.searchParams.set('page', String(page));
  url.searchParams.set('perPage', String(perPage));
  url.searchParams.set('returnType', 'JSON');
  for (const [name, value] of Object.entries(req.query)) {
    if (COND_KEY.test(name) && typeof value === 'string' && value.length <= 60) {
      url.searchParams.set(name, value);
    }
  }
  url.searchParams.set('serviceKey', key);
  try {
    const upstream = await fetch(url);
    const body = await upstream.text();
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.status(upstream.status).send(body);
  } catch (err) {
    res.status(502).json({ error: 'Upstream request failed' });
  }
}
