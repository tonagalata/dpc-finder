import type { NavItem } from '@/components/SideNav';

export const clinicNav = (newLeads = 0): NavItem[] => [
  { href: '/clinic', label: 'Report', icon: 'home' },
  { href: '/clinic/requests', label: 'Requests', icon: 'inbox', badge: newLeads },
  { href: '/clinic/listing', label: 'Your listing', icon: 'pin' },
  { href: '/clinic/billing', label: 'Billing', icon: 'receipt' }
];
