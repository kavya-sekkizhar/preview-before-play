import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import worker from './dist/server/index.js';

const host = '127.0.0.1';
const port = Number(process.env.PORT || 8787);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid local port.');
const address = host + ':' + port;
const origin = 'http://' + address;
const db = new DatabaseSync(fileURLToPath(new URL('./local.sqlite', import.meta.url)));
db.exec(readFileSync(new URL('./drizzle/0000_watchlist.sql', import.meta.url), 'utf8'));
const env = {
  YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  LIVE_SCANS: process.env.LIVE_SCANS,
  DB: {
    prepare(sql) {
      const statement = db.prepare(sql);
      return { bind: (...values) => ({
        first: async () => statement.get(...values),
        run: async () => ({ meta: statement.run(...values) }),
      }) };
    },
  },
};

// This single-user development adapter is deliberately restricted to loopback.
createServer(async (input, output) => {
  try {
    if (input.headers.host !== address || !input.url?.startsWith('/') || input.url.startsWith('//')) {
      output.writeHead(403).end('Use the exact local URL printed at startup.');
      return;
    }
    const url = new URL(input.url, origin);
    if (url.origin !== origin) { output.writeHead(403).end(); return; }
    const headers = new Headers(input.headers);
    headers.set('oai-authenticated-user-id', 'local-development');
    const buffers = [];
    let size = 0;
    for await (const chunk of input) {
      size += chunk.length;
      if (size > 32000) { output.writeHead(413).end(); return; }
      buffers.push(chunk);
    }
    const method = input.method ?? 'GET';
    const request = new Request(url, { method, headers, ...(method === 'GET' || method === 'HEAD' ? {} : { body: Buffer.concat(buffers) }) });
    const response = await worker.fetch(request, env);
    output.writeHead(response.status, Object.fromEntries(response.headers));
    output.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    if (!output.headersSent) output.writeHead(500);
    output.end('Local request failed.');
  }
}).listen(port, host, () => process.stdout.write('Preview Before Play: ' + origin + '\n'));
