import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { SOURCE_OPTIONS, STAGE_META, STAGES } from '../../lib/constants';
import { formatCurrency } from '../../lib/format';
import { useAuth, useCurrency } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/States';
import { Field, FormError } from '../forms/Field';
import type { Company, Contact, Deal, DealStage, TeamMember } from '../../types';

interface DealModalProps {
  open: boolean;
  onClose: () => void;
  deal?: Deal | null;
  companies: Company[];
  contacts: Contact[];
  owners: TeamMember[];
  defaultCompanyId?: string;
  defaultContactId?: string;
  defaultStage?: DealStage;
  onSaved: (deal: Deal) => void | Promise<void>;
}

interface FormState {
  title: string;
  value: string;
  stage: DealStage;
  probability: string;
  expected_close_date: string;
  lost_reason: string;
  source: string;
  company_id: string;
  contact_id: string;
  owner_id: string;
  notes: string;
}

function defaultCloseDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
}

export function DealModal({
  open,
  onClose,
  deal,
  companies,
  contacts,
  owners,
  defaultCompanyId = '',
  defaultContactId = '',
  defaultStage = 'new',
  onSaved,
}: DealModalProps) {
  const { user } = useAuth();
  const currency = useCurrency();
  const toast = useToast();
  const [form, setForm] = useState<FormState>({
    title: '',
    value: '',
    stage: 'new',
    probability: '10',
    expected_close_date: '',
    lost_reason: '',
    source: 'Inbound',
    company_id: '',
    contact_id: '',
    owner_id: '',
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(deal);
  const fallbackOwner = user?.id && owners.some((owner) => owner.id === user.id) ? user.id : (owners[0]?.id ?? '');
  const defaultContact = contacts.find((contact) => contact.id === defaultContactId);
  const resolvedDefaultCompany = defaultCompanyId || defaultContact?.company_id || '';

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    setBusy(false);
    if (deal) {
      setForm({
        title: deal.title,
        value: String(deal.value),
        stage: deal.stage,
        probability: String(deal.probability),
        expected_close_date: deal.expected_close_date ?? '',
        lost_reason: deal.lost_reason,
        source: deal.source || 'Inbound',
        company_id: deal.company_id ?? '',
        contact_id: deal.contact_id ?? '',
        owner_id: deal.owner_id ?? '',
        notes: deal.notes,
      });
    } else {
      setForm({
        title: '',
        value: '',
        stage: defaultStage,
        probability: String(STAGE_META[defaultStage].probability),
        expected_close_date: defaultCloseDate(),
        lost_reason: '',
        source: 'Inbound',
        company_id: resolvedDefaultCompany,
        contact_id: defaultContactId,
        owner_id: fallbackOwner,
        notes: '',
      });
    }
  }, [open, deal, defaultCompanyId, defaultContactId, defaultStage, resolvedDefaultCompany, fallbackOwner]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleStageChange(stage: DealStage) {
    setForm((current) => ({ ...current, stage, probability: String(STAGE_META[stage].probability) }));
    setErrors((current) => {
      const next = { ...current };
      delete next.stage;
      delete next.probability;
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

  function handleCompanyChange(companyId: string) {
    setForm((current) => {
      const selectedContact = contacts.find((contact) => contact.id === current.contact_id);
      const keepContact = selectedContact && (!companyId || selectedContact.company_id === companyId);
      return { ...current, company_id: companyId, contact_id: keepContact ? current.contact_id : '' };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const nextErrors: Record<string, string> = {};
    if (!form.title.trim()) nextErrors.title = 'Deal name is required.';
    if (form.value.trim() === '' || Number.isNaN(Number(form.value))) nextErrors.value = 'Enter a deal value.';
    else if (Number(form.value) < 0) nextErrors.value = 'Deal value cannot be negative.';
    const probability = Number(form.probability);
    if (form.probability.trim() === '' || Number.isNaN(probability) || probability < 0 || probability > 100) {
      nextErrors.probability = 'Enter a probability between 0 and 100.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError('Please fix the highlighted fields.');
      return;
    }

    setBusy(true);
    setFormError('');
    setErrors({});
    const payload = {
      title: form.title,
      value: Number(form.value),
      stage: form.stage,
      probability,
      expected_close_date: form.expected_close_date || null,
      lost_reason: form.lost_reason,
      source: form.source,
      notes: form.notes,
      company_id: form.company_id || null,
      contact_id: form.contact_id || null,
      owner_id: form.owner_id || null,
    };
    try {
      const result = deal
        ? await api.patch<{ deal: Deal }>(`/deals/${deal.id}`, payload)
        : await api.post<{ deal: Deal }>('/deals', payload);
      toast.success(deal ? 'Deal updated.' : 'Deal added to your pipeline.');
      await onSaved(result.deal);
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

  const contactOptions = contacts.filter(
    (contact) => !form.company_id || contact.company_id === form.company_id || contact.id === form.contact_id,
  );

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={isEdit ? 'Edit deal' : 'Add deal'}
      description={isEdit ? 'Update the opportunity so forecasts stay honest.' : 'Create an opportunity and choose where it sits in your pipeline.'}
      eyebrow={isEdit ? 'Deal' : 'New deal'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="deal-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner size={16} />}
            {isEdit ? 'Save changes' : 'Add deal'}
          </button>
        </>
      }
    >
      <form id="deal-form" className="form" onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />

        <Field label="Deal name" htmlFor="deal-title" required error={errors.title}>
          <input
            id="deal-title"
            className={`input ${errors.title ? 'has-error' : ''}`}
            value={form.title}
            onChange={(event) => update('title', event.target.value)}
            placeholder="Treasury services portal"
            autoComplete="off"
          />
        </Field>

        <div className="form-grid form-grid--3">
          <Field label="Deal value" htmlFor="deal-value" required error={errors.value}>
            <div className={`input-group ${errors.value ? 'has-error' : ''}`}>
              <span className="input-group__prefix">{currency}</span>
              <input
                id="deal-value"
                type="number"
                min="0"
                step="500"
                inputMode="decimal"
                className="input"
                value={form.value}
                onChange={(event) => update('value', event.target.value)}
                placeholder="45000"
              />
            </div>
            {form.value && !Number.isNaN(Number(form.value)) && Number(form.value) > 0 && (
              <span className="field__hint">{formatCurrency(Number(form.value), currency)}</span>
            )}
          </Field>
          <Field label="Stage" htmlFor="deal-stage" error={errors.stage}>
            <select
              id="deal-stage"
              className="select"
              value={form.stage}
              onChange={(event) => handleStageChange(event.target.value as DealStage)}
            >
              {STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {STAGE_META[stage].label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Probability (%)" htmlFor="deal-probability" error={errors.probability}>
            <input
              id="deal-probability"
              type="number"
              min="0"
              max="100"
              step="5"
              className={`input ${errors.probability ? 'has-error' : ''}`}
              value={form.probability}
              onChange={(event) => update('probability', event.target.value)}
            />
          </Field>
        </div>

        <div className="form-grid form-grid--2">
          <Field label="Company" htmlFor="deal-company" error={errors.company_id}>
            <select
              id="deal-company"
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
          <Field label="Primary contact" htmlFor="deal-contact" error={errors.contact_id} hint={form.company_id ? 'Showing contacts at the selected company.' : undefined}>
            <select
              id="deal-contact"
              className="select"
              value={form.contact_id}
              onChange={(event) => handleContactChange(event.target.value)}
            >
              <option value="">No contact</option>
              {contactOptions.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                  {contact.title ? ` — ${contact.title}` : ''}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="form-grid form-grid--3">
          <Field label="Expected close" htmlFor="deal-close" error={errors.expected_close_date}>
            <input
              id="deal-close"
              type="date"
              className={`input ${errors.expected_close_date ? 'has-error' : ''}`}
              value={form.expected_close_date}
              onChange={(event) => update('expected_close_date', event.target.value)}
            />
          </Field>
          <Field label="Source" htmlFor="deal-source" error={errors.source}>
            <select
              id="deal-source"
              className="select"
              value={form.source}
              onChange={(event) => update('source', event.target.value)}
            >
              {SOURCE_OPTIONS.map((source) => (
                <option key={source} value={source}>
                  {source}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Owner" htmlFor="deal-owner" error={errors.owner_id}>
            <select
              id="deal-owner"
              className="select"
              value={form.owner_id}
              onChange={(event) => update('owner_id', event.target.value)}
            >
              <option value="">Unassigned</option>
              {owners.map((owner) => (
                <option key={owner.id} value={owner.id}>
                  {owner.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {form.stage === 'lost' && (
          <Field label="Why was this deal lost?" htmlFor="deal-lost-reason" error={errors.lost_reason} hint="Loss reasons help sharpen your reports.">
            <input
              id="deal-lost-reason"
              className={`input ${errors.lost_reason ? 'has-error' : ''}`}
              value={form.lost_reason}
              onChange={(event) => update('lost_reason', event.target.value)}
              placeholder="e.g. Budget frozen, competitor selected"
              autoComplete="off"
            />
          </Field>
        )}

        <Field label="Notes" htmlFor="deal-notes" error={errors.notes}>
          <textarea
            id="deal-notes"
            className="textarea"
            rows={3}
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            placeholder="Scope, decision makers, next steps…"
          />
        </Field>
      </form>
    </Modal>
  );
}
