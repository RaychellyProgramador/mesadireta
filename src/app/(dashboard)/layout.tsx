'use client';

import { useState, useEffect, use, useMemo } from 'react';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';
import { Loader2 } from 'lucide-react';
import { useUser, useDoc, useFirestore } from '@/firebase';
import { doc } from 'firebase/firestore';
import { User } from '@/lib/types';

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();
  
  const userDocRef = useMemo(() => 
    db && user ? doc(db, 'users', user.uid) : null
  , [db, user?.uid]);
  
  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Unificamos a tela de carregamento para evitar erros de hidratação.
  // O estado 'mounted' garante que o conteúdo dependente do navegador só apareça após a hidratação completa.
  if (!mounted || loadingAuth || (user && loadingProfile)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <div className="flex flex-col items-center gap-4 animate-in fade-in duration-500">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <div className="text-primary font-black text-xl tracking-tighter uppercase font-headline">MesaDireta</div>
        </div>
      </div>
    );
  }

  // Se o usuário for staff (waiter/kitchen) e NÃO for um administrador, 
  // removemos a barra lateral para foco total na operação e segurança.
  const isStaffOnly = profile && (profile.role === 'kitchen' || profile.role === 'waiter') && profile.role !== 'admin' && profile.role !== 'master';

  if (isStaffOnly) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Navbar />
        <main className="flex-1 overflow-y-auto w-full">
          {children}
        </main>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="flex flex-col min-h-screen">
        <Navbar />
        <main className="flex-1 overflow-y-auto w-full">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function DashboardLayout({ 
  children,
  params
}: { 
  children: React.ReactNode;
  params: Promise<any>;
}) {
  // Desempacota params para conformidade com o Next.js 15
  use(params);
  
  return (
    <FirebaseClientProvider>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
      <Toaster />
    </FirebaseClientProvider>
  );
}
