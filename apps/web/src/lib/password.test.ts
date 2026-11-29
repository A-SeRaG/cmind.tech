import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generatePassword, hashPassword, newSalt, safeEqual, PASSWORD_MIN } from './password.ts';
import { buildInterview, buildOffer, buildWelcome, DEFAULT_LOGO } from './emailTemplates.ts';

describe('password hashing', () => {
  it('matches the built-in HR admin hash', async () => {
    const hash = await hashPassword('admin@CMind2026', 'b8c7c9b7bf50c0df5821fc5deb6b5324');
    assert.equal(hash, 'a1b66b89f03199369068ff71deb97da5f2970b054412f5a700aac78c17dbc4d0');
  });
  it('rejects a wrong password', async () => {
    const salt = newSalt();
    const good = await hashPassword('correct horse', salt);
    assert.equal(safeEqual(await hashPassword('correct hors', salt), good), false);
    assert.equal(safeEqual(await hashPassword('correct horse', salt), good), true);
  });
  it('generates passwords long enough to pass validation', () => {
    for (let i = 0; i < 50; i++) assert.ok(generatePassword().length >= PASSWORD_MIN);
  });
});

describe('email templates', () => {
  const evil = '<img src=x onerror=alert(1)>';
  it('escapes names so pasted text cannot inject HTML', () => {
    const html = buildWelcome({ name: evil, first: '', role: 'student', lmsUrl: 'https://cmind.tech/lms/', lmsUser: 'a@b.co', lmsPass: 'x', hr: 'hr@cmind.tech', sign: 'CMind', logo: DEFAULT_LOGO });
    assert.ok(!(html).includes('<img src=x'));
    assert.ok((html).includes('&lt;img'));
  });
  it('drops links that are not http(s)', () => {
    const html = buildInterview({ name: 'A', first: '', position: 'P', book: 'javascript:alert(1)', useDeadline: false, deadline: '', format: 'On-site', duration: '30 minutes', where: '', usePrep: false, prep: '', hr: 'hr@cmind.tech', sign: 'CMind', logo: '' });
    assert.ok(!(html).includes('javascript:'));
  });
  it('builds an offer with the LMS block only when asked', () => {
    const base = { name: 'Mona Ali', first: '', position: 'STEAM Teacher', msg: '', start: '', type: 'Full-time', location: '', report: '', deadline: '', docs: '', useUpload: false, uploadUrl: '', useContract: false, contractUrl: '', useOrient: false, orient: '', useLms: false, lmsUrl: '', lmsUser: '', lmsPass: '', hr: 'hr@cmind.tech', sign: 'CMind', logoUrl: '' };
    assert.ok(!(buildOffer(base)).includes('LMS Access'));
    assert.ok((buildOffer({ ...base, useLms: true })).includes('LMS Access'));
  });
});
