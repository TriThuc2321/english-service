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
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { PageOptionsDto } from '../../../shared/dto/index.js';
import { Status } from '../../../types/common.type.js';

export const EDITABLE_STATUSES = [Status.ACTIVE, Status.INACTIVE] as const;

export class CreateProgramDto {
  @ApiProperty({ example: 'KIDS' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code: string;

  @ApiProperty({ example: 'Tiếng Anh thiếu nhi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

export class UpdateProgramDto extends PartialType(
  OmitType(CreateProgramDto, ['code', 'name'] as const),
) {
  @ApiPropertyOptional({ example: 'KIDS' })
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

export class ListProgramsDto extends PageOptionsDto {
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
