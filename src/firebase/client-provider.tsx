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

  // Fornece os serviços inicializados ou nulls durante a inicialização.
  // Isso evita erros de hidratação ao permitir que o servidor renderize os filhos 
  // com um contexto inicial (nulo) que corresponde exatamente ao primeiro render do cliente.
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
