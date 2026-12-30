import { get } from './db.js';
import { HttpError } from './util.js';

export function normalizeRef(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function assertUserExists(id: string | null | undefined, field = 'owner_id'): void {
  if (!id) return;
  const row = get<{ id: string }>('SELECT id FROM users WHERE id = ?', id);
  if (!row) throw new HttpError(422, 'Selected team member no longer exists.', { [field]: 'Selected team member no longer exists.' });
}

export function assertCompanyExists(id: string | null | undefined, field = 'company_id'): void {
  if (!id) return;
  const row = get<{ id: string }>('SELECT id FROM companies WHERE id = ?', id);
  if (!row) throw new HttpError(422, 'Selected company no longer exists.', { [field]: 'Selected company no longer exists.' });
}

export function assertContactExists(id: string | null | undefined, field = 'contact_id'): void {
  if (!id) return;
  const row = get<{ id: string }>('SELECT id FROM contacts WHERE id = ?', id);
  if (!row) throw new HttpError(422, 'Selected contact no longer exists.', { [field]: 'Selected contact no longer exists.' });
}

export function assertDealExists(id: string | null | undefined, field = 'deal_id'): void {
  if (!id) return;
  const row = get<{ id: string }>('SELECT id FROM deals WHERE id = ?', id);
  if (!row) throw new HttpError(422, 'Selected deal no longer exists.', { [field]: 'Selected deal no longer exists.' });
}

export function assertExists(id: string | null | undefined, entity: 'contact' | 'company' | 'deal', field?: string): void {
  if (entity === 'contact') return assertContactExists(id, field ?? 'contact_id');
  if (entity === 'company') return assertCompanyExists(id, field ?? 'company_id');
  return assertDealExists(id, field ?? 'deal_id');
}
