import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSixDigitOtp, hashOtpCode, verifyOtpHash } from './otpService';

test('generateSixDigitOtp produces 6-digit numeric strings', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const code = generateSixDigitOtp();
    assert.match(code, /^\d{6}$/);
    const num = Number(code);
    assert.ok(num >= 100000 && num <= 999999);
    seen.add(code);
  }
  assert.ok(seen.size > 1, 'OTP generator should produce varied values');
});

test('hashOtpCode and verifyOtpHash validate matching codes and reject wrong or malformed hashes', () => {
  const code = '482913';
  const hash1 = hashOtpCode(code);
  const hash2 = hashOtpCode(code);

  assert.notEqual(hash1, hash2, 'Salted hashes for the same OTP should differ');
  assert.equal(verifyOtpHash(code, hash1), true);
  assert.equal(verifyOtpHash(code, hash2), true);
  assert.equal(verifyOtpHash('482914', hash1), false);
  assert.equal(verifyOtpHash('000000', hash1), false);
  assert.equal(verifyOtpHash(code, 'malformed-hash'), false);
});
