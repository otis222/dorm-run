import { t } from '@/i18n/zh-TW';

import { authErrorMessage } from './errors';

describe('authErrorMessage', () => {
  it.each([
    ['User already registered', t.auth.errors.emailTaken],
    ['Invalid login credentials', t.auth.errors.wrongCredentials],
    ['Email not confirmed', t.auth.errors.needsConfirm],
    ['TypeError: Network request failed', t.auth.errors.network],
    ['something odd', t.common.genericError],
  ])('%s', (raw, expected) => {
    expect(authErrorMessage(new Error(raw))).toBe(expected);
  });

  it('handles non-Error values', () => {
    expect(authErrorMessage(undefined)).toBe(t.common.genericError);
  });
});
