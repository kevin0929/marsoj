const { expect, test } = require('@jest/globals');
const { parseUserCsv } = require('../../apps/api/dist/admin/csv-users');

test('parses quoted CSV cells and keeps passwords out of errors', () => {
  const rows = parseUserCsv(
    'username,displayName,password,group\r\nstudent001,"Student, One",ExamplePwd001234,"Class A"\r\n',
  );
  expect(rows).toEqual([
    {
      username: 'student001',
      displayName: 'Student, One',
      password: 'ExamplePwd001234',
      group: 'Class A',
    },
  ]);
  expect(() =>
    parseUserCsv(
      'username,displayName,password,group\nstudent001,One,secret,Class A',
    ),
  ).toThrow(/第 2 列/);
});

test('rejects duplicate usernames before database writes', () => {
  expect(() =>
    parseUserCsv(
      'username,displayName,password,group\nstudent001,One,ExamplePwd001234,A\nstudent001,Two,ExamplePwd001234,B',
    ),
  ).toThrow(/第 3 列帳號重複/);
});
