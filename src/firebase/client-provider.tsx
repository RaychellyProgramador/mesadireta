
'use client';

import React, { ReactNode, useState, useEffect } from 'react';
import { initializeFirebase } from './index';
import { FirebaseProvider } from './provider';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

/**
 * Client Provider (PASSO 7).
 * Garante que o Firebase e seus listeners só sejam ativados após a hidratação.
 */
export const FirebaseClientProvider = ({ children }: { children: ReactNode }) => {
  const [services, setServices] = useState<{
    firebaseApp: any;
    firestore: any;
    auth: any;
  } | null>(null);

  useEffect(() => {
    // Inicializa apenas uma vez após a montagem no cliente
    const initialized = initializeFirebase();
    setServices(initialized);
  }, []);

  // Enquanto não está montado, renderiza apenas os filhos sem o provider (evita mismatch)
  if (!services) {
    return <>{children}</>;
  }

  return (
    <FirebaseProvider 
      firebaseApp={services.firebaseApp} 
      firestore={services.firestore} 
      auth={services.auth}
    >
      <FirebaseErrorListener />
      {children}
    </FirebaseProvider>
  );
};
