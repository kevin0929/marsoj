import { BadRequestException } from '@nestjs/common';

export interface ImportedUser {
  username: string;
  displayName: string;
  password: string;
  group: string;
}

function parseCells(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let afterQuote = false;
  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];
    if (quoted) {
      if (char === '"' && csv[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else cell += char;
    } else if (afterQuote) {
      if (char === ',') {
        row.push(cell);
        cell = '';
        afterQuote = false;
      } else if (char === '\n' || char === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        afterQuote = false;
        if (char === '\r' && csv[index + 1] === '\n') index += 1;
      } else throw new BadRequestException('CSV 引號後格式錯誤。');
    } else if (char === '"') {
      if (cell) throw new BadRequestException('CSV 引號格式錯誤。');
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (char === '\r' && csv[index + 1] === '\n') index += 1;
    } else cell += char;
  }
  if (quoted) throw new BadRequestException('CSV 引號未關閉。');
  if (cell || row.length || afterQuote) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function parseUserCsv(csv: string): ImportedUser[] {
  if (Buffer.byteLength(csv, 'utf8') > 1_048_576)
    throw new BadRequestException('CSV 超過 1 MiB。');
  const rows = parseCells(csv.replace(/^\uFEFF/, ''));
  if (rows[0]?.join(',') !== 'username,displayName,password,group')
    throw new BadRequestException(
      'CSV 欄位必須為 username,displayName,password,group。',
    );
  if (rows.length < 2 || rows.length > 101)
    throw new BadRequestException('CSV 須包含 1 至 100 筆帳號。');
  const seen = new Set<string>();
  return rows.slice(1).map((row, index) => {
    const [username, displayName, password, group] = row;
    const line = index + 2;
    if (
      row.length !== 4 ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(username ?? '') ||
      !displayName?.trim() ||
      displayName.length > 100 ||
      !password ||
      password.length < 16 ||
      password.length > 1024 ||
      (group?.length ?? 0) > 100
    )
      throw new BadRequestException(`CSV 第 ${line} 列欄位格式錯誤。`);
    if (seen.has(username))
      throw new BadRequestException(`CSV 第 ${line} 列帳號重複。`);
    seen.add(username);
    return {
      username,
      displayName: displayName.trim(),
      password,
      group: group ?? '',
    };
  });
}
