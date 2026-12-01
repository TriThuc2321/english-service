import { ApiProperty } from '@nestjs/swagger';

import { AuditMetadataWithActorsDto } from '../../../shared/dto/index.js';
import { Gender, GuardianRelationship } from '../../../types/class.type.js';
import { Status } from '../../../types/common.type.js';
import { ClassCampusDto } from '../../classes/dto/class-response.dto.js';

export class StudentGuardianDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  fullName: string;

  @ApiProperty()
  phone: string;

  @ApiProperty({ type: String, nullable: true })
  email: string | null;

  @ApiProperty({ enum: GuardianRelationship, enumName: 'GuardianRelationship' })
  relationship: GuardianRelationship;

  @ApiProperty()
  isPrimary: boolean;
}

export class StudentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty({ type: String, nullable: true })
  lastName: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2018-05-01' })
  dateOfBirth: string | null;

  @ApiProperty({ enum: Gender, enumName: 'Gender', nullable: true })
  gender: Gender | null;

  @ApiProperty({ type: String, nullable: true })
  phone: string | null;

  @ApiProperty({ type: String, nullable: true })
  email: string | null;

  @ApiProperty({ type: String, nullable: true })
  note: string | null;

  @ApiProperty({ enum: Status, enumName: 'Status' })
  status: Status;

  @ApiProperty({ description: 'Linked to a login account (student app)' })
  hasAccount: boolean;

  @ApiProperty({ type: ClassCampusDto, nullable: true })
  homeCampus: ClassCampusDto | null;

  @ApiProperty({ type: [StudentGuardianDto] })
  guardians: StudentGuardianDto[];

  @ApiProperty({ type: AuditMetadataWithActorsDto })
  auditMetadata: AuditMetadataWithActorsDto;
}
