import { z } from 'zod';
import { isValidGstin, normalizeGstin } from '../validators/gstin.js';

export const PARTY_TYPES = ['buyer', 'supplier', 'both'] as const;
export type PartyType = (typeof PARTY_TYPES)[number];

export const createCounterpartySchema = z.object({
  legalName: z.string().trim().min(2, 'Legal name must be at least 2 characters').max(200),
  tradeName: z.string().trim().max(200).optional().or(z.literal('')),
  gstin: z
    .string()
    .trim()
    .transform(normalizeGstin)
    .refine(isValidGstin, 'Enter a valid 15-character GSTIN'),
  partyType: z.enum(PARTY_TYPES),
  contactName: z.string().trim().max(120).optional().or(z.literal('')),
  email: z.string().trim().email('Enter a valid email address').max(255).optional().or(z.literal('')),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number')
    .optional()
    .or(z.literal('')),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const updateCounterpartySchema = z.object({
  legalName: z.string().trim().min(2).max(200).optional(),
  tradeName: z.string().trim().max(200).optional().or(z.literal('')),
  partyType: z.enum(PARTY_TYPES).optional(),
  contactName: z.string().trim().max(120).optional().or(z.literal('')),
  email: z.string().trim().email('Enter a valid email address').max(255).optional().or(z.literal('')),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number')
    .optional()
    .or(z.literal('')),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export type CreateCounterpartyInput = z.infer<typeof createCounterpartySchema>;
export type UpdateCounterpartyInput = z.infer<typeof updateCounterpartySchema>;
