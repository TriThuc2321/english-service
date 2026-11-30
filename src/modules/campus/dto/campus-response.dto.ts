import { ApiProperty } from '@nestjs/swagger';

import { AuditMetadataWithActorsDto } from '../../../shared/dto/index.js';
import { Status } from '../../../types/common.type.js';

export class CampusDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ type: String, nullable: true })
  address: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone: string | null;

  @ApiProperty({ enum: Status, enumName: 'Status' })
  status: Status;

  @ApiProperty({ type: AuditMetadataWithActorsDto })
  auditMetadata: AuditMetadataWithActorsDto;
}
