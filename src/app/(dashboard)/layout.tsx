'use client';

import { useMemo, useState, useEffect } from 'react';
import { SidebarProvider } from '@/components/ui/sidebar';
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const userDocRef = useMemo(() =>
    db && user ? doc(db, 'users', user.uid) : null
  , [db, user?.uid]);

  const { data: profile } = useDoc<User>(userDocRef);

  const isOperationalRoute =
    pathname.startsWith('/kitchen') ||
    pathname.startsWith('/waiter') ||
    pathname.startsWith('/cashier');

  // showSidebar deve ser calculado de forma que não quebre a hidratação
  // A sidebar só aparece se estivermos montados e não for rota operacional
  const isStaffUser = profile && (profile.role === 'kitchen' || profile.role === 'waiter');
  const showSidebar = mounted && !isOperationalRoute && !isStaffUser && (profile?.role === 'admin' || profile?.role === 'master');

  return (
    <SidebarProvider defaultOpen={true}>
      {showSidebar && <AppSidebar />}
      <div className="flex flex-col min-h-screen flex-1 w-full overflow-hidden">
        <Navbar />
        <main className="flex-1 overflow-y-auto w-full">
          {children}
        </main>
      </div>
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
