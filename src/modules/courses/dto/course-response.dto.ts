import { ApiProperty } from '@nestjs/swagger';

import { AuditMetadataWithActorsDto } from '../../../shared/dto/index.js';
import { Status } from '../../../types/common.type.js';
import { LevelRefDto } from '../../programs/dto/level-response.dto.js';
import { ProgramRefDto } from '../../programs/dto/program-response.dto.js';

export class CourseLevelDto extends LevelRefDto {
  @ApiProperty({ type: ProgramRefDto })
  program: ProgramRefDto;
}

export class CourseRefDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;
}

export class CourseDto extends CourseRefDto {
  @ApiProperty({ format: 'uuid' })
  levelId: string;

  @ApiProperty({ type: Number, nullable: true })
  totalSessions: number | null;

  @ApiProperty({ type: Number, nullable: true })
  sessionsPerWeek: number | null;

  @ApiProperty({ type: Number, nullable: true })
  sessionMinutes: number | null;

  @ApiProperty()
  sortOrder: number;

  @ApiProperty({ enum: Status, enumName: 'Status' })
  status: Status;

  @ApiProperty({ type: CourseLevelDto })
  level: CourseLevelDto;

  @ApiProperty({ type: AuditMetadataWithActorsDto })
  auditMetadata: AuditMetadataWithActorsDto;
}
