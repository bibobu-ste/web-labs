const path = require('node:path');
const { mkdir, appendFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');

const Koa = require('koa');
const Router = require('@koa/router');
const serve = require('koa-static');
const bodyParser = require('koa-bodyparser');

const HOST = '0.0.0.0';
const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.jsonl');

const LIMITS = { name: 100, email: 254, subject: 150, message: 2000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object.';
  }
  for (const field of Object.keys(LIMITS)) {
    if (typeof body[field] !== 'string') {
      return `Field "${field}" must be a string.`;
    }
    const value = body[field].trim();
    if (!value) return `Field "${field}" is required.`;
    if (value.length > LIMITS[field]) {
      return `Field "${field}" must be at most ${LIMITS[field]} characters.`;
    }
  }
  if (!EMAIL_RE.test(body.email.trim())) {
    return 'A valid email address is required.';
  }
  if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
    return 'Rating must be an integer from 1 to 5.';
  }
  return null;
}

const app = new Koa();
const router = new Router();

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    const status = err.status || 500;
    ctx.status = status;
    if (status >= 500) {
      console.error(err);
      ctx.body = { ok: false, error: 'Internal server error.' };
    } else if (status === 413) {
      ctx.body = { ok: false, error: 'Request body is too large.' };
    } else {
      ctx.body = { ok: false, error: 'Invalid JSON in request body.' };
    }
  }
});

app.use(bodyParser({ enableTypes: ['json'], jsonLimit: '10kb' }));

router.post('/api/contact', async (ctx) => {
  const body = ctx.request.body;
  const error = validate(body);
  if (error) {
    ctx.status = 400;
    ctx.body = { ok: false, error };
    return;
  }

  const record = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    name: body.name.trim(),
    email: body.email.trim(),
    subject: body.subject.trim(),
    message: body.message.trim(),
    rating: body.rating,
  };

  await mkdir(DATA_DIR, { recursive: true });
  await appendFile(FEEDBACK_FILE, JSON.stringify(record) + '\n', 'utf8');

  ctx.status = 201;
  ctx.body = { ok: true, message: 'Feedback saved locally.', id: record.id };
});

app.use(router.routes());
app.use(router.allowedMethods());
app.use(serve(PUBLIC_DIR));

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://localhost:${PORT} (bound to ${HOST})`);
});