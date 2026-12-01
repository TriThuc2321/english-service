import { ApiProperty } from '@nestjs/swagger';

import { AuditMetadataWithActorsDto } from '../../../shared/dto/index.js';
import {
  ClassState,
  ClassTeacherRole,
  DeliveryMode,
} from '../../../types/class.type.js';
import { Status } from '../../../types/common.type.js';
import { CourseRefDto } from '../../courses/dto/course-response.dto.js';
import { WarningDto } from './warning.dto.js';

export class ClassCourseDto extends CourseRefDto {
  @ApiProperty({ type: Number, nullable: true })
  totalSessions: number | null;
}

export class ClassCampusDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;
}

export class ClassScheduleDto {
  @ApiProperty()
  weekday: number;

  @ApiProperty({ example: '18:00:00' })
  startTime: string;

  @ApiProperty({ example: '19:30:00' })
  endTime: string;
}

export class ClassTeacherDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty({ type: String, nullable: true })
  lastName: string | null;

  @ApiProperty({ type: String, nullable: true })
  email: string | null;

  @ApiProperty({ enum: ClassTeacherRole, enumName: 'ClassTeacherRole' })
  role: ClassTeacherRole;
}

export class ClassRefDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;
}

export class ClassDto extends ClassRefDto {
  @ApiProperty({ enum: DeliveryMode, enumName: 'DeliveryMode' })
  deliveryMode: DeliveryMode;

  @ApiProperty({ example: '2026-12-01' })
  startDate: string;

  @ApiProperty({ type: String, nullable: true })
  endDate: string | null;

  @ApiProperty({ type: Number, nullable: true })
  capacity: number | null;

  @ApiProperty({ enum: ClassState, enumName: 'ClassState' })
  state: ClassState;

  @ApiProperty({ type: String, nullable: true })
  note: string | null;

  @ApiProperty({ enum: Status, enumName: 'Status' })
  status: Status;

  @ApiProperty({ type: ClassCourseDto })
  course: ClassCourseDto;

  @ApiProperty({ type: ClassCampusDto, nullable: true })
  campus: ClassCampusDto | null;

  @ApiProperty({ type: [ClassScheduleDto] })
  schedules: ClassScheduleDto[];

  @ApiProperty({ type: [ClassTeacherDto] })
  teachers: ClassTeacherDto[];

  @ApiProperty()
  activeEnrollmentCount: number;

  @ApiProperty({ type: AuditMetadataWithActorsDto })
  auditMetadata: AuditMetadataWithActorsDto;
}

export class ClassMutationResultDto {
  @ApiProperty({ type: ClassDto })
  class: ClassDto;

  @ApiProperty({ type: [WarningDto] })
  warnings: WarningDto[];
}
