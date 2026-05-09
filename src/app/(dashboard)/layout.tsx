'use client';

import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

/**
 * Layout principal para as áreas administrativas e operacionais.
 * Gerencia a Sidebar e o Navbar, garantindo que a hidratação seja segura.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  
  // O monitor de cozinha costuma ser fullscreen e sem sidebar
  const isKitchen = pathname === '/kitchen';

  useEffect(() => {
    setMounted(true);
  }, []);

  // Evita Hydration Mismatch renderizando o layout completo apenas no cliente
  if (!mounted) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  if (isKitchen) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  return (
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
  );
}
