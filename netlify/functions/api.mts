import { getDatabase, MissingDatabaseConnectionError, type DatabaseConnection } from '@netlify/database';
import type { Config } from '@netlify/functions';
import {
  getSettings,
  getUser,
  MissingIdentityError,
  verifyRequestOrigin,
} from '@netlify/identity';
import { createNetlifyApiHandler, type PgPoolLike } from './lib/pgCore.ts';

let cachedDb: DatabaseConnection | null = null;

async function resolvePool(): Promise<PgPoolLike | null> {
  try {
    if (!cachedDb) {
      cachedDb = getDatabase();
    }
    return cachedDb.pool as unknown as PgPoolLike;
  } catch (err) {
    if (err instanceof MissingDatabaseConnectionError) {
      return null;
    }
    return null;
  }
}

function buildAllowedOrigins(req: Request): string[] {
  const origins = new Set<string>();
  try {
    origins.add(new URL(req.url).origin);
  } catch {
    // ignore malformed URL
  }
  const fwdHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (fwdHost) {
    const fwdProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
    origins.add(`${fwdProto}://${fwdHost}`);
  }
  const host = req.headers.get('host')?.trim();
  if (host) {
    const proto =
      req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
      (req.url.startsWith('https://') ? 'https' : 'http');
    origins.add(`${proto}://${host}`);
  }
  return Array.from(origins);
}

const handler = createNetlifyApiHandler({
  getPool: resolvePool,
  getIdentityUser: async () => {
    const user = await getUser();
    if (!user?.id) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      pictureUrl: user.pictureUrl,
      provider: user.provider,
      userMetadata: user.userMetadata,
      appMetadata: user.appMetadata,
    };
  },
  getIdentitySettings: async () => {
    try {
      const s = await getSettings();
      return {
        available: true,
        autoconfirm: Boolean(s.autoconfirm),
        disableSignup: Boolean(s.disableSignup),
        googleEnabled: Boolean(s.providers?.google),
        emailEnabled: s.providers?.email !== false,
      };
    } catch (err) {
      if (err instanceof MissingIdentityError) {
        return {
          available: false,
          autoconfirm: false,
          disableSignup: false,
          googleEnabled: false,
          emailEnabled: false,
        };
      }
      return {
        available: false,
        autoconfirm: false,
        disableSignup: false,
        googleEnabled: false,
        emailEnabled: false,
      };
    }
  },
  verifyOrigin: (req) => {
    verifyRequestOrigin(req, { allowedOrigins: buildAllowedOrigins(req) });
  },
});

export default async function (req: Request): Promise<Response> {
  return handler(req);
}

export const config: Config = {
  path: ['/api', '/api/*'],
};
