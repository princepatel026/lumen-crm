import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/States';
import { Field, FormError } from '../forms/Field';
import type { TeamMember } from '../../types';

interface MemberModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (member: TeamMember) => void | Promise<void>;
}

interface FormState {
  name: string;
  email: string;
  title: string;
  role: 'admin' | 'member';
  password: string;
}

const EMPTY: FormState = { name: '', email: '', title: '', role: 'member', password: '' };

export function MemberModal({ open, onClose, onSaved }: MemberModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setErrors({});
    setFormError('');
    setBusy(false);
  }, [open]);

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
      const result = await api.post<{ member: TeamMember }>('/team', form);
      toast.success(`${result.member.name} can now sign in to the workspace.`);
      await onSaved(result.member);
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
      title="Add teammate"
      description="Create a login for someone on your team. Share their temporary password securely."
      eyebrow="Team"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="member-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner size={16} />}
            Add teammate
          </button>
        </>
      }
    >
      <form id="member-form" className="form" onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />
        <div className="form-grid form-grid--2">
          <Field label="Full name" htmlFor="member-name" required error={errors.name}>
            <input
              id="member-name"
              className={`input ${errors.name ? 'has-error' : ''}`}
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="Alex Morgan"
              autoComplete="off"
            />
          </Field>
          <Field label="Job title" htmlFor="member-title" error={errors.title}>
            <input
              id="member-title"
              className={`input ${errors.title ? 'has-error' : ''}`}
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              placeholder="Account Executive"
              autoComplete="off"
            />
          </Field>
        </div>
        <div className="form-grid form-grid--2">
          <Field label="Work email" htmlFor="member-email" required error={errors.email}>
            <input
              id="member-email"
              type="email"
              className={`input ${errors.email ? 'has-error' : ''}`}
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              placeholder="alex@company.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Role" htmlFor="member-role" error={errors.role}>
            <select
              id="member-role"
              className="select"
              value={form.role}
              onChange={(event) => update('role', event.target.value as 'admin' | 'member')}
            >
              <option value="member">Member — works deals and contacts</option>
              <option value="admin">Admin — can also manage workspace settings</option>
            </select>
          </Field>
        </div>
        <Field label="Temporary password" htmlFor="member-password" required error={errors.password} hint="At least 8 characters. They can change it later in Settings → Security.">
          <input
            id="member-password"
            type="text"
            className={`input ${errors.password ? 'has-error' : ''}`}
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
            placeholder="e.g. welcome-2027"
            autoComplete="off"
          />
        </Field>
      </form>
    </Modal>
  );
}
