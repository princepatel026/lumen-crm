export type Role = 'owner' | 'admin' | 'member';
export type ContactStatus = 'lead' | 'qualified' | 'customer' | 'churned';
export type DealStage = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'open' | 'done';
export type ActivityType = 'call' | 'email' | 'meeting' | 'note';

export interface User {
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

export interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  company_id: string | null;
  owner_id: string | null;
  status: ContactStatus;
  source: string;
  notes: string;
  created_at: string;
  updated_at: string;
  company_name: string;
  owner_name: string;
  owner_color: string;
  open_deals: number;
  open_value: number;
  won_value: number;
  last_activity_at: string | null;
  open_tasks: number;
}

export interface Company {
  id: string;
  name: string;
  domain: string;
  industry: string;
  size: string;
  location: string;
  phone: string;
  notes: string;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
  owner_name: string;
  owner_color: string;
  contact_count: number;
  deal_count: number;
  open_value: number;
  won_value: number;
}

export interface Deal {
  id: string;
  title: string;
  value: number;
  stage: DealStage;
  probability: number;
  expected_close_date: string | null;
  closed_at: string | null;
  lost_reason: string;
  source: string;
  notes: string;
  company_id: string | null;
  contact_id: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
  company_name: string;
  contact_name: string;
  owner_name: string;
  owner_color: string;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  due_date: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  contact_id: string | null;
  deal_id: string | null;
  assignee_id: string | null;
  created_at: string;
  completed_at: string | null;
  contact_name: string;
  company_name: string;
  deal_name: string;
  assignee_name: string;
  assignee_color: string;
}

export interface Activity {
  id: string;
  type: ActivityType;
  subject: string;
  notes: string;
  contact_id: string | null;
  company_id: string | null;
  deal_id: string | null;
  user_id: string | null;
  occurred_at: string;
  created_at: string;
  contact_name: string;
  company_name: string;
  deal_name: string;
  user_name: string;
  user_color: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  avatar_color: string;
  created_at: string;
  open_deals: number;
  won_value: number;
}

export interface PipelineStageSummary {
  stage: DealStage;
  count: number;
  value: number;
  weighted: number;
}

export interface RevenuePoint {
  key: string;
  label: string;
  revenue: number;
  target: number;
}

export interface DashboardData {
  workspace: { name: string; currency: string; monthly_target: number };
  metrics: {
    pipelineValue: number;
    weightedPipeline: number;
    openDeals: number;
    wonThisMonth: number;
    wonLastMonth: number;
    revenueTrendPct: number | null;
    targetAttainment: number | null;
    winRate: number;
    wonCount: number;
    lostCount: number;
    newContactsThisMonth: number;
    newContactsLastMonth: number;
    newContactsTrendPct: number | null;
    totalWon: number;
    avgDealSize: number;
  };
  revenueSeries: RevenuePoint[];
  pipelineByStage: PipelineStageSummary[];
  tasksDue: Task[];
  recentActivities: Activity[];
  topDeals: Deal[];
}

export interface ReportData {
  range: { months: number; from: string; to: string };
  currency: string;
  monthlyTarget: number;
  summary: {
    wonValue: number;
    lostValue: number;
    wonCount: number;
    lostCount: number;
    closedCount: number;
    winRate: number;
    avgDealSize: number;
    avgCycleDays: number;
    pipelineValue: number;
    weightedPipeline: number;
    openDeals: number;
    newContacts: number;
  };
  revenueSeries: RevenuePoint[];
  pipelineByStage: PipelineStageSummary[];
  leadSources: { source: string; count: number; share: number }[];
  ownerPerformance: {
    id: string;
    name: string;
    title: string;
    role: Role;
    avatar_color: string;
    wonValue: number;
    wonCount: number;
    lostCount: number;
    openValue: number;
    openCount: number;
    winRate: number;
  }[];
  industryBreakdown: { industry: string; value: number; deals: number; share: number }[];
  lossReasons: { reason: string; count: number; value: number }[];
  topOpenDeals: Deal[];
  generatedAt: string;
}

export interface SearchResults {
  contacts: Contact[];
  companies: Pick<Company, 'id' | 'name' | 'industry' | 'location' | 'domain' | 'contact_count'>[];
  deals: Deal[];
  tasks: Task[];
}
