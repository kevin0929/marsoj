const { compareOutput } = require('../../apps/judge-worker/dist/checker.js');
const { describe, expect, test } = require('@jest/globals');
const { Buffer } = require('node:buffer');

describe('output checker', () => {
  test('token checker ignores whitespace but compares token values', () => {
    expect(
      compareOutput('token', Buffer.from('1  2\n3\t'), Buffer.from('1\n2 3')),
    ).toBe(true);
    expect(compareOutput('token', Buffer.from('01'), Buffer.from('1'))).toBe(
      false,
    );
  });

  test('exact checker compares bytes, including whitespace and line endings', () => {
    expect(
      compareOutput('exact', Buffer.from('answer\n'), Buffer.from('answer\n')),
    ).toBe(true);
    expect(
      compareOutput('exact', Buffer.from('answer'), Buffer.from('answer\n')),
    ).toBe(false);
    expect(
      compareOutput('exact', Buffer.from([0xff]), Buffer.from([0xfe])),
    ).toBe(false);
  });
});
