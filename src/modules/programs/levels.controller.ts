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
import { LevelDto } from './dto/level-response.dto.js';
import {
  CreateLevelDto,
  ListLevelsDto,
  UpdateLevelDto,
} from './dto/level.dto.js';
import { LevelsService } from './levels.service.js';

@Clients(AuthClient.BO)
@ApiBearerAuth()
@Controller('levels')
@ApiTags('Levels')
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
export class LevelsController {
  constructor(private readonly service: LevelsService) {}

  @Get()
  @ApiOperation({ summary: 'List levels (paginated)' })
  @ApiPaginatedResponse(LevelDto)
  @CheckPermissions([PermissionAction.READ, PermissionSubject.LEVEL])
  findAll(@Query() query: ListLevelsDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a level' })
  @ApiOkResponse({ type: LevelDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.READ, PermissionSubject.LEVEL])
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a level' })
  @ApiCreatedResponse({ type: LevelDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.CREATE, PermissionSubject.LEVEL])
  create(@Body() dto: CreateLevelDto, @Req() req: IRequestWithUser) {
    return this.service.create(dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a level' })
  @ApiOkResponse({ type: LevelDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.LEVEL])
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLevelDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.service.update(id, dto, req.user.id);
  }

  @Delete()
  @ApiOperation({ summary: 'Soft-delete levels by ids' })
  @ApiOkResponse({ type: DeleteResultDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.DELETE, PermissionSubject.LEVEL])
  deleteByIds(@Body() dto: DeleteByIdsDto, @Req() req: IRequestWithUser) {
    return this.service.deleteByIds(dto, req.user.id);
  }
}
