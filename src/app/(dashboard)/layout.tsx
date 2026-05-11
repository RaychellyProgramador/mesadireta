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

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const { user } = useUser();
  const db = useFirestore();
  
  const userDocRef = useMemo(() => 
    db && user ? doc(db, 'users', user.uid) : null
  , [db, user?.uid]);
  
  const { data: profile } = useDoc<User>(userDocRef);

  // Lógica de visualização para Staff (Garçom/Cozinha) sem barra lateral
  const isStaffOnly = profile && (profile.role === 'kitchen' || profile.role === 'waiter') && profile.role !== 'admin' && profile.role !== 'master';

  return (
    <SidebarProvider>
      {isStaffOnly ? (
        <div className="flex flex-col min-h-screen bg-background w-full">
          <Navbar />
          <main className="flex-1 overflow-y-auto w-full">
            {children}
          </main>
        </div>
      ) : (
        <div className="flex min-h-screen w-full">
          <AppSidebar />
          <SidebarInset className="flex flex-col min-h-screen flex-1">
            <Navbar />
            <main className="flex-1 overflow-y-auto w-full">
              {children}
            </main>
          </SidebarInset>
        </div>
      )}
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
