import { ApiProperty } from '@nestjs/swagger';

import { AuditMetadataWithActorsDto } from '../../../shared/dto/index.js';
import { Status } from '../../../types/common.type.js';
import { ProgramRefDto } from './program-response.dto.js';

export class LevelRefDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;
}

export class LevelDto extends LevelRefDto {
  @ApiProperty({ format: 'uuid' })
  programId: string;

  @ApiProperty({ type: Number, nullable: true })
  minAge: number | null;

  @ApiProperty({ type: Number, nullable: true })
  maxAge: number | null;

  @ApiProperty()
  sortOrder: number;

  @ApiProperty({ enum: Status, enumName: 'Status' })
  status: Status;

  @ApiProperty({ type: ProgramRefDto })
  program: ProgramRefDto;

  @ApiProperty({ type: AuditMetadataWithActorsDto })
  auditMetadata: AuditMetadataWithActorsDto;
}
