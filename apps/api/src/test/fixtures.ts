import { it as baseIt, test as baseTest, TestAPI } from 'vitest'
import { ADMIN_ORG, directory, ISS, jwtSignage } from './helpers'
import { createDb, Database } from '../db'
import { AppDeps, createApp } from '../app'
import { randomUUID } from 'crypto'
import { sql } from 'kysely'
import pg from 'pg'
import { migrate } from '../db/migrate'

export const it = extendTestApi(baseIt)
export const test = extendTestApi(baseTest)

const { keys, signToken } = await jwtSignage()

export type TestAppDeps = Pick<AppDeps, 'now' | 'notifications'>

export type TestHttpClient = (method: string, path: string, user?: string, body?: unknown) => Promise<{
    status: number;
    headers: Headers;
    body: any;
}>

export type TestApiClient = (apiKey: string, method: string, path: string, body?: unknown) => Promise<{
    status: number;
    headers: Headers;
    body: any;
}>

export type TestApp = ReturnType<typeof createApp>

const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? 'postgres://badges:badges-dev@127.0.0.1:5433/badges_test';

async function createNewTestDb(): Promise<Database> {
    const url = new URL(TEST_DB_URL);
    const dbName = `test_${process.pid}_${randomUUID().slice(0, 8)}`
    url.pathname = '/' + dbName;
    await ensureDatabaseExists(dbName)

    const db = createDb(url.toString());
    await sql`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`.execute(db);
    await migrate(db, () => { /* void logs */ });
    return db;
}

async function ensureDatabaseExists(dbName: string) {
    const adminUrl = new URL(TEST_DB_URL);
    adminUrl.pathname = '/postgres';
    const admin = new pg.Client({ connectionString: adminUrl.toString() });
    await admin.connect();
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rowCount === 0) await admin.query(`CREATE DATABASE ${dbName}`);
    await admin.end();
}

function extendTestApi(t: TestAPI) {
    return t.extend<{
        db: Database,
        deps: TestAppDeps,
        app: TestApp,
        httpClient: TestHttpClient
        apiClient: TestApiClient
    }>({
        'db': [
            async ({ }, use) => {
                const db = await createNewTestDb()
                await use(db)

                await db.destroy();
            },
            { scope: 'file' }
        ],
        'deps': [
            async ({ }, use) => {
                await use({
                    now: undefined,
                    notifications: undefined
                })
            },
            { scope: 'file' }
        ],
        'app': [
            async ({ deps: opts, db }, use) => {
                const app = createApp({
                    config: {
                        PORT: 0, HOST: '127.0.0.1', RARITY_MIN_COLLECTORS: 3, NODE_ENV: 'test', DATABASE_URL: TEST_DB_URL, OIDC_ISSUER: ISS, OIDC_AUDIENCE: 'badges-api',
                        HSP_BASE_URL: 'http://hsp.test', ADMIN_ORG_ID: ADMIN_ORG, PUBLIC_BASE_URL: 'https://badges.test',
                        MIGRATE_ON_START: false, CORS_ORIGINS: [], HSP_MEMBERSHIP_TTL: 600, HSP_ORG_TTL: 600, PLACE_ALLOW_MOCKED: false
                    }, directory, db, authKeys: keys, now: opts.now, notifications: opts.notifications
                });
                await use(app);
            },
            { scope: 'file' }
        ],
        'httpClient': [
            async ({ app }, use) => {
                await use(async (method: string, path: string, user?: string, body?: unknown) => {
                    const headers: Record<string, string> = {};
                    if (user) headers.Authorization = `Bearer ${await signToken(user)}`;
                    if (body !== undefined) headers['Content-Type'] = 'application/json';
                    const res = await app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
                    const type = res.headers.get('content-type') ?? '';
                    return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() as any : await res.text() };
                });
            },
            { scope: 'file' }
        ],
        'apiClient': [
            async ({ app }, use) => {
                await use(async (apiKey: string, method: string, path: string, body?: unknown) => {
                    const headers: Record<string, string> = {
                        'X-Api-Key': apiKey
                    };
                    if (body !== undefined) headers['Content-Type'] = 'application/json';

                    const res = await app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
                    const type = res.headers.get('content-type') ?? '';
                    return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() as any : await res.text() };
                });
            },
            { scope: 'file' }
        ],
    })
}
