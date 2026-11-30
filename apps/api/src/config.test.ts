import { describe, it, expect } from 'vitest';
import { loadConfig } from './config.ts';

const base = {
  DATABASE_URL: 'postgres://u@localhost/db',
  OIDC_ISSUER: 'https://issuer.invalid',
  OIDC_AUDIENCE: 'badges-api',
  HSP_BASE_URL: 'https://hsp.invalid',
  ADMIN_ORG_ID: '00000000-0000-4000-8000-000000000001',
};

describe('loadConfig: PLACE_ALLOW_MOCKED', () => {
  it('ist standardmäßig aus', () => {
    expect(loadConfig({ ...base, NODE_ENV: 'production' }).PLACE_ALLOW_MOCKED).toBe(false);
  });

  it('ist außerhalb der Produktion erlaubt', () => {
    expect(loadConfig({ ...base, NODE_ENV: 'development', PLACE_ALLOW_MOCKED: 'true' }).PLACE_ALLOW_MOCKED).toBe(true);
    expect(loadConfig({ ...base, NODE_ENV: 'test', PLACE_ALLOW_MOCKED: 'true' }).PLACE_ALLOW_MOCKED).toBe(true);
  });

  it('bricht in Produktion mit Konfigurationsfehler ab', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production', PLACE_ALLOW_MOCKED: 'true' }))
      .toThrow(/Ungültige Konfiguration:[\s\S]*PLACE_ALLOW_MOCKED: darf in Produktion/);
  });

  it('PLACE_ALLOW_MOCKED=false in Produktion ist unkritisch', () => {
    expect(loadConfig({ ...base, NODE_ENV: 'production', PLACE_ALLOW_MOCKED: 'false' }).PLACE_ALLOW_MOCKED).toBe(false);
  });
});
