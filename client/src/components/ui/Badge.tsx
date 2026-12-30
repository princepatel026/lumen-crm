import type { ReactNode } from 'react';
import { CONTACT_STATUS_META, PRIORITY_META, STAGE_META } from '../../lib/constants';
import type { ContactStatus, DealStage, TaskPriority } from '../../types';

interface BadgeProps {
  children: ReactNode;
  color?: string;
  soft?: string;
  dot?: boolean;
  className?: string;
}

export function Badge({ children, color, soft, dot = false, className = '' }: BadgeProps) {
  return (
    <span
      className={`badge ${className}`}
      style={color && soft ? { color, backgroundColor: soft } : undefined}
    >
      {dot && <span className="badge__dot" style={{ backgroundColor: color ?? 'currentColor' }} />}
      {children}
    </span>
  );
}

export function StageBadge({ stage }: { stage: DealStage }) {
  const meta = STAGE_META[stage];
  return (
    <Badge color={meta.color} soft={meta.soft} dot>
      {meta.label}
    </Badge>
  );
}

export function ContactStatusBadge({ status }: { status: ContactStatus }) {
  const meta = CONTACT_STATUS_META[status];
  return (
    <Badge color={meta.color} soft={meta.soft} dot>
      {meta.label}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const meta = PRIORITY_META[priority];
  return (
    <Badge color={meta.color} soft={meta.soft} dot>
      {meta.label}
    </Badge>
  );
}
