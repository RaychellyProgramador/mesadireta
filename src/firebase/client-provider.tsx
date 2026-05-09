'use client';

import React, { ReactNode, useState, useEffect } from 'react';
import { initializeFirebase } from './index';
import { FirebaseProvider } from './provider';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

/**
 * Client Provider Seguro.
 * Garante que o Firebase e seus listeners só sejam ativados após a hidratação completa no cliente.
 */
export const FirebaseClientProvider = ({ children }: { children: ReactNode }) => {
  const [services, setServices] = useState<{
    firebaseApp: any;
    firestore: any;
    auth: any;
  } | null>(null);

  useEffect(() => {
    // Inicializa o Firebase estritamente no lado do cliente
    const initialized = initializeFirebase();
    setServices(initialized);
  }, []);

  // Enquanto não está montado no cliente, renderiza apenas os filhos
  // Isso evita que o Firebase tente rodar durante a renderização no servidor (SSR)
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
