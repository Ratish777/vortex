import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as firebaseAuth from 'firebase/auth';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  initializeAuth,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  unlink,
  updatePassword,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  GoogleSignin,
  isCancelledResponse,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';
import { authStorage } from './authStorage';

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

function getFirebaseApp(): FirebaseApp {
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp(firebaseConfig);
}

let cachedAuth: Auth | null = null;

export function getFirebaseAuth(): Auth | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (cachedAuth) {
    return cachedAuth;
  }
  const app = getFirebaseApp();
  if (Platform.OS !== 'web' && authStorage) {
    const getRnPersistence = (
      firebaseAuth as unknown as {
        getReactNativePersistence?: (storage: typeof authStorage) => unknown;
      }
    ).getReactNativePersistence;
    if (typeof getRnPersistence === 'function') {
      try {
        cachedAuth = initializeAuth(app, {
          persistence: getRnPersistence(authStorage) as never,
        });
        return cachedAuth;
      } catch {
        // Fall through to getAuth(app) if Auth was already initialized.
      }
    }
  }
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function onAuthChange(cb: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase is not configured. Add EXPO_PUBLIC_FIREBASE_* values to .env.');
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase is not configured. Add EXPO_PUBLIC_FIREBASE_* values to .env.');
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  await sendEmailVerification(cred.user).catch(() => {});
  return cred.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase is not configured. Add EXPO_PUBLIC_FIREBASE_* values to .env.');
  }
  const clean = email.trim();
  if (!clean) {
    throw new Error('Enter your email address first.');
  }
  await sendPasswordResetEmail(auth, clean);
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) {
    throw new Error('Sign in first to send a verification email.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshAuthUser(): Promise<{ emailVerified: boolean }> {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) {
    throw new Error('No active session found.');
  }
  await auth.currentUser.reload();
  return { emailVerified: Boolean(auth.currentUser.emailVerified) };
}

async function getNativeGoogleIdToken(): Promise<string> {
  if (!GOOGLE_WEB_CLIENT_ID) {
    throw new Error(
      'Native Google Sign-In requires EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in mobile/.env.',
    );
  }
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  let response;
  try {
    response = await GoogleSignin.signIn();
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const msg = (err as Error)?.message ?? '';
    if (code === '10' || msg.includes('DEVELOPER_ERROR')) {
      throw new Error(
        'Google Sign-In setup incomplete (DEVELOPER_ERROR): add this APK SHA-1 fingerprint to Firebase Console for com.vortex.app.',
      );
    }
    throw err;
  }
  if (isCancelledResponse(response)) {
    throw new Error('Google sign-in was cancelled.');
  }
  let idToken = isSuccessResponse(response) ? response.data.idToken : null;
  if (!idToken) {
    const tokens = await GoogleSignin.getTokens().catch(() => null);
    idToken = tokens?.idToken ?? null;
  }
  if (!idToken) {
    throw new Error(
      'Google Sign-In did not return an ID token. Check Web Client ID and SHA-1 in Firebase Console.',
    );
  }
  return idToken;
}

export async function signInWithGoogle(): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase is not configured. Add EXPO_PUBLIC_FIREBASE_* values to mobile/.env.');
  }
  if (Platform.OS !== 'web') {
    const idToken = await getNativeGoogleIdToken();
    const credential = GoogleAuthProvider.credential(idToken);
    const result = await signInWithCredential(auth, credential);
    return result.user;
  }
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  if (Platform.OS !== 'web') {
    await GoogleSignin.signOut().catch(() => {});
  }
  const auth = getFirebaseAuth();
  if (auth) {
    await signOut(auth);
  }
}

export async function getIdToken(): Promise<string | null> {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) return null;
  return auth.currentUser.getIdToken();
}

export function getLinkedProviderIds(): string[] {
  const auth = getFirebaseAuth();
  return (auth?.currentUser?.providerData ?? []).map((p) => p.providerId);
}

export async function changeUserPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user || !user.email) {
    throw new Error('No email-authenticated user is signed in.');
  }
  const cred = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPassword);
}

export async function linkGoogleAccount(): Promise<void> {
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user) throw new Error('Sign in first.');
  if (Platform.OS !== 'web') {
    const idToken = await getNativeGoogleIdToken();
    const credential = GoogleAuthProvider.credential(idToken);
    await linkWithCredential(user, credential);
    return;
  }
  await linkWithPopup(user, new GoogleAuthProvider());
}

export async function unlinkProvider(providerId: string): Promise<void> {
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user) throw new Error('Sign in first.');
  await unlink(user, providerId);
}

export async function deleteCurrentAuthUser(): Promise<void> {
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (user) {
    await deleteUser(user);
  }
}
