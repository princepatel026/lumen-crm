import { Mail, Phone, StickyNote, Video, type LucideIcon } from 'lucide-react';
import type { ActivityType } from '../types';

const ICONS: Record<ActivityType, LucideIcon> = {
  call: Phone,
  email: Mail,
  meeting: Video,
  note: StickyNote,
};

export function ActivityTypeIcon({ type, size = 16 }: { type: ActivityType; size?: number }) {
  const Icon = ICONS[type] ?? StickyNote;
  return <Icon size={size} />;
}
