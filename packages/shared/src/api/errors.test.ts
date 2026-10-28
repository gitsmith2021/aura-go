import { describe, expect, it } from 'vitest';
import { apiErrorCodes } from './types';
import { strings } from '../i18n';

describe('API error codes', () => {
  it('every server error code has a user-facing message', () => {
    const errors = strings().errors as Record<string, string>;
    for (const code of apiErrorCodes) expect(errors[code], code).toBeTruthy();
  });
});
