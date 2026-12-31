import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

test('vercel.json encaminha /api/* e a função responde pelo caminho original', async (t) => {
  const { rewrites } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api'));

  process.env.ARMAZENAMENTO = 'memoria';
  const { default: handler } = await import('../api/index.js');
  const servidor = createServer(handler).listen(0);
  t.after(() => servidor.close());
  await new Promise((ok) => servidor.once('listening', ok));
  const base = `http://localhost:${servidor.address().port}`;
  assert.equal((await fetch(`${base}/api/saude`)).status, 200);
  assert.equal((await fetch(`${base}/api/gestao/unidades`)).status, 401);
});
