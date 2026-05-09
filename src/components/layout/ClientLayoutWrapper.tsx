'use client';

import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

/**
 * Wrapper de layout que gerencia a exibição do Sidebar e Navbar de forma segura contra erros de hidratação.
 */
export default function ClientLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Durante a hidratação inicial, renderizamos apenas o conteúdo básico
  if (!mounted) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  const isAuthPage = pathname === '/login' || pathname === '/';
  const isKitchen = pathname === '/kitchen';

  // Páginas que não devem exibir a estrutura de dashboard
  if (isAuthPage || isKitchen) {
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
