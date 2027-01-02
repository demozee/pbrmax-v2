#!/usr/bin/env node
// PBRMAX generation API, which also serves the prototype page:
//   POST /api/genconcept      one concept image
//   POST /api/genfour/step    one view of a multi-view run, step by step
//   POST /api/gen3d           a 3D model, as a job: GET /api/gen3d/<id> asks how it is, DELETE cancels
//   POST /api/gen3d/retopo    the steps after the model, each a job of the same kind: 拓扑规范,
//   POST /api/gen3d/material  8K 材质, 引擎输出 (the file each gives back is under /generated/)
//   POST /api/gen3d/export
// The images are made through a Gemini-compatible gateway (by default the relay used in production);
// no other proxy sits in between. Which model makes the 3D models is still open: a placeholder stands
// in (model3d.mjs), and the steps after the model are a stand-in too (modelsteps.mjs). Conventions
// follow image-generation-api.md in this folder.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createLogger } from './log.mjs';
import { createModel3D, ModelError } from './model3d.mjs';
import { createModelSteps } from './modelsteps.mjs';
import { IMAGE_SIZES, FOUR_STEPS, VIEW_STEPS, parsePlan, assembleFourFront, assembleFourView, assembleFourViewAnew, assembleFourVariantFront, assembleFourVariantView, assemblePrompt, createConfigStore, normalizeTags } from './prompt.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Reads .env next to this file; variables already set in the environment win.
const ENV_FILE = path.join(HERE, '.env');
if (fs.existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const env = process.env;
const requestedPort = env.PORT ? Number(env.PORT) : NaN;
const PORT = Number.isInteger(requestedPort) && requestedPort >= 0 && requestedPort <= 65535 ? requestedPort : 5500;
const GEMINI_API_KEY = env.GEMINI_API_KEY || '';
// The address may be the one the gateway shows to OpenAI-style clients, which ends in "/v1". The
// Gemini-style path used here starts at the host root, so that ending is dropped.
const GEMINI_BASE_URL = (env.GEMINI_BASE_URL || 'https://new-us.suxi.ai').replace(/\/+$/, '').replace(/\/v1$/, '');
const GEMINI_MODEL = env.GEMINI_MODEL || 'gemini-nano-banana-3';
const GEMINI_VISION_MODEL = env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = positiveInt(env.GEMINI_TIMEOUT_MS, 180000);
const RATE_MAX = positiveInt(env.GENCONCEPT_RATE_MAX, 12);
const RATE_WINDOW_MS = positiveInt(env.GENCONCEPT_RATE_WINDOW_MS, 120000);
const PROMPT_CONFIG = path.resolve(HERE, env.PROMPT_CONFIG || 'prompt-config.json');
// Generated images are kept here and served from /generated/, so pages can refer to them by URL.
const IMAGE_DIR = path.resolve(HERE, env.IMAGE_DIR ?? 'generated');
// The 3D route makes a job of every request, as a model takes minutes. Its rate limit is its own.
const MODEL3D_TIMEOUT_MS = positiveInt(env.MODEL3D_TIMEOUT_MS, 600000);
const MODEL3D_RATE_MAX = positiveInt(env.GEN3D_RATE_MAX, 6);
const MODEL3D_RATE_WINDOW_MS = positiveInt(env.GEN3D_RATE_WINDOW_MS, 600000);
// The steps after a model (retopo, material, export) take seconds; they have a time and a rate of their own.
const MODEL3D_STEP_TIMEOUT_MS = positiveInt(env.MODEL3D_STEP_TIMEOUT_MS, 120000);
const MODEL3D_STEP_RATE_MAX = positiveInt(env.GEN3D_STEP_RATE_MAX, 120);
const MODEL3D_STEP_RATE_WINDOW_MS = positiveInt(env.GEN3D_STEP_RATE_WINDOW_MS, 60000);
const MODEL_FILE_LIMIT = 256 * 1024 * 1024; // the largest model a step will read
// A job that is over is remembered this long, for a page that asks for it once more.
const JOB_KEEP_MS = positiveInt(env.GEN3D_KEEP_MS, 1800000);
const MAX_IMAGES = 5;

// Logs are kept in this directory next to this file. An empty LOG_DIR turns file logging off.
const logger = createLogger({
  dir: env.LOG_DIR === undefined || env.LOG_DIR ? path.resolve(HERE, env.LOG_DIR ?? 'logs') : '',
  level: env.LOG_LEVEL || 'info',
  maxBytes: positiveInt(env.LOG_MAX_BYTES, 10 * 1024 * 1024),
  keep: positiveInt(env.LOG_KEEP, 5)
});

// Limits, sized like the Inception proxy.
const BODY_LIMIT = 25 * 1024 * 1024;
const IMAGE_B64_LIMIT = 10 * 1024 * 1024;
const REFS_B64_LIMIT = 20 * 1024 * 1024;
const MAX_REFS = 5;
const MAX_PROMPT_CHARS = 1024;
const REF_MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
const DATA_URL_PREFIX = /^data:image\/(png|jpeg|webp);base64,/;
const URL_PATTERN = /\b(?:https?|wss?):\/\/[^\s"'<>]+/gi;
const HOST_PATTERN = /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b|\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?\b/gi;
// finishReason values that mean the upstream refused the content rather than failed.
const SAFETY_FINISH = new Set(['IMAGE_SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SAFETY']);
const IMAGE_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', glb: 'model/gltf-binary', bin: 'application/octet-stream', zip: 'application/zip' };
// Only files this service wrote itself can be fetched; no other path is accepted. Models and the packages
// of the export step end up in the same place as pictures.
const IMAGE_FILE = /^\/generated\/(gen-[A-Za-z0-9-]+\.(?:png|jpg|webp|glb|bin|zip))$/;

// What to do about each way the model behind the 3D route can fail. Shown with the warning in the log.
const MODEL_HINTS = {
  network: 'The service could not reach the model. Check the network, and the address the model is given by (see the README).',
  timeout: `The model gave nothing within ${MODEL3D_TIMEOUT_MS} ms. Raise MODEL3D_TIMEOUT_MS, or send fewer or smaller pictures.`,
  http: 'The model\'s service answered with an error of its own; what it said is in "detail".',
  model: 'The model answered, but not with a model that can be used; "detail" says what came instead.'
};
// What to do about each way the gateway can fail to answer. Shown with the warning in the log.
const HINTS = {
  network: 'The service could not reach the gateway. Check the network. When the gateway is only reachable through a proxy, start the service with NODE_USE_ENV_PROXY=1 and HTTPS_PROXY set (see the README).',
  timeout: `The gateway gave no picture within ${GEMINI_TIMEOUT_MS} ms. Raise GEMINI_TIMEOUT_MS, or send smaller reference images.`,
  http: 'The gateway answered with an error of its own; what it said is in "detail".'
};

// The prototype page is served from the folder above this one, next to the API, so that one address
// reaches both, from this machine and from the LAN. Only what the page loads is served; nothing else
// from the repository (no sources, no .env, no .git) can be fetched.
const STATIC_ROOT = path.resolve(HERE, '..');
const STATIC_PAGES = new Map([
  ['/', 'pbrmax-workshop-merged.html'],
  ['/pbrmax-workshop-merged.html', 'pbrmax-workshop-merged.html'],
  ['/index.html', 'index.html']
]);
const STATIC_SCRIPTS = new Set(['pbrmax_real_catalog.js', 'pbrmax_ui_tokens.css']);
// Folders of the repository the page takes pictures and data from, each with what may be served from it.
// `pbrmax_asset_samples` holds the thumbnails of the asset library; their addresses are in the catalog.
const STATIC_FOLDERS = new Map([
  ['assets', ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.json', '.zip']],
  ['pbrmax_asset_samples', ['.png', '.jpg', '.jpeg', '.webp', '.gif']]
]);
const STATIC_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip'
};

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

class HttpError extends Error {
  constructor(status, message, detail) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

function sanitizeDetail(text) {
  return String(text ?? '').replace(URL_PATTERN, '[url]').replace(HOST_PATTERN, '[host]').slice(0, 300);
}

function send(res, status, body, headers = {}) {
  if (res.headersSent || res.destroyed) return;
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(payload), ...headers });
  res.end(payload);
}

// Reads a JSON body up to BODY_LIMIT. Resolves with the parsed value, or with null after
// having answered 413 / 400 itself.
function readJsonBody(req, res) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > BODY_LIMIT) {
        tooLarge = true;
        chunks.length = 0;
        res.locals.error = 'payload too large';
        send(res, 413, { error: 'payload too large' }, { Connection: 'close' });
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return resolve(null);
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        res.locals.error = 'invalid JSON body';
        send(res, 400, { error: 'invalid JSON body' });
        resolve(null);
      }
    });
    req.on('error', () => resolve(null)); // client went away; nothing to answer
  });
}

function clientIp(req) {
  const raw = req.socket.remoteAddress;
  if (!raw) return '';
  const mapped = raw.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped ? mapped[1] : raw;
}

// Sliding window per client IP. One for the image routes, one for the 3D route.
function makeLimiter(max, windowMs) {
  const hits = new Map();
  return {
    allow(ip) {
      const now = Date.now();
      const recent = (hits.get(ip) || []).filter((time) => now - time < windowMs);
      if (recent.length >= max) {
        hits.set(ip, recent);
        return false;
      }
      recent.push(now);
      hits.set(ip, recent);
      return true;
    },
    sweep() {
      const now = Date.now();
      for (const [ip, times] of hits) {
        const recent = times.filter((time) => now - time < windowMs);
        if (recent.length) hits.set(ip, recent);
        else hits.delete(ip);
      }
    }
  };
}
const rateLimiter = makeLimiter(RATE_MAX, RATE_WINDOW_MS);
const visionLimiter = makeLimiter(Math.max(20, RATE_MAX), RATE_WINDOW_MS);
const modelLimiter = makeLimiter(MODEL3D_RATE_MAX, MODEL3D_RATE_WINDOW_MS);
const stepLimiter = makeLimiter(MODEL3D_STEP_RATE_MAX, MODEL3D_STEP_RATE_WINDOW_MS);
setInterval(() => {
  rateLimiter.sweep();
  visionLimiter.sweep();
  modelLimiter.sweep();
  stepLimiter.sweep();
}, RATE_WINDOW_MS).unref();

function parseRefs(refs) {
  if (refs === undefined || refs === null) return [];
  if (!Array.isArray(refs)) throw new HttpError(400, 'refs must be an array of data URLs');
  if (refs.length > MAX_REFS) throw new HttpError(400, `too many refs (max ${MAX_REFS})`);
  let total = 0;
  return refs.map((ref, index) => {
    const match = typeof ref === 'string' ? ref.match(DATA_URL_PREFIX) : null;
    const data = match ? ref.slice(match[0].length) : '';
    if (!data) throw new HttpError(400, `refs[${index}]: invalid base64 image data (png, jpeg or webp)`);
    if (data.length > IMAGE_B64_LIMIT) throw new HttpError(413, `refs[${index}]: image too large (max ~7.5MB)`);
    total += data.length;
    if (total > REFS_B64_LIMIT) throw new HttpError(413, 'references too large (max ~20MB total)');
    return { mimeType: REF_MIME[match[1]], data };
  });
}

// One call to the gateway. Returns the raw response body; throws HttpError otherwise.
async function geminiGenerate(req, res, { images, text, aspectRatio, imageSize }) {
  // A caller that gives up (closed the page, pressed stop) also stops waiting for the model.
  const caller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) caller.abort();
  });
  const timeout = AbortSignal.timeout(GEMINI_TIMEOUT_MS);
  const started = Date.now();
  try {
    const imageConfig = {};
    if (aspectRatio !== 'auto') imageConfig.aspectRatio = aspectRatio; // "auto": leave the key out
    imageConfig.imageSize = imageSize;
    const response = await fetch(`${GEMINI_BASE_URL}/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${GEMINI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [...images.map((image) => ({ inlineData: image })), { text }] }],
        generationConfig: { responseModalities: ['IMAGE'], imageConfig }
      }),
      signal: AbortSignal.any([caller.signal, timeout])
    });
    const raw = await response.text();
    res.locals.upstreamStatus = response.status;
    res.locals.upstreamMs = Date.now() - started;
    if (!response.ok) {
      throw new HttpError(502, `Gemini HTTP ${response.status}`, sanitizeDetail(raw.slice(0, 200)));
    }
    return raw;
  } catch (err) {
    // How the call failed is kept on the error, so that the log can say.
    const failed = (status, message, detail, kind) =>
      Object.assign(new HttpError(status, message, detail), { upstreamKind: kind, upstreamMs: Date.now() - started, upstreamStatus: res.locals.upstreamStatus });
    if (err instanceof HttpError) throw failed(err.status, err.message, err.detail, 'http');
    if (caller.signal.aborted) throw failed(499, 'caller went away', undefined, 'caller');
    if (timeout.aborted) throw failed(504, 'Gemini timeout', `no answer within ${GEMINI_TIMEOUT_MS} ms`, 'timeout');
    throw failed(502, `Gemini network error [${err.cause?.code || err.code || err.name}]`, undefined, 'network');
  }
}

// Finds the image in a gateway response. Returns { inline: { mimeType, data }, usage } or { failure }.
function pickImage(raw) {
  let json;
  try {
    json = JSON.parse(raw);
  } catch {
    json = null;
  }
  const candidate = json?.candidates?.[0];
  const parts = candidate?.content?.parts;
  // The gateway has answered with "inlineData" as well as with "inline_data": both are taken.
  const found = Array.isArray(parts) ? parts.find((item) => (item.inlineData || item.inline_data)?.data) : undefined;
  if (found) {
    const inline = found.inlineData || found.inline_data;
    return { inline: { mimeType: inline.mimeType || inline.mime_type, data: inline.data }, usage: json.usageMetadata ?? null };
  }

  const blockReason = json?.promptFeedback?.blockReason;
  const finishReason = candidate?.finishReason;
  if (blockReason || SAFETY_FINISH.has(finishReason)) {
    return { failure: new HttpError(422, 'blocked by safety filter', blockReason || `finishReason: ${finishReason}`) };
  }
  return {
    failure: new HttpError(502, 'no image in response', sanitizeDetail(raw.slice(0, 200))),
    logged: sanitizeDetail(raw.slice(0, 400))
  };
}

// Keeps one generated image on disk and returns the path it is served under.
async function saveImage(mimeType, bytes) {
  const name = `gen-${randomUUID()}.${IMAGE_EXT[mimeType] || 'bin'}`;
  await fs.promises.writeFile(path.join(IMAGE_DIR, name), bytes);
  return `/generated/${name}`;
}

function serveImage(req, res, name) {
  fs.readFile(path.join(IMAGE_DIR, name), (err, bytes) => {
    if (err) return send(res, 404, { error: 'not found' });
    const extension = name.slice(name.lastIndexOf('.') + 1);
    // A model, and a package, are files to be saved; a picture is shown, and drawn onto a canvas.
    const download = extension === 'glb' || extension === 'zip' ? { 'Content-Disposition': `attachment; filename="${name}"` } : {};
    // Names are unique per image, so the file never changes under its URL.
    res.writeHead(200, { 'Content-Type': IMAGE_TYPES[extension], 'Content-Length': bytes.length, 'Cache-Control': 'public, max-age=31536000, immutable', ...download });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  });
}

// Maps a request path to a file of the prototype, or to null when it is not one of them.
function staticFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const page = STATIC_PAGES.get(decoded);
  if (page) return path.join(STATIC_ROOT, page);
  if (STATIC_SCRIPTS.has(decoded.slice(1))) return path.join(STATIC_ROOT, decoded.slice(1));
  // A picture or data file out of one of the served folders, e.g. "/assets/rock/Rock.jpg".
  const folder = /^\/([A-Za-z0-9_-]+)\/(.+)$/.exec(decoded);
  const types = folder && STATIC_FOLDERS.get(folder[1]);
  if (!types) return null;
  const file = path.resolve(STATIC_ROOT, `.${decoded}`);
  // "/assets/../server/.env" and the like resolve outside the folder and are refused.
  const inside = path.relative(path.join(STATIC_ROOT, folder[1]), file);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return null;
  return types.includes(path.extname(file).toLowerCase()) ? file : null;
}

function serveStatic(req, res, file) {
  fs.stat(file, (err, stats) => {
    if (err || !stats.isFile()) return send(res, 404, { error: 'not found' });
    const modified = stats.mtime.toUTCString();
    // The prototype changes often, so the browser asks every time; an unchanged file is a cheap 304.
    if (req.headers['if-modified-since'] === modified) {
      res.writeHead(304, { 'Cache-Control': 'no-cache' });
      res.end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': STATIC_TYPES[path.extname(file).toLowerCase()],
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache',
      'Last-Modified': modified,
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(file);
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

// The fields that both generation routes share. Throws HttpError on the first problem, always in the
// same order. `requireInput` is off for a view that is built on earlier views; `allowRefs` is off for
// those too.
function parseGeneration(body, config, { requireInput = true, allowRefs = true } = {}) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'invalid request body (JSON object expected)');
  }
  if (body.prompt !== undefined && typeof body.prompt !== 'string') throw new HttpError(400, 'prompt must be a string');
  const prompt = (body.prompt || '').trim();
  if (prompt.length > MAX_PROMPT_CHARS) throw new HttpError(400, `prompt too long (max ${MAX_PROMPT_CHARS} characters)`);

  if (body.tags !== undefined && body.tags !== null && (typeof body.tags !== 'object' || Array.isArray(body.tags))) {
    throw new HttpError(400, 'tags must be an object');
  }
  let tags;
  try {
    tags = normalizeTags(config, body.tags || {});
  } catch (err) {
    throw new HttpError(400, err.message); // "unknown tag …"
  }
  const hasRefs = Array.isArray(body.refs) ? body.refs.length > 0 : Boolean(body.refs);
  if (requireInput && !prompt && tags.length === 0 && !hasRefs) throw new HttpError(400, 'nothing to generate (need prompt, tags or refs)');

  const refMode = body.ref_mode === undefined ? 'shape' : body.ref_mode;
  if (typeof refMode !== 'string' || !Object.hasOwn(config.reference, refMode)) {
    throw new HttpError(400, `invalid ref_mode (${Object.keys(config.reference).join('|')})`);
  }
  if (!allowRefs && hasRefs) throw new HttpError(400, 'refs are only used for the front view');
  const images = parseRefs(body.refs);

  const aspectRatio = body.aspect_ratio === undefined ? '1:1' : body.aspect_ratio;
  if (typeof aspectRatio !== 'string' || (aspectRatio !== 'auto' && !/^\d+:\d+$/.test(aspectRatio))) {
    throw new HttpError(400, 'invalid aspect_ratio (auto or a:b)');
  }
  const imageSize = body.image_size === undefined ? '1K' : body.image_size;
  if (typeof imageSize !== 'string' || !IMAGE_SIZES.includes(imageSize)) {
    throw new HttpError(400, `invalid image_size (${IMAGE_SIZES.join('|')})`);
  }
  return { prompt, tags, refMode, images, aspectRatio, imageSize };
}

// Client address, rate limit and key: the same gate for every route that calls the model.
function admit(req) {
  const ip = clientIp(req);
  if (!ip) throw new HttpError(400, 'unable to determine client IP');
  if (!rateLimiter.allow(ip)) {
    throw new HttpError(429, `too many generation requests — retry in ~${Math.ceil(RATE_WINDOW_MS / 60000)}min`);
  }
  if (!GEMINI_API_KEY) throw new HttpError(500, 'GEMINI_API_KEY not set');
}

// One call to the model: takes the image out of the answer and keeps it on disk.
async function generate(req, res, { images, text, aspectRatio, imageSize }) {
  const raw = await geminiGenerate(req, res, { images, text, aspectRatio, imageSize });
  const picked = pickImage(raw);
  if (picked.failure) {
    if (picked.logged) logger.warn('gateway answered without a picture', { requestId: res.locals.requestId, answer: picked.logged });
    throw picked.failure;
  }
  const mimeType = picked.inline.mimeType || 'image/png';
  const bytes = Buffer.from(picked.inline.data, 'base64');
  // Saving is best effort: without it the image still goes out as a data URL.
  let imageUrl = null;
  try {
    imageUrl = await saveImage(mimeType, bytes);
  } catch (err) {
    logger.error('image not saved', { requestId: res.locals.requestId, error: err.message });
  }
  return { mimeType, bytes, imageUrl, usage: picked.usage };
}

// What is worth remembering about a generation request. Never the images: only how many there are.
function noteRequest(res, request) {
  const details = res.locals;
  if (request.prompt) details.prompt = request.prompt.slice(0, 80);
  if (request.tags.length) details.tags = Object.fromEntries(request.tags.map(([dimension, values]) => [dimension, values.join('+')]));
  if (request.images.length) details.refs = request.images.length;
}

function noteResult(res, result) {
  const details = res.locals;
  details.imageBytes = result.bytes.length;
  details.inputTokens = result.usage?.promptTokenCount;
  details.imageTokens = result.usage?.candidatesTokensDetails?.find((detail) => detail.modality === 'IMAGE')?.tokenCount;
  details.saved = Boolean(result.imageUrl);
}

// Answers a request that failed, after writing down why.
function fail(res, err) {
  const details = res.locals;
  if (err instanceof HttpError) {
    details.error = err.message;
    if (err.detail) details.detail = err.detail;
    if (err.upstreamMs !== undefined) details.upstreamMs = err.upstreamMs;
    if (err.upstreamKind) details.upstreamKind = err.upstreamKind;
    // A gateway that does not answer is the one failure the service cannot put right itself, so it
    // gets a line of its own with everything that is known about it. A caller that walked away is
    // not a failure of the gateway.
    if (err.upstreamKind && err.upstreamKind !== 'caller') {
      logger.warn('gateway did not answer', {
        requestId: details.requestId,
        route: details.route,
        step: details.step,
        refs: details.refs,
        kind: err.upstreamKind,
        status: err.status,
        upstreamStatus: err.upstreamStatus,
        upstreamMs: err.upstreamMs,
        error: err.message,
        detail: err.detail,
        hint: HINTS[err.upstreamKind]
      });
    }
    return send(res, err.status, { error: err.message, ...(err.detail ? { detail: err.detail } : {}) });
  }
  logger.error('internal error', { requestId: details.requestId, error: err.stack || String(err) });
  send(res, 500, { error: 'internal error' });
}

const dataUrl = (result) => `data:${result.mimeType};base64,${result.bytes.toString('base64')}`;

const SCENE_ANALYZE_PROMPT = `You are a 3D Game Art Director analyzing a 2D concept artwork or reference photograph for 3D environment production.
Detect 5 to 7 distinct, standalone 3D-modelable assets in the image (buildings, pavilions, architecture modules, hero props, trees/trunks, rock formations, cliff segments, stairs, bridges, statues, lamps, furniture, etc.).
Rules:
- Exclude sky, clouds, mist/fog, distant blurry horizon mountains, flat empty sky/ground, and tiny scattered pebbles.
- Order items from most visually prominent hero structures/props first, followed by secondary natural/environment assets (rocks, cliffs, foliage, ground modules).
- Return ONLY a valid JSON object (no markdown fences, no commentary) with this exact schema:
{
  "sceneTitle": "4-12 Chinese char scene title",
  "styleAnchor": "Short Chinese art-style phrase, e.g. 写实古风 · 潮湿青石与枯木",
  "items": [
    {
      "title": "3-8 Chinese char standalone 3D asset name",
      "role": "architecture | prop | nature | foliage | environment",
      "box_2d": [ymin, xmin, ymax, xmax],
      "countInScene": 1,
      "isGenericEnvironment": false,
      "keywords": ["中文关键词1", "中文关键词2", "english keyword1", "english keyword2"],
      "washPrompt": "20-55 Chinese char prompt describing ONLY this isolated 3D asset on a clean pure-white studio background, complete unoccluded silhouette, preserving its exact shape, material, weathering and style from the artwork"
    }
  ]
}
Coordinate rules for box_2d:
- Strictly [ymin, xmin, ymax, xmax] as integers from 0 to 1000, tightly framing the visible object.
- Ensure ymin < ymax and xmin < xmax, each box at least 50x50 units.
- Set isGenericEnvironment to true for reusable generic environment pieces (rocks, cliffs, boulders, stone piles, shrubs, moss, tree stumps, barrels, crates, generic walls/stairs) that could reasonably be reused from a 3D scan library; set false for bespoke hero centerpieces.`;

function parseVisionJson(raw) {
  let envelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw new HttpError(502, 'vision response is not valid JSON', sanitizeDetail(raw.slice(0, 200)));
  }
  const candidate = envelope?.candidates?.[0];
  const blockReason = envelope?.promptFeedback?.blockReason;
  const finishReason = candidate?.finishReason;
  if (blockReason || SAFETY_FINISH.has(finishReason)) {
    throw new HttpError(422, 'blocked by safety filter', blockReason || `finishReason: ${finishReason}`);
  }
  const parts = candidate?.content?.parts;
  const text = Array.isArray(parts) ? parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('\n').trim() : '';
  if (!text) {
    throw new HttpError(502, 'empty vision analysis response', sanitizeDetail(raw.slice(0, 200)));
  }
  let cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  try {
    return { parsed: JSON.parse(cleaned), usage: envelope.usageMetadata ?? null };
  } catch {
    throw new HttpError(502, 'failed to parse scene JSON', sanitizeDetail(cleaned.slice(0, 200)));
  }
}

function normalizeSceneItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const roles = new Set(['architecture', 'prop', 'nature', 'foliage', 'environment']);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const out = [];
  for (let i = 0; i < rawItems.length && out.length < 8; i++) {
    const it = rawItems[i];
    if (!it || typeof it !== 'object') continue;
    const title = String(it.title || '').trim().slice(0, 20);
    if (!title) continue;
    const b2d = Array.isArray(it.box_2d) && it.box_2d.length === 4 ? it.box_2d.map(Number) : [160, 160, 620, 620];
    let [ymin, xmin, ymax, xmax] = b2d.every(Number.isFinite) ? b2d : [160, 160, 620, 620];
    if (ymin > ymax) [ymin, ymax] = [ymax, ymin];
    if (xmin > xmax) [xmin, xmax] = [xmax, xmin];
    ymin = clamp(ymin, 0, 960);
    xmin = clamp(xmin, 0, 960);
    ymax = clamp(ymax, Math.min(1000, ymin + 50), 1000);
    xmax = clamp(xmax, Math.min(1000, xmin + 50), 1000);
    const x = clamp(Math.round(xmin), 4, 944);
    const y = clamp(Math.round(ymin * 0.562), 4, 514);
    const w = clamp(Math.round(xmax - xmin), 52, 1000 - x - 4);
    const h = clamp(Math.round((ymax - ymin) * 0.562), 44, 562 - y - 4);
    const role = roles.has(it.role) ? it.role : 'prop';
    const keywords = Array.isArray(it.keywords)
      ? it.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 8)
      : [title];
    const washPrompt = String(it.washPrompt || '').trim().slice(0, 180)
      || `${title}，完整独立的 3D 资产单体，纯白棚拍背景，去除原画背景与遮挡`;
    const countInScene = clamp(Math.round(Number(it.countInScene) || 1), 1, 12);
    out.push({
      itemId: `sb_ai_${String(out.length + 1).padStart(2, '0')}`,
      title,
      role,
      box_2d: [Math.round(ymin), Math.round(xmin), Math.round(ymax), Math.round(xmax)],
      box: [x, y, w, h],
      countInScene,
      isGenericEnvironment: Boolean(it.isGenericEnvironment),
      keywords,
      washPrompt
    });
  }
  return out;
}

async function handleAnalyzeScene(req, res) {
  const body = await readJsonBody(req, res);
  if (body === null) return;
  try {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new HttpError(400, 'invalid request body (JSON object expected)');
    }
    const imageStr = typeof body.image === 'string' ? body.image : '';
    const match = imageStr.match(DATA_URL_PREFIX);
    const data = match ? imageStr.slice(match[0].length) : '';
    if (!data) throw new HttpError(400, 'image must be a valid base64 data URL (png, jpeg or webp)');
    if (data.length > IMAGE_B64_LIMIT) throw new HttpError(413, 'image too large (max ~7.5MB)');
    const image = { mimeType: REF_MIME[match[1]], data };
    const titleHint = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '';

    const ip = clientIp(req);
    if (!ip) throw new HttpError(400, 'unable to determine client IP');
    if (!visionLimiter.allow(ip)) {
      throw new HttpError(429, `too many analysis requests — retry in ~${Math.ceil(RATE_WINDOW_MS / 60000)}min`);
    }
    if (!GEMINI_API_KEY) throw new HttpError(500, 'GEMINI_API_KEY not set');

    const caller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) caller.abort();
    });
    const timeout = AbortSignal.timeout(Math.min(GEMINI_TIMEOUT_MS, 60000));
    const started = Date.now();
    let raw;
    try {
      const response = await fetch(`${GEMINI_BASE_URL}/v1beta/models/${GEMINI_VISION_MODEL}:generateContent`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${GEMINI_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inlineData: image },
              { text: titleHint ? `${SCENE_ANALYZE_PROMPT}\nOptional filename/context hint: ${titleHint}` : SCENE_ANALYZE_PROMPT }
            ]
          }],
          generationConfig: {
            temperature: 0.15,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingBudget: 0 }
          }
        }),
        signal: AbortSignal.any([caller.signal, timeout])
      });
      raw = await response.text();
      res.locals.upstreamStatus = response.status;
      res.locals.upstreamMs = Date.now() - started;
      if (!response.ok) {
        throw new HttpError(502, `Gemini HTTP ${response.status}`, sanitizeDetail(raw.slice(0, 200)));
      }
    } catch (err) {
      const failed = (status, message, detail, kind) =>
        Object.assign(new HttpError(status, message, detail), { upstreamKind: kind, upstreamMs: Date.now() - started, upstreamStatus: res.locals.upstreamStatus });
      if (err instanceof HttpError) throw failed(err.status, err.message, err.detail, 'http');
      if (caller.signal.aborted) throw failed(499, 'caller went away', undefined, 'caller');
      if (timeout.aborted) throw failed(504, 'Gemini timeout', 'scene analysis timed out', 'timeout');
      throw failed(502, `Gemini network error [${err.cause?.code || err.code || err.name}]`, undefined, 'network');
    }

    const { parsed, usage } = parseVisionJson(raw);
    const items = normalizeSceneItems(parsed.items);
    if (!items.length) {
      throw new HttpError(502, 'no objects detected in scene', 'model returned empty items');
    }
    res.locals.detected = items.length;
    send(res, 200, {
      scene: {
        sceneTitle: String(parsed.sceneTitle || titleHint || '场景拆解').trim().slice(0, 24),
        styleAnchor: String(parsed.styleAnchor || '写实概念场景').trim().slice(0, 40),
        items
      },
      model: GEMINI_VISION_MODEL,
      latency_ms: Date.now() - res.locals.started,
      usage
    });
  } catch (err) {
    fail(res, err);
  }
}

async function handleGenconcept(req, res) {
  const body = await readJsonBody(req, res);
  if (body === null) return;
  try {
    const config = prompts.get();
    const request = parseGeneration(body, config);
    noteRequest(res, request);
    admit(req);
    res.locals.promptVersion = config.version;
    const text = assemblePrompt(config, { prompt: request.prompt, tags: request.tags, refMode: request.refMode, refCount: request.images.length });
    const result = await generate(req, res, { images: request.images, text, aspectRatio: request.aspectRatio, imageSize: request.imageSize });
    noteResult(res, result);
    send(res, 200, {
      image: dataUrl(result),
      image_url: result.imageUrl,
      prompt_version: config.version,
      assembled_prompt: text,
      latency_ms: Date.now() - res.locals.started,
      usage: result.usage
    });
  } catch (err) {
    fail(res, err);
  }
}

// A view made earlier in the same run and named in a later step. Only an image this service wrote counts.
const GENERATED_ADDRESS = /gen-[A-Za-z0-9-]+\.(?:png|jpg|webp)$/;
function generatedImage(name, step, what) {
  const file = typeof name === 'string' ? name.match(GENERATED_ADDRESS)?.[0] : null;
  if (!file || !fs.existsSync(path.join(IMAGE_DIR, file))) {
    throw new HttpError(400, `view "${what}" is needed for step ${step}: pass the address of a view this service generated`);
  }
  const extension = file.slice(file.lastIndexOf('.') + 1);
  return { mimeType: IMAGE_TYPES[extension], data: fs.readFileSync(path.join(IMAGE_DIR, file)).toString('base64') };
}
const earlierView = (step, views, name) => generatedImage(views?.[name], step, name);

// The views a variant is made from: the object as it is now. Each is either the address of an image
// this service generated, or the image itself as a data URL (a picture of the library, say).
// `plan` are the views of the run; the object must have every one of them.
// Returns null when the request is not a variant.
function parseBase(base, plan) {
  if (base === undefined || base === null) return null;
  if (typeof base !== 'object' || Array.isArray(base)) {
    throw new HttpError(400, `base must be an object with a picture for each of ${plan.join(', ')}`);
  }
  const views = {};
  let total = 0;
  for (const name of plan) {
    const value = base[name];
    if (typeof value !== 'string' || !value) {
      throw new HttpError(400, `base.${name} is needed: pass the address of a view this service generated, or the image as a data URL`);
    }
    if (GENERATED_ADDRESS.test(value)) {
      if (!fs.existsSync(path.join(IMAGE_DIR, value.match(GENERATED_ADDRESS)[0]))) {
        throw new HttpError(400, `base.${name}: not an image this service generated; pass the address of one, or the image as a data URL`);
      }
      views[name] = generatedImage(value, 'base', name);
      continue;
    }
    const match = value.match(DATA_URL_PREFIX);
    const data = match ? value.slice(match[0].length) : '';
    if (!data) throw new HttpError(400, `base.${name}: invalid base64 image data (png, jpeg or webp)`);
    if (data.length > IMAGE_B64_LIMIT) throw new HttpError(413, `base.${name}: image too large (max ~7.5MB)`);
    total += data.length;
    if (total > REFS_B64_LIMIT) throw new HttpError(413, 'the views are too large (max ~20MB total)');
    views[name] = { mimeType: REF_MIME[match[1]], data };
  }
  return views;
}

// One view of a multi-view run. "front" is made from the description like a concept image, only with
// the camera facing the front. Each later view is made from the views before it, which the caller names.
// The caller chooses which views the run makes with "steps" (the default: front, left, right and back);
// a view is built only on the views before it that the run makes.
// A variant (with "base": the views of the object as it is now, and a prompt on every step) is made
// the same way, except that every step is given those views and the prompt as well: the front is
// the current front with the change applied, each later view the current view from that side.
// The views named in "views" are the new views of the variant made before this one. Not every view
// of the set has to be varied: one view may be made anew on its own (since 2026-12-24, for the
// studio of Mind Palace, which adjusts one view at a time), and a variant may be of one view alone.
// A view may also be made anew (with "anew": true), from every other view of the object as it is now and
// not from its own picture: the same prompt as a step of a run, with the views the caller gives in
// "views" as the references. The front can be made this way too (since 2026-12-24, for the 重绘 of the studio).
async function handleFourStep(req, res) {
  const body = await readJsonBody(req, res);
  if (body === null) return;
  try {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new HttpError(400, 'invalid request body (JSON object expected)');
    }
    const config = prompts.get();
    const names = ['front', ...Object.keys(config.four_view.views)];
    const step = body.step;
    if (!names.includes(step)) throw new HttpError(400, `invalid step (${names.join('|')})`);
    // The views this run makes. Without "steps" it is the default four, and the step that is asked for.
    let plan = names.filter((name) => FOUR_STEPS.includes(name) || name === step);
    if (body.steps !== undefined && body.steps !== null) {
      try {
        plan = parsePlan(body.steps, names);
      } catch (err) {
        throw new HttpError(400, err.message); // "steps must …", "invalid step in steps (…)"
      }
      if (!plan.includes(step)) throw new HttpError(400, `step "${step}" is not one of the steps of this run (${plan.join(', ')})`);
    }
    const front = step === 'front';
    res.locals.step = step;
    res.locals.steps = plan;
    // The views this step is built on are checked before the rate limit, so a bad step costs no slot.
    const base = parseBase(body.base, plan);
    if (base) {
      res.locals.base = plan.length;
    }
    const hasRefsInBody = Array.isArray(body.refs) ? body.refs.length > 0 : Boolean(body.refs);
    if (base && (typeof body.prompt !== 'string' || !body.prompt.trim()) && !hasRefsInBody) {
      throw new HttpError(400, 'a variant needs a prompt or reference image: say what to change');
    }
    // A view made anew: from the other views of the object, so it takes no description, no change and no
    // reference of its own, and the view being made is not among the views it is made from.
    const anew = body.anew === true;
    if (body.anew !== undefined && typeof body.anew !== 'boolean') throw new HttpError(400, 'anew must be true or false');
    if (anew && base) throw new HttpError(400, 'anew cannot go together with base: a view made anew is made from the other views, with nothing changed');
    if (anew && (Array.isArray(body.refs) ? body.refs.length : Boolean(body.refs))) {
      throw new HttpError(400, 'anew cannot go together with refs: a view made anew is made from the other views');
    }
    if (anew && typeof body.prompt === 'string' && body.prompt.trim()) throw new HttpError(400, 'anew takes no prompt: the other views say what the object is');
    if (anew && body.views?.[step] !== undefined) throw new HttpError(400, `anew: the ${step} view is the one being made; give the other views, not it`);
    // The views given, in the order they are made. Each must be a picture this service generated.
    const given = anew ? plan.filter((name) => name !== step && body.views?.[name] !== undefined) : [];
    if (anew && !given.length) {
      throw new HttpError(400, `anew needs the other views of the object: pass their addresses in views (${plan.filter((name) => name !== step).join(', ')})`);
    }
    if (anew && front && typeof config.four_view.anew?.front?.description !== 'string') {
      throw new HttpError(400, 'the front view cannot be made anew: four_view.anew.front is missing from the prompt config');
    }
    const request = parseGeneration(body, config, { requireInput: (front || Boolean(base)) && !anew, allowRefs: !anew && (front || Boolean(base)) });
    noteRequest(res, request);
    // Which views of the run itself this step is built on: the ones its configuration names, that this run makes.
    // Of a variant only the new views the caller names count, so that one view can be made anew on its own:
    // the views of the object as it is now are given anyway (base), and they show what the others look like.
    // A view made anew is built on every view it is given, from after it as much as from before it.
    const made = anew ? given : front ? [] : config.four_view.views[step].refs.filter((name) => plan.includes(name) && (!base || body.views?.[name]));
    const earlier = made.map((name) => earlierView(step, body.views, name));
    if (earlier.length) res.locals.views = made;
    admit(req);
    res.locals.promptVersion = config.version;
    const text = base
      ? (front
        ? assembleFourVariantFront(config, { prompt: request.prompt || 'Match the attached reference image', tags: request.tags, steps: plan, refCount: request.images.length })
        : assembleFourVariantView(config, step, { prompt: request.prompt || 'Match the attached reference image', tags: request.tags, made, steps: plan, refCount: request.images.length }))
      : anew
        ? assembleFourViewAnew(config, step, { tags: request.tags, refs: given })
        : (front
          ? assembleFourFront(config, { prompt: request.prompt, tags: request.tags, refMode: request.refMode, refCount: request.images.length })
          : assembleFourView(config, step, { tags: request.tags, refs: made }));
    const baseImages = base ? plan.map((name) => base[name]) : [];
    const result = await generate(req, res, { images: [...baseImages, ...earlier, ...request.images], text, aspectRatio: request.aspectRatio, imageSize: request.imageSize });
    noteResult(res, result);
    send(res, 200, {
      image: dataUrl(result),
      image_url: result.imageUrl,
      step,
      prompt_version: config.version,
      assembled_prompt: text,
      latency_ms: Date.now() - res.locals.started,
      usage: result.usage
    });
  } catch (err) {
    fail(res, err);
  }
}

// -------------------------------------------------------------------------------------------
// 3D models. A model takes minutes, so a request is a job: POST /api/gen3d starts one and answers at
// once, GET /api/gen3d/<id> says how it is, DELETE /api/gen3d/<id> cancels it. Which model is behind it
// is still open (model3d.mjs); what it is asked and what it has to give back is the same for any.
// -------------------------------------------------------------------------------------------

const JOB_FILE = /^\/api\/gen3d\/(m3d-[0-9a-f-]{36})$/;
// What a job may report before it is done: a model says `shape`, then `texture`; the steps say
// `retopo` + `uv`, `material` + `texture`, and `package`.
const JOB_STAGES = new Set(['queued', 'shape', 'texture', 'retopo', 'uv', 'material', 'package']);
const STEP_ROUTES = { '/api/gen3d/retopo': 'retopo', '/api/gen3d/material': 'material', '/api/gen3d/export': 'export' };
const MODEL_EXTENSION = /^[a-z0-9]{1,8}$/;
const jobs = new Map(); // id → job

// A picture for the 3D route, as the model gets it: { mimeType, data (base64) }. It is named by the
// address of an image this service generated, by the address of a picture of the library that it
// serves, or given as the image itself, as a data URL.
function readPicture(file, kind, label) {
  if (fs.statSync(file).size > IMAGE_B64_LIMIT * 0.75) throw new HttpError(413, `${label}: image too large (max ~7.5MB)`);
  return { mimeType: REF_MIME[kind], data: fs.readFileSync(file).toString('base64') };
}
const kindOf = (extension) => (extension === 'jpg' ? 'jpeg' : extension);
function parsePicture(value, label) {
  if (typeof value !== 'string' || !value) {
    throw new HttpError(400, `${label} is needed: pass the address of an image this service generated or of a picture of the library, or the image as a data URL`);
  }
  const generated = /^\/generated\/(gen-[A-Za-z0-9-]+\.(png|jpg|webp))$/.exec(value);
  if (generated) {
    const file = path.join(IMAGE_DIR, generated[1]);
    if (!fs.existsSync(file)) throw new HttpError(400, `${label}: not an image this service generated; pass the address of one, or the image as a data URL`);
    return readPicture(file, kindOf(generated[2]), label);
  }
  if (/^\/(assets|pbrmax_asset_samples)\//.test(value)) {
    // Only what the page itself can be given: a picture out of one of the two folders it is served from.
    const file = staticFile(value);
    const extension = file ? path.extname(file).slice(1).toLowerCase() : '';
    if (!file || !fs.existsSync(file) || !REF_MIME[kindOf(extension)]) {
      throw new HttpError(400, `${label}: not a picture of the library (png, jpeg or webp); pass the address of one, or the image as a data URL`);
    }
    return readPicture(file, kindOf(extension), label);
  }
  const match = value.match(DATA_URL_PREFIX);
  const data = match ? value.slice(match[0].length) : '';
  if (!data) {
    throw new HttpError(400, `${label}: invalid picture (png, jpeg or webp as a data URL, the address of an image this service generated, or of a picture of the library)`);
  }
  if (data.length > IMAGE_B64_LIMIT) throw new HttpError(413, `${label}: image too large (max ~7.5MB)`);
  return { mimeType: REF_MIME[match[1]], data, sent: true };
}

// A field that is a whole number from `least` to `greatest`; `fallback` when it is left out.
function countField(body, name, least, greatest, fallback) {
  const value = body[name];
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < least || value > greatest) throw new HttpError(400, `${name} must be a whole number from ${least} to ${greatest}`);
  return value;
}
// A field that is one of `allowed`; `fallback` when it is left out.
function choiceField(body, name, allowed, fallback) {
  const value = body[name];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'string' || !allowed.includes(value)) throw new HttpError(400, `invalid ${name} (${allowed.join('|')})`);
  return value;
}

// The fields of POST /api/gen3d. Throws HttpError on the first problem, always in the same order.
function parseModelRequest(body, config) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'invalid request body (JSON object expected)');
  }
  if (body.prompt !== undefined && typeof body.prompt !== 'string') throw new HttpError(400, 'prompt must be a string');
  const prompt = (body.prompt || '').trim();
  if (prompt.length > MAX_PROMPT_CHARS) throw new HttpError(400, `prompt too long (max ${MAX_PROMPT_CHARS} characters)`);
  if (body.tags !== undefined && body.tags !== null && (typeof body.tags !== 'object' || Array.isArray(body.tags))) {
    throw new HttpError(400, 'tags must be an object');
  }
  let tags;
  try {
    tags = normalizeTags(config, body.tags || {});
  } catch (err) {
    throw new HttpError(400, err.message); // "unknown tag …"
  }

  // Views are pictures with a name: the front, a side, the top…, as Mind Palace makes them.
  const pictures = [];
  if (body.views !== undefined && body.views !== null) {
    if (typeof body.views !== 'object' || Array.isArray(body.views)) throw new HttpError(400, 'views must be an object with a picture for each view');
    for (const [view, value] of Object.entries(body.views)) {
      if (!VIEW_STEPS.includes(view)) throw new HttpError(400, `unknown view "${view}": ${VIEW_STEPS.join(', ')}`);
      pictures.push({ view, ...parsePicture(value, `views.${view}`) });
    }
  }
  if (body.images !== undefined && body.images !== null) {
    if (!Array.isArray(body.images)) throw new HttpError(400, 'images must be an array of pictures');
    if (body.images.length > MAX_IMAGES) throw new HttpError(400, `too many images (max ${MAX_IMAGES})`);
    body.images.forEach((value, index) => pictures.push({ view: null, ...parsePicture(value, `images[${index}]`) }));
  }
  if (!prompt && tags.length === 0 && pictures.length === 0) throw new HttpError(400, 'nothing to generate (need prompt, views or images)');
  const sent = pictures.filter((picture) => picture.sent).reduce((sum, picture) => sum + picture.data.length, 0);
  if (sent > REFS_B64_LIMIT) throw new HttpError(413, 'the pictures are too large (max ~20MB total)');

  const format = body.format === undefined ? model3d.formats[0] : body.format;
  if (typeof format !== 'string' || !model3d.formats.includes(format)) throw new HttpError(400, `invalid format (${model3d.formats.join('|')})`);
  // What the workshop's「高精主体」step asks of the model beyond the pictures. They go on to the model,
  // which does with them what it can.
  const quality = choiceField(body, 'quality', ['standard', 'refine'], null);
  const polyTarget = countField(body, 'poly_target', 100, 5000000, 0);
  const seed = countField(body, 'seed', 0, 4294967295, 0);
  return { prompt, tags, pictures, format, quality, polyTarget, seed };
}

// The model a step works on (POST /api/gen3d/retopo, /material, /export): a GLB file this service
// made, by its address — as the answer of a job gives it (model_url), full or not.
// → { file, address }. Throws HttpError on the first problem.
function parseModelAddress(value) {
  if (typeof value !== 'string' || !value) throw new HttpError(400, 'model is needed: the address a job answered for a model (model_url)');
  let pathname = value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    try {
      pathname = new URL(value).pathname;
    } catch {
      pathname = ''; // no address at all: refused below as not one of this service's
    }
  }
  const match = /^\/generated\/(gen-[A-Za-z0-9-]+\.glb)$/.exec(pathname);
  if (!match) throw new HttpError(400, 'model must be the address of a GLB file this service made (/generated/gen-….glb)');
  const file = path.join(IMAGE_DIR, match[1]);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new HttpError(400, 'model is not a file this service has: it may have been removed, or made by another service');
  if (fs.statSync(file).size > MODEL_FILE_LIMIT) throw new HttpError(413, `model too large (max ~${Math.round(MODEL_FILE_LIMIT / 1048576)}MB)`);
  return { file, address: `/generated/${match[1]}` };
}

// The fields of the step routes. Throws HttpError on the first problem, always in the same order:
// the model, then what the step is asked for.
//   retopo    { model, topology: quad|tri, poly_budget: triangles, tex_res: pixels }
//   material  { model, material (an id the step knows), moss, weathering: 0..100, zone: top|all|bottom, tex_res }
//   export    { model, engine (one the step knows), name: what the package is called }
function parseStepRequest(step, body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'invalid request body (JSON object expected)');
  }
  const model = parseModelAddress(body.model);
  const texRes = countField(body, 'tex_res', 64, 16384, 0);
  if (step === 'retopo') {
    return { model, input: { topology: choiceField(body, 'topology', modelSteps.topologies, 'tri'), polyBudget: countField(body, 'poly_budget', 12, 2000000, 0), texRes } };
  }
  if (step === 'material') {
    return {
      model,
      input: {
        material: choiceField(body, 'material', modelSteps.materials, modelSteps.materials[0]),
        moss: countField(body, 'moss', 0, 100, 0),
        weathering: countField(body, 'weathering', 0, 100, 0),
        zone: choiceField(body, 'zone', modelSteps.zones, 'all'),
        texRes
      }
    };
  }
  if (typeof body.name !== 'undefined' && body.name !== null && typeof body.name !== 'string') throw new HttpError(400, 'name must be a string');
  const name = (body.name || '').trim();
  if (name.length > 80) throw new HttpError(400, 'name too long (max 80 characters)');
  return { model, input: { engine: choiceField(body, 'engine', modelSteps.engines, 'glb'), name } };
}

// What a caller is told about a job. The request itself, with the pictures, stays in the service.
const publicJob = (job) => ({
  id: job.id,
  status: job.status,
  stage: job.stage,
  progress: job.progress,
  created_at: job.createdAt,
  updated_at: job.updatedAt,
  provider: job.provider,
  kind: job.kind, // generate, or one of the steps: retopo, material, export
  result: job.result,
  // Read as the errors of every route are: what went wrong, and what the model said about it.
  error: job.error && { error: job.error.error, ...(job.error.detail ? { detail: job.error.detail } : {}) }
});

// How a failure of the job reads for a caller, with the status the routes use for the same thing.
function modelFailure(err) {
  if (err instanceof ModelError && err.kind !== 'internal') {
    // Anything else the model did wrong is the model's own answer, however it is named.
    const kind = ['timeout', 'network', 'http'].includes(err.kind) ? err.kind : 'model';
    return { status: { timeout: 504, network: 502, http: 502 }[kind] ?? 502, kind, error: err.message, detail: sanitizeDetail(err.detail) };
  }
  // Not the model's: a bug here, or a disk that would not take the file. The caller is not told more.
  return { status: 500, kind: 'internal', error: err instanceof ModelError ? err.message : 'internal error' };
}
const timedOut = () => ({ status: 504, kind: 'timeout', error: 'model timeout', detail: `no model within ${MODEL3D_TIMEOUT_MS} ms` });

// Keeps a finished model and returns the path it is served under.
async function saveModel(output) {
  if (typeof output.extension !== 'string' || !MODEL_EXTENSION.test(output.extension)) throw new TypeError('a model needs a short file extension');
  const name = `gen-${randomUUID()}.${output.extension}`;
  try {
    await fs.promises.writeFile(path.join(IMAGE_DIR, name), output.bytes);
  } catch (err) {
    logger.error('model not saved', { error: err.message });
    throw new ModelError('internal', 'model not saved');
  }
  return `/generated/${name}`;
}

// How the job's progress is kept while the model, or a step's file, is being made. Progress never
// goes back, and never reaches 100 before the file is saved.
const jobReport = (job) => (stage, progress) => {
  if (job.status !== 'running') return; // cancelled: what is being said no longer matters
  if (JOB_STAGES.has(stage)) job.stage = stage;
  job.progress = Math.max(job.progress, Math.min(99, Math.round(Number(progress) || 0)));
  job.updatedAt = Date.now();
};

// The job is over: remember when, and write its line. A job gets one, as a request does, with how long
// it took and how it ended; a cancelled job counts as 499, like a caller that walked away.
function finishJob(job) {
  const failed = job.error;
  const status = job.status === 'done' ? 200 : job.status === 'cancelled' ? 499 : failed.status;
  logger.access({
    requestId: job.requestId,
    method: 'JOB',
    path: `/api/gen3d/${job.id}`,
    status,
    durationMs: Date.now() - job.createdAt,
    ip: job.ip,
    route: job.route,
    job: job.id,
    kind: job.kind,
    provider: job.provider,
    views: job.views,
    images: job.images,
    modelBytes: job.result?.bytes,
    vertices: job.result?.stats?.vertices,
    triangles: job.result?.stats?.triangles,
    upstreamKind: failed?.kind === 'internal' ? undefined : failed?.kind,
    error: failed?.error,
    detail: failed?.detail
  });
  if (job.status === 'failed' && failed.kind !== 'internal') {
    logger.warn(job.kind === 'generate' ? '3d model not made' : '3d step not done', { requestId: job.requestId, job: job.id, step: job.kind === 'generate' ? undefined : job.kind, provider: job.provider, kind: failed.kind, status, error: failed.error, detail: failed.detail, hint: MODEL_HINTS[failed.kind] });
  }
  job.finishedAt = Date.now();
}

// Makes the model, and keeps the job up to date while it is being made. Nothing here answers a request:
// the caller asks with GET.
async function runJob(job) {
  const { controller } = job;
  job.timer = setTimeout(() => controller.abort('timeout'), MODEL3D_TIMEOUT_MS);
  try {
    const output = await model3d.generate(
      { prompt: job.request.prompt, tags: job.request.tags, pictures: job.request.pictures, format: job.request.format, quality: job.request.quality, polyTarget: job.request.polyTarget, seed: job.request.seed },
      { signal: controller.signal, report: jobReport(job) }
    );
    if (job.status !== 'running') return; // cancelled just as it finished: the model is dropped
    // A model that comes after the time is up is not waited for any more, whatever the model does with
    // the signal.
    if (controller.signal.aborted) throw new ModelError('timeout', 'model timeout', `no model within ${MODEL3D_TIMEOUT_MS} ms`);
    if (!output || !Buffer.isBuffer(output.bytes) || !output.bytes.length) throw new ModelError('model', 'model gave no model');
    const model_url = await saveModel(output);
    if (job.status !== 'running') {
      await fs.promises.rm(path.join(IMAGE_DIR, path.basename(model_url)), { force: true }); // cancelled while saving
      return;
    }
    job.result = {
      model_url,
      format: output.extension,
      mime_type: output.mimeType,
      bytes: output.bytes.length,
      stats: output.stats ?? null,
      notes: output.notes ?? [],
      provider: job.provider,
      usage: output.usage ?? null,
      latency_ms: Date.now() - job.createdAt
    };
    job.stage = 'done';
    job.progress = 100;
    job.status = 'done';
  } catch (err) {
    if (job.status !== 'running') return; // cancelled: that is how it ended
    job.status = 'failed';
    job.stage = 'failed';
    // The job was not cancelled (its status says so), so an aborted signal means the time was up.
    job.error = controller.signal.aborted ? timedOut() : modelFailure(err);
    if (job.error.kind === 'internal') logger.error('3d job failed', { requestId: job.requestId, job: job.id, error: err.stack || String(err) });
  } finally {
    clearTimeout(job.timer);
    job.controller = null;
    finishJob(job);
  }
}

// Runs one of the steps after the model on the job's model, and keeps the job up to date while the
// file is being made. Nothing here answers a request: the caller asks with GET.
async function runStepJob(job) {
  const { controller } = job;
  const step = job.kind;
  const given = job.request.input;
  job.timer = setTimeout(() => controller.abort('timeout'), MODEL3D_STEP_TIMEOUT_MS);
  try {
    const bytes = await fs.promises.readFile(job.request.model.file).catch(() => {
      throw new ModelError('model', 'the model file is gone', 'it was there when the request was checked');
    });
    const output = await modelSteps.run(step, { ...given, bytes }, { signal: controller.signal, report: jobReport(job) });
    if (job.status !== 'running') return; // cancelled just as it finished: the file is dropped
    if (controller.signal.aborted) throw new ModelError('timeout', 'step timeout', `no file within ${MODEL3D_STEP_TIMEOUT_MS} ms`);
    if (!output || !Buffer.isBuffer(output.bytes) || !output.bytes.length) throw new ModelError('model', `${step} gave no file`);
    const url = await saveModel(output);
    if (job.status !== 'running') {
      await fs.promises.rm(path.join(IMAGE_DIR, path.basename(url)), { force: true }); // cancelled while saving
      return;
    }
    // A step on the model answers the model as it is now; the export answers the package, and the model
    // it was made of.
    job.result = {
      step,
      model_url: step === 'export' ? job.request.model.address : url,
      ...(step === 'export' ? { package_url: url, engine: given.engine } : {}),
      format: output.extension,
      mime_type: output.mimeType,
      bytes: output.bytes.length,
      files: output.files ?? null,
      stats: output.stats ?? null,
      notes: output.notes ?? [],
      provider: modelSteps.name,
      latency_ms: Date.now() - job.createdAt
    };
    job.stage = 'done';
    job.progress = 100;
    job.status = 'done';
  } catch (err) {
    if (job.status !== 'running') return; // cancelled: that is how it ended
    job.status = 'failed';
    job.stage = 'failed';
    job.error = controller.signal.aborted ? { status: 504, kind: 'timeout', error: 'step timeout', detail: `no file within ${MODEL3D_STEP_TIMEOUT_MS} ms` } : modelFailure(err);
    if (job.error.kind === 'internal') logger.error('3d step failed', { requestId: job.requestId, job: job.id, step, error: err.stack || String(err) });
  } finally {
    clearTimeout(job.timer);
    job.controller = null;
    finishJob(job);
  }
}

// Cancelling is for a job that is still running; one that is over is left as it is.
function cancelJob(job) {
  if (job.status !== 'running') return;
  job.status = 'cancelled';
  job.stage = 'cancelled';
  job.updatedAt = Date.now();
  job.controller?.abort('cancelled'); // runJob lets go of the model and writes the line
}

// Jobs that are over are forgotten after a while; their files stay where they are.
setInterval(() => {
  const now = Date.now();
  for (const [id, job] of jobs) if (job.status !== 'running' && now - job.finishedAt > JOB_KEEP_MS) jobs.delete(id);
}, Math.min(60000, Math.max(250, JOB_KEEP_MS / 2))).unref();

async function handleGen3d(req, res) {
  const body = await readJsonBody(req, res);
  if (body === null) return;
  try {
    const request = parseModelRequest(body, prompts.get());
    // Checked before the rate limit, so a bad request costs no slot.
    if (request.prompt) res.locals.prompt = request.prompt.slice(0, 80);
    if (request.tags.length) res.locals.tags = Object.fromEntries(request.tags.map(([dimension, values]) => [dimension, values.join('+')]));
    res.locals.views = request.pictures.filter((picture) => picture.view).map((picture) => picture.view);
    res.locals.images = request.pictures.filter((picture) => !picture.view).length;
    const ip = clientIp(req);
    if (!ip) throw new HttpError(400, 'unable to determine client IP');
    if (!modelLimiter.allow(ip)) throw new HttpError(429, `too many 3D requests — retry in ~${Math.ceil(MODEL3D_RATE_WINDOW_MS / 60000)}min`);
    const job = {
      id: `m3d-${randomUUID()}`,
      kind: 'generate',
      route: 'gen3d',
      requestId: res.locals.requestId,
      ip,
      status: 'running',
      stage: 'queued',
      progress: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      finishedAt: 0,
      provider: model3d.name,
      views: res.locals.views,
      images: res.locals.images,
      request,
      result: null,
      error: null,
      controller: new AbortController(),
      timer: null
    };
    jobs.set(job.id, job);
    res.locals.job = job.id;
    res.locals.provider = job.provider;
    runJob(job); // its failures are the job's, and are kept with it
    send(res, 202, { job: publicJob(job) });
  } catch (err) {
    fail(res, err);
  }
}

// POST /api/gen3d/<step>: starts the job of a step after the model. The request is checked before the
// rate limit, so a bad request costs no slot; its failures are the job's, and are kept with it.
function handleModelStep(step) {
  return async (req, res) => {
    const body = await readJsonBody(req, res);
    if (body === null) return;
    try {
      const request = parseStepRequest(step, body);
      res.locals.model = request.model.address;
      Object.assign(res.locals, request.input);
      const ip = clientIp(req);
      if (!ip) throw new HttpError(400, 'unable to determine client IP');
      if (!stepLimiter.allow(ip)) throw new HttpError(429, `too many requests — retry in ~${Math.ceil(MODEL3D_STEP_RATE_WINDOW_MS / 1000)}s`);
      const job = {
        id: `m3d-${randomUUID()}`,
        kind: step,
        route: `gen3d/${step}`,
        requestId: res.locals.requestId,
        ip,
        status: 'running',
        stage: 'queued',
        progress: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        finishedAt: 0,
        provider: modelSteps.name,
        request,
        result: null,
        error: null,
        controller: new AbortController(),
        timer: null
      };
      jobs.set(job.id, job);
      res.locals.job = job.id;
      runStepJob(job); // its failures are the job's, and are kept with it
      send(res, 202, { job: publicJob(job) });
    } catch (err) {
      fail(res, err);
    }
  };
}

let prompts;
let model3d;
let modelSteps;
try {
  prompts = createConfigStore(PROMPT_CONFIG, { log: (message) => logger.info(message) });
  model3d = createModel3D(env);
  modelSteps = createModelSteps(env);
} catch (err) {
  logger.error('the prompt configuration, the 3D model or the steps after it cannot be used, so the service does not start', { error: err.message });
  process.exit(1);
}
const ROUTES = {
  '/api/analyze-scene': handleAnalyzeScene,
  '/api/genconcept': handleGenconcept,
  '/api/genfour/step': handleFourStep,
  '/api/gen3d': handleGen3d,
  ...Object.fromEntries(Object.entries(STEP_ROUTES).map(([route, step]) => [route, handleModelStep(step)]))
};
try {
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
} catch (err) {
  logger.error(`cannot create the image directory ${IMAGE_DIR}`, { error: err.message }); // generation still works, without image_url
}

let nextRequest = 1;
const server = http.createServer((req, res) => {
  // Every request gets an id. What the log says about it carries the id, and so does the answer.
  const requestId = `r${(nextRequest++).toString(36)}`;
  const pathname = req.url.split('?')[0]; // plain string match: parsing the URL could throw
  const ip = clientIp(req); // read now: once the caller is gone the address cannot be had any more
  // What is known about this request, filled in as it goes and written to the log when it is over.
  const details = { requestId, route: undefined, started: Date.now() };
  let recorded = false;
  const record = (status, extra = {}) => {
    if (recorded) return;
    recorded = true;
    // Asking how a job is gets no line: a page asks every other second. The job has one when it is over.
    if (details.quiet && status < 300) return;
    const { started, ...known } = details;
    logger.access({ ...known, method: req.method, path: pathname, status, durationMs: Date.now() - started, ip, ...extra });
  };
  res.locals = details;
  res.setHeader('Access-Control-Allow-Origin', '*');
  // The page may sit on another address than the API; it is let read the request's name for its messages.
  res.setHeader('Access-Control-Expose-Headers', 'X-Request-Id');
  res.setHeader('X-Request-Id', requestId);
  res.on('finish', () => record(res.statusCode));
  // A caller that goes away before the answer is through. While nothing has been sent yet, as with a
  // generation the caller stopped waiting for, there is no status to speak of: 499 is written instead.
  // When the status had already gone out (a page or a picture cut off half-way), it is kept and the cut is marked.
  res.on('close', () => {
    if (res.writableEnded) return;
    if (res.headersSent && res.statusCode < 400) return record(res.statusCode, { aborted: true });
    record(499, { error: details.error || 'caller went away', upstreamKind: 'caller' });
  });

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'POST, GET, HEAD, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    res.end();
    return;
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    const image = pathname.match(IMAGE_FILE);
    if (image) return serveImage(req, res, image[1]);
    const file = staticFile(pathname);
    if (file) return serveStatic(req, res, file);
  }
  // How a 3D job is, and cancelling it.
  const jobAddress = pathname.match(JOB_FILE);
  if (jobAddress && ['GET', 'HEAD', 'DELETE'].includes(req.method)) {
    const job = jobs.get(jobAddress[1]);
    if (!job) return send(res, 404, { error: 'no such job' }); // never made, or forgotten after a while
    if (req.method === 'DELETE') {
      details.route = 'gen3d';
      details.job = job.id;
      cancelJob(job);
    } else {
      details.quiet = true;
    }
    return send(res, 200, { job: publicJob(job) });
  }
  const route = Object.hasOwn(ROUTES, pathname) ? ROUTES[pathname] : null;
  if (req.method === 'POST' && route) {
    details.route = pathname.slice('/api/'.length);
    return route(req, res).catch((err) => {
      logger.error('internal error', { requestId, error: err.stack || String(err) });
      fail(res, new HttpError(500, 'internal error'));
    });
  }
  send(res, 404, { error: 'not found' });
});

// Anything that gets past the routes is written down before the process stops, as Node stops it anyway.
process.on('uncaughtException', (err) => {
  logger.error('uncaught exception, the service stops', { error: err.stack || String(err) });
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  logger.error('unhandled rejection, the service stops', { error: reason?.stack || String(reason) });
  process.exit(1);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    logger.info(`stopping (${signal})`);
    process.exit(0);
  });
}

server.listen(PORT, () => {
  const { port } = server.address();
  logger.info(`listening on port ${port}`);
  logger.info(`  this machine:   http://127.0.0.1:${port}/`);
  // Every LAN address works too; the page calls the API on the address it was opened from.
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    for (const alias of addresses || []) {
      if (alias.family === 'IPv4' && !alias.internal) logger.info(`  on the LAN:     http://${alias.address}:${port}/  (${name})`);
    }
  }
  // What pictures will be asked from. The key itself is never written down.
  logger.info(`  gateway:        ${GEMINI_BASE_URL}  (model ${GEMINI_MODEL})`);
  logger.info(`  3d model:       ${model3d.name}  (formats ${model3d.formats.join(', ')})`);
  logger.info(`  3d steps:       ${modelSteps.name}  (export for ${modelSteps.engines.join(', ')})`);
  if (!GEMINI_API_KEY) logger.warn('GEMINI_API_KEY is not set: every generation answers 500 until it is');
  if (logger.directory) logger.info(`  logs:           ${logger.directory}`);
});
