// Local stand-in for the JejakBandung and LokaCerita APIs, for testing the partner UI while
// their servers are down. Development only: it is never bundled into the app.
//
//   npm run mock:partners            all partners answer
//   npm run mock:partners -- slow    every answer waits 6 s (longer than the app's 4 s timeout)
//   npm run mock:partners -- error   every answer is 502
//   npm run mock:partners -- empty   places load, no visitor tips anywhere
//   npm run mock:partners -- jb-down JejakBandung 502, LokaCerita answers
//   npm run mock:partners -- lc-down LokaCerita 502, JejakBandung answers
//
// Point the app at it in mobile/.env.local (phone and laptop on the same Wi-Fi), then restart Expo:
//   EXPO_PUBLIC_JEJAKBANDUNG_BASE_URL=http://<laptop LAN IP>:4010/jb
//   EXPO_PUBLIC_LOKACERITA_BASE_URL=http://<laptop LAN IP>:4010/lc
// The key variables only need to be non-empty; the mock does not check their value.

const http = require('http');
const os = require('os');
const path = require('path');
const data = require(path.join(__dirname, 'partner-mock-data.json'));

const PORT = Number(process.env.MOCK_PORT) || 4010;
const SLOW_MS = 6000;
const MODES = ['ok', 'slow', 'error', 'empty', 'jb-down', 'lc-down'];
const mode = process.argv[2] || 'ok';
if (!MODES.includes(mode)) {
  console.error(`Unknown mode "${mode}". Use one of: ${MODES.join(', ')}`);
  process.exit(1);
}

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    // Lets the Expo web build call the mock too.
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'X-API-Key, Content-Type',
  });
  res.end(JSON.stringify(body));
}

function page(items, perPage) {
  return { page: 1, perPage, totalItems: items.length, totalPages: 1, items };
}

function route(url) {
  const failing =
    mode === 'error' ||
    (mode === 'jb-down' && url.pathname.startsWith('/jb/')) ||
    (mode === 'lc-down' && url.pathname.startsWith('/lc/'));
  if (failing) return [502, { message: 'Mock: partner unavailable' }];

  if (url.pathname === '/jb/places') {
    const perPage = Number(url.searchParams.get('perPage')) || 30;
    return [200, page(data.places.slice(0, perPage), perPage)];
  }
  if (url.pathname === '/jb/reviews') {
    // The app sends filter=(place="ID" && terverifikasi=true); only those two parts are read.
    const filter = url.searchParams.get('filter') || '';
    const place = (filter.match(/place="([^"]*)"/) || [])[1];
    const verifiedOnly = /terverifikasi\s*=\s*true/.test(filter);
    const perPage = Number(url.searchParams.get('perPage')) || 30;
    const items =
      mode === 'empty'
        ? []
        : data.sampleReviews.filter((r) => r.place === place && (!verifiedOnly || r.terverifikasi === true));
    return [200, page(items.slice(0, perPage), perPage)];
  }
  if (url.pathname === '/lc/locations') {
    const city = url.searchParams.get('city');
    return [200, { items: data.locations.filter((l) => !city || l.cityId === city) }];
  }
  return [404, { message: 'Mock: unknown path' }];
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const [status, body] = route(url);
  console.log(`${new Date().toLocaleTimeString()} ${req.method} ${url.pathname}${url.search} -> ${status}`);
  if (mode === 'slow') setTimeout(() => send(res, status, body), SLOW_MS);
  else send(res, status, body);
});

server.listen(PORT, '0.0.0.0', () => {
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
  console.log(`Partner mock (${mode}) on port ${PORT}. Sample tips are labelled "Contoh".`);
  for (const ip of lan) console.log(`  EXPO_PUBLIC_JEJAKBANDUNG_BASE_URL=http://${ip}:${PORT}/jb\n  EXPO_PUBLIC_LOKACERITA_BASE_URL=http://${ip}:${PORT}/lc`);
});
