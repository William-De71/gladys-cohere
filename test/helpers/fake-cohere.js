// -----------------------------------------------------------------------------
// A fake Cohere API on 127.0.0.1, for the tests: real HTTP, no network.
//
// Every request is recorded (`requests`); the answer of each route comes from
// a queue of handlers (`reply(route, handler)`), or a default one. A handler
// returns `{ status, body, headers }`. The fixtures follow the API reference
// (docs.cohere.com/v2/reference/chat and list-models, read on 2026-12-05);
// the 401 body was captured from the real API with a made-up key on
// 2026-12-05. The chat answers are not captured.
//
// `node --test` also runs this file: nothing starts on import.
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';

export const API_KEY = 'co-test0123456789abcdefABCDEF';

/**
 * @description A chat answer as Cohere returns it (API v2).
 * @param {object} [message] - The assistant message (`content`, `tool_calls`, `tool_plan`).
 * @param {object} [extra] - Other fields (finish_reason, usage).
 * @returns {object} The body.
 */
export function chatResponse(
  message = { content: [{ type: 'text', text: 'Bonjour !' }] },
  extra = {},
) {
  return {
    id: 'c14c80c3-18eb-4519-9460-6c92edd8cfb4',
    finish_reason: extra.finish_reason ?? 'COMPLETE',
    message: { role: 'assistant', ...message },
    usage: extra.usage ?? {
      billed_units: { input_tokens: 1800, output_tokens: 60 },
      tokens: { input_tokens: 2100, output_tokens: 60 },
      cached_tokens: 1536,
    },
  };
}

/** GET /v1/models?endpoint=chat, in the shape of the API reference. */
export const MODELS = [
  {
    name: 'command-a-plus-05-2026',
    is_deprecated: false,
    endpoints: ['chat'],
    finetuned: false,
    context_length: 128000,
    features: ['tools', 'vision', 'reasoning'],
  },
  { name: 'command-a-03-2025', is_deprecated: false, endpoints: ['chat'], context_length: 256000 },
  {
    name: 'command-a-reasoning-08-2025',
    is_deprecated: false,
    endpoints: ['chat'],
    context_length: 256000,
  },
  { name: 'command-a-translate-08-2025', is_deprecated: false, endpoints: ['chat'] },
  { name: 'command-r-08-2024', is_deprecated: false, endpoints: ['chat'], context_length: 128000 },
  {
    name: 'command-r7b-12-2024',
    is_deprecated: false,
    endpoints: ['chat'],
    context_length: 128000,
  },
  { name: 'command-r-plus', is_deprecated: true, endpoints: ['chat'], context_length: 128000 },
];

/**
 * @description Start the fake API.
 * @returns {Promise<object>} `{ url, requests, reply, close }`.
 */
export async function startFakeCohere() {
  const requests = [];
  const queues = new Map();
  const defaults = {
    'POST /v2/chat': () => ({ status: 200, body: chatResponse() }),
    'GET /v1/models': () => ({ status: 200, body: { models: MODELS } }),
  };

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const path = decodeURIComponent(req.url);
      const route = `${req.method} ${path.split('?')[0]}`;
      const request = {
        route,
        path,
        headers: req.headers,
        authorization: req.headers.authorization,
        body: raw ? JSON.parse(raw) : null,
      };
      requests.push(request);
      let answer;
      if (!request.authorization) {
        answer = {
          status: 401,
          body: { id: '0cfa4406-f87d-4c51-9e2f-8b536e5ee8b9', message: 'no api key supplied' },
        };
      } else if (request.authorization !== `Bearer ${API_KEY}`) {
        answer = {
          status: 401,
          body: {
            id: '527a1b1b-6936-473e-90af-3dbd0ee79e52',
            message:
              'Incorrect API key provided: ************. You can find your API key at https://dashboard.cohere.com/api-keys.',
          },
        };
      } else {
        const queue = queues.get(route);
        const handler = queue?.length ? queue.shift() : defaults[route];
        answer = handler
          ? handler(request)
          : { status: 404, body: { message: '404 page not found' } };
      }
      res.writeHead(answer.status, {
        'Content-Type': 'application/json',
        ...(answer.headers ?? {}),
      });
      res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    /**
     * @description Queue the answer of the next request of a route.
     * @param {string} route - "POST /v2/chat", "GET /v1/models".
     * @param {Function|object} handler - `(request) => answer`, or the answer.
     */
    reply(route, handler) {
      if (!queues.has(route)) {
        queues.set(route, []);
      }
      queues.get(route).push(typeof handler === 'function' ? handler : () => handler);
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
