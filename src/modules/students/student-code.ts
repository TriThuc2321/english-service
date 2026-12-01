export const generateStudentCode = (seq: number) =>
  `HV${String(seq).padStart(6, '0')}`;
