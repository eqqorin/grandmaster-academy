import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from '../tools/release-assets.mjs';
test('secret scan rejects private tokens and database credentials without printing them', () => {
  const jwt = role => 'eyJ0ZXN0IjoxfQ.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.'+'x'.repeat(25);
  for (const sample of ['sb_secret_'+'X'.repeat(25), 'sk-proj-'+'T'.repeat(25),
      'postgres://app:example@db.invalid/db',jwt('service_role'),'-----BEGIN PRIVATE KEY-----']) {
    assert.throws(()=>inspect('test.js',Buffer.from(sample)),error=>!error.message.includes(sample));
  }
  inspect('public.js',Buffer.from(jwt('anon')+' sb_publishable_'+'X'.repeat(30)));
});
