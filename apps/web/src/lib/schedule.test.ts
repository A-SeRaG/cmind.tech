import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findClashes, sessionsInMonth, workDaysInMonth, weekdayCounts, toMin, isTime } from './schedule.ts';
import { monthlyPay } from '../store/payCalc.ts';
import type { Session } from '../store/schoolStore.ts';

const s = (o: Partial<Session>): Session => ({
  id: Math.random().toString(36), schoolId: 'A', classId: 'c1', subjectId: 'math', teacherId: 't1', day: 0, start: '08:00', end: '08:45', room: '101', ...o,
});

describe('time helpers', () => {
  it('parses and validates times', () => {
    assert.equal(toMin('08:30'), 510);
    assert.ok(isTime('23:59'));
    assert.ok(!isTime('24:00'));
    assert.ok(!isTime('8:30'));
  });
});

describe('clashes', () => {
  const existing = [s({ id: 'x' })];
  it('blocks the same teacher at an overlapping time, even in another school', () => {
    const c = findClashes(s({ schoolId: 'B', classId: 'c9', start: '08:30', end: '09:15', room: '' }), existing);
    assert.equal(c[0]?.kind, 'teacher');
  });
  it('blocks a class having two sessions at once', () => {
    const c = findClashes(s({ teacherId: 't2', start: '08:40', end: '09:00', room: '' }), existing);
    assert.equal(c[0]?.kind, 'class');
  });
  it('warns when a room is shared', () => {
    const c = findClashes(s({ teacherId: 't2', classId: 'c2', room: ' 101 ' }), existing);
    assert.equal(c[0]?.kind, 'room');
  });
  it('allows back-to-back sessions and other days', () => {
    assert.equal(findClashes(s({ start: '08:45', end: '09:30' }), existing).length, 0);
    assert.equal(findClashes(s({ day: 1 }), existing).length, 0);
  });
  it('ignores the session being edited', () => {
    assert.equal(findClashes({ ...existing[0], end: '09:00' }, existing).length, 0);
  });
});

describe('monthly sessions and pay', () => {
  it('counts weekdays in a month', () => {
    // November 2026 starts on a Sunday and has 30 days: 5 Sundays and 5 Mondays, 4 of the rest.
    const c = weekdayCounts(2026, 10);
    assert.equal(c[0], 5); assert.equal(c[1], 5); assert.equal(c[2], 4); assert.equal(c[6], 4);
  });
  it('turns a weekly timetable into a monthly count', () => {
    const week = [s({ day: 0 }), s({ day: 0, start: '09:00', end: '09:45' }), s({ day: 2 })];
    assert.equal(sessionsInMonth(week, 2026, 10), 14); // 2×5 Sundays + 1×4 Tuesdays
  });
  it('pays per working day, counting a day with two sessions once', () => {
    const week = [s({ day: 0 }), s({ day: 0, start: '09:00', end: '09:45' }), s({ day: 2 })];
    const days = workDaysInMonth(week, 2026, 10); // 5 Sundays + 4 Tuesdays
    assert.equal(days, 9);
    assert.equal(monthlyPay({ perDay: 400, currency: 'EGP' }, days).total, 3600);
    assert.equal(monthlyPay(undefined, 9).total, 0);
  });
});
