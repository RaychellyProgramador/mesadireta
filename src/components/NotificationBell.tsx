
"use client"

import { useState, useMemo } from 'react';
import { Bell, Check, Info, AlertCircle, Sparkles, Receipt, ChefHat, Wallet, Loader2, ShoppingBag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Notification, User } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, query, collection, where, orderBy, limit } from 'firebase/firestore';

const icons: Record<string, any> = {
  table_activated: Sparkles,
  new_order: ShoppingBag,
  order_ready: ChefHat,
  payment_requested: Receipt,
  tip_received: Wallet,
  default: Info
};

const colors: Record<string, string> = {
  table_activated: 'text-blue-500 bg-blue-500/10',
  new_order: 'text-sky-500 bg-sky-500/10',
  order_ready: 'text-emerald-500 bg-emerald-500/10',
  payment_requested: 'text-amber-500 bg-amber-500/10',
  tip_received: 'text-purple-500 bg-purple-500/10',
  default: 'text-muted-foreground bg-muted'
};

export function NotificationBell() {
  const { user } = useUser();
  const db = useFirestore();

  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  const notifQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId || !profile?.role) return null;
    
    // Admins e Masters veem tudo da empresa para monitorar movimentações
    if (profile.role === 'admin' || profile.role === 'master') {
      return query(
        collection(db, 'notifications'),
        where('companyId', '==', profile.companyId),
        where('read', '==', false),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
    }

    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', profile.role),
      where('read', '==', false),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
  }, [db, profile?.companyId, profile?.role]);

  const { data: notifications, loading } = useCollection<Notification>(notifQuery);
  
  const filteredNotifs = useMemo(() => {
    if (!notifications) return [];
    // Filtro para garantir que garçons só vejam suas próprias gorjetas, mas vejam todos os pedidos prontos
    return notifications.filter(n => {
      if (n.type === 'tip_received' && n.targetUserId && n.targetUserId !== user?.uid && profile?.role !== 'admin') {
        return false;
      }
      return true;
    });
  }, [notifications, user?.uid, profile?.role]);

  const unread = filteredNotifs.length;

  const markRead = async (id: string) => {
    if (!db) return;
    updateDoc(doc(db, 'notifications', id), { read: true });
  };

  const markAllRead = async () => {
    if (!db || !filteredNotifs.length) return;
    filteredNotifs.forEach(n => updateDoc(doc(db, 'notifications', n.id), { read: true }));
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-10 w-10 rounded-xl hover:bg-primary/10 hover:text-primary transition-all group">
          <Bell className={cn("h-5 w-5 transition-transform", unread > 0 && "animate-ring")} />
          {unread > 0 && (
            <span className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[9px] font-black text-white ring-2 ring-background animate-in zoom-in">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[380px] p-0 rounded-3xl border-none shadow-2xl overflow-hidden bg-background/95 backdrop-blur-xl" align="end" sideOffset={8}>
        <div className="flex items-center justify-between px-6 py-5 border-b bg-muted/20">
          <div>
            <p className="font-black text-sm uppercase tracking-widest leading-none">Movimentações</p>
            <p className="text-[9px] text-muted-foreground font-bold uppercase mt-1 tracking-tighter">Atividade do sistema em tempo real</p>
          </div>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-8 text-[10px] font-black uppercase tracking-tighter hover:text-primary" onClick={markAllRead}>
              Lidas
            </Button>
          )}
        </div>
        
        <div className="max-h-[450px] overflow-y-auto scrollbar-none">
          {loading ? (
            <div className="flex flex-col items-center py-12 gap-3 opacity-40">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-[10px] font-black uppercase">Sincronizando...</p>
            </div>
          ) : filteredNotifs.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-muted-foreground opacity-30 gap-4">
              <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                <Bell className="h-8 w-8" />
              </div>
              <div className="text-center space-y-1 px-10">
                <p className="text-sm font-black uppercase tracking-tighter">Sem movimentações</p>
                <p className="text-[10px] font-bold uppercase italic leading-tight">O sistema notificará você sobre novas atividades aqui.</p>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {filteredNotifs.map(notif => {
                const Icon = icons[notif.type] || icons.default;
                const colorClass = colors[notif.type] || colors.default;

                return (
                  <div
                    key={notif.id}
                    className="flex items-start gap-4 px-6 py-5 cursor-pointer hover:bg-primary/5 transition-colors group relative border-l-4 border-l-transparent hover:border-l-primary"
                    onClick={() => markRead(notif.id)}
                  >
                    <div className={cn("mt-0.5 h-10 w-10 shrink-0 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-sm", colorClass)}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 space-y-1">
                      <p className="text-sm font-bold leading-tight group-hover:text-primary transition-colors pr-2">
                        {notif.message}
                      </p>
                      <div className="flex items-center justify-between">
                         <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">
                           {new Date(notif.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                         </p>
                         <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {unread > 0 && (
          <div className="p-4 bg-muted/10 border-t flex justify-center">
             <p className="text-[8px] font-black uppercase tracking-[0.2em] text-muted-foreground italic">Monitoramento MesaDireta v2.0</p>
          </div>
        )}
      </PopoverContent>
      <style jsx global>{`
        @keyframes ring {
          0% { transform: rotate(0); }
          10% { transform: rotate(15deg); }
          20% { transform: rotate(-10deg); }
          30% { transform: rotate(5deg); }
          40% { transform: rotate(-5deg); }
          50% { transform: rotate(0); }
          100% { transform: rotate(0); }
        }
        .animate-ring {
          animation: ring 2s ease infinite;
        }
      `}</style>
    </Popover>
  );
}
