const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const DATA_DIR = process.env.DATA_DIR || './data';
const STORE_FILE = path.join(DATA_DIR, 'store.json');

// Ensure data directory exists
fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
};

// Allowed static files (only serve what we ship)
const STATIC_ROOT = __dirname;
const STATIC_FILES = new Set(['index.html', 'app.js', 'style.css']);

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // ── API routes ──────────────────────────────────────────────────────────
  if (pathname === '/api/store') {
    if (req.method === 'GET') {
      try {
        const data = fs.readFileSync(STORE_FILE, 'utf-8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(data);
      } catch (err) {
        if (err.code === 'ENOENT') {
          sendJson(res, 200, {});
        } else {
          sendJson(res, 500, { error: 'Failed to read store' });
        }
      }
      return;
    }

    if (req.method === 'PUT') {
      try {
        const body = await readBody(req);
        JSON.parse(body); // validate JSON
        const tmp = STORE_FILE + '.tmp';
        fs.writeFileSync(tmp, body, 'utf-8');
        fs.renameSync(tmp, STORE_FILE);
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: 'Invalid JSON or write failed' });
      }
      return;
    }

    res.writeHead(405);
    res.end();
    return;
  }

  // ── Static files ────────────────────────────────────────────────────────
  let file = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!STATIC_FILES.has(file)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(file);
  const filePath = path.join(STATIC_ROOT, file);
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, () => {
  console.log(`Project Cockpit running on http://localhost:${PORT}`);
  console.log(`Data directory: ${path.resolve(DATA_DIR)}`);
});
