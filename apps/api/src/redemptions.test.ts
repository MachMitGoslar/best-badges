import { describe, expect, beforeEach } from 'vitest';
import { WALD_ORG } from './test/helpers.ts';
import { it, TestHttpClient } from './test/fixtures.ts';

let clock = Date.parse('2026-11-14T10:00:00Z');
const spec = { version: 1, frame: 'classic', emblem: { shape: 'circle', pattern: 'forest', motif: { type: 'icon', ref: 'trees' }, palette: 'moss' } };
const orgBase = `/api/v1/orgs/${WALD_ORG}`;

beforeEach(() => { clock = Date.parse('2026-11-14T10:00:00Z'); });
it.override('deps', { now: () => clock })

/** Legt ein veröffentlichtes Abzeichen an */
async function liveAchievement(httpClient: TestHttpClient, tiers: number[] | null = [2, 4]) {
  const body = tiers ? { kind: 'tiered', name: 'Walderlebnispfad', spec, tiers: tiers.map((threshold) => ({ threshold, awardedText: `Stufe ab ${threshold}` })) } : { kind: 'single', name: 'Einmal', spec };
  const a = (await httpClient('POST', `${orgBase}/achievements`, 'waldpfad', body)).body;
  await httpClient('POST', `${orgBase}/achievements/${a.id}/publish`, 'waldpfad');
  return a.id as string;
}
async function code(httpClient: TestHttpClient, achievementId: string, extra: Record<string, unknown> = {}) {
  const res = await httpClient('POST', `${orgBase}/codes`, 'waldpfad', { achievementId, template: 'station', ...extra });
  expect(res.status).toBe(201);
  return res.body.items as { id: string; url: string | null; template: string }[];
}
const redeem = (httpClient: TestHttpClient, user: string, c: string, geo?: unknown) => httpClient('POST', '/api/v1/redemptions', user, { code: c, ...(geo ? { geo } : {}) });

describe('Einlösen: Stationen und Stufen', () => {
  it('zählt Fortschritt hoch, meldet den Stufenaufstieg und sperrt die zweite Einlösung derselben Station', async ({ db, httpClient }) => {
    const id = await liveAchievement(httpClient, [2, 4]);
    const [a] = await code(httpClient, id, { label: 'Station A' });
    const [b] = await code(httpClient, id, { label: 'Station B' });

    const first = await redeem(httpClient, 'anna', a!.url!);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ status: 'success', progress: 1, previousTier: 0, tier: 0, tierCount: 2, tierUp: false, firstTime: false, nextThreshold: 2 });

    const second = await redeem(httpClient, 'anna', b!.url!);
    expect(second.body).toMatchObject({ progress: 2, previousTier: 0, tier: 1, tierUp: true, firstTime: true, nextThreshold: 4, awardedText: 'Stufe ab 2' });

    const again = await redeem(httpClient, 'anna', a!.url!);
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('limit_reached');

    const log = await db.selectFrom('redemptions').select(['status']).where('user_sub', '=', 'anna').orderBy('created_at').execute();
    expect(log.map((l) => l.status)).toEqual(['success', 'success', 'limit_reached']);
  });

  it('akzeptiert auch das nackte Token und lehnt Unbekanntes mit 404 ab', async ({ httpClient }) => {
    const id = await liveAchievement(httpClient, null);
    const [c] = await code(httpClient, id);
    const token = c!.url!.split('/').pop()!;
    expect((await redeem(httpClient, 'ben', token)).status).toBe(200);
    expect((await redeem(httpClient, 'ben', 'https://badges.test/c/AAAAAAAAAAAAAAAAAAAAAA')).status).toBe(404);
    expect((await redeem(httpClient, 'ben', 'hallo welt')).status).toBe(404);
    expect((await redeem(httpClient, 'ben', 'javascript:alert(1)')).status).toBe(404);
  });

  it('lehnt ohne Anmeldung ab', async ({ httpClient }) => {
    expect((await httpClient('POST', '/api/v1/redemptions', undefined, { code: 'x' })).status).toBe(401);
  });
});

describe('Einlösen: Gleichzeitigkeit', () => {
  it('20 gleichzeitige Versuche derselben Person ergeben genau eine Einlösung', async ({ db, httpClient }) => {
    const id = await liveAchievement(httpClient, [2, 4]);
    const [c] = await code(httpClient, id);
    const results = await Promise.all(Array.from({ length: 20 }, () => redeem(httpClient, 'carla', c!.url!)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(19);
    const row = await db.selectFrom('codes').select('uses').where('id', '=', c!.id).executeTakeFirstOrThrow();
    expect(row.uses).toBe(1);
    const award = await db.selectFrom('awards').select('progress').where('achievement_id', '=', id).where('user_sub', '=', 'carla').executeTakeFirstOrThrow();
    expect(award.progress).toBe(1);
  });

  it('Gesamtlimit 5 hält bei 12 gleichzeitigen Personen', async ({ db, httpClient }) => {
    const id = await liveAchievement(httpClient, null);
    const [c] = await code(httpClient, id, { maxTotal: 5 });
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => redeem(httpClient, `gast${i}`, c!.url!)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(5);
    expect(results.filter((r) => r.status === 410 && r.body.error === 'exhausted')).toHaveLength(7);
    expect((await db.selectFrom('codes').select('uses').where('id', '=', c!.id).executeTakeFirstOrThrow()).uses).toBe(5);
  });

  it('zwei Stationen gleichzeitig zählen beide zum selben Fortschritt', async ({ db, httpClient }) => {
    const id = await liveAchievement(httpClient, [2, 4]);
    const [a] = await code(httpClient, id);
    const [b] = await code(httpClient, id);
    const [r1, r2] = await Promise.all([redeem(httpClient, 'dora', a!.url!), redeem(httpClient, 'dora', b!.url!)]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    const award = await db.selectFrom('awards').select(['progress', 'tier']).where('achievement_id', '=', id).where('user_sub', '=', 'dora').executeTakeFirstOrThrow();
    expect(award).toEqual({ progress: 2, tier: 1 });
  });
});

describe('Einlösen: Gutscheine', () => {
  it('jeder Gutschein ist genau einmal einlösbar und zählt seinen Wert', async ({ httpClient }) => {
    const id = await liveAchievement(httpClient, [2, 4]);
    const [v] = await code(httpClient, id, { template: 'voucher', value: 3 });
    const [r1, r2] = await Promise.all([redeem(httpClient, 'emil', v!.url!), redeem(httpClient, 'fritz', v!.url!)]);
    const ok = [r1, r2].find((r) => r.status === 200)!;
    expect([r1, r2].filter((r) => r.status === 200)).toHaveLength(1);
    expect(ok.body).toMatchObject({ value: 3, progress: 3, tier: 1 });
  });
});

describe('Einlösen: Veranstaltung (rotierender Code)', () => {
  it('gilt im aktuellen und vorigen Fenster, danach nicht mehr; Fälschungen scheitern', async ({ httpClient }) => {
    const id = await liveAchievement(httpClient, null);
    const [e] = await code(httpClient, id, { template: 'event' });
    const current = await httpClient('GET', `${orgBase}/codes/${e!.id}/current`, 'waldpfad');
    expect(current.status).toBe(200);
    expect(current.body.expiresInSeconds).toBeGreaterThan(0);
    expect(current.body.expiresInSeconds).toBeLessThanOrEqual(15);
    const url: string = current.body.url;

    const forged = url.replace(/s=[^&]+/, 's=AAAAAAAAAAAAAAAAAAAAAA');
    expect((await redeem(httpClient, 'gina', forged)).status).toBe(410);
    expect((await redeem(httpClient, 'gina', url.split('?')[0]!)).status).toBe(410);

    clock += 15_000; // ein Fenster später: noch gültig
    expect((await redeem(httpClient, 'gina', url)).status).toBe(200);
    clock += 30_000; // zwei weitere Fenster: abgelaufen
    const late = await redeem(httpClient, 'hans', url);
    expect(late.status).toBe(410);
    expect(late.body.error).toBe('expired');
    expect((await httpClient('GET', `${orgBase}/codes/${e!.id}/current`, 'museum')).status).toBe(403);
  });
});

describe('Einlösen: Kasse', () => {
  it('erzeugt Einmal-Codes mit Wert, die genau einmal und nur 10 Minuten gelten', async ({ httpClient }) => {
    const id = await liveAchievement(httpClient, [2, 4]);
    const [k] = await code(httpClient, id, { template: 'checkout' });
    const minted = await httpClient('POST', `${orgBase}/codes/${k!.id}/mint`, 'waldpfad', { value: 3 });
    expect(minted.status).toBe(201);
    const url: string = minted.body.url;

    const tampered = url.replace('v=3', 'v=30');
    expect((await redeem(httpClient, 'ida', tampered)).status).toBe(404);

    const ok = await redeem(httpClient, 'ida', url);
    expect(ok.body).toMatchObject({ value: 3, progress: 3, tier: 1 });
    const reuse = await redeem(httpClient, 'jan', url);
    expect(reuse.status).toBe(410);
    expect(reuse.body.error).toBe('exhausted');

    const second = (await httpClient('POST', `${orgBase}/codes/${k!.id}/mint`, 'waldpfad', { value: 1 })).body.url;
    clock += 11 * 60_000;
    expect((await redeem(httpClient, 'ida', second)).body.error).toBe('expired');
    expect((await httpClient('POST', `${orgBase}/codes/${k!.id}/mint`, 'waldpfad', { value: 500 })).status).toBe(422);
  });
});

describe('Einlösen: Wartezeit und Standort', () => {
  it('Wartezeit pro Person mit Retry-After', async ({ httpClient }) => {
    const id = await liveAchievement(httpClient, [2, 4]);
    const [c] = await code(httpClient, id, { perUserLimit: null, perUserCooldownSeconds: 3600 });
    expect((await redeem(httpClient, 'kai', c!.url!)).status).toBe(200);
    const wait = await redeem(httpClient, 'kai', c!.url!);
    expect(wait.status).toBe(409);
    expect(wait.body.error).toBe('cooldown');
    expect(wait.body.retryAfterSeconds).toBeGreaterThan(3500);
    expect(wait.headers.get('retry-after')).toBe(String(wait.body.retryAfterSeconds));
    clock += 3601_000;
    expect((await redeem(httpClient, 'kai', c!.url!)).body.progress).toBe(2);
  });

  it('prüft den Standort, wenn der Code einen Ort hat', async ({ httpClient }) => {
    const id = await liveAchievement(httpClient, null);
    const [c] = await code(httpClient, id, { geo: { lat: 51.9055, lng: 10.4297, radiusM: 80 } });
    expect((await redeem(httpClient, 'lena', c!.url!)).status).toBe(403);
    expect((await redeem(httpClient, 'lena', c!.url!, { lat: 51.92, lng: 10.45 })).body.error).toBe('out_of_range');
    expect((await redeem(httpClient, 'lena', c!.url!, { lat: 51.9058, lng: 10.4299, accuracyM: 15 })).status).toBe(200);
  });
});

describe('Einlösen: nicht verfügbar', () => {
  it('Entwurf, Veto, inaktiver und abgelaufener Code', async ({ httpClient }) => {
    const draft = (await httpClient('POST', `${orgBase}/achievements`, 'waldpfad', { kind: 'single', name: 'Entwurf', spec })).body.id;
    const [d] = await code(httpClient, draft);
    expect((await redeem(httpClient, 'mia', d!.url!)).body.error).toBe('unavailable');

    const id = await liveAchievement(httpClient, null);
    const [c] = await code(httpClient, id);
    await httpClient('POST', `/api/v1/admin/achievements/${id}/veto`, 'admin', { reason: 'Prüfung läuft' });
    expect((await redeem(httpClient, 'mia', c!.url!)).body.error).toBe('unavailable');
    await httpClient('DELETE', `/api/v1/admin/achievements/${id}/veto`, 'admin');

    await httpClient('PATCH', `${orgBase}/codes/${c!.id}`, 'waldpfad', { active: false });
    expect((await redeem(httpClient, 'mia', c!.url!)).body.error).toBe('inactive');
    await httpClient('PATCH', `${orgBase}/codes/${c!.id}`, 'waldpfad', { active: true, validUntil: '2026-11-14T09:00:00Z' });
    expect((await redeem(httpClient, 'mia', c!.url!)).body.error).toBe('expired');
  });
});

describe('Vorschau und Sammlung', () => {
  it('Vorschau verbraucht nichts und zeigt eigenen Fortschritt', async ({ db, httpClient }) => {
    const id = await liveAchievement(httpClient, [2, 4]);
    const [c] = await code(httpClient, id);
    const anon = await httpClient('GET', `/api/v1/redemptions/preview?code=${encodeURIComponent(c!.url!)}`);
    expect(anon.body).toMatchObject({ status: 'ok', template: 'station', value: 1, award: null, achievement: { id, name: 'Walderlebnispfad' } });
    await redeem(httpClient, 'nora', c!.url!);
    const mine = await httpClient('GET', `/api/v1/redemptions/preview?code=${encodeURIComponent(c!.url!)}`, 'nora');
    expect(mine.body.award).toEqual({ progress: 1, tier: 0 });
    expect((await db.selectFrom('codes').select('uses').where('id', '=', c!.id).executeTakeFirstOrThrow()).uses).toBe(1);
    expect((await httpClient('GET', '/api/v1/redemptions/preview?code=quatsch')).body.status).toBe('invalid');
  });

  it('listet die eigene Sammlung mit Stufen', async ({ httpClient }) => {
    const res = await httpClient('GET', '/api/v1/users/me/awards', 'anna');
    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({ progress: 2, tier: 1, tierCount: 2, nextThreshold: 4, achievement: { name: 'Walderlebnispfad' } });
    expect(res.body.items[0].firstEarnedAt).not.toBeNull();
  });
});

describe('Rate-Limit', () => {
  it('begrenzt Einlöseversuche pro Konto', async ({ httpClient }) => {
    const results = [];
    for (let i = 0; i < 31; i++) results.push(await httpClient('POST', '/api/v1/redemptions', 'otto', { code: 'AAAAAAAAAAAAAAAAAAAAAA' }));
    expect(results.slice(0, 30).every((r) => r.status === 404)).toBe(true);
    expect(results[30]!.status).toBe(429);
    expect((await httpClient('POST', '/api/v1/redemptions', 'paula', { code: 'AAAAAAAAAAAAAAAAAAAAAA' })).status).toBe(404);
  });
});
