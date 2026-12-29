import { generateKeyPair, SignJWT, createLocalJWKSet, exportJWK } from 'jose';
import type { HspPoi, OrgDirectory } from '../orgDirectory.ts';

export const ISS = 'http://issuer.test/goslarid';
export const ADMIN_ORG = '00000000-0000-4000-8000-000000000001';
export const WALD_ORG = '00000000-0000-4000-8000-000000000002';
export const MUSEUM_ORG = '00000000-0000-4000-8000-000000000003';

/** Testbenutzer → Organisationen */
const MEMBERS: Record<string, string[]> = { admin: [ADMIN_ORG], waldpfad: [WALD_ORG], museum: [MUSEUM_ORG] };

/** POI je Organisation im Test-HSP; Tests dürfen den Inhalt ändern. `hspDown` simuliert einen Ausfall. */
export const testPois: Record<string, HspPoi[]> = {};
export const hspState = { down: false };

export const directory: OrgDirectory = {
  async listPointsOfInterest(orgId) {
    if (hspState.down) throw new Error('HSP nicht erreichbar');
    return structuredClone(testPois[orgId] ?? []);
  },
  async lookupUser(sub) {
    return { hspProfileId: `p-${sub}`, displayName: sub.toUpperCase(), organisationIds: MEMBERS[sub] ?? [] };
  },
  async getOrganisation(id) {
    const names: Record<string, string> = { [ADMIN_ORG]: 'Admin', [WALD_ORG]: 'Walderlebnispfad', [MUSEUM_ORG]: 'Museum' };
    return names[id]
      ? { id, name: names[id]!, street: null, number: null, postcode: null, city: null, logoFileUrl: null, description: null, websiteUrl: null, contactEmail: null }
      : null;
  },
};

export async function jwtSignage() {
  const pair = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(pair.publicKey)), alg: 'RS256', kid: 'k1' };
  const signToken = (sub: string, over: { iss?: string; aud?: string; exp?: string } = {}) => {
    return new SignJWT({ 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress': `${sub}@example.test` })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject(sub).setIssuer(over.iss ?? ISS).setAudience(over.aud ?? 'badges-api')
      .setIssuedAt().setExpirationTime(over.exp ?? '5m').sign(pair.privateKey);
  }

  return { keys: createLocalJWKSet({ keys: [jwk] }), signToken }
}
