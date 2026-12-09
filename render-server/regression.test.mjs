import test from 'node:test';
import assert from 'node:assert/strict';
process.env.VERCEL = '1';
process.env.DATABASE_URL = 'postgres://test:test@localhost/test';
process.env.SESSION_SECRET = 'local-test-secret-not-used-in-production';
process.env.ADMIN_ACCESS_CODE = 'local-test-admin';
const { db, pool } = await import('./sdk.js');

test('transaction commits a valid balance and rolls back failed guards', async () => {
  const original = pool.connect;
  for (const ok of [true, false]) {
    const calls = [];
    let released = false;
    pool.connect = async () => ({
      query: async sql => { calls.push(sql); return { rows: [{ ok }], rowCount: 1 }; },
      release: () => { released = true; }
    });
    try {
      const pending = db.transaction([{ sql: 'SELECT balance >= 0 AS ok', requireTrue: 'insufficient_points' }]);
      if (ok) await pending;
      else await assert.rejects(pending, /insufficient_points/);
      assert.equal(calls.at(-1), ok ? 'COMMIT' : 'ROLLBACK');
      assert.equal(released, true);
    } finally { pool.connect = original; }
  }
});

test('stock changed concurrently rolls back redemption', async () => {
  const original = pool.connect;
  const calls = [];
  pool.connect = async () => ({
    query: async sql => { calls.push(sql); return { rows: [], rowCount: 0 }; }, release() {}
  });
  try {
    await assert.rejects(db.transaction([{sql:'UPDATE rewards SET stock=stock-1 WHERE id=$1 AND stock>0',params:['test']}]), /out_of_stock/);
    assert.equal(calls.at(-1), 'ROLLBACK');
  } finally { pool.connect = original; }
});

test('HTTP rejects malformed JSON and protects private responses from caching', async () => {
  const { default: app } = await import('./index.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const session = await fetch(base+'/api/auth/session');
    assert.equal(session.status, 200);
    assert.match(session.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await session.json(), { user: null });
    const malformed = await fetch(base+'/api/auth/password/login', {method:'POST',headers:{'content-type':'application/json'},body:'{'});
    assert.equal(malformed.status, 400);
    const restricted = await fetch(base+'/api/student/dashboard');
    assert.equal(restricted.status, 401);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
