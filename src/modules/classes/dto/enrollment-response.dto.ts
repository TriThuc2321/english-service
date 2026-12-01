import { ApiProperty } from '@nestjs/swagger';

import { EnrollmentState } from '../../../types/class.type.js';
import { CourseRefDto } from '../../courses/dto/course-response.dto.js';
import { ClassRefDto } from './class-response.dto.js';
import { WarningDto } from './warning.dto.js';

export class EnrollmentClassDto extends ClassRefDto {
  @ApiProperty({ type: CourseRefDto })
  course: CourseRefDto;
}

export class EnrollmentStudentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty({ type: String, nullable: true })
  lastName: string | null;
}

export class EnrollmentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: EnrollmentState, enumName: 'EnrollmentState' })
  state: EnrollmentState;

  @ApiProperty({ example: '2026-12-01' })
  enrolledAt: string;

  @ApiProperty({ type: String, nullable: true })
  endedAt: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  transferredToId: string | null;

  @ApiProperty({ type: String, nullable: true })
  note: string | null;

  @ApiProperty({ type: EnrollmentClassDto })
  class: EnrollmentClassDto;

  @ApiProperty({ type: EnrollmentStudentDto })
  student: EnrollmentStudentDto;
}

export class EnrollmentResultDto {
  @ApiProperty({ type: EnrollmentDto })
  enrollment: EnrollmentDto;

  @ApiProperty({ type: [WarningDto] })
  warnings: WarningDto[];
}
