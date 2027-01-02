import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

const root = mkdtempSync(path.join(tmpdir(), 'haldar-check-'));
Object.assign(process.env, {
  NODE_ENV: 'production', DB_PATH: path.join(root, 'test.db'),
  UPLOAD_DIR: path.join(root, 'uploads'), JWT_SECRET: randomBytes(32).toString('hex'),
  ADMIN_INITIAL_PASSWORD: '', GOOGLE_CLIENT_ID: '', CORS_ORIGIN: 'https://market.example',
  SUPABASE_URL: '', SUPABASE_ANON_KEY: '', TURSO_DATABASE_URL: '', VERCEL: '',
});
const { app } = await import('../src/app');
const { seedDatabase } = await import('../src/db/seed');
const { AuthService } = await import('../src/services/authService');
const { KycService } = await import('../src/services/kycService');
const { isAllowedOrigin } = await import('../src/config/origins');
const { GoogleAuthService } = await import('../src/services/googleAuthService');
await assert.rejects(seedDatabase(), /ADMIN_INITIAL_PASSWORD/);
await assert.rejects(seedDatabase(true), /Fixture seeding/);
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(24).toString('hex');
await seedDatabase();
assert.equal(isAllowedOrigin('https://market.example'), true);
assert.equal(isAllowedOrigin('https://halder-preview.vercel.app'), false);
await assert.rejects(GoogleAuthService.verifyIdToken('disabled'), /unavailable/);
const { token: admin } = await AuthService.login('admin', process.env.ADMIN_INITIAL_PASSWORD);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const address = server.address();
  assert(address && typeof address !== 'string');
  const url = 'http://127.0.0.1:' + address.port + '/api/v1';
  for (const role of ['customer', 'farmer']) {
    const body = { role, name: 'Local Example', email: role + '@example.org', phone: '' };
    const register = (password?: string) => fetch(url + '/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, password }),
    });
    assert.equal((await register()).status, 400);
    const response = await register(randomBytes(12).toString('hex'));
    assert.equal(response.status, 201);
    const { data } = await response.json();
    assert.equal(data.user.phone, '');
    if (role !== 'farmer') continue;
    assert.equal(data.farmerProfile.rating, null);
    assert.equal(data.farmerProfile.city, '');
    const id = data.farmerProfile.id;
    const document = { documentType: 'farmer_id', documentNumber: 'local-check', documentUrl: 'https://example.org/id.jpg' };
    await assert.rejects(KycService.submitKYC(id, document), /new document/);
    document.documentUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    await KycService.submitKYC(id, document);
    const getDoc = (token: string) => fetch(url + '/admin/kyc-document/' + id, {
      headers: { Authorization: 'Bearer ' + token },
    });
    assert.equal((await getDoc(data.token)).status, 403);
    const result = await getDoc(admin);
    assert.equal(result.status, 200);
    assert.match(result.headers.get('cache-control') || '', /no-store/);
    assert.equal(Buffer.from(await result.arrayBuffer()).toString('base64'), document.documentUrl.split(',')[1]);
  }
  console.log('Production-mode local checks passed');
} finally {
  server.close();
}
