
"use client"

import { useState, useMemo } from 'react';
import { Bell } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Notification, User } from '@/lib/types';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, query, collection, where, orderBy } from 'firebase/firestore';

export function NotificationBell() {
  const { user } = useUser();
  const db = useFirestore();

  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  const notifQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId || !profile?.role) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', profile.role),
      where('read', '==', false),
      orderBy('createdAt', 'desc')
    );
  }, [db, profile?.companyId, profile?.role]);

  const { data: notifications } = useCollection<Notification>(notifQuery);
  const unread = notifications?.length ?? 0;

  const markRead = async (id: string) => {
    if (!db) return;
    await updateDoc(doc(db, 'notifications', id), { read: true });
  };

  const markAllRead = async () => {
    if (!db || !notifications) return;
    await Promise.all(notifications.map(n => updateDoc(doc(db, 'notifications', n.id), { read: true })));
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9">
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white animate-pulse">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0 rounded-2xl overflow-hidden" align="end">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <p className="font-bold text-sm">Notificações</p>
          {unread > 0 && <button className="text-xs text-primary hover:opacity-70" onClick={markAllRead}>Marcar todas como lidas</button>}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {(!notifications || notifications.length === 0) ? (
            <div className="flex flex-col items-center py-8 text-muted-foreground">
              <Bell className="h-6 w-6 mb-2 opacity-30" />
              <p className="text-sm">Nenhuma notificação</p>
            </div>
          ) : (
            notifications.map(notif => (
              <div
                key={notif.id}
                className="flex items-start gap-3 px-4 py-3 border-b last:border-0 cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => markRead(notif.id)}
              >
                <div className={cn("mt-0.5 h-2 w-2 shrink-0 rounded-full", notif.type === 'table_activated' ? 'bg-primary' : notif.type === 'order_ready' ? 'bg-emerald-500' : 'bg-amber-500')} />
                <div>
                  <p className="text-sm font-medium leading-tight">{notif.message}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{new Date(notif.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
