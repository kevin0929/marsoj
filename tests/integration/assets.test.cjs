const { Buffer } = require('node:buffer');
const { describe, expect, test } = require('@jest/globals');
const {
  detectImageType,
} = require('../../apps/api/dist/problems/asset-storage.service.js');

describe('uploaded image signature validation', () => {
  test.each([
    [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'image/png'],
    [Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg'],
    [Buffer.from('GIF89a'), 'image/gif'],
    [Buffer.from('RIFFxxxxWEBP'), 'image/webp'],
  ])('recognizes %s by its file signature', (buffer, contentType) => {
    expect(detectImageType(buffer)).toBe(contentType);
  });

  test('rejects a renamed non-image file', () => {
    expect(
      detectImageType(Buffer.from('<svg onload="alert(1)"/>')),
    ).toBeUndefined();
  });
});
