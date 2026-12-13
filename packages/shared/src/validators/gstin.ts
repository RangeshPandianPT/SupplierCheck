const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const GSTIN_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Validates a 15-character Indian GSTIN format and its Luhn-mod-36 check digit.
 */
export function isValidGstin(raw: string): boolean {
  const gstin = raw.trim().toUpperCase();
  if (!GSTIN_REGEX.test(gstin)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_CHARSET.indexOf(gstin[i]);
    if (codePoint === -1) return false;
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }

  const checkCodePoint = (36 - (sum % 36)) % 36;
  return GSTIN_CHARSET[checkCodePoint] === gstin[14];
}

export function normalizeGstin(raw: string): string {
  return raw.trim().toUpperCase();
}
