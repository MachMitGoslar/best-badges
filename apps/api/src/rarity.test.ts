import { describe, expect } from 'vitest';
import { WALD_ORG } from './test/helpers.ts';
import { TestHttpClient, it } from './test/fixtures.ts';

// Testkonfiguration: Seltenheit ab 3 Sammelnden je Organisation (RARITY_MIN_COLLECTORS)
const spec = { version: 1, frame: 'classic', emblem: { shape: 'circle', pattern: 'forest', motif: { type: 'icon', ref: 'trees' }, palette: 'moss' } };
const wald = `/api/v1/orgs/${WALD_ORG}`;

async function badge(httpClient: TestHttpClient, name: string, body: Record<string, unknown> = {}) {
  const a = (await httpClient('POST', `${wald}/achievements`, 'waldpfad', { spec, kind: 'single', name, ...body })).body;
  expect((await httpClient('POST', `${wald}/achievements/${a.id}/publish`, 'waldpfad')).status).toBe(200);
  const url = (await httpClient('POST', `${wald}/codes`, 'waldpfad', { achievementId: a.id, template: 'station' })).body.items[0].url as string;
  return { id: a.id as string, url };
}
const redeem = (httpClient: TestHttpClient, user: string, url: string) => httpClient('POST', '/api/v1/redemptions', user, { code: url });

describe('Seltenheit', () => {
  it('ist gewöhnlich, solange die Organisation zu wenige Sammelnde hat', async ({ httpClient }) => {
    const a = await badge(httpClient, 'Erster Baum');
    const r = await redeem(httpClient, 'r1', a.url);
    expect(r.status).toBe(200);
    expect(r.body.rarity).toBe('common');
  });

  it('ergibt sich aus dem Anteil der Sammelnden der Organisation, ohne Anzahlen preiszugeben', async ({ httpClient }) => {
    const many = await badge(httpClient, 'Rastplatz');
    const few = await badge(httpClient, 'Eulennest');
    for (const u of ['r1', 'r2', 'r3', 'r4']) expect((await redeem(httpClient, u, many.url)).status).toBe(200);
    // 1 von 4 Sammelnden (25 %) → selten
    const r = await redeem(httpClient, 'r4', few.url);
    expect(r.body.rarity).toBe('rare');

    const items = (await httpClient('GET', '/api/v1/users/me/awards', 'r4')).body.items as { achievement: { id: string }; rarity: string | null }[];
    expect(items.find((i) => i.achievement.id === few.id)?.rarity).toBe('rare');
    expect(items.find((i) => i.achievement.id === many.id)?.rarity).toBe('common');
    expect(JSON.stringify(items)).not.toMatch(/holders|collectors|share/);
  });

  it('gilt je Stufe: höhere Stufen sind seltener', async ({ httpClient }) => {
    const a = (await httpClient('POST', `${wald}/achievements`, 'waldpfad', { spec, kind: 'tiered', name: 'Wanderer', tiers: [{ threshold: 1 }, { threshold: 2 }] })).body;
    expect((await httpClient('POST', `${wald}/achievements/${a.id}/publish`, 'waldpfad')).status).toBe(200);
    // Zwei Stationen: jede zählt einmal je Person
    const mk = async () => (await httpClient('POST', `${wald}/codes`, 'waldpfad', { achievementId: a.id, template: 'station' })).body.items[0].url as string;
    const [s1, s2] = [await mk(), await mk()];
    for (const u of ['r1', 'r2', 'r3']) expect((await redeem(httpClient, u, s1)).body.tier).toBe(1);
    const up = await redeem(httpClient, 'r1', s2);
    expect(up.body.tier).toBe(2);
    // Stufe 2: 1 von 4 Sammelnden → selten; Stufe 1 (3 von 4) bleibt gewöhnlich
    expect(up.body.rarity).toBe('rare');
    const r2 = (await httpClient('GET', '/api/v1/users/me/awards', 'r2')).body.items.find((i: { achievement: { id: string } }) => i.achievement.id === a.id);
    expect(r2.rarity).toBe('common');
  });
});
