'use client';

import { useState, useEffect } from 'react';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <FirebaseClientProvider>
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        {children}
      </div>
      <Toaster />
    </FirebaseClientProvider>
  );
}
