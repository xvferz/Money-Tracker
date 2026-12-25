import type { CategoryType } from '@/core/models';

export const DEFAULT_WALLET_ID = '00000000-0000-4000-8000-000000000001';

export interface SeedCategory {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  parent_id: string | null;
}

export const DEFAULT_CATEGORIES: SeedCategory[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Makan',
    type: 'expense',
    icon: 'restaurant-outline',
    color: '#C25934',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'Transportasi',
    type: 'expense',
    icon: 'car-outline',
    color: '#2B6C9E',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Tagihan',
    type: 'expense',
    icon: 'receipt-outline',
    color: '#7A5499',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    name: 'Biaya Admin',
    type: 'expense',
    icon: 'swap-horizontal-outline',
    color: '#6B7280',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000005',
    name: 'Belanja',
    type: 'expense',
    icon: 'bag-handle-outline',
    color: '#B84A62',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000006',
    name: 'Hiburan',
    type: 'expense',
    icon: 'film-outline',
    color: '#B07B18',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000007',
    name: 'Gaji',
    type: 'income',
    icon: 'briefcase-outline',
    color: '#0F5C4D',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000008',
    name: 'Bonus',
    type: 'income',
    icon: 'gift-outline',
    color: '#2A7F62',
    parent_id: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000009',
    name: 'Lainnya',
    type: 'expense',
    icon: 'ellipsis-horizontal-circle-outline',
    color: '#5C6B73',
    parent_id: null,
  },
];
