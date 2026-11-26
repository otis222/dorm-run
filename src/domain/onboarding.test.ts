import { entryRoute, isValidHandle } from './onboarding';

describe('entryRoute', () => {
  it('sends signed-out users to auth', () => {
    expect(entryRoute({ signedIn: false, hasProfile: true, hasBody: true })).toBe('auth');
  });

  it('resumes onboarding when profile or body is missing', () => {
    expect(entryRoute({ signedIn: true, hasProfile: false, hasBody: false })).toBe('onboarding');
    expect(entryRoute({ signedIn: true, hasProfile: true, hasBody: false })).toBe('onboarding');
  });

  it('goes to tabs when everything is set', () => {
    expect(entryRoute({ signedIn: true, hasProfile: true, hasBody: true })).toBe('tabs');
  });
});

describe('isValidHandle', () => {
  it.each(['abc', 'dorm_runner_01', 'a'.repeat(20)])('accepts %s', (h) => {
    expect(isValidHandle(h)).toBe(true);
  });

  it.each(['ab', 'Abc', 'with space', 'a'.repeat(21), '中文名', 'dash-name'])('rejects %s', (h) => {
    expect(isValidHandle(h)).toBe(false);
  });
});
