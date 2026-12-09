import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json';

function getFirebaseAdminAuth() {
  const projectId = firebaseConfig.projectId;
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase project is not configured.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

/**
 * Cryptographically verifies a Firebase Auth ID token using public Google keys.
 * Does NOT require IAM roles or call server-side Firestore / Auth management APIs.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const adminAuth = getFirebaseAdminAuth();
  return adminAuth.verifyIdToken(idToken);
}
