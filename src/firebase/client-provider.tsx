'use client';

import React, { ReactNode, useState, useEffect } from 'react';
import { initializeFirebase } from './index';
import { FirebaseProvider } from './provider';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

export const FirebaseClientProvider = ({ children }: { children: ReactNode }) => {
  const [services, setServices] = useState<{
    firebaseApp: any;
    firestore: any;
    auth: any;
  } | null>(null);

  useEffect(() => {
    const initialized = initializeFirebase();
    if (initialized.firebaseApp) {
      setServices(initialized);
    }
  }, []);

  // Fornecemos os serviços inicializados ou nulls.
  // IMPORTANTE: Renderizamos 'children' imediatamente para manter a consistência da árvore de componentes 
  // entre o servidor e o cliente, evitando erros de hidratação.
  const activeServices = services || { firebaseApp: null, firestore: null, auth: null };

  return (
    <FirebaseProvider 
      firebaseApp={activeServices.firebaseApp} 
      firestore={activeServices.firestore} 
      auth={activeServices.auth}
    >
      <FirebaseErrorListener />
      {children}
    </FirebaseProvider>
  );
};
