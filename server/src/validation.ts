import { z } from 'zod';
import { isValidDateString, isValidIsoDate } from './util.js';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.');

export const nameSchema = z.string().trim().min(1, 'Name is required.').max(100, 'Name is too long.');
export const titleSchema = z.string().trim().max(140, 'Title is too long.');
export const notesSchema = z.string().trim().max(10_000, 'Notes are too long.');

export const contactStatusSchema = z.enum(['lead', 'qualified', 'customer', 'churned']);
export const dealStageSchema = z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']);
export const taskPrioritySchema = z.enum(['low', 'medium', 'high']);
export const taskStatusSchema = z.enum(['open', 'done']);
export const activityTypeSchema = z.enum(['call', 'email', 'meeting', 'note']);
export const roleSchema = z.enum(['owner', 'admin', 'member']);
export const sourceSchema = z.string().trim().min(1, 'Source is required.').max(60, 'Source is too long.');
export const avatarColorSchema = z.enum(['emerald', 'amber', 'violet', 'coral', 'sky', 'rose', 'teal', 'indigo']);

export const optionalId = z
  .union([z.string().trim(), z.null()])
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null));

export const optionalDate = z
  .union([z.string().trim(), z.null()])
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null));

export const reportDateSchema = z
  .string()
  .trim()
  .refine((value) => isValidDateString(value), 'Enter a valid date (YYYY-MM-DD).');

export const isoDateSchema = z
  .string()
  .trim()
  .refine((value) => isValidIsoDate(value), 'Enter a valid date and time.');

export const nameOrCompanyFields = {
  name: z.string().trim().max(120),
};

export function normalizeOptionalEmail(value: string): string {
  return value.trim().toLowerCase();
}
