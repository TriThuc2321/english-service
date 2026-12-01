import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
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
import { ClassesService } from './classes.service.js';
import { ClassDto, ClassMutationResultDto } from './dto/class-response.dto.js';
import {
  CreateClassDto,
  ListClassesDto,
  ReplaceSchedulesDto,
  ReplaceTeachersDto,
  UpdateClassDto,
} from './dto/class.dto.js';
import {
  EnrollmentDto,
  EnrollmentResultDto,
} from './dto/enrollment-response.dto.js';
import { EnrollStudentDto, ListEnrollmentsDto } from './dto/enrollment.dto.js';
import { EnrollmentsService } from './enrollments.service.js';

@Clients(AuthClient.BO)
@ApiBearerAuth()
@Controller('classes')
@ApiTags('Classes')
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
export class ClassesController {
  constructor(
    private readonly classesService: ClassesService,
    private readonly enrollmentsService: EnrollmentsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List classes (paginated)' })
  @ApiPaginatedResponse(ClassDto)
  @CheckPermissions([PermissionAction.READ, PermissionSubject.CLASS])
  findAll(@Query() query: ListClassesDto) {
    return this.classesService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a class' })
  @ApiOkResponse({ type: ClassDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.READ, PermissionSubject.CLASS])
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.classesService.findById(id);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a class',
    description: 'Teacher time overlaps come back as warnings, not errors',
  })
  @ApiCreatedResponse({ type: ClassMutationResultDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.CREATE, PermissionSubject.CLASS])
  create(@Body() dto: CreateClassDto, @Req() req: IRequestWithUser) {
    return this.classesService.create(dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a class',
    description: 'Setting state FINISHED completes its active enrollments',
  })
  @ApiOkResponse({ type: ClassDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.CLASS])
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClassDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.classesService.update(id, dto, req.user.id);
  }

  @Put(':id/schedules')
  @ApiOperation({ summary: 'Replace the weekly schedule of a class' })
  @ApiOkResponse({ type: ClassMutationResultDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.CLASS])
  replaceSchedules(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceSchedulesDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.classesService.replaceSchedules(id, dto.schedules, req.user.id);
  }

  @Put(':id/teachers')
  @ApiOperation({ summary: 'Replace the teachers of a class' })
  @ApiOkResponse({ type: ClassMutationResultDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.CLASS])
  replaceTeachers(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceTeachersDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.classesService.replaceTeachers(id, dto.teachers, req.user.id);
  }

  @Get(':id/enrollments')
  @ApiOperation({ summary: 'List the enrollments of a class' })
  @ApiOkResponse({ type: [EnrollmentDto] })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.READ, PermissionSubject.CLASS])
  listEnrollments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListEnrollmentsDto,
  ) {
    return this.enrollmentsService.listByClass(id, query.state);
  }

  @Post(':id/enrollments')
  @ApiOperation({
    summary: 'Enroll a student',
    description:
      'A full class comes back as a CLASS_FULL warning, not an error',
  })
  @ApiCreatedResponse({ type: EnrollmentResultDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'CLASS_NOT_OPEN or ALREADY_ENROLLED',
  })
  @CheckPermissions([PermissionAction.CREATE, PermissionSubject.CLASS])
  enroll(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnrollStudentDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.enrollmentsService.enroll(id, dto, req.user.id);
  }

  @Delete()
  @ApiOperation({ summary: 'Soft-delete classes by ids' })
  @ApiOkResponse({ type: DeleteResultDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.DELETE, PermissionSubject.CLASS])
  deleteByIds(@Body() dto: DeleteByIdsDto, @Req() req: IRequestWithUser) {
    return this.classesService.deleteByIds(dto, req.user.id);
  }
}
