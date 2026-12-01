import { findTeacherOverlaps } from './teacher-overlap.js';

const range = { startDate: '2026-12-01', endDate: '2027-01-31' };
const slot = (weekday: number, startTime: string, endTime: string) => ({
  weekday,
  startTime,
  endTime,
});

describe('findTeacherOverlaps', () => {
  it('returns classes with an overlapping slot in an overlapping date range', () => {
    expect(
      findTeacherOverlaps(
        [slot(2, '18:00', '19:30')],
        [{ classCode: 'C2', ...range, slots: [slot(2, '19:00', '20:00')] }],
        range,
      ),
    ).toEqual(['C2']);
  });

  it('does not warn for touching slots or disjoint date ranges', () => {
    expect(
      findTeacherOverlaps(
        [slot(2, '18:00:00', '19:30:00')],
        [
          {
            classCode: 'TOUCH',
            ...range,
            slots: [slot(2, '19:30:00', '21:00:00')],
          },
          {
            classCode: 'BEFORE',
            startDate: '2026-09-01',
            endDate: '2026-11-30',
            slots: [slot(2, '18:00:00', '19:30:00')],
          },
        ],
        range,
      ),
    ).toEqual([]);
  });

  it('ignores other weekdays', () => {
    expect(
      findTeacherOverlaps(
        [slot(2, '18:00', '19:30')],
        [{ classCode: 'C2', ...range, slots: [slot(4, '18:00', '19:30')] }],
        range,
      ),
    ).toEqual([]);
  });

  it('treats a null endDate as open-ended on either side', () => {
    expect(
      findTeacherOverlaps(
        [slot(6, '08:00', '09:30')],
        [
          {
            classCode: 'OPEN',
            startDate: '2026-01-01',
            endDate: null,
            slots: [slot(6, '09:00', '10:00')],
          },
        ],
        { startDate: '2027-05-01', endDate: null },
      ),
    ).toEqual(['OPEN']);
  });

  it('lists each overlapping class once', () => {
    expect(
      findTeacherOverlaps(
        [slot(2, '18:00', '19:30'), slot(4, '18:00', '19:30')],
        [
          {
            classCode: 'C2',
            ...range,
            slots: [slot(2, '18:00', '19:30'), slot(4, '18:00', '19:30')],
          },
        ],
        range,
      ),
    ).toEqual(['C2']);
  });
});
