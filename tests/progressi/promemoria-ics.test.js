import test from 'node:test';
import assert from 'node:assert/strict';
import { generaIcs } from '../../app/progressi/promemoria-ics.js';

const ics = generaIcs({ oggi: '2026-11-30', adesso: new Date('2026-11-30T08:00:00Z') });

test('W20: il file .ics ha calendario, tre eventi ricorrenti e un avviso per ciascuno', () => {
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 3);
  assert.equal(ics.match(/BEGIN:VALARM/g).length, 3);
  assert.ok(ics.includes('RRULE:FREQ=DAILY'));
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO'));
  assert.ok(ics.includes('RRULE:FREQ=MONTHLY;BYMONTHDAY=1'));
  assert.ok(ics.includes('DTSTAMP:20261130T080000Z'));
});

test('W20: le prime date sono quelle giuste (oggi, primo lunedì, primo del mese)', () => {
  assert.ok(ics.includes('DTSTART:20261130T073000')); // 30 nov 2026 è lunedì
  assert.ok(ics.includes('DTSTART:20261130T074000'));
  assert.ok(ics.includes('DTSTART:20261201T200000'));
  const mar = generaIcs({ oggi: '2026-12-01', adesso: new Date('2026-12-01T08:00:00Z') });
  assert.ok(mar.includes('DTSTART:20261207T074000'));
});

test('W20: righe con CRLF, al massimo 75 byte, nessun dato personale', () => {
  for (const riga of ics.split('\r\n')) assert.ok(new TextEncoder().encode(riga).length <= 75, riga);
  assert.ok(!/\n(?<!\r\n)/.test(ics.replace(/\r\n/g, '')));
  assert.ok(!/peso \d|kg|kcal/i.test(ics));
});
