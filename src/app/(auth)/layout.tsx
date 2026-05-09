
'use client';

import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';

/**
 * Layout para Autenticação (Login).
 * Sem Sidebar/Navbar e com Providers necessários.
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
