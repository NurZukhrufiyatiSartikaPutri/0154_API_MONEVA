const test = require('node:test');
const assert = require('node:assert');
const app = require('../app');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
      resolve();
    });
  });
});

test.after(() => new Promise((resolve) => server.close(resolve)));

test('GET /api/v1/health mengembalikan 200 OK', async () => {
  const res = await fetch(`${baseUrl}/health`);
  const body = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(body.success, true);
  assert.strictEqual(body.data.status, 'OK');
});

test('Endpoint yang tidak ada mengembalikan 404 terstruktur', async () => {
  const res = await fetch(`${baseUrl}/tidak-ada`);
  const body = await res.json();
  assert.strictEqual(res.status, 404);
  assert.strictEqual(body.success, false);
  assert.strictEqual(body.code, 'NOT_FOUND');
});
