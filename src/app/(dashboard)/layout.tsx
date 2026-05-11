'use client';

import { useMemo } from 'react';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';
import { useUser, useDoc, useFirestore } from '@/firebase';
import { doc } from 'firebase/firestore';
import { User } from '@/lib/types';
import { usePathname } from 'next/navigation';

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const { user } = useUser();
  const db = useFirestore();
  const pathname = usePathname();

  const userDocRef = useMemo(() =>
    db && user ? doc(db, 'users', user.uid) : null
  , [db, user?.uid]);

  const { data: profile } = useDoc<User>(userDocRef);

  // Define a lógica de visibilidade da barra lateral
  // 1. Ocultar em rotas operacionais (cozinha, garçom, caixa)
  // 2. Ocultar para cargos operacionais
  const isOperationalRoute = pathname.startsWith('/kitchen') || pathname.startsWith('/waiter') || pathname.startsWith('/cashier');
  const isStaffUser = profile && (profile.role === 'kitchen' || profile.role === 'waiter');
  
  // Exibe a sidebar apenas para cargos administrativos (admin/master) em rotas não operacionais
  const showSidebar = !isOperationalRoute && !isStaffUser && (profile?.role === 'admin' || profile?.role === 'master');

  return (
    <SidebarProvider>
      {showSidebar && <AppSidebar />}
      <SidebarInset className="flex flex-col min-h-screen flex-1">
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
}: {
  children: React.ReactNode;
}) {
  return (
    <FirebaseClientProvider>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
      <Toaster />
    </FirebaseClientProvider>
  );
}
