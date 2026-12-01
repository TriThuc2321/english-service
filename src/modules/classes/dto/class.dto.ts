import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { PageOptionsDto } from '../../../shared/dto/index.js';
import {
  ClassState,
  ClassTeacherRole,
  DeliveryMode,
} from '../../../types/class.type.js';
import { Status } from '../../../types/common.type.js';
import { EDITABLE_STATUSES } from '../../programs/dto/program.dto.js';

export const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ClassScheduleInputDto {
  @ApiProperty({ minimum: 1, maximum: 7, description: '1 = Monday' })
  @IsInt()
  @Min(1)
  @Max(7)
  weekday: number;

  @ApiProperty({ example: '18:00' })
  @Matches(TIME_PATTERN, { message: 'startTime must be HH:MM' })
  startTime: string;

  @ApiProperty({ example: '19:30' })
  @Matches(TIME_PATTERN, { message: 'endTime must be HH:MM' })
  endTime: string;
}

export class ClassTeacherInputDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  teacherId: string;

  @ApiProperty({ enum: ClassTeacherRole, enumName: 'ClassTeacherRole' })
  @IsEnum(ClassTeacherRole)
  role: ClassTeacherRole;
}

export class ReplaceSchedulesDto {
  @ApiProperty({ type: [ClassScheduleInputDto] })
  @IsArray()
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => ClassScheduleInputDto)
  schedules: ClassScheduleInputDto[];
}

export class ReplaceTeachersDto {
  @ApiProperty({ type: [ClassTeacherInputDto] })
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ClassTeacherInputDto)
  teachers: ClassTeacherInputDto[];
}

export class CreateClassDto {
  @ApiProperty({ example: 'Q1-MOVERS3-2612' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code: string;

  @ApiProperty({ example: 'Movers 3 — T3/T5 18:00' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  courseId: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Required for OFFLINE classes',
  })
  @IsOptional()
  @IsUUID()
  campusId?: string | null;

  @ApiProperty({ enum: DeliveryMode, enumName: 'DeliveryMode' })
  @IsEnum(DeliveryMode)
  deliveryMode: DeliveryMode;

  @ApiProperty({ example: '2026-12-01' })
  @Matches(DATE_PATTERN, { message: 'startDate must be YYYY-MM-DD' })
  startDate: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2027-01-31' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'endDate must be YYYY-MM-DD' })
  endDate?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'null = unlimited',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  capacity?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string | null;

  @ApiPropertyOptional({ type: [ClassScheduleInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => ClassScheduleInputDto)
  schedules?: ClassScheduleInputDto[];

  @ApiPropertyOptional({ type: [ClassTeacherInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ClassTeacherInputDto)
  teachers?: ClassTeacherInputDto[];
}

export class UpdateClassDto extends PartialType(
  OmitType(CreateClassDto, [
    'code',
    'name',
    'courseId',
    'deliveryMode',
    'startDate',
    'schedules',
    'teachers',
  ] as const),
) {
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ enum: DeliveryMode, enumName: 'DeliveryMode' })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(DeliveryMode)
  deliveryMode?: DeliveryMode;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @ValidateIf((_, value) => value !== undefined)
  @Matches(DATE_PATTERN, { message: 'startDate must be YYYY-MM-DD' })
  startDate?: string;

  @ApiPropertyOptional({ enum: ClassState, enumName: 'ClassState' })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(ClassState)
  state?: ClassState;

  @ApiPropertyOptional({ enum: EDITABLE_STATUSES, enumName: 'EditableStatus' })
  @IsOptional()
  @IsIn(EDITABLE_STATUSES)
  status?: Status.ACTIVE | Status.INACTIVE;
}

export class ListClassesDto extends PageOptionsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly campusId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly courseId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly teacherId?: string;

  @ApiPropertyOptional({ enum: ClassState, enumName: 'ClassState' })
  @IsOptional()
  @IsEnum(ClassState)
  readonly state?: ClassState;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Classes running on or after this date',
  })
  @IsOptional()
  @Matches(DATE_PATTERN)
  readonly from?: string;

  @ApiPropertyOptional({
    example: '2027-01-31',
    description: 'Classes starting on or before this date',
  })
  @IsOptional()
  @Matches(DATE_PATTERN)
  readonly to?: string;

  @ApiPropertyOptional({ description: 'Matches name or code' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  readonly search?: string;

  @ApiPropertyOptional({ enum: EDITABLE_STATUSES, enumName: 'EditableStatus' })
  @IsOptional()
  @IsIn(EDITABLE_STATUSES)
  readonly status?: Status.ACTIVE | Status.INACTIVE;
}
