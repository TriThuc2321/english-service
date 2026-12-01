import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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

import { ApiPaginatedResponse } from '../../shared/decorators/api-paginated-response.decorator.js';
import {
  DeleteByIdsDto,
  DeleteResultDto,
  ErrorResponseDto,
} from '../../shared/dto/index.js';
import {
  AuthClient,
  type IRequestWithUser,
  PermissionAction,
  PermissionSubject,
} from '../../types/auth.type.js';
import { CheckPermissions } from '../auth/decorators/check-permissions.decorator.js';
import { Clients } from '../auth/decorators/clients.decorator.js';
import { ProgramDto } from './dto/program-response.dto.js';
import {
  CreateProgramDto,
  ListProgramsDto,
  UpdateProgramDto,
} from './dto/program.dto.js';
import { ProgramsService } from './programs.service.js';

@Clients(AuthClient.BO)
@ApiBearerAuth()
@Controller('programs')
@ApiTags('Programs')
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
export class ProgramsController {
  constructor(private readonly service: ProgramsService) {}

  @Get()
  @ApiOperation({ summary: 'List programs (paginated)' })
  @ApiPaginatedResponse(ProgramDto)
  @CheckPermissions([PermissionAction.READ, PermissionSubject.PROGRAM])
  findAll(@Query() query: ListProgramsDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a program' })
  @ApiOkResponse({ type: ProgramDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.READ, PermissionSubject.PROGRAM])
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a program' })
  @ApiCreatedResponse({ type: ProgramDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.CREATE, PermissionSubject.PROGRAM])
  create(@Body() dto: CreateProgramDto, @Req() req: IRequestWithUser) {
    return this.service.create(dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a program' })
  @ApiOkResponse({ type: ProgramDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.PROGRAM])
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProgramDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.service.update(id, dto, req.user.id);
  }

  @Delete()
  @ApiOperation({ summary: 'Soft-delete programs by ids' })
  @ApiOkResponse({ type: DeleteResultDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.DELETE, PermissionSubject.PROGRAM])
  deleteByIds(@Body() dto: DeleteByIdsDto, @Req() req: IRequestWithUser) {
    return this.service.deleteByIds(dto, req.user.id);
  }
}
