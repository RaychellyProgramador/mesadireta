"use client"

import { SidebarTrigger } from "@/components/ui/sidebar";
import { useUser, useDoc, useFirestore } from "@/firebase";
import { doc } from 'firebase/firestore';
import { User } from '@/lib/types';
import { Utensils, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Navbar() {
  const { user } = useUser();
  const db = useFirestore();

  const userDocRef = db && user ? doc(db, 'users', user.uid) : null;
  const { data: profile } = useDoc<User>(userDocRef);

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-16 items-center justify-between px-4 md:px-6">
        <div className="flex items-center gap-4">
          <SidebarTrigger />
          <div className="h-6 w-px bg-border hidden md:block" />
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

        <div className="flex items-center gap-2 md:gap-4">
          <Button variant="ghost" size="icon" className="text-muted-foreground">
            <Bell className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3 pl-2 border-l border-border">
            <div className="hidden flex-col items-end text-right md:flex">
              <span className="text-xs font-semibold leading-none">{profile?.name || 'Usuário'}</span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">{profile?.role}</span>
            </div>
            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
              {profile?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
