import {
  entryRoute,
  isValidEmail,
  isValidHandle,
  isValidNickname,
  onboardingStart,
  suggestHandle,
} from './onboarding';

const all = { signedIn: true, hasProfile: true, hasBody: true, hasAvatar: true };

describe('entryRoute / onboardingStart', () => {
  it('sends signed-out users to auth', () => {
    expect(entryRoute({ ...all, signedIn: false })).toBe('auth');
  });

  it('resumes onboarding at the first unfinished step', () => {
    const noProfile = { ...all, hasProfile: false, hasBody: false, hasAvatar: false };
    expect(entryRoute(noProfile)).toBe('onboarding');
    expect(onboardingStart(noProfile)).toBe('profile');

    const noBody = { ...all, hasBody: false, hasAvatar: false };
    expect(entryRoute(noBody)).toBe('onboarding');
    expect(onboardingStart(noBody)).toBe('intro');

    const noAvatar = { ...all, hasAvatar: false };
    expect(entryRoute(noAvatar)).toBe('onboarding');
    expect(onboardingStart(noAvatar)).toBe('avatar');
  });

  it('goes to tabs when everything is set', () => {
    expect(entryRoute(all)).toBe('tabs');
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

describe('suggestHandle', () => {
  it('uses the email prefix plus 4 digits', () => {
    expect(suggestHandle('Amy.Lin@ttu.edu.tw', () => 0.0421)).toBe('amy_lin0421');
  });

  it('pads very short prefixes and truncates long ones', () => {
    expect(suggestHandle('a@x.io', () => 0.5)).toBe('usera5000');
    expect(suggestHandle('averyveryverylongname@x.io', () => 0)).toBe('averyveryveryl0000');
  });

  it('always produces a valid handle', () => {
    for (const email of ['中文@x.tw', '___@x.tw', 'x-y+z@x.tw', '@x.tw', 'ok@x']) {
      expect(isValidHandle(suggestHandle(email, () => 0.999))).toBe(true);
    }
  });
});

describe('form validation', () => {
  it('nickname 1–20 chars after trim', () => {
    expect(isValidNickname('  ')).toBe(false);
    expect(isValidNickname('小星星')).toBe(true);
    expect(isValidNickname('一'.repeat(21))).toBe(false);
  });

  it('email', () => {
    expect(isValidEmail('a@b.co')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('not an email')).toBe(false);
  });
});
