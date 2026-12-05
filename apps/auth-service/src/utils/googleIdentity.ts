import {
  createHash,
  createPublicKey,
  type JsonWebKeyInput,
} from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError, AuthError } from '@packages/error-handler/index';

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const MAX_TOKEN_LENGTH = 10_000;

type GoogleSigningKey = {
  kid: string;
  kty: 'RSA';
  n: string;
  e: string;
  alg?: string;
  use?: string;
};

type GoogleClaims = {
  iss?: unknown;
  aud?: unknown;
  azp?: unknown;
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  exp?: unknown;
  iat?: unknown;
  nonce?: unknown;
};

let cachedKeys: GoogleSigningKey[] = [];
let cacheExpiresAt = 0;

const loadSigningKeys = async (forceRefresh = false) => {
  if (!forceRefresh && cachedKeys.length > 0 && cacheExpiresAt > Date.now()) {
    return cachedKeys;
  }

  let response: Response;
  try {
    response = await fetch(GOOGLE_CERTS_URL, {
      signal: AbortSignal.timeout(5_000),
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new AppError('Google sign-in is temporarily unavailable.', 503);
  }

  if (!response.ok) {
    throw new AppError('Google sign-in is temporarily unavailable.', 503);
  }

  const body: unknown = await response.json().catch(() => null);
  if (
    !body ||
    typeof body !== 'object' ||
    !('keys' in body) ||
    !Array.isArray(body.keys)
  ) {
    throw new AppError('Google sign-in is temporarily unavailable.', 503);
  }

  const keys = body.keys.filter(
    (key): key is GoogleSigningKey =>
      Boolean(key) &&
      typeof key === 'object' &&
      'kid' in key &&
      typeof key.kid === 'string' &&
      'kty' in key &&
      key.kty === 'RSA' &&
      'n' in key &&
      typeof key.n === 'string' &&
      'e' in key &&
      typeof key.e === 'string' &&
      (!('alg' in key) || key.alg === 'RS256') &&
      (!('use' in key) || key.use === 'sig')
  );

  if (keys.length === 0) {
    throw new AppError('Google sign-in is temporarily unavailable.', 503);
  }

  const maxAge = response.headers
    .get('cache-control')
    ?.match(/(?:^|,)\s*max-age=(\d+)/i)?.[1];
  const cacheSeconds = maxAge ? Math.min(Number(maxAge), 3600) : 300;
  cachedKeys = keys;
  cacheExpiresAt = Date.now() + Math.max(cacheSeconds, 60) * 1000;
  return cachedKeys;
};

const decodeSegment = (segment: string) => {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }
  try {
    return Buffer.from(segment, 'base64url').toString('utf8');
  } catch {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }
};

const parseJsonSegment = <T,>(segment: string): T => {
  try {
    const parsed: unknown = JSON.parse(decodeSegment(segment));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new AuthError('Google sign-in could not be verified. Please try again.');
    }
    return parsed as T;
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }
};

export type GoogleIdentity = {
  email: string;
  name: string;
  googleId: string;
};

export const googleSignInNonceKey = (nonce: string) =>
  `google_signin_nonce:${createHash('sha256').update(nonce).digest('hex')}`;

export const verifyGoogleIdentityToken = async (
  token: unknown,
  expectedNonce: unknown
): Promise<GoogleIdentity> => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new AppError('Google sign-in has not been configured.', 503);
  }
  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > MAX_TOKEN_LENGTH ||
    typeof expectedNonce !== 'string' ||
    !/^[A-Za-z0-9_-]{40,64}$/.test(expectedNonce)
  ) {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }

  const header = parseJsonSegment<{ alg?: unknown; kid?: unknown }>(parts[0]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }

  let signingKey = (await loadSigningKeys()).find(
    (key) => key.kid === header.kid
  );
  if (!signingKey) {
    signingKey = (await loadSigningKeys(true)).find(
      (key) => key.kid === header.kid
    );
  }
  if (!signingKey) {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }

  let decodedToken: string | jwt.JwtPayload;
  try {
    const publicKey = createPublicKey({
      key: signingKey as unknown as JsonWebKeyInput['key'],
      format: 'jwk',
    });
    decodedToken = jwt.verify(token, publicKey, {
      algorithms: ['RS256'],
      audience: clientId,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
    });
  } catch {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }
  if (typeof decodedToken === 'string') {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }

  const claims = decodedToken as GoogleClaims;
  const audiences = Array.isArray(claims.aud)
    ? claims.aud
    : [claims.aud];
  const now = Math.floor(Date.now() / 1000);
  const email = typeof claims.email === 'string' ? claims.email.trim() : '';
  const name = typeof claims.name === 'string' ? claims.name.trim() : '';
  if (
    !audiences.includes(clientId) ||
    (audiences.length > 1 && claims.azp !== clientId) ||
    typeof claims.sub !== 'string' ||
    !/^[\x21-\x7E]{1,255}$/.test(claims.sub) ||
    (claims.email_verified !== true && claims.email_verified !== 'true') ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 320 ||
    name.length > 200 ||
    typeof claims.exp !== 'number' ||
    typeof claims.iat !== 'number' ||
    claims.iat > now + 60 ||
    claims.nonce !== expectedNonce
  ) {
    throw new AuthError('Google sign-in could not be verified. Please try again.');
  }

  return {
    email: email.toLowerCase(),
    name: name || email.split('@')[0],
    googleId: claims.sub as string,
  };
};
