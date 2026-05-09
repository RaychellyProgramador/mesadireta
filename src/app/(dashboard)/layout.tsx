
'use client';

import { useState, useEffect, use } from 'react';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';
import { Loader2 } from 'lucide-react';

export default function DashboardLayout({ 
  children,
  params
}: { 
  children: React.ReactNode;
  params: Promise<any>;
}) {
  // Desempacota params para evitar erro de enumeração no Next.js 15
  use(params);
  
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
        <div className="text-primary font-bold text-xl tracking-tight">MesaDireta</div>
      </div>
    );
  }

  return (
    <FirebaseClientProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="flex flex-col min-h-screen">
          <Navbar />
          <main className="flex-1 overflow-y-auto w-full">
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
      <Toaster />
    </FirebaseClientProvider>
  );
}
