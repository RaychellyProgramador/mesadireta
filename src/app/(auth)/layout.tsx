'use client';

import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';

/**
 * Layout para Autenticação (Passo 2 & 5).
 * Isolado do dashboard, focado apenas no formulário de login.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <FirebaseClientProvider>
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        {children}
      </div>
      <Toaster />
    </FirebaseClientProvider>
  );
}
