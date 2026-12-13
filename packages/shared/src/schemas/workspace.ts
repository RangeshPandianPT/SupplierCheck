import { z } from 'zod';
import { BUSINESS_TYPES, WORKSPACE_ROLES } from '../constants/roles.js';
import { isValidGstin, normalizeGstin } from '../validators/gstin.js';

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name is required').max(120),
  businessType: z.enum(BUSINESS_TYPES),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
});

export const businessProfileSchema = z.object({
  legalName: z.string().trim().min(2, 'Legal name is required').max(200),
  tradeName: z.string().trim().max(200).optional().or(z.literal('')),
  gstin: z
    .string()
    .trim()
    .transform(normalizeGstin)
    .refine(isValidGstin, 'Invalid 15-character GSTIN')
    .optional()
    .or(z.literal('')),
  addressLine1: z.string().trim().max(255).optional().or(z.literal('')),
  city: z.string().trim().max(100).optional().or(z.literal('')),
  state: z.string().trim().max(100).optional().or(z.literal('')),
  pincode: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit Indian pincode')
    .optional()
    .or(z.literal('')),
});

export const addMemberSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(255).toLowerCase(),
  role: z.enum(['admin', 'member']),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(WORKSPACE_ROLES),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type BusinessProfileInput = z.infer<typeof businessProfileSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
