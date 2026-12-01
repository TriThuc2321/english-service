import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { PageOptionsDto } from '../../../shared/dto/index.js';
import { Status } from '../../../types/common.type.js';
import { EDITABLE_STATUSES } from '../../programs/dto/program.dto.js';

export class CreateCourseDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  levelId: string;

  @ApiProperty({ example: 'MOVERS_3' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code: string;

  @ApiProperty({ example: 'Movers 3' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'null = flexible',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  totalSessions?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(14)
  sessionsPerWeek?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 90 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  sessionMinutes?: number | null;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

export class UpdateCourseDto extends PartialType(
  OmitType(CreateCourseDto, ['levelId', 'code', 'name'] as const),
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

  @ApiPropertyOptional({ enum: EDITABLE_STATUSES, enumName: 'EditableStatus' })
  @IsOptional()
  @IsIn(EDITABLE_STATUSES)
  status?: Status.ACTIVE | Status.INACTIVE;
}

export class ListCoursesDto extends PageOptionsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly levelId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly programId?: string;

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
