
export type Role = 'admin' | 'waiter' | 'kitchen' | 'cashier' | 'master';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string | null;
  avatar?: string;
  accessCode?: string;
  active: boolean;
  createdAt: number;
}

export interface PlanPricing {
  monthly: number;
  daily: number;
}

export interface Company {
  id: string;
  name: string;
  email?: string;
  slug: string;
  ownerId: string;
  accessCode?: string;
  plan: 'basic';
  billingCycle: 'daily' | 'monthly';
  active: boolean;
  createdAt: number;
  expiresAt?: number;
  settings: {
    logo?: string;
    themeColor?: string;
    currency: string;
    maxTables: number;
    serviceCharge: number;
    pixKey?: string;
    pixQrCode?: string;
    address?: {
      street?: string;
      number?: string;
      neighborhood?: string;
      city?: string;
      state?: string;
      zip?: string;
    };
    contact?: {
      phone?: string;
      whatsapp?: string;
    };
    social?: {
      instagram?: string;
      facebook?: string;
    };
    paymentMethods?: {
      pix: boolean;
      card: boolean;
      cash: boolean;
    };
    cardMachine?: {
      provider: string;
      terminalId: string;
      apiKey: string;
    };
  };
}

export interface SystemConfig {
  id: string;
  maintenanceMode: boolean;
  announcement?: string;
  supportEmail: string;
  backupEnabled: boolean;
  backupEmail: string;
  termsOfUse: string;
  pixKey?: string;
  pixQrCode?: string;
  plans: {
    basic: PlanPricing;
  };
}

export interface Category {
  id: string;
  name: string;
  companyId: string;
  icon?: string;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  categoryId: string;
  companyId: string;
  imageUrl?: string;
  available: boolean;
}

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'delivered' | 'cancelled';

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  observation?: string;
  status: OrderStatus;
  createdAt: number;
}

export interface Table {
  id: string;
  number: number;
  capacity: number;
  guestsCount: number;
  clientName?: string;
  status: 'available' | 'occupied' | 'billing' | 'cleaning';
  currentOrderId?: string | null;
  waiterId?: string | null;
  waiterName?: string | null;
  companyId: string;
  lastUpdated: number;
}

export interface Order {
  id: string;
  tableId: string;
  tableNumber: number;
  clientName?: string;
  waiterId: string;
  waiterName: string;
  companyId: string;
  items: OrderItem[];
  status: 'open' | 'billing' | 'closed' | 'cancelled';
  paymentMethod?: 'pix' | 'card' | 'cash';
  paymentStatus?: 'pending' | 'paid';
  cashReceived?: number;
  cashChange?: number;
  serviceChargePaid?: number;
  totalItems?: number;
  total: number;
  createdAt: number;
  updatedAt: number;
  closedAt?: number;
  sentToKitchenAt?: number;
}

export interface Notification {
  id: string;
  companyId: string;
  type: 'table_activated' | 'order_ready' | 'payment_requested' | 'tip_received' | 'new_order';
  targetRole: 'cashier' | 'waiter' | 'kitchen' | 'admin';
  targetUserId?: string;
  tableNumber: number;
  tableId: string;
  orderId: string;
  message: string;
  read: boolean;
  createdAt: number;
}
