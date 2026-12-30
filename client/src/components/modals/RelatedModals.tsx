import { DealModal } from './DealModal';
import { TaskModal } from './TaskModal';
import { ActivityModal } from './ActivityModal';
import type { Company, Contact, Deal, TeamMember } from '../../types';

export interface RelatedModalsState {
  deal: { contactId?: string; companyId?: string } | null;
  task: { contactId?: string; dealId?: string } | null;
  activity: { contactId?: string; companyId?: string; dealId?: string } | null;
}

export const EMPTY_RELATED: RelatedModalsState = { deal: null, task: null, activity: null };

interface RelatedModalsProps {
  state: RelatedModalsState;
  companies: Company[];
  contacts: Contact[];
  deals: Deal[];
  owners: TeamMember[];
  onClose: (kind: keyof RelatedModalsState) => void;
  onSaved: () => void | Promise<void>;
}

/** Modals for creating a deal, task, or activity pre-linked to a contact, company, or deal. */
export function RelatedModals({ state, companies, contacts, deals, owners, onClose, onSaved }: RelatedModalsProps) {
  return (
    <>
      <DealModal
        open={Boolean(state.deal)}
        deal={null}
        companies={companies}
        contacts={contacts}
        owners={owners}
        defaultContactId={state.deal?.contactId ?? ''}
        defaultCompanyId={state.deal?.companyId ?? ''}
        onClose={() => onClose('deal')}
        onSaved={onSaved}
      />
      <TaskModal
        open={Boolean(state.task)}
        task={null}
        contacts={contacts}
        deals={deals}
        owners={owners}
        defaultContactId={state.task?.contactId ?? ''}
        defaultDealId={state.task?.dealId ?? ''}
        onClose={() => onClose('task')}
        onSaved={onSaved}
      />
      <ActivityModal
        open={Boolean(state.activity)}
        activity={null}
        contacts={contacts}
        companies={companies}
        deals={deals}
        defaultContactId={state.activity?.contactId ?? ''}
        defaultCompanyId={state.activity?.companyId ?? ''}
        defaultDealId={state.activity?.dealId ?? ''}
        onClose={() => onClose('activity')}
        onSaved={onSaved}
      />
    </>
  );
}
