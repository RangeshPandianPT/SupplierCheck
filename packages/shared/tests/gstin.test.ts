import { describe, expect, it } from 'vitest';
import { isValidGstin, normalizeGstin } from '../src/validators/gstin.js';

describe('GSTIN validator', () => {
  it('validates a well-formed GSTIN with valid checksum', () => {
    expect(isValidGstin('27AAPFU0939F1ZV')).toBe(true);
    expect(normalizeGstin('  27aapfu0939f1zv ')).toBe('27AAPFU0939F1ZV');
  });

  it('rejects malformed or wrong-checksum GSTINs', () => {
    expect(isValidGstin('27AAPFU0939F1ZA')).toBe(false);
    expect(isValidGstin('INVALIDGSTIN')).toBe(false);
    expect(isValidGstin('')).toBe(false);
  });
});
