const { deflateRawSync } = require('node:zlib');
const { Buffer } = require('node:buffer');
const { describe, expect, test } = require('@jest/globals');
const {
  validateTestcaseZip,
} = require('../../apps/api/dist/problems/testcase-storage.service.js');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [filename, content] of entries) {
    const name = Buffer.from(filename);
    const data = Buffer.from(content);
    const compressed = deflateRawSync(data);
    const checksum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE((0o100644 * 0x10000) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

describe('testcase ZIP validation', () => {
  test('accepts paired UTF-8 files and sorts testcase numbers', async () => {
    const zip = makeZip([
      ['2.out', '二\n'],
      ['1.in', '輸入\n'],
      ['2.in', 'input 2\n'],
      ['1.out', '輸出\n'],
    ]);
    await expect(validateTestcaseZip(zip)).resolves.toEqual([
      {
        number: 1,
        input: Buffer.from('輸入\n'),
        output: Buffer.from('輸出\n'),
      },
      {
        number: 2,
        input: Buffer.from('input 2\n'),
        output: Buffer.from('二\n'),
      },
    ]);
  });

  test('rejects missing pairs and illegal paths', async () => {
    await expect(validateTestcaseZip(makeZip([['1.in', 'x']]))).rejects.toThrow(
      'missing',
    );
    await expect(
      validateTestcaseZip(
        makeZip([
          ['../1.in', 'x'],
          ['../1.out', 'y'],
        ]),
      ),
    ).rejects.toThrow();
  });

  test('rejects invalid UTF-8 testcase data', async () => {
    await expect(
      validateTestcaseZip(
        makeZip([
          ['1.in', Buffer.from([0xff])],
          ['1.out', 'ok'],
        ]),
      ),
    ).rejects.toThrow('UTF-8');
  });
});
