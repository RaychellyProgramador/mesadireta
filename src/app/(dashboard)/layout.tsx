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
