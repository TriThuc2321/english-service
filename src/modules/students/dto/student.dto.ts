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
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { PageOptionsDto } from '../../../shared/dto/index.js';
import { Gender, GuardianRelationship } from '../../../types/class.type.js';
import { Status } from '../../../types/common.type.js';
import { DATE_PATTERN } from '../../classes/dto/class.dto.js';
import { EDITABLE_STATUSES } from '../../programs/dto/program.dto.js';

export class GuardianInputDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Link an existing guardian (e.g. a sibling’s parent)',
  })
  @IsOptional()
  @IsUUID()
  guardianId?: string;

  @ApiPropertyOptional({ description: 'Required without guardianId' })
  @ValidateIf((g: GuardianInputDto) => !g.guardianId)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ description: 'Required without guardianId' })
  @ValidateIf((g: GuardianInputDto) => !g.guardianId)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiProperty({ enum: GuardianRelationship, enumName: 'GuardianRelationship' })
  @IsEnum(GuardianRelationship)
  relationship: GuardianRelationship;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CreateStudentDto {
  @ApiPropertyOptional({ description: 'Generated as HV000123 when omitted' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  firstName: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  lastName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2018-05-01' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'dateOfBirth must be YYYY-MM-DD' })
  dateOfBirth?: string | null;

  @ApiPropertyOptional({ enum: Gender, enumName: 'Gender', nullable: true })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  homeCampusId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string | null;

  @ApiPropertyOptional({
    type: [GuardianInputDto],
    description: 'On update, replaces every guardian link when present',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => GuardianInputDto)
  guardians?: GuardianInputDto[];
}

export class UpdateStudentDto extends PartialType(
  OmitType(CreateStudentDto, ['code', 'firstName'] as const),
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
  firstName?: string;

  @ApiPropertyOptional({ enum: EDITABLE_STATUSES, enumName: 'EditableStatus' })
  @IsOptional()
  @IsIn(EDITABLE_STATUSES)
  status?: Status.ACTIVE | Status.INACTIVE;
}

export class ListStudentsDto extends PageOptionsDto {
  @ApiPropertyOptional({
    description: 'Matches code, name, phone or a guardian’s phone',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  readonly search?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly homeCampusId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Students actively enrolled in this class',
  })
  @IsOptional()
  @IsUUID()
  readonly classId?: string;

  @ApiPropertyOptional({ enum: EDITABLE_STATUSES, enumName: 'EditableStatus' })
  @IsOptional()
  @IsIn(EDITABLE_STATUSES)
  readonly status?: Status.ACTIVE | Status.INACTIVE;
}
