"use client"

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DollarSign,
  CreditCard,
  QrCode,
  Banknote,
  Loader2,
  Receipt,
  CheckCircle2,
  Copy,
  Printer,
  X,
  Bell,
  Eye,
  ArrowRight,
  Plus,
  Minus,
  Search,
  ShoppingCart,
  History,
  Clock,
  Percent,
  Coins,
  ChevronLeft,
  FileText,
  Sparkles,
  Eraser,
  MapPin,
  Phone,
  Download,
  Instagram
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, User, Company, Notification, Product, Category, OrderItem, Table } from '@/lib/types';
import { useUser, useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, query, collection, where, addDoc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

type PaymentMethod = 'pix' | 'card' | 'cash';
type ModalStep = 'methods' | 'pix' | 'card' | 'cash' | 'receipt' | 'add-items';

const fmt = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatDateTime = (ts: number) =>
  new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

const formatTime = (ts: number) =>
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export default function CashierPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userDocRef = useMemo(() => db && user ? doc(db, 'users', user.uid) : null, [db, user?.uid]);
  const { data: profile } = useDoc<User>(userDocRef);

  const companyRef = useMemo(() => db && profile?.companyId ? doc(db, 'companies', profile.companyId) : null, [db, profile?.companyId]);
  const { data: company } = useDoc<Company>(companyRef);

  const productsQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'products'), where('companyId', '==', profile.companyId), where('available', '==', true));
  }, [db, profile?.companyId]);
  const { data: allProducts } = useCollection<Product>(productsQuery);

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(collection(db, 'categories'), where('companyId', '==', profile.companyId));
  }, [db, profile?.companyId]);
  const { data: allCategories } = useCollection<Category>(categoriesQuery);

  const billingQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'billing')
    );
  }, [db, profile?.companyId]);

  const { data: pendingOrdersRaw, loading } = useCollection<Order>(billingQueryRaw);

  const pendingOrders = useMemo(() => {
    if (!pendingOrdersRaw) return [];
    return [...pendingOrdersRaw].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [pendingOrdersRaw]);

  const closedQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'orders'),
      where('companyId', '==', profile.companyId),
      where('status', '==', 'closed')
    );
  }, [db, profile?.companyId]);

  const { data: closedOrdersRaw } = useCollection<Order>(closedQueryRaw);
  
  const closedOrders = useMemo(() => {
    if (!closedOrdersRaw) return [];
    const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
    return [...closedOrdersRaw]
      .filter(o => (o.closedAt || 0) >= startOfDay.getTime())
      .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));
  }, [closedOrdersRaw]);

  const totalHoje = useMemo(() => {
    return closedOrders.reduce((acc, o) => acc + (o.total || 0), 0) ?? 0;
  }, [closedOrders]);

  const summaryByMethod = useMemo(() => {
    return closedOrders.reduce((acc, o) => {
      const method = o.paymentMethod || 'indefinido';
      acc[method] = (acc[method] || 0) + (o.total || 0);
      return acc;
    }, {} as Record<string, number>);
  }, [closedOrders]);

  const cashierNotifsQueryRaw = useMemoFirebase(() => {
    if (!db || !profile?.companyId) return null;
    return query(
      collection(db, 'notifications'),
      where('companyId', '==', profile.companyId),
      where('targetRole', '==', 'cashier'),
      where('read', '==', false)
    );
  }, [db, profile?.companyId]);
  
  const { data: cashierNotifs } = useCollection<Notification>(cashierNotifsQueryRaw);

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [modalStep, setModalStep] = useState<ModalStep>('methods');
  const [cashReceived, setCashReceived] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [includeServiceCharge, setIncludeServiceCharge] = useState(true);
  const [receiptData, setReceiptData] = useState<{
    order: Order; method: PaymentMethod; cashReceived?: number; cashChange?: number; paidAt: number;
    totalItems: number; serviceCharge: number;
  } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [tempCart, setTempCart] = useState<{ product: Product; qty: number }[]>([]);

  const serviceChargePercent = company?.settings?.serviceCharge ?? 0;
  const itemsTotal = selectedOrder?.total ?? 0;
  const serviceChargeValue = (itemsTotal * serviceChargePercent) / 100;
  const finalServiceCharge = includeServiceCharge ? serviceChargeValue : 0;
  const grandTotal = itemsTotal + finalServiceCharge;

  const filteredProducts = useMemo(() => {
    if (!allProducts) return [];
    return allProducts.filter(p => 
      (!selectedCat || p.categoryId === selectedCat) &&
      (!searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [allProducts, selectedCat, searchTerm]);

  const cashReceivedNum = parseFloat(cashReceived.replace(',', '.')) || 0;
  const cashChange = Math.max(0, cashReceivedNum - grandTotal);
  const needsChange = cashReceivedNum >= grandTotal;

  const openPayment = (order: Order) => {
    setSelectedOrder(order);
    setModalStep('methods');
    setCashReceived('');
    setIsProcessing(false);
    setIncludeServiceCharge(true);
  };

  const closeModal = () => {
    setSelectedOrder(null);
    setReceiptData(null);
    setModalStep('methods');
    setTempCart([]);
  };

  const handleDownloadReceipt = async (order: Order) => {
    const html2canvas = (await import('html2canvas')).default;
    const { jsPDF } = await import('jspdf');

    toast({ title: "Processando PDF", description: "Gerando comprovante detalhado..." });

    // Create a hidden container for the receipt
    const container = document.createElement('div');
    container.style.width = '72mm';
    container.style.position = 'fixed';
    container.style.left = '-1000px';
    container.style.top = '0';
    container.style.background = 'white';
    container.style.color = 'black';
    container.style.padding = '4mm';
    container.style.fontFamily = 'monospace';
    
    const itemsHtml = order.items.map(i => `
      <div style="display:flex; flex-direction:column; margin-bottom:2mm; font-size:10px;">
        <span style="font-weight:bold;">${i.quantity}x ${i.productName.toUpperCase()}</span>
        <div style="display:flex; justify-content:space-between; opacity:0.8;">
          <span>V. UNIT: ${fmt(i.price)}</span>
          <span>${fmt(i.price * i.quantity)}</span>
        </div>
      </div>
    `).join('');

    const addr = company?.settings?.address;
    const addrHtml = addr?.street ? `
      <div style="font-size:8px; line-height:1.2; margin-bottom:2mm; opacity:0.8;">
        ${addr.street}, ${addr.number || ''} - ${addr.neighborhood || ''}<br/>
        ${addr.city || ''} ${addr.zip ? `- CEP: ${addr.zip}` : ''}
      </div>
    ` : '';

    const contact = company?.settings?.contact;
    const social = company?.settings?.social;
    const contactHtml = (contact?.whatsapp || social?.instagram) ? `
      <div style="font-size:8px; margin-bottom:2mm; opacity:0.8;">
        ${contact?.whatsapp ? `WHATSAPP: ${contact.whatsapp}<br/>` : ''}
        ${social?.instagram ? `INSTAGRAM: ${social.instagram}` : ''}
      </div>
    ` : '';

    const logoHtml = company?.settings?.logo ? `
      <img src="${company.settings.logo}" style="width:30mm; height:auto; display:block; margin:0 auto 3mm auto;"/>
    ` : '';

    container.innerHTML = `
      <div style="text-align:center; margin-bottom:4mm;">
        ${logoHtml}
        <h2 style="margin:0; font-size:16px; font-weight:900;">${company?.name?.toUpperCase() || 'MESA DIRETA'}</h2>
        ${addrHtml}
        ${contactHtml}
        <div style="margin:2mm 0; border:0.5mm solid black; display:inline-block; padding:1mm 3mm; font-weight:900; font-size:10px;">COMPROVANTE DE PAGAMENTO</div>
        <p style="margin:1mm 0 0 0; font-size:9px;">${new Date(order.closedAt || Date.now()).toLocaleString('pt-BR')}</p>
      </div>
      
      <div style="border-top:1px dashed black; margin:3mm 0;"></div>
      
      <div style="font-size:10px; line-height:1.4;">
        <div style="display:flex; justify-content:space-between;"><span>MESA:</span> <strong>#${order.tableNumber}</strong></div>
        <div style="display:flex; justify-content:space-between;"><span>CLIENTE:</span> <strong>${order.clientName?.toUpperCase() || 'CONSUMIDOR'}</strong></div>
        <div style="display:flex; justify-content:space-between;"><span>ATENDENTE:</span> <strong>${order.waiterName?.toUpperCase() || '-'}</strong></div>
        <div style="display:flex; justify-content:space-between;"><span>FORMA PGTO:</span> <strong>${order.paymentMethod?.toUpperCase()}</strong></div>
      </div>
      
      <div style="border-top:1px dashed black; margin:3mm 0;"></div>
      
      <div style="margin-bottom:2mm; font-weight:900; font-size:10px;">ITENS DO PEDIDO</div>
      ${itemsHtml}
      
      <div style="border-top:1.5mm solid black; margin:3mm 0;"></div>
      
      <div style="font-size:11px;">
        <div style="display:flex; justify-content:space-between;"><span>SUBTOTAL ITENS:</span> <span>${fmt(order.totalItems || (order.total - (order.serviceChargePaid || 0)))}</span></div>
        <div style="display:flex; justify-content:space-between;"><span>TAXA SERVICO:</span> <span>${fmt(order.serviceChargePaid || 0)}</span></div>
        <div style="display:flex; justify-content:space-between; margin-top:3mm; font-weight:900; font-size:14px; border:0.8mm solid black; padding:2mm;">
          <span>TOTAL PAGO:</span>
          <span>${fmt(order.total)}</span>
        </div>
      </div>

      <div style="text-align:center; margin-top:8mm; font-size:9px; font-weight:900;">
        OBRIGADO PELA PREFERENCIA!<br/>
        <span style="font-size:7px; opacity:0.5;">SISTEMA MESA DIRETA SMART intelligence v2.5</span>
      </div>
    `;

    document.body.appendChild(container);
    try {
      const canvas = await html2canvas(container, { scale: 2, useCORS: true });
      const imgData = canvas.toDataURL('image/png');
      const pdfHeight = (canvas.height * 72) / canvas.width;
      const pdf = new jsPDF('p', 'mm', [72, pdfHeight]);
      pdf.addImage(imgData, 'PNG', 0, 0, 72, pdfHeight);
      pdf.save(`Comprovante_Mesa_${order.tableNumber}_${order.id.slice(0, 6)}.pdf`);
      toast({ title: "Download Concluído!" });
    } catch (e) {
      toast({ variant: "destructive", title: "Erro na geração", description: "Não foi possível criar o arquivo PDF." });
    } finally {
      document.body.removeChild(container);
    }
  };

  const addToTempCart = (p: Product) => {
    setTempCart(prev => {
      const ex = prev.find(i => i.product.id === p.id);
      if (ex) return prev.map(i => i.product.id === p.id ? { ...i, qty: i.qty + 1 } : i);
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const removeFromTempCart = (pId: string) => {
    setTempCart(prev => {
      const ex = prev.find(i => i.product.id === pId);
      if (!ex) return prev;
      if (ex.qty === 1) return prev.filter(i => i.product.id !== pId);
      return prev.map(i => i.product.id === pId ? { ...i, qty: i.qty - 1 } : i);
    });
  };

  const saveAddedItems = async () => {
    if (!db || !selectedOrder || tempCart.length === 0) return;
    setIsProcessing(true);

    const now = Date.now();
    const newOrderItems: OrderItem[] = tempCart.map(i => ({
      id: `${i.product.id}-${now}-${Math.random().toString(36).slice(2)}`,
      productId: i.product.id,
      productName: i.product.name,
      quantity: i.qty,
      price: i.product.price,
      status: 'ready',
      createdAt: now
    }));

    const updatedItems = [...selectedOrder.items, ...newOrderItems];
    const newTotal = updatedItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);

    try {
      await updateDoc(doc(db, 'orders', selectedOrder.id), {
        items: updatedItems,
        total: newTotal,
        updatedAt: now
      });
      toast({ title: "Itens adicionados com sucesso!" });
      setSelectedOrder({ ...selectedOrder, items: updatedItems, total: newTotal });
      setModalStep('methods');
      setTempCart([]);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Erro ao atualizar pedido' });
    } finally {
      setIsProcessing(false);
    }
  };

  const finalizePayment = async (method: PaymentMethod) => {
    if (!db || !selectedOrder || !profile?.companyId) return;
    setIsProcessing(true);

    const paidAt = Date.now();
    const batch = writeBatch(db);
    
    const orderRef = doc(db, 'orders', selectedOrder.id);
    const tableRef = doc(db, 'tables', selectedOrder.tableId);

    const orderUpdate: any = {
      status: 'closed',
      paymentMethod: method,
      paymentStatus: 'paid',
      closedAt: paidAt,
      updatedAt: paidAt,
      totalItems: itemsTotal,
      serviceChargePaid: finalServiceCharge,
      total: grandTotal,
    };

    if (method === 'cash') {
      orderUpdate.cashReceived = cashReceivedNum;
      orderUpdate.cashChange = cashChange;
    }

    const tableUpdate = {
      status: 'available',
      currentOrderId: null,
      waiterId: null,
      waiterName: null,
      clientName: null,
      guestsCount: 0,
      lastUpdated: paidAt,
    };

    try {
      batch.update(orderRef, orderUpdate);
      batch.update(tableRef, tableUpdate);
      
      if (finalServiceCharge > 0) {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          companyId: profile.companyId,
          type: 'tip_received',
          targetRole: 'waiter',
          targetUserId: selectedOrder.waiterId,
          tableNumber: selectedOrder.tableNumber,
          tableId: selectedOrder.tableId,
          orderId: selectedOrder.id,
          message: `💰 Gorjeta Recebida! A Mesa #${selectedOrder.tableNumber} pagou ${fmt(finalServiceCharge)} de taxa de serviço.`,
          read: false,
          createdAt: paidAt
        });
      }

      await batch.commit();

      setReceiptData({
        order: { ...selectedOrder, ...orderUpdate },
        method,
        cashReceived: method === 'cash' ? cashReceivedNum : undefined,
        cashChange: method === 'cash' ? cashChange : undefined,
        paidAt,
        totalItems: itemsTotal,
        serviceCharge: finalServiceCharge
      });
      setModalStep('receipt');
      toast({ title: "Mesa Liberada!", description: "O status foi atualizado para LIVRE no salão." });
    } catch (e) {
      console.error("Erro no checkout:", e);
      toast({ 
        variant: 'destructive', 
        title: 'Erro ao finalizar pagamento', 
        description: 'Verifique a conexão ou as permissões do sistema.' 
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const copyPix = (key: string) => {
    if (!key) return;
    navigator.clipboard.writeText(key);
    toast({ title: 'Chave PIX copiada!' });
  };

  const handlePrintDailyReport = () => {
    if (closedOrders.length === 0) {
      toast({
        title: "Nenhuma venda",
        description: "Ainda não existem vendas fechadas hoje para gerar o relatório.",
        variant: "destructive"
      });
      return;
    }
    window.print();
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-8 pb-24 md:pb-10">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl text-primary font-headline uppercase tracking-tight">Frente de Caixa</h1>
          <p className="text-sm text-muted-foreground mt-1">Conferência de itens e processamento de pagamentos.</p>
        </div>
        <div className="flex items-center gap-4">
          <Button 
            variant="outline" 
            className="h-12 rounded-2xl gap-2 font-black uppercase text-[10px] tracking-widest border-2 shadow-sm"
            onClick={handlePrintDailyReport}
          >
            <FileText className="h-4 w-4" /> Relatório do Dia
          </Button>
          <Card className="rounded-2xl px-6 py-3 bg-primary/10 border-primary/20 flex flex-col items-center justify-center shadow-lg shadow-primary/5">
            <span className="text-[10px] font-black text-primary uppercase tracking-widest">Faturamento Hoje</span>
            <span className="text-xl font-black">{fmt(totalHoje)}</span>
          </Card>
        </div>
      </header>

      {cashierNotifs && cashierNotifs.length > 0 && (
        <div className="space-y-2">
          {cashierNotifs.map((notif) => (
            <div key={notif.id} className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/5 px-6 py-4 animate-in slide-in-from-top-2">
              <div className="flex items-center gap-4">
                <Bell className="h-5 w-5 text-primary animate-bounce" />
                <p className="text-sm font-bold uppercase tracking-tight">{notif.message}</p>
              </div>
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-8 rounded-lg uppercase font-bold text-[10px]"
                onClick={async () => {
                  if (!db) return;
                  await updateDoc(doc(db, 'notifications', notif.id), { read: true });
                }}
              >
                Entendido
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black uppercase tracking-tighter font-headline">Contas Pendentes</h2>
          <Badge variant="outline" className="font-bold border-amber-500/30 text-amber-500 uppercase text-[10px]">
            {pendingOrders.length} aguardando
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {pendingOrders.map(order => (
            <Card key={order.id} className="rounded-[2.5rem] border-amber-500/20 bg-card hover:border-amber-500/40 transition-all overflow-hidden shadow-xl group">
              <CardHeader className="p-8 pb-4 flex flex-row items-center justify-between border-b border-dashed">
                <div>
                  <CardTitle className="text-3xl font-black font-headline">Mesa #{order.tableNumber}</CardTitle>
                  <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">{order.clientName || 'Consumidor'}</p>
                </div>
                <div className="h-14 w-14 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Receipt className="h-7 w-7" />
                </div>
              </CardHeader>
              <CardContent className="p-8 space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Produtos Consumidos</span>
                    <Badge variant="secondary" className="text-[9px] font-bold">{order.items.length} itens</Badge>
                  </div>
                  <ScrollArea className="h-32 pr-4 -mr-4">
                    <div className="space-y-2">
                      {order.items.map(item => (
                        <div key={item.id} className="flex justify-between items-center text-[11px] font-bold uppercase group/item">
                          <span className="text-muted-foreground"><span className="text-primary">{item.quantity}x</span> {item.productName}</span>
                          <span className="font-black">{fmt(item.price * item.quantity)}</span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
                
                <div className="flex flex-col gap-2 bg-primary/5 p-5 rounded-3xl border border-primary/10 shadow-inner">
                  <div className="flex justify-between items-center opacity-60 text-[9px] font-black uppercase tracking-widest">
                    <span>Subtotal Itens</span>
                    <span>{fmt(order.total)}</span>
                  </div>
                  <div className="flex justify-between items-center text-primary/80">
                    <span className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                      <Percent className="h-2 w-2" /> Gorjeta ({serviceChargePercent}%)
                    </span>
                    <span className="text-xs font-black">{fmt((order.total * serviceChargePercent) / 100)}</span>
                  </div>
                  <div className="border-t border-dashed border-primary/20 pt-2 flex justify-between items-center">
                    <span className="text-xs font-black uppercase tracking-widest text-primary/60">Total Estimado</span>
                    <span className="text-2xl font-black text-primary tracking-tighter">{fmt(order.total * (1 + serviceChargePercent / 100))}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                   <Button variant="outline" className="h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2" onClick={() => openPayment(order)}>
                      <Eye className="h-4 w-4" /> Conferir
                   </Button>
                   <Button className="h-14 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2 shadow-lg shadow-primary/20" onClick={() => openPayment(order)}>
                      Receber <ArrowRight className="h-4 w-4" />
                   </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {pendingOrders.length === 0 && (
            <div className="col-span-full py-24 border-2 border-dashed rounded-[3rem] bg-muted/5 flex flex-col items-center justify-center opacity-40">
              <CheckCircle2 className="h-16 w-16 text-emerald-500 mb-4" />
              <p className="text-lg font-black uppercase">Tudo em dia!</p>
              <p className="text-xs font-bold uppercase tracking-widest">Nenhuma conta pendente no momento.</p>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 pt-8 border-t border-border/50">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black uppercase tracking-tighter font-headline flex items-center gap-2">
            <History className="h-5 w-5 text-muted-foreground" />
            Vendas Concluídas Recentes
          </h2>
          <Badge variant="secondary" className="font-bold text-[10px] uppercase">
            {closedOrders.length} hoje
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {closedOrders.map(order => (
            <Card key={order.id} className="rounded-2xl border-none bg-muted/20 hover:bg-muted/30 transition-colors shadow-sm overflow-hidden border border-transparent hover:border-border/50">
              <CardContent className="p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-black text-xs">
                      #{order.tableNumber}
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest truncate max-w-[80px]">
                      {order.clientName || 'Consumidor'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {order.closedAt ? formatTime(order.closedAt) : '--:--'}
                  </div>
                </div>
                
                <div className="flex items-center justify-between mt-1">
                  <div className="flex flex-col">
                    <span className="text-[9px] font-bold uppercase text-muted-foreground tracking-widest">Valor Pago</span>
                    <span className="text-lg font-black tracking-tighter">{fmt(order.total)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 rounded-lg hover:bg-primary/10 text-primary transition-all active:scale-90"
                      onClick={() => handleDownloadReceipt(order)}
                      title="Baixar Comprovante PDF"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Badge variant="outline" className={cn(
                      "text-[9px] font-black uppercase px-2 py-0.5",
                      order.paymentMethod === 'pix' ? "border-emerald-500/50 text-emerald-500 bg-emerald-500/5" :
                      order.paymentMethod === 'card' ? "border-blue-500/50 text-blue-500 bg-blue-500/5" :
                      "border-amber-500/50 text-amber-500 bg-amber-500/5"
                    )}>
                      {order.paymentMethod === 'pix' ? 'PIX' : order.paymentMethod === 'card' ? 'CARD' : 'CASH'}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {closedOrders.length === 0 && (
            <div className="col-span-full py-12 text-center opacity-30">
              <p className="text-xs font-bold uppercase tracking-widest italic">Nenhuma venda registrada ainda hoje.</p>
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!selectedOrder} onOpenChange={closeModal}>
        <DialogContent className="sm:max-w-4xl rounded-[2.5rem] p-0 border-none shadow-2xl overflow-hidden bg-background">
          {modalStep === 'methods' && selectedOrder && (
            <div className="animate-in fade-in zoom-in-95 duration-300">
              <DialogHeader className="p-8 pb-4 border-b">
                <DialogTitle className="text-3xl font-black uppercase tracking-tighter font-headline leading-none">
                  Fechar <span className="text-primary">Mesa #{selectedOrder.tableNumber}</span>
                </DialogTitle>
                <DialogDescription className="text-[10px] font-black uppercase text-muted-foreground tracking-widest mt-2">
                  Confirme o consumo e escolha a forma de recebimento
                </DialogDescription>
              </DialogHeader>
              <div className="p-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="space-y-6">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Consumo Detalhado</Label>
                    <ScrollArea className="h-64 rounded-3xl border-2 border-dashed p-6 bg-muted/10">
                       <div className="space-y-4">
                          {selectedOrder.items.map(item => (
                            <div key={item.id} className="flex justify-between text-xs font-bold uppercase border-b border-dashed border-muted pb-3 last:border-0 last:pb-0">
                               <div className="flex flex-col">
                                 <span className="text-muted-foreground line-clamp-1">{item.productName}</span>
                                 <span className="text-[10px] text-primary">{item.quantity}x {fmt(item.price)}</span>
                               </div>
                               <span className="font-black whitespace-nowrap">{fmt(item.price * item.quantity)}</span>
                            </div>
                          ))}
                       </div>
                    </ScrollArea>
                  </div>

                  <div className="p-6 rounded-3xl bg-muted/20 border border-dashed space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-black uppercase tracking-widest">Taxa de Serviço ({serviceChargePercent}%)</Label>
                        <p className="text-[9px] text-muted-foreground uppercase leading-tight">Opcional conforme aceitação do cliente</p>
                      </div>
                      <Switch checked={includeServiceCharge} onCheckedChange={setIncludeServiceCharge} />
                    </div>
                    
                    <div className="pt-4 border-t border-dashed space-y-2">
                       <div className="flex justify-between items-center opacity-60 text-[10px] font-bold uppercase">
                         <span>Subtotal Itens</span>
                         <span>{fmt(itemsTotal)}</span>
                       </div>
                       <div className={cn("flex justify-between items-center text-[10px] font-bold uppercase", includeServiceCharge ? "text-emerald-500" : "text-muted-foreground line-through")}>
                         <span>Gorjeta Calculada</span>
                         <span>{fmt(serviceChargeValue)}</span>
                       </div>
                    </div>
                  </div>

                  <div className="bg-primary p-8 rounded-[2rem] shadow-xl shadow-primary/20 flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-black uppercase text-primary-foreground/60 tracking-widest">Total Geral</span>
                      <span className="text-4xl font-black text-primary-foreground tracking-tighter leading-none">{fmt(grandTotal)}</span>
                    </div>
                    <ShoppingCart className="h-10 w-10 text-primary-foreground/20" />
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="p-6 bg-emerald-500/10 rounded-3xl border-2 border-dashed border-emerald-500/20 flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-black uppercase tracking-tight text-emerald-900">Liberação Automática</p>
                      <p className="text-[10px] font-bold text-emerald-700 uppercase">A mesa ficará LIVRE imediatamente após o pagamento.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-2">Métodos de Pagamento</Label>
                    <button onClick={() => setModalStep('pix')} className="flex items-center gap-5 h-24 rounded-3xl border-2 border-emerald-500/20 bg-emerald-500/5 px-8 transition-all hover:border-emerald-500 hover:bg-emerald-500/10 active:scale-95 group text-left">
                      <div className="h-14 w-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg"><QrCode className="h-7 w-7" /></div>
                      <div className="flex flex-col"><p className="font-black text-lg uppercase leading-none mb-1">PIX</p><p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Pagamento Instantâneo</p></div>
                    </button>
                    <button onClick={() => setModalStep('card')} className="flex items-center gap-5 h-24 rounded-3xl border-2 border-blue-500/20 bg-blue-500/5 px-8 transition-all hover:border-blue-500 hover:bg-blue-500/10 active:scale-95 group text-left">
                      <div className="h-14 w-14 rounded-2xl bg-blue-500 text-white flex items-center justify-center shadow-lg"><CreditCard className="h-7 w-7" /></div>
                      <div className="flex flex-col"><p className="font-black text-lg uppercase leading-none mb-1">Cartão</p><p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Débito ou Crédito</p></div>
                    </button>
                    <button onClick={() => setModalStep('cash')} className="flex items-center gap-5 h-24 rounded-3xl border-2 border-amber-500/20 bg-amber-500/5 px-8 transition-all hover:border-amber-500 hover:bg-amber-500/10 active:scale-95 group text-left">
                      <div className="h-14 w-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-lg"><Banknote className="h-7 w-7" /></div>
                      <div className="flex flex-col"><p className="font-black text-lg uppercase leading-none mb-1">Dinheiro</p><p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Em Espécie (Calcula Troco)</p></div>
                    </button>
                  </div>

                  <div className="pt-4">
                    <Button 
                      variant="outline" 
                      className="w-full h-16 rounded-3xl border-dashed border-2 font-black uppercase text-[10px] tracking-[0.2em] gap-3"
                      onClick={() => setModalStep('add-items')}
                    >
                      <Plus className="h-5 w-5" /> Adicionar mais itens ao pedido
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {modalStep === 'add-items' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300 h-[90vh] flex flex-col">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4 border-b">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0 hover:bg-muted/80"><ChevronLeft className="h-5 w-5" /></button>
                <div className="min-w-0">
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline truncate">Adicionar ao Pedido</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest truncate">Mesa #{selectedOrder.tableNumber} — {selectedOrder.clientName || 'Consumidor'}</DialogDescription>
                </div>
              </DialogHeader>
              
              <div className="p-6 bg-muted/20 border-b grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input 
                    placeholder="Buscar produto..." 
                    className="pl-12 h-14 rounded-2xl bg-background border-none shadow-inner text-base"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none items-center">
                  <button 
                    className={cn("px-6 py-3 rounded-2xl text-[10px] font-black uppercase whitespace-nowrap border-2 transition-all", !selectedCat ? "bg-primary text-primary-foreground border-primary" : "bg-card border-transparent")}
                    onClick={() => setSelectedCat(null)}
                  >
                    Todos
                  </button>
                  {allCategories?.map(c => (
                    <button 
                      key={c.id}
                      className={cn("px-6 py-3 rounded-2xl text-[10px] font-black uppercase whitespace-nowrap border-2 transition-all", selectedCat === c.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-transparent")}
                      onClick={() => setSelectedCat(c.id)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <ScrollArea className="flex-1 p-6">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 pb-4">
                  {filteredProducts.map(p => {
                    const qty = tempCart.find(i => i.product.id === p.id)?.qty || 0;
                    return (
                      <Card 
                        key={p.id} 
                        className={cn("rounded-[2rem] border-none shadow-sm transition-all active:scale-95 cursor-pointer", qty > 0 ? "bg-primary/10 ring-2 ring-primary" : "bg-card hover:bg-muted/10")}
                        onClick={() => addToTempCart(p)}
                      >
                        <CardContent className="p-4 flex flex-col h-full justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-black uppercase leading-tight line-clamp-2 mb-1">{p.name}</p>
                            <p className="text-sm font-black text-primary mt-1">{fmt(p.price)}</p>
                          </div>
                          {qty > 0 ? (
                            <div className="flex items-center justify-between bg-background/50 rounded-xl p-1 shadow-inner">
                              <button onClick={(e) => { e.stopPropagation(); removeFromTempCart(p.id); }} className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center hover:bg-destructive hover:text-white transition-colors"><Minus className="h-4 w-4" /></button>
                              <span className="text-xs font-black">{qty}</span>
                              <button onClick={(e) => { e.stopPropagation(); addToTempCart(p); }} className="h-8 w-8 rounded-lg bg-primary text-white flex items-center justify-center"><Plus className="h-4 w-4" /></button>
                            </div>
                          ) : (
                            <div className="h-8 w-full rounded-xl bg-primary/5 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all">
                               <Plus className="h-4 w-4" />
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              </ScrollArea>

              <div className="p-8 border-t bg-card flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-6">
                   <div className="flex flex-col">
                      <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Itens Selecionados</span>
                      <span className="text-2xl font-black text-primary leading-none">{tempCart.reduce((acc, i) => acc + i.qty, 0)} UN</span>
                   </div>
                   <div className="h-10 w-px bg-border hidden md:block" />
                   <div className="flex flex-col">
                      <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Valor a Adicionar</span>
                      <span className="text-2xl font-black text-primary leading-none">{fmt(tempCart.reduce((acc, i) => acc + (i.product.price * i.qty), 0))}</span>
                   </div>
                </div>
                <Button 
                  className="w-full md:w-80 h-16 rounded-[2rem] font-black uppercase tracking-widest text-xs gap-3 shadow-xl shadow-primary/20"
                  onClick={saveAddedItems}
                  disabled={isProcessing || tempCart.length === 0}
                >
                  {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 className="h-5 w-5" /> Confirmar Itens</>}
                </Button>
              </div>
            </div>
          )}

          {modalStep === 'pix' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80"><ChevronLeft className="h-5 w-5" /></button>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Receber via PIX</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Aguarde a confirmação do cliente</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-12 flex flex-col items-center gap-8 pt-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full items-center">
                  <div className="flex flex-col items-center gap-4">
                    <div className="h-72 w-72 rounded-[3.5rem] bg-white p-8 shadow-2xl border-8 border-emerald-500/10 flex items-center justify-center">
                      {company?.settings?.pixQrCode ? (
                        <img src={company.settings.pixQrCode} className="h-full w-full object-contain" alt="QR PIX" />
                      ) : (
                        <QrCode className="h-40 w-40 text-emerald-500/10" />
                      )}
                    </div>
                    <Badge variant="outline" className="text-[10px] font-black uppercase border-emerald-500/30 text-emerald-500 py-1.5 px-4 bg-emerald-500/5">QR Code Otimizado</Badge>
                  </div>

                  <div className="space-y-6">
                    <div className="bg-muted/50 rounded-3xl p-6 border-2 border-dashed space-y-3">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Chave PIX para Cópia</p>
                      <div className="flex justify-between items-center gap-4 bg-background p-4 rounded-2xl shadow-inner border">
                        <span className="font-mono text-sm font-bold truncate text-primary">{company?.settings?.pixKey || 'Não configurada'}</span>
                        <Button size="icon" variant="ghost" className="h-10 w-10 rounded-xl" onClick={() => copyPix(company?.settings?.pixKey || '')}><Copy className="h-4 w-4" /></Button>
                      </div>
                    </div>

                    <div className="bg-emerald-500/5 p-6 rounded-3xl border border-emerald-500/20 text-center">
                       <p className="text-[10px] font-black uppercase text-emerald-600 tracking-widest mb-1">Total a Pagar</p>
                       <p className="text-4xl font-black text-emerald-700 tracking-tighter">{fmt(grandTotal)}</p>
                    </div>

                    <Button className="w-full h-20 rounded-3xl bg-emerald-500 hover:bg-emerald-600 font-black uppercase tracking-widest text-sm gap-4 shadow-xl shadow-emerald-500/20" onClick={() => finalizePayment('pix')} disabled={isProcessing}>
                      {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 className="h-6 w-6" /> Confirmar Recebimento</>}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {modalStep === 'cash' && selectedOrder && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <DialogHeader className="p-8 pb-4 flex flex-row items-center gap-4">
                <button onClick={() => setModalStep('methods')} className="h-10 w-10 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80"><ChevronLeft className="h-5 w-5" /></button>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter font-headline">Receber Dinheiro</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Informe o valor em mãos do cliente</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-8 pb-12 grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
                <div className="space-y-6">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-2">Valor Recebido</Label>
                    <div className="relative">
                      <span className="absolute left-6 top-1/2 -translate-y-1/2 font-black text-3xl text-muted-foreground opacity-40">R$</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        className="w-full h-28 rounded-[2rem] pl-20 text-6xl font-black border-4 border-primary/10 bg-card outline-none focus:border-primary transition-all px-6 shadow-inner"
                        value={cashReceived}
                        onChange={e => setCashReceived(e.target.value.replace(/[^0-9,]/g, ''))}
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                     {[10, 20, 50, 100].map(val => (
                       <Button 
                        key={val} 
                        variant="outline" 
                        className="h-14 rounded-2xl font-black text-lg border-2"
                        onClick={() => {
                          const current = parseFloat(cashReceived.replace(',', '.')) || 0;
                          setCashReceived((current + val).toFixed(2).replace('.', ','));
                        }}
                       >
                         +{val}
                       </Button>
                     ))}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-6">
                  <div className="bg-muted/20 p-8 rounded-[2rem] border-2 border-dashed flex flex-col gap-6">
                    <div className="flex justify-between items-center opacity-60">
                       <span className="text-[10px] font-black uppercase tracking-widest">Total da Conta</span>
                       <span className="text-xl font-black">{fmt(grandTotal)}</span>
                    </div>
                    <div className={cn(
                      "p-8 rounded-[1.5rem] flex flex-col items-center justify-center text-center transition-all animate-in zoom-in-95",
                      needsChange ? "bg-emerald-500/10 border-2 border-emerald-500/30" : "bg-destructive/10 border-2 border-destructive/30"
                    )}>
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">
                        {needsChange ? 'Troco para o Cliente' : 'Faltam'}
                      </p>
                      <p className={cn("text-5xl font-black tracking-tighter", needsChange ? "text-emerald-600" : "text-destructive")}>
                        {needsChange ? fmt(cashChange) : fmt(grandTotal - cashReceivedNum)}
                      </p>
                    </div>
                  </div>

                  <Button 
                    className="w-full h-20 rounded-3xl bg-amber-500 hover:bg-amber-600 text-white shadow-xl shadow-amber-500/20 uppercase font-black text-sm tracking-widest gap-4" 
                    onClick={() => finalizePayment('cash')} 
                    disabled={isProcessing || !needsChange}
                  >
                    {isProcessing ? <Loader2 className="animate-spin" /> : <><CheckCircle2 className="h-6 w-6" /> Finalizar Venda</>}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {modalStep === 'receipt' && receiptData && (
            <div className="animate-in zoom-in-95 duration-500">
              <DialogHeader className="p-10 pb-4 flex flex-col items-center text-center gap-6">
                <div className="h-24 w-24 rounded-[2.5rem] bg-emerald-500 flex items-center justify-center text-white shadow-xl shadow-emerald-500/20 animate-bounce">
                  <CheckCircle2 className="h-12 w-12" />
                </div>
                <div>
                  <DialogTitle className="text-3xl font-black uppercase tracking-tighter font-headline">Venda Concluída!</DialogTitle>
                  <DialogDescription className="text-xs font-bold uppercase tracking-widest text-muted-foreground mt-2">Mesa #{receiptData.order.tableNumber} foi liberada com sucesso</DialogDescription>
                </div>
              </DialogHeader>
              <div className="px-10 pb-12 flex flex-col lg:flex-row gap-10 pt-6">
                <div className="flex-1 space-y-6">
                   <Card className="rounded-[2rem] border-none bg-muted/20 p-8 space-y-4">
                      <div className="flex justify-between items-center text-sm font-black uppercase tracking-widest">
                         <span className="opacity-60">Forma de Pagamento</span>
                         <Badge className="bg-primary text-primary-foreground">{receiptData.method.toUpperCase()}</Badge>
                      </div>
                      <div className="h-px bg-border border-dashed border" />
                      <div className="flex justify-between items-center">
                         <span className="text-xs font-bold uppercase opacity-60">Consumo Itens</span>
                         <span className="text-base font-black">{fmt(receiptData.totalItems)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                         <span className="text-xs font-bold uppercase opacity-60">Gorjeta (Atendente)</span>
                         <span className="text-base font-black text-emerald-500">{fmt(receiptData.serviceCharge)}</span>
                      </div>
                      <div className="pt-4 flex justify-between items-center text-3xl font-black">
                         <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Total Pago</span>
                         <span className="text-primary tracking-tighter">{fmt(receiptData.order.total)}</span>
                      </div>
                   </Card>
                   
                   <div className="grid grid-cols-1 gap-3">
                      <Button className="w-full h-16 rounded-[2rem] font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20" onClick={closeModal}>
                        Voltar ao Painel Principal
                      </Button>
                   </div>
                </div>

                <div className="lg:w-80">
                  <div id="receipt-print" className="receipt-thermal-wrapper">
                    <div className="thermal-content">
                      <div className="thermal-header">
                        {company?.settings?.logo && (
                           <img src={company.settings.logo} style={{ width: '25mm', height: 'auto', marginBottom: '2mm', marginLeft: 'auto', marginRight: 'auto' }} alt="Logo" />
                        )}
                        <p className="thermal-co-name">{company?.name?.toUpperCase() || 'MESA DIRETA'}</p>
                        {company?.settings?.address?.street && (
                           <p className="thermal-date" style={{ fontSize: '8px', opacity: 0.8 }}>
                              {company.settings.address.street}, {company.settings.address.number} - {company.settings.address.neighborhood}
                              <br />{company.settings.address.city} - CEP: {company.settings.address.zip}
                           </p>
                        )}
                        <div style={{ fontSize: '8px', marginTop: '1mm', opacity: 0.8 }}>
                          {company?.settings?.contact?.whatsapp && <span>WHATSAPP: {company.settings.contact.whatsapp}<br/></span>}
                          {company?.settings?.social?.instagram && <span>INSTAGRAM: {company.settings.social.instagram}</span>}
                        </div>
                        <p className="thermal-sub">COMPROVANTE DE PAGAMENTO</p>
                        <p className="thermal-date">{formatDateTime(receiptData.paidAt)}</p>
                      </div>

                      <div className="thermal-divider-dots"></div>

                      <div className="thermal-details">
                        <div className="thermal-row-flex"><span>MESA:</span> <strong>#{receiptData.order.tableNumber}</strong></div>
                        <div className="thermal-row-flex"><span>CLIENTE:</span> <strong>{receiptData.order.clientName?.toUpperCase() || 'CONSUMIDOR'}</strong></div>
                        <div className="thermal-row-flex"><span>ATENDENTE:</span> <strong>{receiptData.order.waiterName?.toUpperCase() || '-'}</strong></div>
                        <div className="thermal-row-flex"><span>METODO:</span> <strong>{receiptData.method.toUpperCase()}</strong></div>
                      </div>

                      <div className="thermal-divider-dots"></div>

                      <div className="thermal-items">
                        <div className="thermal-row-flex thermal-item-head"><span>ITEM</span><span>TOTAL</span></div>
                        {receiptData.order.items.map(item => (
                          <div key={item.id} className="thermal-item-line">
                            <div className="thermal-item-name">{item.quantity}x {item.productName.toUpperCase()}</div>
                            <div className="thermal-item-price">{fmt(item.price * item.quantity)}</div>
                          </div>
                        ))}
                      </div>

                      <div className="thermal-divider-heavy"></div>

                      <div className="thermal-summary">
                        <div className="thermal-row-flex"><span>SUBTOTAL:</span> <span>{fmt(receiptData.totalItems)}</span></div>
                        <div className="thermal-row-flex"><span>GORJETA:</span> <span>{fmt(receiptData.serviceCharge)}</span></div>
                        <div className="thermal-row-flex thermal-total-line">
                          <span>TOTAL PAGO:</span> 
                          <span>{fmt(receiptData.order.total)}</span>
                        </div>
                      </div>

                      {receiptData.method === 'cash' && (
                        <div className="thermal-cash-details">
                          <div className="thermal-row-flex"><span>RECEBIDO:</span> <span>{fmt(receiptData.cashReceived || 0)}</span></div>
                          <div className="thermal-row-flex"><span>TROCO:</span> <span>{fmt(receiptData.cashChange || 0)}</span></div>
                        </div>
                      )}

                      <div className="thermal-footer">
                        <p>OBRIGADO PELA PREFERENCIA!</p>
                        <p className="thermal-brand">MESA DIRETA SMART SYSTEMS</p>
                      </div>
                    </div>
                  </div>
                  <Button variant="outline" className="w-full h-14 rounded-2xl gap-3 font-black uppercase text-[10px] tracking-widest border-2 mt-4 transition-all hover:bg-muted active:scale-95" onClick={() => window.print()}>
                    <Printer className="h-5 w-5" /> Imprimir Recibo
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div id="daily-sales-report" className="daily-report-thermal-container">
        <div className="thermal-report-wrapper">
          <div className="thermal-header">
            <p className="thermal-co-name">{company?.name?.toUpperCase() || 'MESA DIRETA'}</p>
            <p className="thermal-sub">RELATORIO DIARIO DE VENDAS</p>
            <p className="thermal-date">DATA: {new Date().toLocaleDateString('pt-BR')}</p>
          </div>

          <div className="thermal-divider-heavy"></div>

          <div className="thermal-summary-boxes">
            <div className="thermal-row-flex thermal-total-line">
              <span>FATURAMENTO TOTAL:</span>
              <span>{fmt(totalHoje)}</span>
            </div>
            <div className="thermal-method-summary" style={{ marginTop: '4mm' }}>
              <p style={{ fontSize: '9px', fontWeight: 900, marginBottom: '2mm', textAlign: 'center' }}>DISTRIBUICAO POR METODO</p>
              {Object.entries(summaryByMethod).map(([method, total]) => (
                <div key={method} className="thermal-row-flex">
                  <span className="capitalize">{method.toUpperCase()}:</span>
                  <span>{fmt(total)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="thermal-divider-dots"></div>

          <div className="thermal-orders-table">
            <div className="thermal-row-flex thermal-table-head">
              <span>MESA</span>
              <span>HORA</span>
              <span>VALOR</span>
            </div>
            {closedOrders.map(o => (
              <div key={o.id} className="thermal-row-flex thermal-table-row">
                <span>#{o.tableNumber}</span>
                <span>{o.closedAt ? formatTime(o.closedAt) : '--'}</span>
                <span>{fmt(o.total)}</span>
              </div>
            ))}
          </div>

          <div className="thermal-footer">
            <div className="thermal-divider-heavy"></div>
            <p style={{ marginTop: '8mm' }}>FECHAMENTO GERADO EM {new Date().toLocaleString('pt-BR')}</p>
            <div className="thermal-sig-line"></div>
            <p>ASSINATURA RESPONSAVEL</p>
            <p className="thermal-brand">MESA DIRETA v2.5</p>
          </div>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          @page {
            margin: 0;
            size: 80mm auto;
          }
          body {
            background-color: white !important;
            margin: 0 !important;
            padding: 0 !important;
            color: black !important;
          }
          body * { 
            visibility: hidden !important; 
          }
          #receipt-print, #receipt-print *, 
          #daily-sales-report, #daily-sales-report * { 
            visibility: visible !important; 
            display: block !important;
          }
          
          #receipt-print, #daily-sales-report { 
            position: absolute !important; 
            top: 0 !important; 
            left: 0 !important; 
            width: 72mm !important; 
            margin: 0 !important; 
            padding: 4mm !important; 
            background: white !important; 
            color: black !important; 
            font-family: 'Courier New', Courier, monospace !important;
            box-shadow: none !important;
          }

          .thermal-header { text-align: center; margin-bottom: 4mm; }
          .thermal-co-name { font-size: 18px; font-weight: 900; line-height: 1.2; }
          .thermal-sub { font-size: 10px; font-weight: 900; margin: 1mm 0; border: 0.2mm solid black; display: inline-block; padding: 0.5mm 2mm; }
          .thermal-date { font-size: 9px; opacity: 0.8; margin-top: 1mm; }
          
          .thermal-divider-dots { border-top: 0.5mm dotted black; margin: 3mm 0; width: 100%; }
          .thermal-divider-heavy { border-top: 1.2mm solid black; margin: 3mm 0; width: 100%; }

          .thermal-row-flex { display: flex; justify-content: space-between; width: 100%; font-size: 11px; font-weight: 900; margin: 1.5mm 0; }
          .thermal-total-line { font-size: 15px; border: 0.8mm solid black; padding: 2.5mm; margin-top: 2mm; }
          
          .thermal-items { margin: 2mm 0; }
          .thermal-item-line { display: flex; flex-direction: column; margin-bottom: 2mm; }
          .thermal-item-name { font-size: 11px; font-weight: 900; }
          .thermal-item-price { font-size: 11px; text-align: right; margin-top: 0.5mm; }
          
          .thermal-footer { text-align: center; font-size: 9px; font-weight: 900; margin-top: 6mm; }
          .thermal-brand { margin-top: 2mm; font-size: 8px; opacity: 0.5; }
          
          .thermal-sig-line { border-top: 0.4mm solid black; width: 55mm; margin: 12mm auto 2mm auto; }
          .thermal-table-head { border-bottom: 0.4mm solid black; padding-bottom: 1mm; margin-bottom: 1mm; }
          .thermal-table-row { border-bottom: 0.1mm solid #ccc; }
        }
      `}</style>
    </div>
  );
}
