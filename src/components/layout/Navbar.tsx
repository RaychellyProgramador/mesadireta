
"use client"

import { SidebarTrigger } from "@/components/ui/sidebar";
import { useUser, useDoc, useFirestore } from "@/firebase";
import { doc } from 'firebase/firestore';
import { User } from '@/lib/types';
import { Utensils } from "lucide-react";
import { NotificationBell } from '@/components/NotificationBell';
import { ModeToggle } from '@/components/ModeToggle';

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
  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/80 backdrop-blur-lg">
      <div className="flex h-14 md:h-16 items-center justify-between px-3 md:px-6">
        <div className="flex items-center gap-2 md:gap-4">
          <SidebarTrigger className="h-9 w-9" />
          <div className="flex items-center gap-2 md:hidden">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
              <Utensils className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-headline text-base font-bold">MesaDireta</span>
          </div>
          <nav className="hidden md:block">
            <h2 className="text-sm font-semibold text-muted-foreground">
              {profile?.role ? `Painel ${roleLabels[profile.role] || profile.role}` : 'Carregando...'}
            </h2>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <ModeToggle />
          <NotificationBell />
          <div className="hidden flex-col items-end text-right md:flex">
            <span className="text-xs font-semibold leading-none">{profile?.name || 'Usuário'}</span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">
              {profile?.role ? (roleLabels[profile.role] || profile.role) : ''}
            </span>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary md:hidden">
            <span className="text-xs font-bold">{profile?.name?.charAt(0) || 'U'}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
