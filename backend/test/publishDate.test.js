import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePublishDate, titleFromFileName, cleanDescription } from '../src/utils/publishDate.js';

const tz = 'Asia/Kolkata';
const ist = (iso) => new Date(`${iso}+05:30`).toISOString();
const at = (args) => parsePublishDate({ tz, defaultTime: '18:00', ...args })?.at.toISOString();

test('ISO date and time in the file name', () => {
  assert.equal(at({ name: '2027-01-15 18-30 Launch teaser.mp4' }), ist('2027-01-15T18:30:00'));
  assert.equal(at({ name: '2027_01_15_0930 x.mp4' }), ist('2027-01-15T18:00:00')); // 0930 has no separator: not a time
});

test('Indian day-first formats', () => {
  assert.equal(at({ name: '15-01-2027 Diwali.mp4' }), ist('2027-01-15T18:00:00'));
  assert.equal(at({ name: 'Diwali 05.11.2027 7pm.mov' }), ist('2027-11-05T19:00:00'));
  assert.equal(at({ name: '15/01/2027 at 6:45 pm promo.mp4' }), ist('2027-01-15T18:45:00'));
});

test('month names', () => {
  assert.equal(at({ name: 'Product launch 15 Jan 2027 10am.mp4' }), ist('2027-01-15T10:00:00'));
  assert.equal(at({ name: 'January 3rd, 2027 - recap.mp4' }), ist('2027-01-03T18:00:00'));
  assert.equal(at({ name: '21st September 2027.mp4' }), ist('2027-09-21T18:00:00'));
});

test('description "Publish:" line wins over the file name', () => {
  assert.equal(at({ name: '2027-01-01 teaser.mp4', description: 'Great video\nPublish: 20-02-2027 9:15am\n#tags' }), ist('2027-02-20T09:15:00'));
  assert.equal(at({ name: 'teaser.mp4', description: 'Go live - 2027-03-01 21:00' }), ist('2027-03-01T21:00:00'));
});

test('no date, impossible dates, and "Part 2" is not a time', () => {
  assert.equal(parsePublishDate({ name: 'teaser final v2.mp4', tz }), null);
  assert.equal(parsePublishDate({ name: '31-02-2027 x.mp4', tz }), null);
  assert.equal(at({ name: '2027-04-10 Part 2.mp4' }), ist('2027-04-10T18:00:00'));
});

test('title and description cleanup', () => {
  assert.equal(titleFromFileName('2027-01-15 18-30 Launch_teaser.mp4', '2027-01-15 18-30'), 'Launch teaser');
  assert.equal(titleFromFileName('Diwali - 05.11.2027 7pm.mov', '05.11.2027 7pm'), 'Diwali');
  assert.equal(cleanDescription('Line one\nPublish: 2027-01-01\nLine two'), 'Line one\n\nLine two');
});
