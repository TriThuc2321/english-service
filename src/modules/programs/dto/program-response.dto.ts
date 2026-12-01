import { ApiProperty } from '@nestjs/swagger';

import { AuditMetadataWithActorsDto } from '../../../shared/dto/index.js';
import { Status } from '../../../types/common.type.js';

export class ProgramRefDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;
}

export class ProgramDto extends ProgramRefDto {
  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty()
  sortOrder: number;

  @ApiProperty({ enum: Status, enumName: 'Status' })
  status: Status;

  @ApiProperty({ type: AuditMetadataWithActorsDto })
  auditMetadata: AuditMetadataWithActorsDto;
}
