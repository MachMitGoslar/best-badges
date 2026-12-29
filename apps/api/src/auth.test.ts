import { describe, expect } from 'vitest';
import { BODY_LIMIT } from './app.ts';
import { ADMIN_ORG, WALD_ORG, jwtSignage } from './test/helpers.ts';
import { it } from './test/fixtures.ts';

describe('Auth', async () => {
  const { signToken } = await jwtSignage()

  it('weist zu große Anfragen ab, bevor sie gelesen werden', async ({ app }) => {
    const res = await app.request('/api/v1/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(BODY_LIMIT + 1) });
    expect(res.status).toBe(413);
  });

  it('lehnt Anfragen ohne Token ab', async ({ httpClient }) => {
    expect((await httpClient('GET', '/api/v1/me')).status).toBe(401);
  });

  it('akzeptiert ein gültiges Token und mappt die Goslar-ID-Claims', async ({ httpClient }) => {
    const res = await httpClient('GET', '/api/v1/me', 'waldpfad');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      sub: 'waldpfad', name: 'WALDPFAD', email: 'waldpfad@example.test', isPlatformAdmin: false, adminOrgId: null,
      organisations: [{ id: WALD_ORG, name: 'Walderlebnispfad' }],
    });
  });

  it('lehnt falschen Issuer, falsche Audience und abgelaufene Tokens ab', async ({ app }) => {
    const withToken = async (token: string) => (await app.request('/api/v1/me', { headers: { Authorization: `Bearer ${token}` } })).status;

    expect(await withToken(await signToken('waldpfad', { iss: 'http://evil.test' }))).toBe(401);
    expect(await withToken(await signToken('waldpfad', { aud: 'other-api' }))).toBe(401);
    expect(await withToken(await signToken('waldpfad', { exp: '-1m' }))).toBe(401);
  });

  it('erkennt die Haupt-Admin-Organisation', async ({ httpClient }) => {
    const me = (await httpClient('GET', '/api/v1/me', 'admin')).body
    expect(me.isPlatformAdmin).toBe(true);
    expect(me.adminOrgId).toBe(ADMIN_ORG);
  });

  it('lässt nur Mitglieder auf ihre Organisation zugreifen', async ({ httpClient }) => {
    expect((await httpClient('GET', `/api/v1/orgs/${WALD_ORG}`, 'waldpfad')).status).toBe(200);
    expect((await httpClient('GET', `/api/v1/orgs/${WALD_ORG}`, 'besucher')).status).toBe(403);
  });
});
