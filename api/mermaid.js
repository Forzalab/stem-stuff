'use strict';

// Vercel Node handler for POST /api/mermaid. CommonJS; parse.mjs is loaded on the first valid POST.
const MAX_BODY = 8 * 1024;
let parsePromise = null;

function loadParse() {
  if (!parsePromise) {
    parsePromise = import('./_mermaid/parse.mjs').catch((err) => {
      parsePromise = null;
      throw err;
    });
  }
  return parsePromise;
}

function fail(code, message) {
  return { ok: false, code, message };
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Length', Buffer.byteLength(data));
  res.end(data);
}

function isJson(req) {
  const h = req.headers['content-type'];
  const raw = Array.isArray(h) ? h[0] : h;
  return typeof raw === 'string' && raw.split(';', 1)[0].trim().toLowerCase() === 'application/json';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > MAX_BODY) {
      req.resume();
      resolve({ tooLarge: true });
      return;
    }
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => resolve({ tooLarge, body: Buffer.concat(chunks) }));
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  try {
    const flag = String(process.env.FIG_DIAGRAM || "").trim().toLowerCase();
    if (!["1", "on", "true", "yes"].includes(flag)) {
      send(res, 503, fail('disabled', 'Diagram parsing is disabled.'));
      return;
    }
    if (req.method !== 'POST') {
      send(res, 405, fail('method_not_allowed', 'Use POST.'));
      return;
    }
    if (!isJson(req)) {
      send(res, 415, fail('unsupported_media_type', 'Use Content-Type: application/json.'));
      return;
    }
    const raw = await readBody(req);
    if (raw.tooLarge) {
      send(res, 413, fail('too_large', 'The request body is too large.'));
      return;
    }
    let payload;
    try {
      payload = JSON.parse(raw.body.toString('utf8'));
    } catch {
      send(res, 400, fail('bad_request', 'The request body must be JSON.'));
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || typeof payload.source !== 'string') {
      send(res, 400, fail('bad_request', 'Send a JSON body with a source string.'));
      return;
    }
    let mod;
    try {
      mod = await loadParse();
    } catch {
      send(res, 500, fail('internal', 'The diagram parser failed.'));
      return;
    }
    const result = mod.parseDiagram(payload.source);
    if (result && result.ok === true) {
      send(res, 200, result);
    } else if (result && typeof result === 'object') {
      send(res, result.code === 'internal' ? 500 : 422, result);
    } else {
      send(res, 500, fail('internal', 'The diagram parser failed.'));
    }
  } catch {
    if (!res.headersSent && !res.writableEnded) {
      send(res, 500, fail('internal', 'The diagram parser failed.'));
    } else if (!res.writableEnded) {
      res.end();
    }
  }
};
