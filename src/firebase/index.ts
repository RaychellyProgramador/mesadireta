
'use client';

/**
 * Ponto de entrada central para o Firebase (PASSO 7).
 * Garante que a inicialização ocorra APENAS no navegador.
 */
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getAuth, Auth } from 'firebase/auth';
import { firebaseConfig } from './config';

let firebaseApp: FirebaseApp | undefined;
let firestore: Firestore | undefined;
let auth: Auth | undefined;

export function initializeFirebase(): {
  firebaseApp: FirebaseApp | null;
  firestore: Firestore | null;
  auth: Auth | null;
} {
  // Garantia absoluta de inicialização apenas no client (PASSO 7)
  if (typeof window === 'undefined') {
    return { firebaseApp: null, firestore: null, auth: null };
  }

  if (!firebaseApp) {
    try {
      firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
      firestore = getFirestore(firebaseApp);
      auth = getAuth(firebaseApp);
    } catch (e) {
      console.error("Erro ao inicializar Firebase no cliente:", e);
      return { firebaseApp: null, firestore: null, auth: null };
    }
  }

  return { 
    firebaseApp: firebaseApp || null, 
    firestore: firestore || null, 
    auth: auth || null 
  };
}

export * from './provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './auth/use-user';
