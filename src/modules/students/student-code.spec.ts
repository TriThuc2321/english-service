import { generateStudentCode } from './student-code.js';

describe('generateStudentCode', () => {
  it('pads the sequence to six digits after HV', () => {
    expect(generateStudentCode(123)).toBe('HV000123');
  });

  it('keeps longer sequences intact', () => {
    expect(generateStudentCode(1234567)).toBe('HV1234567');
  });
});
