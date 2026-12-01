import { ApiProperty } from '@nestjs/swagger';

export enum ClassWarningCode {
  CLASS_FULL = 'CLASS_FULL',
  TEACHER_OVERLAP = 'TEACHER_OVERLAP',
}

export class WarningDto {
  @ApiProperty({ enum: ClassWarningCode, enumName: 'ClassWarningCode' })
  code: ClassWarningCode;

  @ApiProperty()
  message: string;
}
