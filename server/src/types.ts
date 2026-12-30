export type Role = 'owner' | 'admin' | 'member';
export type ContactStatus = 'lead' | 'qualified' | 'customer' | 'churned';
export type DealStage = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';
export type DealOpenStage = Exclude<DealStage, 'won' | 'lost'>;
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'open' | 'done';
export type ActivityType = 'call' | 'email' | 'meeting' | 'note';

export const OPEN_STAGES: DealOpenStage[] = ['new', 'qualified', 'proposal', 'negotiation'];
export const ALL_STAGES: DealStage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
export const STAGE_PROBABILITY: Record<DealStage, number> = {
  new: 10,
  qualified: 35,
  proposal: 60,
  negotiation: 80,
  won: 100,
  lost: 0,
};
export const STAGE_LABELS: Record<DealStage, string> = {
  new: 'New',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Closed Won',
  lost: 'Closed Lost',
};

export const CONTACT_STATUSES: ContactStatus[] = ['lead', 'qualified', 'customer', 'churned'];
export const TASK_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];
export const TASK_STATUSES: TaskStatus[] = ['open', 'done'];
export const ACTIVITY_TYPES: ActivityType[] = ['call', 'email', 'meeting', 'note'];

export const AVATAR_COLORS = ['emerald', 'amber', 'violet', 'coral', 'sky', 'rose', 'teal', 'indigo'] as const;
export type AvatarColor = (typeof AVATAR_COLORS)[number];

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  avatar_color: string;
  created_at: string;
}

export interface Workspace {
  id: number;
  name: string;
  currency: string;
  monthly_target: number;
  created_at: string;
  updated_at: string;
}
