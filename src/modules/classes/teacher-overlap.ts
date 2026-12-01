export interface ISlot {
  weekday: number;
  startTime: string;
  endTime: string;
}

export interface IDateRange {
  startDate: string;
  endDate: string | null;
}

export interface IScheduledClass extends IDateRange {
  classCode: string;
  slots: ISlot[];
}

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

const datesOverlap = (a: IDateRange, b: IDateRange) =>
  (a.endDate === null || b.startDate <= a.endDate) &&
  (b.endDate === null || a.startDate <= b.endDate);

const slotsOverlap = (a: ISlot, b: ISlot) =>
  a.weekday === b.weekday &&
  minutes(a.startTime) < minutes(b.endTime) &&
  minutes(b.startTime) < minutes(a.endTime);

export function findTeacherOverlaps(
  slots: ISlot[],
  others: IScheduledClass[],
  range: IDateRange,
): string[] {
  return others
    .filter(
      (other) =>
        datesOverlap(range, other) &&
        slots.some((s) => other.slots.some((o) => slotsOverlap(s, o))),
    )
    .map((other) => other.classCode);
}
