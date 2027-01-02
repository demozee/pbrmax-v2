// Logging of the service, with no dependency.
//
// Every event is written twice: to the console as one line a person can read, and, when a directory is
// given, to a file as one JSON line a program can read later.
//   access.log   one record per HTTP request
//   app.log      everything else: start-up, configuration, upstream failures, crashes
// A file is rolled over when it grows past `maxBytes`; the newest `keep` rolled-over files stay.
import fs from 'node:fs';
import path from 'node:path';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

// One value on a console line: text as it is, anything else as JSON. Text that runs over several
// lines (the gateway's own error page) is shown as JSON, so that one event stays on one line.
function show(value) {
  if (typeof value !== 'string') return JSON.stringify(value);
  return /[\r\n]/.test(value) ? JSON.stringify(value) : value;
}

const printable = (fields) =>
  Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${show(value)}`)
    .join(' ');

export function createLogger({
  dir = '',
  level = 'info',
  maxBytes = 10 * 1024 * 1024,
  keep = 5,
  console: sink = globalThis.console,
  now = () => new Date()
} = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;
  let directory = dir ? path.resolve(dir) : '';
  if (directory) {
    try {
      fs.mkdirSync(directory, { recursive: true });
    } catch (err) {
      // A log that cannot be written must not keep the service from starting.
      sink.error(`${new Date().toISOString()} LOG directory cannot be created, so nothing is logged to files: ${err.message}`);
      directory = '';
    }
  }
  const files = new Map(); // name -> { file, bytes }

  function target(name) {
    if (!files.has(name)) {
      const file = path.join(directory, `${name}.log`);
      files.set(name, { file, bytes: fs.existsSync(file) ? fs.statSync(file).size : 0 });
    }
    return files.get(name);
  }

  // access.log becomes access.log.1, access.log.1 becomes access.log.2, and so on.
  function roll(name) {
    const { file } = target(name);
    const kept = Math.max(1, keep);
    for (let index = kept; index >= 2; index--) {
      const from = `${file}.${index - 1}`;
      if (fs.existsSync(from)) fs.renameSync(from, `${file}.${index}`);
    }
    fs.renameSync(file, `${file}.1`);
  }

  function append(name, record) {
    if (!directory) return;
    try {
      const current = target(name);
      const line = `${JSON.stringify(record)}\n`;
      const size = Buffer.byteLength(line);
      if (current.bytes > 0 && current.bytes + size > maxBytes) {
        roll(name);
        current.bytes = 0;
      }
      // Written at once: a record must be on disk before the process goes down for good.
      fs.appendFileSync(current.file, line);
      current.bytes += size;
    } catch (err) {
      // A log that cannot be written is said out loud, but it must not stop the service.
      sink.error(`${record.time} LOG file cannot be written: ${err.message}`);
    }
  }

  function log(level, message, fields = {}) {
    if (LEVELS[level] < threshold) return;
    const record = { time: now().toISOString(), level, message, ...fields };
    const extra = printable(fields);
    (level === 'error' ? sink.error : sink.log).call(sink, `${record.time} ${message}${extra ? ` ${extra}` : ''}`);
    append('app', record);
  }

  // One HTTP request that is over: in access.log, and on the console like the other events.
  function access({ requestId, method, path: pathname, status, durationMs, ip, ...details }) {
    if (LEVELS.info < threshold) return;
    const record = { time: now().toISOString(), level: 'info', message: `${method} ${pathname}`, requestId, status, durationMs, ip, ...details };
    const extra = printable(details);
    sink.log(`${record.time} ${status} ${method} ${pathname} ${ip || '-'} ${durationMs}ms [${requestId}]${extra ? ` ${extra}` : ''}`);
    append('access', record);
  }

  return {
    debug: (message, fields) => log('debug', message, fields),
    info: (message, fields) => log('info', message, fields),
    warn: (message, fields) => log('warn', message, fields),
    error: (message, fields) => log('error', message, fields),
    access,
    directory
  };
}
