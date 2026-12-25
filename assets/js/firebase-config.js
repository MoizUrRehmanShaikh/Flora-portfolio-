/**
 * Firebase Configuration & Initialization (Modular Web SDK v11)
 * ---------------------------------------------------------------------------
 * Replace the placeholder values below with your Firebase Web App credentials
 * from: Firebase Console -> Project Settings -> General -> Your Apps -> Web App.
 *
 * SECURITY NOTE:
 * Firebase Web API keys identify your Firebase project to Google servers and are
 * intentionally public in client-side apps. Access control is enforced by
 * Firebase Authentication and Firestore Security Rules (see firestore.rules).
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_FIREBASE_APP_ID'
};

/**
 * Optional frontend allowlist mirror for immediate UX feedback.
 * Actual enforcement happens in firestore.rules using request.auth.uid.
 * Add your Firebase Auth Admin UID here if you want client-side UID checking
 * in addition to Firebase Authentication + Firestore Rules.
 */
export const ADMIN_UIDS = [
  // 'REPLACE_WITH_ADMIN_UID'
];

/**
 * Checks whether placeholder credentials have been replaced with real values.
 * @returns {boolean}
 */
export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith('YOUR_') &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith('YOUR_')
  );
}

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
