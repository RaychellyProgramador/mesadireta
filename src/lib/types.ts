
export type Role = 'admin' | 'waiter' | 'kitchen' | 'cashier' | 'master';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string | null; // Nulo apenas para o Master Admin Global
  avatar?: string;
  active: boolean;
}

export interface Company {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  plan: 'basic' | 'premium' | 'master';
  active: boolean;
  createdAt: number;
  settings?: {
    logo?: string;
    themeColor?: string;
    currency?: string;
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
  description: string;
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
  status: 'available' | 'occupied' | 'billing' | 'cleaning';
  currentOrderId?: string;
  waiterId?: string;
  companyId: string;
  lastUpdated: number;
}

export interface Order {
  id: string;
  tableId: string;
  tableNumber: number;
  waiterId: string;
  waiterName: string;
  companyId: string;
  items: OrderItem[];
  status: 'open' | 'billing' | 'closed';
  total: number;
  createdAt: number;
  updatedAt: number;
}

export interface SystemConfig {
  maintenanceMode: boolean;
  allowedPlans: string[];
  supportEmail: string;
}
