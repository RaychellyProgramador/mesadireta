"use client"

import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';
import { useState, useEffect } from 'react';

/**
 * Layout principal para áreas privadas (Dashboard) - PASSO 2 & 6.
 * Gerencia Sidebar e Navbar com proteção contra Hydration Mismatch.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // HTML inicial do servidor idêntico ao do cliente antes da hidratação
  if (!mounted) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <div className="flex-1">
          {children}
        </div>
      </div>
    );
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
