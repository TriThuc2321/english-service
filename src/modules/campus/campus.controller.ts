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
import { DeleteResultDto, ErrorResponseDto } from '../../shared/dto/index.js';
import {
  AuthClient,
  type IRequestWithUser,
  PermissionAction,
  PermissionSubject,
} from '../../types/auth.type.js';
import { CheckPermissions } from '../auth/decorators/check-permissions.decorator.js';
import { Clients } from '../auth/decorators/clients.decorator.js';
import { CampusService } from './campus.service.js';
import { CampusDto } from './dto/campus-response.dto.js';
import {
  CreateCampusDto,
  DeleteCampusesDto,
  ListCampusesDto,
  UpdateCampusDto,
} from './dto/campus.dto.js';

@Clients(AuthClient.BO)
@ApiBearerAuth()
@Controller('campuses')
@ApiTags('Campuses')
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
export class CampusController {
  constructor(private readonly campusService: CampusService) {}

  @Get()
  @ApiOperation({ summary: 'List campuses (paginated)' })
  @ApiPaginatedResponse(CampusDto)
  @CheckPermissions([PermissionAction.READ, PermissionSubject.CAMPUS])
  findAll(@Query() query: ListCampusesDto) {
    return this.campusService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a campus' })
  @ApiOkResponse({ type: CampusDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.READ, PermissionSubject.CAMPUS])
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.campusService.findById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a campus' })
  @ApiCreatedResponse({ type: CampusDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.CREATE, PermissionSubject.CAMPUS])
  create(@Body() dto: CreateCampusDto, @Req() req: IRequestWithUser) {
    return this.campusService.create(dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a campus' })
  @ApiOkResponse({ type: CampusDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.CAMPUS])
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampusDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.campusService.update(id, dto, req.user.id);
  }

  @Delete()
  @ApiOperation({ summary: 'Soft-delete campuses by ids' })
  @ApiOkResponse({ type: DeleteResultDto })
  @CheckPermissions([PermissionAction.DELETE, PermissionSubject.CAMPUS])
  deleteByIds(@Body() dto: DeleteCampusesDto, @Req() req: IRequestWithUser) {
    return this.campusService.deleteByIds(dto, req.user.id);
  }
}
