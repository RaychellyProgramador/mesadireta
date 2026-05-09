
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
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Rotas que não devem exibir o layout de dashboard (Sidebar, Navbar, etc)
  const isAuthPage = pathname === '/login' || pathname === '/';
  
  // O monitor de cozinha geralmente é exibido em tela cheia/tablet e não usa o sidebar padrão
  const isKitchenPage = pathname === '/kitchen';

  return (
    <html lang="pt-BR" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="font-body antialiased selection:bg-primary selection:text-primary-foreground">
        <FirebaseClientProvider>
          {mounted ? (
            isAuthPage ? (
              <div className="min-h-screen bg-background">
                {children}
              </div>
            ) : isKitchenPage ? (
              <div className="min-h-screen bg-background">
                {children}
              </div>
            ) : (
              <SidebarProvider>
                <AppSidebar />
                <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden">
                  <Navbar />
                  <main className="flex-1 overflow-y-auto">
                    {children}
                  </main>
                </div>
              </SidebarProvider>
            )
          ) : (
            // Shell inicial para evitar Hydration Error
            <div className="min-h-screen bg-background" />
          )}
          <Toaster />
        </FirebaseClientProvider>
      </body>
    </html>
  );
}
