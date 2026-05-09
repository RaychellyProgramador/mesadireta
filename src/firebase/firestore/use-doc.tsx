
'use client';

import { useState, useEffect, useRef } from 'react';
import { 
  DocumentReference, 
  onSnapshot, 
  DocumentSnapshot, 
  DocumentData 
} from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export function useDoc<T = DocumentData>(ref: DocumentReference<T> | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    const currentPath = ref?.path || null;
    
    if (!ref || !currentPath) {
      setData(null);
      setLoading(false);
      lastPath.current = null;
      return;
    }

    // Evita resubscrição se o path for o mesmo (estabilização extra)
    if (lastPath.current === currentPath) return;
    lastPath.current = currentPath;

    setLoading(true);

    const unsubscribe = onSnapshot(
      ref,
      (snapshot: DocumentSnapshot<T>) => {
        setData(snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } as T : null);
        setLoading(false);
        setError(null);
      },
      (err) => {
        if (err.code === 'permission-denied') {
          const permissionError = new FirestorePermissionError({
            path: ref.path,
            operation: 'get',
          });
          errorEmitter.emit('permission-error', permissionError);
        }
        
        setError(err);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
      lastPath.current = null;
    };
  }, [ref?.path]); 

  return { data, loading, error };
}
