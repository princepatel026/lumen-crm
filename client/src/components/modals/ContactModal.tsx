import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { SOURCE_OPTIONS } from '../../lib/constants';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/States';
import { Field, FormError } from '../forms/Field';
import type { Company, Contact, ContactStatus, TeamMember } from '../../types';

interface ContactModalProps {
  open: boolean;
  onClose: () => void;
  contact?: Contact | null;
  companies: Company[];
  owners: TeamMember[];
  defaultCompanyId?: string;
  onSaved: (contact: Contact) => void | Promise<void>;
}

interface FormState {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  title: string;
  company_id: string;
  owner_id: string;
  status: ContactStatus;
  source: string;
  notes: string;
}

const EMPTY: FormState = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  title: '',
  company_id: '',
  owner_id: '',
  status: 'lead',
  source: 'Website',
  notes: '',
};

export function ContactModal({ open, onClose, contact, companies, owners, defaultCompanyId = '', onSaved }: ContactModalProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(contact);

  const fallbackOwner = user?.id && owners.some((owner) => owner.id === user.id) ? user.id : (owners[0]?.id ?? '');

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    setBusy(false);
    if (contact) {
      setForm({
        first_name: contact.first_name,
        last_name: contact.last_name,
        email: contact.email,
        phone: contact.phone,
        title: contact.title,
        company_id: contact.company_id ?? '',
        owner_id: contact.owner_id ?? '',
        status: contact.status,
        source: contact.source || 'Website',
        notes: contact.notes,
      });
    } else {
      setForm({ ...EMPTY, company_id: defaultCompanyId, owner_id: fallbackOwner });
    }
  }, [open, contact, defaultCompanyId, fallbackOwner]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFormError('');
    setErrors({});
    const payload = {
      ...form,
      company_id: form.company_id || null,
      owner_id: form.owner_id || null,
    };
    try {
      const result = contact
        ? await api.patch<{ contact: Contact }>(`/contacts/${contact.id}`, payload)
        : await api.post<{ contact: Contact }>('/contacts', payload);
      toast.success(contact ? 'Contact updated.' : 'Contact added to your workspace.');
      await onSaved(result.contact);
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
      title={isEdit ? 'Edit contact' : 'Add contact'}
      description={isEdit ? 'Keep this relationship record accurate and up to date.' : 'Capture the people who matter to your pipeline.'}
      eyebrow={isEdit ? 'Contact' : 'New contact'}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="contact-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner size={16} />}
            {isEdit ? 'Save changes' : 'Add contact'}
          </button>
        </>
      }
    >
      <form id="contact-form" className="form" onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />
        <div className="form-grid form-grid--2">
          <Field label="First name" htmlFor="contact-first" required error={errors.first_name}>
            <input
              id="contact-first"
              className={`input ${errors.first_name ? 'has-error' : ''}`}
              value={form.first_name}
              onChange={(event) => update('first_name', event.target.value)}
              placeholder="Elena"
              autoComplete="off"
              maxLength={80}
            />
          </Field>
          <Field label="Last name" htmlFor="contact-last" required error={errors.last_name}>
            <input
              id="contact-last"
              className={`input ${errors.last_name ? 'has-error' : ''}`}
              value={form.last_name}
              onChange={(event) => update('last_name', event.target.value)}
              placeholder="Vasquez"
              autoComplete="off"
              maxLength={80}
            />
          </Field>
        </div>

        <div className="form-grid form-grid--2">
          <Field label="Email" htmlFor="contact-email" error={errors.email}>
            <input
              id="contact-email"
              type="email"
              className={`input ${errors.email ? 'has-error' : ''}`}
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              placeholder="elena@company.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Phone" htmlFor="contact-phone" error={errors.phone}>
            <input
              id="contact-phone"
              className={`input ${errors.phone ? 'has-error' : ''}`}
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              placeholder="+1 (555) 000-0000"
              autoComplete="off"
            />
          </Field>
        </div>

        <div className="form-grid form-grid--2">
          <Field label="Job title" htmlFor="contact-title" error={errors.title}>
            <input
              id="contact-title"
              className={`input ${errors.title ? 'has-error' : ''}`}
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              placeholder="VP Operations"
              autoComplete="off"
            />
          </Field>
          <Field label="Company" htmlFor="contact-company" error={errors.company_id}>
            <select
              id="contact-company"
              className={`select ${errors.company_id ? 'has-error' : ''}`}
              value={form.company_id}
              onChange={(event) => update('company_id', event.target.value)}
            >
              <option value="">No company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="form-grid form-grid--3">
          <Field label="Status" htmlFor="contact-status" error={errors.status}>
            <select
              id="contact-status"
              className="select"
              value={form.status}
              onChange={(event) => update('status', event.target.value as ContactStatus)}
            >
              <option value="lead">Lead</option>
              <option value="qualified">Qualified</option>
              <option value="customer">Customer</option>
              <option value="churned">Churned</option>
            </select>
          </Field>
          <Field label="Source" htmlFor="contact-source" error={errors.source}>
            <select
              id="contact-source"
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
          <Field label="Owner" htmlFor="contact-owner" error={errors.owner_id}>
            <select
              id="contact-owner"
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

        <Field label="Notes" htmlFor="contact-notes" error={errors.notes} hint="Context, preferences, or next steps for this relationship.">
          <textarea
            id="contact-notes"
            className="textarea"
            rows={3}
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            placeholder="What should the team know before reaching out?"
          />
        </Field>
      </form>
    </Modal>
  );
}
