import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

import { EnrollmentState } from '../../../types/class.type.js';
import { DATE_PATTERN } from './class.dto.js';

const CLOSING_STATES = [
  EnrollmentState.DROPPED,
  EnrollmentState.COMPLETED,
] as const;

export class EnrollStudentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  studentId: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Defaults to today',
  })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'enrolledAt must be YYYY-MM-DD' })
  enrolledAt?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string | null;
}

export class TransferEnrollmentDto {
  @ApiProperty({ format: 'uuid', description: 'Target class' })
  @IsUUID()
  classId: string;

  @ApiPropertyOptional({
    example: '2026-12-15',
    description: 'Defaults to today',
  })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  date?: string;
}

export class UpdateEnrollmentDto {
  @ApiProperty({ enum: CLOSING_STATES, enumName: 'EnrollmentClosingState' })
  @IsIn(CLOSING_STATES)
  state: EnrollmentState.DROPPED | EnrollmentState.COMPLETED;

  @ApiPropertyOptional({
    example: '2026-12-10',
    description: 'Defaults to today',
  })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'endedAt must be YYYY-MM-DD' })
  endedAt?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string | null;
}

export class ListEnrollmentsDto {
  @ApiPropertyOptional({ enum: EnrollmentState, enumName: 'EnrollmentState' })
  @IsOptional()
  @IsEnum(EnrollmentState)
  readonly state?: EnrollmentState;
}
