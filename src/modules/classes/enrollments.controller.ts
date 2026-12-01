import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ErrorResponseDto } from '../../shared/dto/index.js';
import {
  AuthClient,
  type IRequestWithUser,
  PermissionAction,
  PermissionSubject,
} from '../../types/auth.type.js';
import { CheckPermissions } from '../auth/decorators/check-permissions.decorator.js';
import { Clients } from '../auth/decorators/clients.decorator.js';
import {
  EnrollmentDto,
  EnrollmentResultDto,
} from './dto/enrollment-response.dto.js';
import {
  TransferEnrollmentDto,
  UpdateEnrollmentDto,
} from './dto/enrollment.dto.js';
import { EnrollmentsService } from './enrollments.service.js';

@Clients(AuthClient.BO)
@ApiBearerAuth()
@Controller('enrollments')
@ApiTags('Classes')
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post(':id/transfer')
  @ApiOperation({
    summary: 'Move a student to another class',
    description:
      'Ends this enrollment as TRANSFERRED and opens a new one; CLASS_FULL is a warning',
  })
  @ApiCreatedResponse({ type: EnrollmentResultDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description:
      'SAME_CLASS, CLASS_NOT_OPEN, ALREADY_ENROLLED or ENROLLMENT_NOT_ACTIVE',
  })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.CLASS])
  transfer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferEnrollmentDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.enrollmentsService.transfer(id, dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Drop or complete an active enrollment' })
  @ApiOkResponse({ type: EnrollmentDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'ENROLLMENT_NOT_ACTIVE',
  })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.CLASS])
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEnrollmentDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.enrollmentsService.close(id, dto, req.user.id);
  }
}
