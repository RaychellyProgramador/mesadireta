
'use client';

import { useEffect } from 'react';
import { errorEmitter } from '@/firebase/error-emitter';
import { useToast } from '@/hooks/use-toast';
import { FirestorePermissionError } from '@/firebase/errors';

export function FirebaseErrorListener() {
  const { toast } = useToast();

  useEffect(() => {
    const handleError = (error: FirestorePermissionError) => {
      // Log detalhado para auxiliar o desenvolvedor (ou agente IA) a identificar a regra falha
      console.warn('Firestore Permission Context:', {
        operation: error.context.operation,
        path: error.context.path,
        data: error.context.requestResourceData
      });

      // Apenas exibe toast se não for uma leitura de perfil de usuário (que pode ser transiente)
      if (!error.context.path.startsWith('/users/')) {
        toast({
          variant: 'destructive',
          title: 'Acesso Negado',
          description: `Sem permissão para ${error.context.operation} em ${error.context.path.split('/').pop()}.`,
        });
      }
    };

    errorEmitter.on('permission-error', handleError);
    return () => {
      errorEmitter.off('permission-error', handleError);
    };
  }, [toast]);

  return null;
}
