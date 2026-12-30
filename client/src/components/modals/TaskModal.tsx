import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Circle, CircleCheck } from 'lucide-react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { PRIORITY_META } from '../../lib/constants';
import { dateAfterDays, toLocalInput } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/States';
import { Field, FormError } from '../forms/Field';
import type { Contact, Deal, Task, TaskPriority, TaskStatus, TeamMember } from '../../types';

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  contacts: Contact[];
  deals: Deal[];
  owners: TeamMember[];
  defaultContactId?: string;
  defaultDealId?: string;
  onSaved: (task: Task) => void | Promise<void>;
}

interface FormState {
  title: string;
  notes: string;
  due_date: string;
  priority: TaskPriority;
  status: TaskStatus;
  contact_id: string;
  deal_id: string;
  assignee_id: string;
}

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];
const QUICK_DATES = [
  { label: 'Today', value: () => dateAfterDays(0, 17, 0) },
  { label: 'Tomorrow', value: () => dateAfterDays(1, 9, 0) },
  { label: 'Next week', value: () => dateAfterDays(7, 9, 0) },
];

export function TaskModal({
  open,
  onClose,
  task,
  contacts,
  deals,
  owners,
  defaultContactId = '',
  defaultDealId = '',
  onSaved,
}: TaskModalProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState<FormState>({
    title: '',
    notes: '',
    due_date: '',
    priority: 'medium',
    status: 'open',
    contact_id: '',
    deal_id: '',
    assignee_id: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(task);
  const fallbackOwner = user?.id && owners.some((owner) => owner.id === user.id) ? user.id : (owners[0]?.id ?? '');
  const defaultDeal = deals.find((deal) => deal.id === defaultDealId);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    setBusy(false);
    if (task) {
      setForm({
        title: task.title,
        notes: task.notes,
        due_date: toLocalInput(task.due_date),
        priority: task.priority,
        status: task.status,
        contact_id: task.contact_id ?? '',
        deal_id: task.deal_id ?? '',
        assignee_id: task.assignee_id ?? '',
      });
    } else {
      setForm({
        title: '',
        notes: '',
        due_date: dateAfterDays(1, 9, 0),
        priority: 'medium',
        status: 'open',
        contact_id: defaultContactId || defaultDeal?.contact_id || '',
        deal_id: defaultDealId,
        assignee_id: fallbackOwner,
      });
    }
  }, [open, task, defaultContactId, defaultDealId, defaultDeal, fallbackOwner]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleDealChange(dealId: string) {
    const selected = deals.find((deal) => deal.id === dealId);
    setForm((current) => ({
      ...current,
      deal_id: dealId,
      contact_id: selected?.contact_id || current.contact_id,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!form.title.trim()) {
      setErrors({ title: 'Task title is required.' });
      setFormError('Please add a title for this task.');
      return;
    }
    setBusy(true);
    setFormError('');
    setErrors({});
    const payload = {
      title: form.title,
      notes: form.notes,
      due_date: form.due_date ? new Date(form.due_date).toISOString() : null,
      priority: form.priority,
      status: form.status,
      contact_id: form.contact_id || null,
      deal_id: form.deal_id || null,
      assignee_id: form.assignee_id || null,
    };
    try {
      const result = task
        ? await api.patch<{ task: Task }>(`/tasks/${task.id}`, payload)
        : await api.post<{ task: Task }>('/tasks', payload);
      toast.success(task ? 'Task updated.' : 'Task added to your list.');
      await onSaved(result.task);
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
      title={isEdit ? 'Edit task' : 'Add task'}
      description={isEdit ? 'Adjust the details or move this task to someone else.' : 'A clear next step keeps every deal moving.'}
      eyebrow={isEdit ? 'Task' : 'New task'}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="task-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner size={16} />}
            {isEdit ? 'Save changes' : 'Add task'}
          </button>
        </>
      }
    >
      <form id="task-form" className="form" onSubmit={handleSubmit} noValidate>
        <FormError message={formError} />

        <Field label="Task" htmlFor="task-title" required error={errors.title}>
          <input
            id="task-title"
            className={`input ${errors.title ? 'has-error' : ''}`}
            value={form.title}
            onChange={(event) => update('title', event.target.value)}
            placeholder="Send revised proposal to Camille"
            autoComplete="off"
          />
        </Field>

        <Field label="Due date" htmlFor="task-due" error={errors.due_date}>
          <div className="due-editor">
            <div className="input-with-icon">
              <CalendarDays size={16} />
              <input
                id="task-due"
                type="datetime-local"
                className={`input ${errors.due_date ? 'has-error' : ''}`}
                value={form.due_date}
                onChange={(event) => update('due_date', event.target.value)}
              />
            </div>
            <div className="quick-dates">
              {QUICK_DATES.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="chip-btn"
                  onClick={() => update('due_date', preset.value())}
                >
                  {preset.label}
                </button>
              ))}
              {form.due_date && (
                <button type="button" className="chip-btn chip-btn--muted" onClick={() => update('due_date', '')}>
                  Clear
                </button>
              )}
            </div>
          </div>
        </Field>

        <div className="form-grid form-grid--2">
          <Field label="Priority" error={errors.priority}>
            <div className="segmented" role="group" aria-label="Priority">
              {PRIORITIES.map((priority) => {
                const meta = PRIORITY_META[priority];
                const active = form.priority === priority;
                return (
                  <button
                    key={priority}
                    type="button"
                    className={`segmented__btn ${active ? 'is-active' : ''}`}
                    style={active ? { color: meta.color, backgroundColor: meta.soft, borderColor: meta.color } : undefined}
                    onClick={() => update('priority', priority)}
                    aria-pressed={active}
                  >
                    <span className="segmented__dot" style={{ backgroundColor: meta.color }} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Assignee" htmlFor="task-assignee" error={errors.assignee_id}>
            <select
              id="task-assignee"
              className="select"
              value={form.assignee_id}
              onChange={(event) => update('assignee_id', event.target.value)}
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
          <Field label="Linked deal" htmlFor="task-deal" error={errors.deal_id}>
            <select
              id="task-deal"
              className="select"
              value={form.deal_id}
              onChange={(event) => handleDealChange(event.target.value)}
            >
              <option value="">No deal</option>
              {deals.map((deal) => (
                <option key={deal.id} value={deal.id}>
                  {deal.title}
                  {deal.company_name ? ` — ${deal.company_name}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Linked contact" htmlFor="task-contact" error={errors.contact_id}>
            <select
              id="task-contact"
              className="select"
              value={form.contact_id}
              onChange={(event) => update('contact_id', event.target.value)}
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
        </div>

        {isEdit && (
          <Field label="Status" htmlFor="task-status">
            <div className="segmented segmented--2" role="group" aria-label="Status">
              {(['open', 'done'] as TaskStatus[]).map((status) => {
                const active = form.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    className={`segmented__btn ${active ? 'is-active' : ''}`}
                    onClick={() => update('status', status)}
                    aria-pressed={active}
                  >
                    {status === 'open' ? <Circle size={14} /> : <CircleCheck size={14} />}
                    {status === 'open' ? 'Open' : 'Completed'}
                  </button>
                );
              })}
            </div>
          </Field>
        )}

        <Field label="Notes" htmlFor="task-notes" error={errors.notes}>
          <textarea
            id="task-notes"
            className="textarea"
            rows={3}
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            placeholder="Add context so future-you knows exactly what to do."
          />
        </Field>
      </form>
    </Modal>
  );
}
