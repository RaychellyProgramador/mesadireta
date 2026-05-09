'use client';

import { useState, useEffect } from 'react';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';

/**
 * Layout para Áreas Privadas (Dashboard) (Passo 2, 5 & 6).
 * Gerencia Sidebar e Navbar. Usa Hydration Guard para estabilidade no Next.js 15.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Hydration Guard (Passo 6): evita mismatch de HTML entre servidor e cliente
  if (!mounted) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <div className="animate-pulse text-primary font-bold">Carregando painel...</div>
      </div>
    );
  }

  return (
    <FirebaseClientProvider>
      <SidebarProvider>
        <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden">
          <AppSidebar />
          <div className="flex-1 flex flex-col overflow-hidden">
            <Navbar />
            <main className="flex-1 overflow-y-auto">
              {children}
            </main>
          </div>
        </div>
      </SidebarProvider>
      <Toaster />
    </FirebaseClientProvider>
  );
}
