
"use client"

import { usePathname } from 'next/navigation';
import { Utensils } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useUser, useDoc, useFirestore } from "@/firebase";
import { doc } from 'firebase/firestore';
import { User } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function Navbar() {
  const pathname = usePathname();
  const { user } = useUser();
  const db = useFirestore();

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  // Não exibe header na tela de login ou monitor de cozinha para foco total
  if (pathname === '/login' || pathname === '/kitchen') return null;

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur-lg md:px-6">
      <div className="flex h-16 items-center justify-between px-4 md:px-0">
        <div className="flex items-center gap-4">
          <SidebarTrigger className="md:flex" />
          <div className="flex items-center gap-2 md:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Utensils className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="font-headline text-lg font-bold tracking-tight">MesaDireta</span>
          </div>
          <nav className="hidden md:block">
            <h2 className="text-sm font-semibold text-muted-foreground capitalize">
              {profile?.role ? `${profile.role} Dashboard` : 'Carregando...'}
            </h2>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="hidden flex-col items-end text-right md:flex">
              <span className="text-xs font-semibold leading-none">{profile?.name || 'Usuário'}</span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">{profile?.role}</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
