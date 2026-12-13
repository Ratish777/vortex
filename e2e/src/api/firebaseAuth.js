import { env } from '../config/env.js';

const tokenCache = new Map();

/**
 * Sign in a Firebase email/password user via Identity Toolkit REST API and return ID token + uid.
 * Caches token until 5 minutes before expiry.
 */
export async function signInWithFirebaseRest(email, password) {
  if (!env.firebaseApiKey) {
    throw new Error('FIREBASE_API_KEY is not set.');
  }
  const cacheKey = `${email}:${env.firebaseApiKey.slice(-6)}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 5 * 60 * 1000) {
    return cached;
  }

  const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(env.firebaseApiKey)}`;
  let res;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          returnSecureToken: true,
        }),
      });
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
      }
    }
  }
  if (!res) {
    throw lastErr;
  }

  const data = await res.json();
  if (!res.ok) {
    const errMsg = data?.error?.message || res.statusText;
    throw new Error(`Firebase REST sign-in failed for ${email}: ${errMsg}`);
  }

  const expiresInSec = Number(data.expiresIn || 3600);
  const record = {
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    localId: data.localId,
    email: data.email,
    expiresAt: Date.now() + expiresInSec * 1000,
  };
  tokenCache.set(cacheKey, record);
  return record;
}

export async function getTokenForUserA() {
  const { idToken } = await signInWithFirebaseRest(env.userA.email, env.userA.password);
  return idToken;
}

export async function getTokenForUserB() {
  const { idToken } = await signInWithFirebaseRest(env.userB.email, env.userB.password);
  return idToken;
}
