// Unit tests for the service's logging.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '../log.mjs';

const TIME = '2026-12-17T04:00:00.000Z';
const at = () => new Date(TIME);

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrmax-log-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function read(dir, name) {
  return fs.readFileSync(path.join(dir, `${name}.log`), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

// A logger that prints into an array instead of to the terminal.
function quiet(options) {
  const printed = [];
  return { printed, logger: createLogger({ ...options, console: { log: (line) => printed.push(line), error: (line) => printed.push(line) }, now: at }) };
}

test('every event is one JSON line in app.log and one readable line on the console', (t) => {
  const dir = scratch(t);
  const { printed, logger } = quiet({ dir });
  logger.info('listening on port 5500');
  logger.warn('gateway did not answer', { requestId: 'r1', kind: 'network', upstreamMs: 10500, skipped: undefined });
  logger.error('image not saved', { error: 'disk full' });
  assert.equal(logger.directory, dir);
  assert.deepEqual(read(dir, 'app'), [
    { time: TIME, level: 'info', message: 'listening on port 5500' },
    { time: TIME, level: 'warn', message: 'gateway did not answer', requestId: 'r1', kind: 'network', upstreamMs: 10500 },
    { time: TIME, level: 'error', message: 'image not saved', error: 'disk full' }
  ]);
  assert.deepEqual(printed, [
    `${TIME} listening on port 5500`,
    `${TIME} gateway did not answer requestId=r1 kind=network upstreamMs=10500`,
    `${TIME} image not saved error=disk full`
  ]);
  assert.ok(!fs.existsSync(path.join(dir, 'access.log')), 'nothing but requests goes into access.log');
});

test('a request goes to access.log with its id, its status and what the route added', (t) => {
  const dir = scratch(t);
  const { printed, logger } = quiet({ dir });
  logger.access({ requestId: 'r5', method: 'POST', path: '/api/genfour/step', status: 502, durationMs: 1500, ip: '127.0.0.1', route: 'genfour/step', step: 'left', views: ['front'], error: 'Gemini HTTP 500', detail: '<html>\r\n<head><title>500</title></head>\r\n</html>' });
  logger.access({ requestId: 'r6', method: 'GET', path: '/', status: 200, durationMs: 2, ip: '' });
  assert.deepEqual(read(dir, 'access'), [
    { time: TIME, level: 'info', message: 'POST /api/genfour/step', requestId: 'r5', status: 502, durationMs: 1500, ip: '127.0.0.1', route: 'genfour/step', step: 'left', views: ['front'], error: 'Gemini HTTP 500', detail: '<html>\r\n<head><title>500</title></head>\r\n</html>' },
    { time: TIME, level: 'info', message: 'GET /', requestId: 'r6', status: 200, durationMs: 2, ip: '' }
  ]);
  // In the file the gateway's answer is kept as it was; on the console it stays on one line.
  assert.deepEqual(printed, [
    `${TIME} 502 POST /api/genfour/step 127.0.0.1 1500ms [r5] route=genfour/step step=left views=["front"] error=Gemini HTTP 500 detail="<html>\\r\\n<head><title>500</title></head>\\r\\n</html>"`,
    `${TIME} 200 GET / - 2ms [r6]`
  ]);
  assert.ok(printed.every((line) => !line.includes('\n')), 'one event, one console line');
  assert.ok(!fs.existsSync(path.join(dir, 'app.log')));
});

test('a file is rolled over by size, and only the newest rolled-over files stay', (t) => {
  const dir = scratch(t);
  const { logger } = quiet({ dir, maxBytes: 300, keep: 2 });
  for (let index = 0; index < 12; index++) logger.info(`line ${index} ${'x'.repeat(60)}`);
  const names = fs.readdirSync(dir).sort();
  assert.deepEqual(names, ['app.log', 'app.log.1', 'app.log.2']);
  for (const name of names) assert.ok(fs.statSync(path.join(dir, name)).size <= 300, `${name} stays under the limit`);
  // Two lines fit in a file of 300 bytes. Of the 12 written, the current file and the two kept ones
  // remain: the newest six, in order, the oldest file having the lowest numbers.
  const parse = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const all = ['app.log.2', 'app.log.1', 'app.log'].flatMap((name) => parse(path.join(dir, name)));
  assert.deepEqual(all.map((record) => Number(record.message.split(' ')[1])), [6, 7, 8, 9, 10, 11]);
});

test('below the level nothing is written; without a directory nothing goes to a file', (t) => {
  const dir = scratch(t);
  const quietOne = quiet({ dir, level: 'warn' });
  quietOne.logger.info('not worth a line at this level');
  quietOne.logger.warn('worth a line');
  quietOne.logger.access({ requestId: 'r1', method: 'GET', path: '/', status: 200, durationMs: 1, ip: '' });
  assert.deepEqual(quietOne.printed, [`${TIME} worth a line`]);
  assert.equal(read(dir, 'app').length, 1);

  const noFiles = quiet({ level: 'debug' });
  noFiles.logger.debug('only on the console');
  assert.equal(noFiles.logger.directory, '');
  assert.deepEqual(noFiles.printed, [`${TIME} only on the console`]);
});

test('a log directory that cannot be created is said out loud and does not stop anything', (t) => {
  const dir = scratch(t);
  const blocker = path.join(dir, 'blocker');
  fs.writeFileSync(blocker, ''); // its parent is a regular file, so the directory can never be made
  const { printed, logger } = quiet({ dir: path.join(blocker, 'logs') });
  logger.info('still running');
  assert.equal(logger.directory, '');
  assert.deepEqual(fs.readdirSync(dir), ['blocker']);
  assert.equal(printed.length, 2);
  assert.match(printed[0], /LOG directory cannot be created/);
  assert.equal(printed[1], `${TIME} still running`);
});
