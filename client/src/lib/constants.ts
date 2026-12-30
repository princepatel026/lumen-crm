import type { ActivityType, ContactStatus, DealStage, TaskPriority } from '../types';

export const STAGE_META: Record<
  DealStage,
  { label: string; columnLabel: string; color: string; soft: string; probability: number }
> = {
  new: { label: 'New', columnLabel: 'New', color: '#4f73e8', soft: '#edf1fe', probability: 10 },
  qualified: { label: 'Qualified', columnLabel: 'Qualified', color: '#23897d', soft: '#e6f4f1', probability: 35 },
  proposal: { label: 'Proposal', columnLabel: 'Proposal', color: '#cf8226', soft: '#fbf1e2', probability: 60 },
  negotiation: { label: 'Negotiation', columnLabel: 'Negotiation', color: '#7c5ce0', soft: '#f0ecfd', probability: 80 },
  won: { label: 'Closed won', columnLabel: 'Won', color: '#2c8a58', soft: '#e5f3eb', probability: 100 },
  lost: { label: 'Closed lost', columnLabel: 'Lost', color: '#d05a49', soft: '#fbeae7', probability: 0 },
};

export const STAGES: DealStage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
export const OPEN_STAGES: DealStage[] = ['new', 'qualified', 'proposal', 'negotiation'];

export const CONTACT_STATUS_META: Record<ContactStatus, { label: string; color: string; soft: string }> = {
  lead: { label: 'Lead', color: '#3b74c4', soft: '#eaf2fc' },
  qualified: { label: 'Qualified', color: '#b87316', soft: '#fbf2e1' },
  customer: { label: 'Customer', color: '#2c8a58', soft: '#e5f3eb' },
  churned: { label: 'Churned', color: '#8a8f8b', soft: '#eff0ee' },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; color: string; soft: string }> = {
  low: { label: 'Low', color: '#6e7b74', soft: '#f0f2ef' },
  medium: { label: 'Medium', color: '#b87316', soft: '#fbf2e1' },
  high: { label: 'High', color: '#c54c3c', soft: '#fbeae7' },
};

export const ACTIVITY_META: Record<ActivityType, { label: string; plural: string; color: string; soft: string }> = {
  call: { label: 'Call', plural: 'Calls', color: '#23897d', soft: '#e6f4f1' },
  email: { label: 'Email', plural: 'Emails', color: '#4f73e8', soft: '#edf1fe' },
  meeting: { label: 'Meeting', plural: 'Meetings', color: '#7c5ce0', soft: '#f0ecfd' },
  note: { label: 'Note', plural: 'Notes', color: '#cf8226', soft: '#fbf1e2' },
};

export const SOURCE_OPTIONS = ['Referral', 'Inbound', 'Outbound', 'Website', 'Event', 'Social', 'Partner', 'Other'];
export const INDUSTRY_OPTIONS = [
  'Technology',
  'Financial Services',
  'Healthcare',
  'Retail',
  'Logistics',
  'Manufacturing',
  'Hospitality',
  'Wellness',
  'Energy',
  'Media',
  'Legal',
  'Food & Beverage',
  'Education',
  'Other',
];
export const SIZE_OPTIONS = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];
export const CURRENCY_OPTIONS = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'INR', 'AED', 'JPY'];
export const AVATAR_COLORS = ['emerald', 'amber', 'violet', 'coral', 'sky', 'rose', 'teal', 'indigo'];
export const LEAD_SOURCE_COLORS = ['#2c8a58', '#7c5ce0', '#cf8226', '#4f73e8', '#d05a49', '#23897d', '#b56a9a', '#8a8f8b'];
