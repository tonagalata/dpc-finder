import type { NavItem } from '@/components/SideNav';

export const clinicNav = (newLeads = 0): NavItem[] => [
  { href: '/clinic', label: 'Overview', icon: 'home', badge: newLeads },
  { href: '/clinic/settings', label: 'Sponsorship', icon: 'sliders' },
  { href: '/clinic/billing', label: 'Billing', icon: 'receipt' }
];
