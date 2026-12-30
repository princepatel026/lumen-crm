import { useEffect, useState, type FormEvent } from 'react';
import { Clock, Mail, Phone, StickyNote, Video, type LucideIcon } from 'lucide-react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { ACTIVITY_META } from '../../lib/constants';
import { toLocalInput } from '../../lib/format';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/States';
import { Field, FormError } from '../forms/Field';
import type { Activity, ActivityType, Company, Contact, Deal } from '../../types';

interface ActivityModalProps {
  open: boolean;
  onClose: () => void;
  activity?: Activity | null;
  contacts: Contact[];
  companies: Company[];
  deals: Deal[];
  defaultContactId?: string;
  defaultDealId?: string;
  defaultCompanyId?: string;
  onSaved: (activity: Activity) => void | Promise<void>;
}

interface FormState {
  type: ActivityType;
  subject: string;
  notes: string;
  occurred_at: string;
  contact_id: string;
  company_id: string;
  deal_id: string;
}

const TYPES: { value: ActivityType; icon: LucideIcon }[] = [
  { value: 'call', icon: Phone },
  { value: 'email', icon: Mail },
  { value: 'meeting', icon: Video },
  { value: 'note', icon: StickyNote },
];

const PLACEHOLDERS: Record<ActivityType, string> = {
  call: 'Discovery call with…',
  email: 'Sent proposal to…',
  meeting: 'Product demo with…',
  note: 'Key takeaway from…',
};

export function ActivityModal({
  open,
  onClose,
  activity,
  contacts,
  companies,
  deals,
  defaultContactId = '',
  defaultDealId = '',
  defaultCompanyId = '',
  onSaved,
}: ActivityModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>({
    type: 'call',
    subject: '',
    notes: '',
    occurred_at: '',
    contact_id: '',
    company_id: '',
    deal_id: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(activity);
  const defaultDeal = deals.find((deal) => deal.id === defaultDealId);
  const defaultContact = contacts.find((contact) => contact.id === (defaultContactId || defaultDeal?.contact_id || ''));
  const resolvedDefaultContact = defaultContactId || defaultDeal?.contact_id || '';
  const resolvedDefaultCompany = defaultCompanyId || defaultContact?.company_id || defaultDeal?.company_id || '';

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    setBusy(false);
    if (activity) {
      setForm({
        type: activity.type,
        subject: activity.subject,
        notes: activity.notes,
        occurred_at: toLocalInput(activity.occurred_at),
        contact_id: activity.contact_id ?? '',
        company_id: activity.company_id ?? '',
        deal_id: activity.deal_id ?? '',
      });
    } else {
      setForm({
        type: 'call',
        subject: '',
        notes: '',
        occurred_at: toLocalInput(new Date().toISOString()),
        contact_id: resolvedDefaultContact,
        company_id: resolvedDefaultCompany,
        deal_id: defaultDealId,
      });
    }
  }, [open, activity, resolvedDefaultContact, resolvedDefaultCompany, defaultDealId]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleContactChange(contactId: string) {
    const selected = contacts.find((contact) => contact.id === contactId);
    setForm((current) => ({
      ...current,
      contact_id: contactId,
      company_id: selected?.company_id ?? current.company_id,
    }));
  }

  function handleDealChange(dealId: string) {
    const selected = deals.find((deal) => deal.id === dealId);
    setForm((current) => {
      const contactId = current.contact_id || selected?.contact_id || '';
      const contact = contacts.find((item) => item.id === contactId);
      return {
        ...current,
        deal_id: dealId,
        contact_id: contactId,
        company_id: selected?.company_id || contact?.company_id || current.company_id,
      };
    });
  }

  function handleCompanyChange(companyId: string) {
    setForm((current) => {
      const selectedContact = contacts.find((item) => item.id === current.contact_id);
      const keepContact = selectedContact && (!companyId || selectedContact.company_id === companyId);
      return { ...current, company_id: companyId, contact_id: keepContact ? current.contact_id : '' };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!form.subject.trim()) {
      setErrors({ subject: 'Subject is required.' });
      setFormError('Give this activity a short, clear subject.');
      return;
    }
    if (!form.occurred_at) {
      setErrors({ occurred_at: 'Date and time is required.' });
      setFormError('Choose when this happened.');
      return;
    }
    setBusy(true);
    setFormError('');
    setErrors({});
    const payload = {
      type: form.type,
      subject: form.subject,
      notes: form.notes,
      occurred_at: new Date(form.occurred_at).toISOString(),
      contact_id: form.contact_id || null,
      company_id: form.company_id || null,
      deal_id: form.deal_id || null,
    };
    try {
      const result = activity
        ? await api.patch<{ activity: Activity }>(`/activities/${activity.id}`, payload)
        : await api.post<{ activity: Activity }>('/activities', payload);
      toast.success(activity ? 'Activity updated.' : 'Activity logged to the timeline.');
      await onSaved(result.activity);
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={isEdit ? 'Edit activity' : 'Log activity'}
      description={isEdit ? 'Fix a detail or add more context to this touchpoint.' : 'Keep a shared history of every customer conversation.'}
      eyebrow={isEdit ? 'Activity' : 'New activity'}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="activity-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner size={16} />}
            {isEdit ? 'Save changes' : 'Log activity'}
          </button>
        </>
      }
    >
      <form id="activity-form" className="form" onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />

        <Field label="Activity type" error={errors.type}>
          <div className="activity-type-grid" role="group" aria-label="Activity type">
            {TYPES.map(({ value, icon: Icon }) => {
              const meta = ACTIVITY_META[value];
              const active = form.type === value;
              return (
                <button
                  key={value}
                  type="button"
                  className={`activity-type ${active ? 'is-active' : ''}`}
                  style={active ? { color: meta.color, backgroundColor: meta.soft, borderColor: meta.color } : undefined}
                  onClick={() => update('type', value)}
                  aria-pressed={active}
                >
                  <Icon size={17} />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Subject" htmlFor="activity-subject" required error={errors.subject}>
          <input
            id="activity-subject"
            className={`input ${errors.subject ? 'has-error' : ''}`}
            value={form.subject}
            onChange={(event) => update('subject', event.target.value)}
            placeholder={PLACEHOLDERS[form.type]}
            autoComplete="off"
          />
        </Field>

        <Field label="When" htmlFor="activity-when" error={errors.occurred_at}>
          <div className="due-editor">
            <div className="input-with-icon">
              <Clock size={16} />
              <input
                id="activity-when"
                type="datetime-local"
                className={`input ${errors.occurred_at ? 'has-error' : ''}`}
                value={form.occurred_at}
                max={toLocalInput(new Date().toISOString())}
                onChange={(event) => update('occurred_at', event.target.value)}
              />
            </div>
            <div className="quick-dates">
              <button type="button" className="chip-btn" onClick={() => update('occurred_at', toLocalInput(new Date().toISOString()))}>
                Now
              </button>
            </div>
          </div>
        </Field>

        <div className="form-grid form-grid--3">
          <Field label="Contact" htmlFor="activity-contact" error={errors.contact_id}>
            <select
              id="activity-contact"
              className="select"
              value={form.contact_id}
              onChange={(event) => handleContactChange(event.target.value)}
            >
              <option value="">No contact</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                  {contact.company_name ? ` — ${contact.company_name}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Company" htmlFor="activity-company" error={errors.company_id}>
            <select
              id="activity-company"
              className="select"
              value={form.company_id}
              onChange={(event) => handleCompanyChange(event.target.value)}
            >
              <option value="">No company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Deal" htmlFor="activity-deal" error={errors.deal_id}>
            <select
              id="activity-deal"
              className="select"
              value={form.deal_id}
              onChange={(event) => handleDealChange(event.target.value)}
            >
              <option value="">No deal</option>
              {deals.map((deal) => (
                <option key={deal.id} value={deal.id}>
                  {deal.title}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Notes" htmlFor="activity-notes" error={errors.notes} hint="What happened, what was agreed, and what comes next?">
          <textarea
            id="activity-notes"
            className="textarea"
            rows={4}
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            placeholder="Add the details your team will need later…"
          />
        </Field>
      </form>
    </Modal>
  );
}
