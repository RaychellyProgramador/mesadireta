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
import { Loader2 } from 'lucide-react';

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const { user, loading: loadingAuth } = useUser();
  const db = useFirestore();
  const pathname = usePathname();

  const userDocRef = useMemo(() =>
    db && user ? doc(db, 'users', user.uid) : null
  , [db, user?.uid]);

  const { data: profile, loading: loadingProfile } = useDoc<User>(userDocRef);

  // Define se a rota atual é estritamente operacional
  const isOperationalRoute = pathname.startsWith('/kitchen') || pathname.startsWith('/waiter') || pathname.startsWith('/cashier');

  // Enquanto o Firebase inicializa a autenticação, mostramos loader
  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  // Se o perfil está carregando e o usuário está logado, esperamos para evitar flicker do admin shell
  if (user && loadingProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary/40" />
      </div>
    );
  }

  // Lógica de visualização simplificada: Staff (Garçom/Cozinha) ou Rota Operacional
  // Se for uma rota operacional ou se o cargo for staff, nunca mostramos a Sidebar
  const isStaff = profile && (profile.role === 'kitchen' || profile.role === 'waiter');
  const showSidebar = !isOperationalRoute && !isStaff && (profile?.role === 'admin' || profile?.role === 'master');

  if (!showSidebar) {
    return (
      <div className="flex flex-col min-h-screen bg-background w-full">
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
