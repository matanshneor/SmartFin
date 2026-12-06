import assert from 'node:assert/strict';
import { test } from 'node:test';

import { csvFile, csvPath } from './export.ts';

const december = { year: 2026, month: 12 };
const march = { year: 2027, month: 3 };

test('the file is asked for by its month', () => {
  assert.equal(csvPath(december), '/api/month-csv?year=2026&month=12');
  assert.equal(csvPath(march), '/api/month-csv?year=2027&month=3');
});

test('the file is written as the server sent it, under the name it gave', () => {
  const content = '\ufeffתאריך,מחלקה\r\n2026-12-03,הוצאה\r\n';
  assert.deepEqual(csvFile({ filename: 'smartfin-2026-12.csv', content }, december), { name: 'smartfin-2026-12.csv', text: content });
});

test('a file that lost the mark Excel needs gets it back, once', () => {
  assert.equal(csvFile({ filename: 'a.csv', content: 'תאריך\r\n' }, december)?.text, '\ufeffתאריך\r\n');
  assert.equal(csvFile({ filename: 'a.csv', content: '\ufeffתאריך\r\n' }, december)?.text, '\ufeffתאריך\r\n');
});

test('a name that is not a plain file name is replaced by the month\'s own', () => {
  const name = (filename: unknown, month = december) => csvFile({ filename, content: 'x' }, month)?.name;
  assert.equal(name('../../secrets.csv'), 'smartfin-2026-12.csv', 'no way out of the folder');
  assert.equal(name('exports/a.csv'), 'smartfin-2026-12.csv');
  assert.equal(name('a.csv\n'), 'smartfin-2026-12.csv');
  assert.equal(name('.hidden.csv'), 'smartfin-2026-12.csv');
  assert.equal(name('report.exe'), 'smartfin-2026-12.csv', 'a spreadsheet and nothing else');
  assert.equal(name('report.csv.exe'), 'smartfin-2026-12.csv');
  assert.equal(name(`${'a'.repeat(80)}.csv`), 'smartfin-2026-12.csv');
  assert.equal(name(undefined), 'smartfin-2026-12.csv');
  assert.equal(name(7), 'smartfin-2026-12.csv');
  assert.equal(name('', march), 'smartfin-2027-03.csv', 'the month with two digits');
  assert.equal(name('family_2026-12.v2.csv'), 'family_2026-12.v2.csv');
});

test('an answer with no file in it is no file', () => {
  assert.equal(csvFile(null, december), null);
  assert.equal(csvFile({}, december), null);
  assert.equal(csvFile({ filename: 'a.csv', content: '' }, december), null);
  assert.equal(csvFile({ filename: 'a.csv', content: 12 }, december), null);
  assert.equal(csvFile({ error: 'x' }, december), null);
});
