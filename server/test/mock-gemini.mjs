// Fake Gemini-compatible gateway, used only by the tests.
// Implements POST /v1beta/models/<model>:generateContent the way the relay does.
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

export const TEST_KEY = 'test-key';
export const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
// A real generated image (1024x1024 JPEG, 409 KB), so tests can run with a life-size answer for free.
export const SAMPLE = fileURLToPath(new URL('./samples/concept-sample.jpg', import.meta.url));

const imageResponse = (mimeType, data) => ({
  candidates: [{ content: { parts: [{ inlineData: { mimeType, data } }] }, finishReason: 'STOP' }],
  usageMetadata: { promptTokenCount: 42, candidatesTokenCount: 1120, totalTokenCount: 1162 }
});

const RESPONSES = {
  ok: imageResponse('image/jpeg', PNG_1X1),
  sample: imageResponse('image/jpeg', fs.readFileSync(SAMPLE).toString('base64')),
  // The gateway has also answered with snake_case field names.
  snake: { candidates: [{ content: { parts: [{ inline_data: { mime_type: 'image/png', data: PNG_1X1 } }] }, finishReason: 'STOP' }] }
};

// setMode(): ok | sample | snake | noimage | blocked | http500 | html500 | hang
// holdAfter(n) answers the first n requests and keeps every later one waiting until release().
export async function startMockGemini() {
  const requests = [];
  const state = { mode: 'ok', holdAfter: Infinity, aborted: 0 };
  const waiting = [];
  const server = http.createServer((req, res) => {
    // Counted when the service drops a request it is still waiting for.
    res.on('close', function () {
      if (!this.writableEnded) state.aborted += 1;
    });
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', async () => {
      const json = (status, payload) => {
        if (res.destroyed) return;
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
      };
      try {
        const body = JSON.parse(raw);
        requests.push({ method: req.method, url: req.url, authorization: req.headers.authorization, body });
        if (req.headers.authorization !== `Bearer ${TEST_KEY}`) return json(401, { error: { code: 401, message: 'API key not valid.' } });
        if (req.method !== 'POST' || !/^\/v1beta\/models\/[^:]+:generateContent$/.test(req.url)) {
          return json(404, { error: { message: 'no such route' } });
        }
        while (requests.length > state.holdAfter) await new Promise((resolve) => waiting.push(resolve));
        if (res.destroyed) return;
        if (state.mode === 'http500') return json(500, { error: { message: 'relay failed at https://relay.example.com/v1 from 10.0.0.8' } });
        // What the gateway in use answered on 2026-12-17 to any request body above about 8 KB.
        if (state.mode === 'html500') {
          res.writeHead(500, { 'Content-Type': 'text/html' });
          return res.end('<html>\r\n<head><title>500 Internal Server Error</title></head>\r\n<body><center><h1>500 Internal Server Error</h1></center><hr><center>openresty</center></body></html>');
        }
        if (state.mode === 'hang') return; // never answers; the connection is dropped by close()
        if (state.mode === 'blocked') return json(200, { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } });
        if (state.mode === 'noimage') return json(200, { candidates: [{ content: { parts: [{ text: 'I cannot create that.' }] }, finishReason: 'STOP' }] });
        return json(200, RESPONSES[state.mode] || RESPONSES.ok);
      } catch (err) {
        // A broken fake must answer, or the test waits forever instead of failing.
        json(500, { error: { message: `fake gateway: ${err.message}` } });
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    get aborted() {
      return state.aborted;
    },
    setMode(next) {
      state.mode = next;
    },
    holdAfter(count) {
      state.holdAfter = count;
    },
    release() {
      state.holdAfter = Infinity;
      waiting.splice(0).forEach((resolve) => resolve());
    },
    close() {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    }
  };
}
