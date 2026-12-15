import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

process.env.VERCEL = '1';
process.env.DATABASE_URL = 'postgres://test:test@localhost/test';
process.env.SESSION_SECRET = 'local-test-secret-not-used-in-production';
process.env.ADMIN_ACCESS_CODE = 'local-test-admin';
process.env.ECO_POINT_EVENT_CLOSED_AT = '2026-12-15T00:00:00+07:00';
process.env.ECO_POINT_EVENT_WINNERS = JSON.stringify(['Fixture One', 'Fixture Two & Co.', 'Fixture Three']);

const { db } = await import('./sdk.js');
const { default: app } = await import('./index.js');

test('closure displays the public podium without enabling participant actions or exposing admin data', async () => {
  const originalQuery = db.query;
  db.query = async (sql, params) => {
    if (sql.includes('FROM eco_admin_code_sessions')) return { rows: [{ username: 'Operator' }] };
    if (sql.includes('FROM eco_contest_leaderboard()')) {
      return { rows: [{ full_name: 'Fixture One', total_points: '35', approved_reports: '7' }] };
    }
    if (sql.includes('COUNT(DISTINCT report.user_id)')) {
      assert.deepEqual(params, ['2026-12-14T17:00:00.000Z']);
      return { rows: [{ total: 9 }] };
    }
    if (sql.includes('SELECT * FROM eco_contest WHERE')) return { rows: [{ id: 1 }] };
    throw new Error('Unexpected query: ' + sql);
  };

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const request = (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
  try {
    for (const path of ['/', '/dashboard', '/login', '/index.html', '/login.html']) {
      const response = await request(path);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /Selamat untuk para juara!/);
      assert.match(html, /Angka poin di bawah adalah angka contoh/);
      assert.match(html, /Juara 1<\/span>\s+<h2>Fixture One<\/h2>\s+<p class="score"><strong>185<\/strong> poin[\s\S]+Mouse JETE MO106/);
      assert.match(html, /Juara 2<\/span>\s+<h2>Fixture Two &amp; Co\.<\/h2>\s+<p class="score"><strong>160<\/strong> poin[\s\S]+Earphone JETE Eazy 3/);
      assert.match(html, /Juara 3<\/span>\s+<h2>Fixture Three<\/h2>\s+<p class="score"><strong>145<\/strong> poin[\s\S]+Mousepad JETE/);
    }
    for (const [path, method] of [
      ['/api/auth/password/login', 'POST'], ['/api/auth/password/register', 'POST'],
      ['/api/student/dashboard', 'GET'], ['/api/student/reports', 'POST'], ['/api/public/event', 'GET']
    ]) {
      const response = await request(path, { method, headers: { cookie: 'eco_member_session='+'a'.repeat(64) } });
      assert.equal(response.status, 403);
      assert.equal((await response.json()).code, 'event_closed');
    }
    assert.match(await (await request('/admin/')).text(), /Eco-Point Admin/);
    assert.deepEqual(await (await request('/api/admin/code-login')).json(), { authenticated: false });
    assert.equal((await request('/api/admin/event')).status, 401);

    const headers = { cookie: 'eco_admin_session='+'b'.repeat(64) };
    const results = await request('/api/admin/event', { headers });
    assert.match(results.headers.get('cache-control'), /no-store/);
    assert.deepEqual((await results.json()).closure, {
      total_participants: 9,
      winners: [
        { rank: 1, full_name: 'Fixture One', points: 35 },
        { rank: 2, full_name: 'Fixture Two & Co.', points: null },
        { rank: 3, full_name: 'Fixture Three', points: null }
      ],
      simulated_points: [185, 160, 145, 130, 115, 110, 95, 75, 65, 60]
    });
    assert.equal((await request('/api/admin/event', { method: 'PUT', headers })).status, 409);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.query = originalQuery;
  }
});
