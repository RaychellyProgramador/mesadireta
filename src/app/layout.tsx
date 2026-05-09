
'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import './globals.css';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { Toaster } from '@/components/ui/toaster';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/AppSidebar';
import Navbar from '@/components/layout/Navbar';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Define se a página atual deve exibir a estrutura de dashboard (Sidebar/Navbar)
  const isAuthPage = pathname === '/login' || pathname === '/';
  const isKitchenMonitor = pathname === '/kitchen';
  const showDashboardLayout = !isAuthPage && !isKitchenMonitor;

  return (
    <html lang="pt-BR" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="font-body antialiased selection:bg-primary selection:text-primary-foreground">
        <FirebaseClientProvider>
          {!mounted ? (
            <div className="min-h-screen bg-background" />
          ) : showDashboardLayout ? (
            <SidebarProvider>
              <AppSidebar />
              <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden">
                <Navbar />
                <main className="flex-1 overflow-y-auto">
                  {children}
                </main>
              </div>
            </SidebarProvider>
          ) : (
            <div className="min-h-screen bg-background">
              {children}
            </div>
          )}
          <Toaster />
        </FirebaseClientProvider>
      </body>
    </html>
  );
}
