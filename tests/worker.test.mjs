import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

if (!globalThis.crypto) globalThis.crypto = webcrypto;
import worker, { normalizeCitations, validateCitations } from '../worker/index.js';

const ORIGIN = 'https://deepgotnochill-cmd.github.io';

function makeEnv({ fetchImpl, limitSuccess = true, apiKey = 'test-key', hasLimiter = true, withCache = true } = {}) {
  const store = new Map();
  const cache = withCache
    ? {
        async match(key) {
          const hit = store.get(key);
          return hit ? new Response(hit, { status: 200, headers: { 'Content-Type': 'application/json' } }) : null;
        },
        async put(key, resp) {
          store.set(key, await resp.text());
        },
      }
    : null;

  return {
    env: {
      GEMINI_API_KEY: apiKey,
      AI_LIMITER: hasLimiter ? { async limit() { return { success: limitSuccess }; } } : null,
      FETCH_IMPL: fetchImpl,
      CACHE_IMPL: cache,
    },
    store,
  };
}

function makeRequest(body, { method = 'POST', path = '/explain', origin = ORIGIN } = {}) {
  return new Request(`https://revlyth-ai.dattachaudhurydeep17.workers.dev${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(origin ? { Origin: origin } : {}),
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

function geminiOk(text) {
  return new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text }] } }],
      usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 40, totalTokenCount: 140 },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

test('single-excerpt explanation succeeds with line or bracketed citation', async () => {
  const { env } = makeEnv({
    fetchImpl: async () => geminiOk('`add` returns the sum of `a` and `b` (L1-L3).'),
  });
  const res = await worker.fetch(
    makeRequest({
      question: 'What does this function do?',
      sources: [{ path: 'src/index.ts', start: 1, end: 3, excerpt: 'export function add(a: number, b: number) {\n  return a + b;\n}' }],
    }),
    env
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.match(data.answer, /L1-L3/);
  assert.equal(data.cached, false);
});

test('four excerpts from the same file accept normalized adjacent ranges and grouped IDs', async () => {
  const sources = [
    { path: '.eslintrc.js', start: 14, end: 14, excerpt: 'module.exports = {' },
    { path: '.eslintrc.js', start: 15, end: 15, excerpt: "  extends: ['fbjs', 'prettier']," },
    { path: '.eslintrc.js', start: 22, end: 22, excerpt: "  plugins: ['jest', 'react']," },
    { path: '.eslintrc.js', start: 33, end: 36, excerpt: "  parser: 'babel-eslint',\n  parserOptions: {\n    ecmaVersion: 8,\n  }," },
  ];
  const { env } = makeEnv({
    fetchImpl: async () =>
      geminiOk('Exports ESLint config [1, 2] (L14–L15), loads plugins [3], and configures Babel [4: L33-L36].'),
  });
  const res = await worker.fetch(
    makeRequest({ question: 'What does this file do?', sources }),
    env
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.match(data.answer, /\[1\] \[2\]/);
  assert.match(data.answer, /\[4\] \(L33-L36\)/);
});

test('multiple files require every file cited in every paragraph and allow valid line numbers', async () => {
  const sources = [
    { path: 'src/a.ts', start: 1, end: 5, excerpt: "import { b } from './b';\nexport const a = b();" },
    { path: 'src/b.ts', start: 1, end: 5, excerpt: 'export function b() {\n  return 42;\n}' },
  ];
  // First excerpt is 2 lines, second is 3 lines; adjust end to match line count:
  sources[0].end = 2;
  sources[1].end = 3;

  const { env } = makeEnv({
    fetchImpl: async () =>
      geminiOk('`a.ts` [1] (L1-L2) imports `b` from `b.ts` [2] (L1-L3).\n\nBoth files are minimal [1] [2].'),
  });
  const res = await worker.fetch(
    makeRequest({ question: 'How do these files connect?', sources }),
    env
  );
  assert.equal(res.status, 200);
});

test('rejects gap-spanning, missing, fabricated, and overlapping out-of-range citations', () => {
  const sameFile = [
    { path: '.eslintrc.js', start: 14, end: 15, excerpt: 'a\nb' },
    { path: '.eslintrc.js', start: 33, end: 36, excerpt: 'c\nd\ne\nf' },
  ];
  assert.equal(validateCitations('Spans missing lines L14-L36.', sameFile).valid, false);
  assert.equal(validateCitations('No citations here at all.', sameFile).valid, false);
  assert.equal(validateCitations('Fabricated source [3].', sameFile).valid, false);
  assert.equal(validateCitations('Fabricated line L99.', sameFile).valid, false);

  const overlapMulti = [
    { path: 'src/a.ts', start: 1, end: 5, excerpt: '1\n2\n3\n4\n5' },
    { path: 'src/b.ts', start: 1, end: 15, excerpt: Array.from({ length: 15 }, (_, i) => String(i + 1)).join('\n') },
  ];
  // L12 is valid in [2], NOT in [1]
  assert.equal(validateCitations('In a.ts [1] (L12) and b.ts [2].', overlapMulti).valid, false);
  assert.equal(validateCitations('In a.ts [1] (L2) and b.ts [2] (L12).', overlapMulti).valid, true);
  assert.equal(normalizeCitations('[1, 2] L1–L2'), '[1] [2] L1-L2');
});

test('citation correction retry succeeds on bounded single retry', async () => {
  let calls = 0;
  const { env } = makeEnv({
    fetchImpl: async () => {
      calls++;
      if (calls === 1) return geminiOk('This file configures ESLint without citations.');
      return geminiOk('This file configures ESLint [1].');
    },
  });
  const res = await worker.fetch(
    makeRequest({
      question: 'Explain this config.',
      sources: [{ path: '.eslintrc.js', start: 14, end: 14, excerpt: 'module.exports = {}' }],
    }),
    env
  );
  assert.equal(res.status, 200);
  assert.equal(calls, 2);
  const data = await res.json();
  assert.equal(data.retried, true);
});

test('returns 502 CITATION_VALIDATION_FAILED after retry exhaustion and does not cache failure', async () => {
  let calls = 0;
  const { env, store } = makeEnv({
    fetchImpl: async () => {
      calls++;
      return geminiOk('Still missing any citations.');
    },
  });
  const res = await worker.fetch(
    makeRequest({
      question: 'Explain this config.',
      sources: [{ path: '.eslintrc.js', start: 14, end: 14, excerpt: 'module.exports = {}' }],
    }),
    env
  );
  assert.equal(res.status, 502);
  assert.equal(calls, 2);
  assert.equal(store.size, 0);
  const data = await res.json();
  assert.equal(data.code, 'CITATION_VALIDATION_FAILED');
});

test('cache hit avoids Gemini call and preserves rate limit check', async () => {
  let calls = 0;
  const { env } = makeEnv({
    fetchImpl: async () => {
      calls++;
      return geminiOk('Cached answer [1].');
    },
  });
  const body = {
    question: 'Explain this line.',
    sources: [{ path: 'a.ts', start: 1, end: 1, excerpt: 'export const x = 1;' }],
  };
  const r1 = await worker.fetch(makeRequest(body), env);
  assert.equal(r1.status, 200);
  assert.equal((await r1.json()).cached, false);

  const r2 = await worker.fetch(makeRequest(body), env);
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).cached, true);
  assert.equal(calls, 1);
});

test('handles HTTP 400, 429, 502 provider failure, and 503 timeout/unconfigured cleanly', async () => {
  const badReq = await worker.fetch(
    makeRequest({ question: 'hi', sources: [] }),
    makeEnv({ fetchImpl: async () => geminiOk('x') }).env
  );
  assert.equal(badReq.status, 400);

  const limited = await worker.fetch(
    makeRequest({ question: 'Explain?', sources: [{ path: 'a.ts', start: 1, end: 1, excerpt: 'x' }] }),
    makeEnv({ limitSuccess: false }).env
  );
  assert.equal(limited.status, 429);

  const providerErr = await worker.fetch(
    makeRequest({ question: 'Explain?', sources: [{ path: 'a.ts', start: 1, end: 1, excerpt: 'x' }] }),
    makeEnv({ fetchImpl: async () => new Response('upstream error', { status: 503 }) }).env
  );
  assert.equal(providerErr.status, 502);

  const timedOut = await worker.fetch(
    makeRequest({ question: 'Explain?', sources: [{ path: 'a.ts', start: 1, end: 1, excerpt: 'x' }] }),
    makeEnv({
      fetchImpl: async () => {
        const err = new Error('The operation timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    }).env
  );
  assert.equal(timedOut.status, 503);
  assert.equal((await timedOut.json()).code, 'PROVIDER_TIMEOUT');

  const unconfigured = await worker.fetch(
    makeRequest({ question: 'Explain?', sources: [{ path: 'a.ts', start: 1, end: 1, excerpt: 'x' }] }),
    makeEnv({ apiKey: '' }).env
  );
  assert.equal(unconfigured.status, 503);
});

test('frontend cloudEndpoint preserves HTTP status/timeout messages and falls back to local source review', async () => {
  const html = await readFile('Revlyth.html', 'utf8');
  const featured = JSON.parse(await readFile('public/featured.json', 'utf8'));
  const targetFile = featured.files.find(f => /\.(?:js|ts)$/.test(f.path) && f.size > 20 && f.size < 60000) || featured.files[0];
  const sampleCode = ('export function add(a, b) {\n  return a + b;\n}\n').padEnd(targetFile.size, ' ');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

  async function runExplainCase(workerResponder) {
    const events = {};
    const timeoutsSeen = [];
    let attempts=0;
    const root = {
      dataset: {},
      insertAdjacentHTML() {},
      addEventListener: (name, cb) => { events[name] = cb; },
      querySelector: () => ({ setAttribute() {}, focus() {}, scrollIntoView() {} }),
    };
    const origTimeout = AbortSignal.timeout;
    const FakeAbortSignal = {
      timeout(ms) {
        timeoutsSeen.push(ms);
        return origTimeout(ms);
      },
    };
    const fetchMock = async (url) => {
      if (String(url).startsWith('https://revlyth-ai.dattachaudhurydeep17.workers.dev')) {
        attempts++;
        return workerResponder();
      }
      if (String(url).includes('api.github.com/repos/')) {
        return new Response(
          JSON.stringify({
            path: targetFile.path,
            type: 'file',
            encoding: 'base64',
            size: targetFile.size,
            sha: targetFile.sha,
            content: Buffer.from(sampleCode, 'utf8').toString('base64'),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    };

    const context = {
      fetch: fetchMock,
      setTimeout,
      AbortSignal: FakeAbortSignal,
      atob: (s) => Buffer.from(s, 'base64').toString('binary'),
      TextDecoder,
      Uint8Array,
      location: { origin: ORIGIN, hash: '#spark' },
      document: {
        querySelector: () => root,
        addEventListener() {},
        body: { classList: { contains: () => false, remove() {} } },
      },
      window: { scrollTo() {}, addEventListener() {} },
    };
    vm.runInNewContext(script, context);
    await new Promise((r) => setImmediate(r));

    // Select targetFile, enter question, and submit #explain
    events.change({ target: { id: 'source', value: targetFile.path } });
    events.input({ target: { id: 'question', value: 'What does this file do?' } });
    await events.submit({ preventDefault() {}, target: { id: 'explain' }, submitter: null });
    await new Promise((r) => setTimeout(r, 10));
    return { html: root.innerHTML, timeoutsSeen, attempts };
  }

  // 502 Citation validation failure
  const r502 = await runExplainCase(async () =>
    new Response(JSON.stringify({ error: 'Source citation validation failed', code: 'CITATION_VALIDATION_FAILED' }), { status: 502 })
  );
  assert.ok(r502.timeoutsSeen.includes(30000));
  assert.equal(r502.attempts,2);
  assert.match(r502.html, /AI could not verify citations against the selected source\./);
  assert.match(r502.html, /Source review · no AI/);

  // 429 Rate limit
  const r429 = await runExplainCase(async () =>
    new Response(JSON.stringify({ error: 'Rate limit reached', code: 'RATE_LIMITED' }), { status: 429 })
  );
  assert.equal(r429.attempts,1);
  assert.match(r429.html, /AI request limit reached/);
  assert.match(r429.html, /Source review · no AI/);

  // 400 Invalid request
  const r400 = await runExplainCase(async () =>
    new Response(JSON.stringify({ error: 'Invalid source evidence', code: 'INVALID_SOURCE_EVIDENCE' }), { status: 400 })
  );
  assert.equal(r400.attempts,1);
  assert.match(r400.html, /The selected source excerpts could not be processed by AI\./);
  assert.match(r400.html, /Source review · no AI/);

  // 503 Provider outage
  const r503 = await runExplainCase(async () =>
    new Response(JSON.stringify({ error: 'Service unavailable', code: 'SERVICE_UNAVAILABLE' }), { status: 503 })
  );
  assert.equal(r503.attempts,2);
  assert.match(r503.html, /Cloud AI is temporarily unavailable\./);
  assert.match(r503.html, /Source review · no AI/);

  // TimeoutError
  const rTimeout = await runExplainCase(async () => {
    const e = new Error('Timed out');
    e.name = 'TimeoutError';
    throw e;
  });
  assert.match(rTimeout.html, /Revlyth AI timed out after 30 seconds\./);
  assert.match(rTimeout.html, /Source review · no AI/);

  // Network error
  const rNet = await runExplainCase(async () => {
    throw new TypeError('Failed to fetch');
  });
  assert.match(rNet.html, /Could not reach the AI service\./);
  assert.match(rNet.html, /Source review · no AI/);
});
