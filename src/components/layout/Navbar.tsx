
"use client"

import { SidebarTrigger } from "@/components/ui/sidebar";
import { useUser, useDoc, useFirestore, useAuth } from "@/firebase";
import { doc } from 'firebase/firestore';
import { User } from '@/lib/types';
import { Utensils, LogOut, ArrowLeft } from "lucide-react";
import { NotificationBell } from '@/components/NotificationBell';
import { ModeToggle } from '@/components/ModeToggle';
import { Button } from "@/components/ui/button";
import { signOut } from "firebase/auth";
import { useRouter, usePathname } from "next/navigation";
import { useState, useEffect, useMemo } from 'react';

const roleLabels: Record<string, string> = {
  admin: 'Administrador',
  waiter: 'Garçom',
  kitchen: 'Cozinha',
  cashier: 'Caixa',
  master: 'Master Admin'
};

export default function Navbar() {
  const { user } = useUser();
  const db = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const userDocRef = useMemo(() => 
    db && user ? doc(db, 'users', user.uid) : null
  , [db, user?.uid]);
  
  const { data: profile } = useDoc<User>(userDocRef);

  const isOperationalRoute = pathname.startsWith('/kitchen') || pathname.startsWith('/waiter') || pathname.startsWith('/cashier');
  
  // Garantimos que isStaffUser seja falso durante a hidratação inicial
  const isStaffUser = mounted && profile && (profile.role === 'kitchen' || profile.role === 'waiter');
  
  // Interface limpa para staff ou rotas de operação
  const isStaffMode = isOperationalRoute || isStaffUser;

  // Páginas que não devem mostrar o botão de voltar
  const isRootDashboardPage = ['/admin', '/waiter', '/kitchen', '/cashier'].includes(pathname);

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/login');
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/80 backdrop-blur-lg">
      <div className="flex h-14 md:h-16 items-center justify-between px-3 md:px-6">
        <div className="flex items-center gap-2 md:gap-4">
          {mounted && !isRootDashboardPage && (
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-9 w-9 rounded-xl hover:bg-muted transition-all active:scale-90"
              onClick={() => router.back()}
              title="Voltar"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}

          {mounted && !isStaffMode && <SidebarTrigger className="h-9 w-9" />}
          
          <div className={isStaffMode ? "flex items-center gap-2" : "flex items-center gap-2 md:hidden"}>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
              <Utensils className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-headline text-base font-bold">MesaDireta</span>
          </div>

          <nav className="hidden md:block">
            <h2 className="text-sm font-semibold text-muted-foreground">
              {mounted && profile?.role ? `Painel ${roleLabels[profile.role] || profile.role}` : isOperationalRoute ? 'Acesso Operacional' : ''}
            </h2>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <ModeToggle />
            {mounted && user && <NotificationBell />}
          </div>
          
          {mounted && user && profile && (
            <div className="hidden flex-col items-end text-right md:flex animate-in fade-in duration-300">
              <span className="text-xs font-semibold leading-none">{profile.name}</span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">
                {roleLabels[profile.role] || profile.role}
              </span>
            </div>
          )}

          {mounted && (isStaffMode ? (
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-9 w-9 text-destructive hover:bg-destructive/10"
              onClick={handleLogout}
              title="Encerrar Turno"
            >
              <LogOut className="h-5 w-5" />
            </Button>
          ) : !user && !isOperationalRoute && (
             <Button variant="ghost" className="text-xs font-bold uppercase" onClick={() => router.push('/login')}>Login</Button>
          ))}
        </div>
      </div>
    </header>
  );
}
