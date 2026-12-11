import pg from 'pg';

let pool;
const getPool = () => (pool ??= new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: true },
  max: 2,
}));

const toRad = d => d * Math.PI / 180;
function distanceM(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
          + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

export default async function handler(req, res) {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  const r = Math.min(3000, Math.max(100, Number(req.query.r) || 1000));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
      lat < 33 || lat > 39 || lng < 124 || lng > 132) {
    res.status(400).json({ error: 'lat and lng must be inside Korea' });
    return;
  }
  const dLat = r / 111000;
  const dLng = r / (111000 * Math.cos(toRad(lat)));
  try {
    const { rows } = await getPool().query(
      `SELECT "정류장번호" AS id, "정류장명" AS name, lat, lng
         FROM kr_transit.bus_stops
        WHERE lat BETWEEN $1 AND $2 AND lng BETWEEN $3 AND $4`,
      [lat - dLat, lat + dLat, lng - dLng, lng + dLng]
    );
    const stops = rows
      .map(s => ({ ...s, distance_m: Math.round(distanceM(lat, lng, s.lat, s.lng)) }))
      .filter(s => s.distance_m <= r)
      .sort((a, b) => a.distance_m - b.distance_m)
      .slice(0, 5);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ origin: { lat, lng }, radius_m: r, stops });
  } catch (err) {
    res.status(500).json({ error: 'database query failed' });
  }
}
