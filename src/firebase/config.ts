import type { FirebaseOptions } from 'firebase/app';

// Firebase web app configuration and public VAPID key are client-side values.
// Never put a service-account key, access token or private VAPID key here.
const env = import.meta.env;
export const firebaseConfig: FirebaseOptions = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
export const vapidKey = env.VITE_FIREBASE_VAPID_KEY as string | undefined;
export const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId &&
  firebaseConfig.messagingSenderId && firebaseConfig.appId && vapidKey);
