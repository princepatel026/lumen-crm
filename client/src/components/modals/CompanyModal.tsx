import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { INDUSTRY_OPTIONS, SIZE_OPTIONS } from '../../lib/constants';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/States';
import { Field, FormError } from '../forms/Field';
import type { Company, TeamMember } from '../../types';

interface CompanyModalProps {
  open: boolean;
  onClose: () => void;
  company?: Company | null;
  owners: TeamMember[];
  onSaved: (company: Company) => void | Promise<void>;
}

interface FormState {
  name: string;
  domain: string;
  industry: string;
  size: string;
  location: string;
  phone: string;
  owner_id: string;
  notes: string;
}

const EMPTY: FormState = {
  name: '',
  domain: '',
  industry: '',
  size: '',
  location: '',
  phone: '',
  owner_id: '',
  notes: '',
};

export function CompanyModal({ open, onClose, company, owners, onSaved }: CompanyModalProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(company);
  const fallbackOwner = user?.id && owners.some((owner) => owner.id === user.id) ? user.id : (owners[0]?.id ?? '');

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    setBusy(false);
    if (company) {
      setForm({
        name: company.name,
        domain: company.domain,
        industry: company.industry,
        size: company.size,
        location: company.location,
        phone: company.phone,
        owner_id: company.owner_id ?? '',
        notes: company.notes,
      });
    } else {
      setForm({ ...EMPTY, owner_id: fallbackOwner });
    }
  }, [open, company, fallbackOwner]);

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
    try {
      const result = company
        ? await api.patch<{ company: Company }>(`/companies/${company.id}`, { ...form, owner_id: form.owner_id || null })
        : await api.post<{ company: Company }>('/companies', { ...form, owner_id: form.owner_id || null });
      toast.success(company ? 'Company updated.' : 'Company added to your workspace.');
      await onSaved(result.company);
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
      title={isEdit ? 'Edit company' : 'Add company'}
      description={isEdit ? 'Update the account profile your team works from.' : 'Create an account record to organise contacts and deals.'}
      eyebrow={isEdit ? 'Company' : 'New company'}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="company-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner size={16} />}
            {isEdit ? 'Save changes' : 'Add company'}
          </button>
        </>
      }
    >
      <form id="company-form" className="form" onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />
        <div className="form-grid form-grid--2">
          <Field label="Company name" htmlFor="company-name" required error={errors.name}>
            <input
              id="company-name"
              className={`input ${errors.name ? 'has-error' : ''}`}
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="Halcyon Health"
              autoComplete="off"
            />
          </Field>
          <Field label="Website" htmlFor="company-domain" error={errors.domain}>
            <input
              id="company-domain"
              className={`input ${errors.domain ? 'has-error' : ''}`}
              value={form.domain}
              onChange={(event) => update('domain', event.target.value)}
              placeholder="halcyonhealth.com"
              autoComplete="off"
            />
          </Field>
        </div>

        <div className="form-grid form-grid--3">
          <Field label="Industry" htmlFor="company-industry" error={errors.industry}>
            <select
              id="company-industry"
              className="select"
              value={form.industry}
              onChange={(event) => update('industry', event.target.value)}
            >
              <option value="">Select industry</option>
              {INDUSTRY_OPTIONS.map((industry) => (
                <option key={industry} value={industry}>
                  {industry}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Company size" htmlFor="company-size" error={errors.size}>
            <select
              id="company-size"
              className="select"
              value={form.size}
              onChange={(event) => update('size', event.target.value)}
            >
              <option value="">Select size</option>
              {SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} employees
                </option>
              ))}
            </select>
          </Field>
          <Field label="Owner" htmlFor="company-owner" error={errors.owner_id}>
            <select
              id="company-owner"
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

        <div className="form-grid form-grid--2">
          <Field label="Location" htmlFor="company-location" error={errors.location}>
            <input
              id="company-location"
              className={`input ${errors.location ? 'has-error' : ''}`}
              value={form.location}
              onChange={(event) => update('location', event.target.value)}
              placeholder="Denver, CO"
              autoComplete="off"
            />
          </Field>
          <Field label="Phone" htmlFor="company-phone" error={errors.phone}>
            <input
              id="company-phone"
              className={`input ${errors.phone ? 'has-error' : ''}`}
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              placeholder="+1 (303) 555-0100"
              autoComplete="off"
            />
          </Field>
        </div>

        <Field label="Account notes" htmlFor="company-notes" error={errors.notes} hint="Buying context, org structure, Renewal dates — anything helpful.">
          <textarea
            id="company-notes"
            className="textarea"
            rows={3}
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            placeholder="What should the team know about this account?"
          />
        </Field>
      </form>
    </Modal>
  );
}
