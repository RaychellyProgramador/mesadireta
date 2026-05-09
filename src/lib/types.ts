export type Role = 'admin' | 'waiter' | 'kitchen' | 'cashier';

export interface User {
  id: string;
  name: string;
  role: Role;
  avatar?: string;
}

export interface Category {
  id: string;
  name: string;
  icon?: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  categoryId: string;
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
  lastUpdated: number;
}

export interface Order {
  id: string;
  tableId: string;
  tableNumber: number;
  waiterId: string;
  waiterName: string;
  items: OrderItem[];
  status: 'open' | 'billing' | 'closed';
  total: number;
  createdAt: number;
  updatedAt: number;
}
