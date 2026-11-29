import { friendQrValue, parseFriendQr } from './qr';

describe('friendQrValue', () => {
  it('formats dormrun://friend/<handle> in lowercase', () => {
    expect(friendQrValue('kai_walks')).toBe('dormrun://friend/kai_walks');
    expect(friendQrValue('  Kai_Walks  ')).toBe('dormrun://friend/kai_walks');
  });
});

describe('parseFriendQr', () => {
  it('parses valid QR strings including uppercase and surrounding whitespace', () => {
    expect(parseFriendQr('dormrun://friend/kai_walks')).toBe('kai_walks');
    expect(parseFriendQr('DORMRUN://FRIEND/Kai_Walks')).toBe('kai_walks');
    expect(parseFriendQr('  dormrun://friend/abc  ')).toBe('abc');
    expect(parseFriendQr(`dormrun://friend/${'a'.repeat(20)}`)).toBe('a'.repeat(20));
  });

  it('rejects wrong schemes, paths, query strings, and empty input', () => {
    expect(parseFriendQr('')).toBeNull();
    expect(parseFriendQr('https://dormrun.app/friend/kai_walks')).toBeNull();
    expect(parseFriendQr('dormrun://event/kai_walks')).toBeNull();
    expect(parseFriendQr('dormrun://friend/')).toBeNull();
    expect(parseFriendQr('dormrun://friend/kai_walks/extra')).toBeNull();
    expect(parseFriendQr('dormrun://friend/kai_walks?ref=1')).toBeNull();
    expect(parseFriendQr('kai_walks')).toBeNull();
  });

  it('rejects handles that are too short, too long, or contain invalid characters', () => {
    expect(parseFriendQr('dormrun://friend/ab')).toBeNull();
    expect(parseFriendQr(`dormrun://friend/${'a'.repeat(21)}`)).toBeNull();
    expect(parseFriendQr('dormrun://friend/kai-walks')).toBeNull();
    expect(parseFriendQr('dormrun://friend/kai.walks')).toBeNull();
    expect(parseFriendQr('dormrun://friend/kai walks')).toBeNull();
    expect(parseFriendQr('dormrun://friend/小凱123')).toBeNull();
    expect(parseFriendQr('dormrun://friend/kai@walks')).toBeNull();
  });
});
