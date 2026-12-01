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
import { EnrollmentDto } from '../classes/dto/enrollment-response.dto.js';
import { EnrollmentsService } from '../classes/enrollments.service.js';
import { StudentDto } from './dto/student-response.dto.js';
import {
  CreateStudentDto,
  ListStudentsDto,
  UpdateStudentDto,
} from './dto/student.dto.js';
import { StudentsService } from './students.service.js';

@Clients(AuthClient.BO)
@ApiBearerAuth()
@Controller('students')
@ApiTags('Students')
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly enrollmentsService: EnrollmentsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List students (paginated)' })
  @ApiPaginatedResponse(StudentDto)
  @CheckPermissions([PermissionAction.READ, PermissionSubject.STUDENT])
  findAll(@Query() query: ListStudentsDto) {
    return this.studentsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a student' })
  @ApiOkResponse({ type: StudentDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.READ, PermissionSubject.STUDENT])
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.studentsService.findById(id);
  }

  @Get(':id/enrollments')
  @ApiOperation({ summary: 'Enrollment history of a student, newest first' })
  @ApiOkResponse({ type: [EnrollmentDto] })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.READ, PermissionSubject.STUDENT])
  async enrollments(@Param('id', ParseUUIDPipe) id: string) {
    await this.studentsService.assertExists(id);
    return this.enrollmentsService.listByStudent(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a student with guardians' })
  @ApiCreatedResponse({ type: StudentDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.CREATE, PermissionSubject.STUDENT])
  create(@Body() dto: CreateStudentDto, @Req() req: IRequestWithUser) {
    return this.studentsService.create(dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a student' })
  @ApiOkResponse({ type: StudentDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @CheckPermissions([PermissionAction.UPDATE, PermissionSubject.STUDENT])
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentDto,
    @Req() req: IRequestWithUser,
  ) {
    return this.studentsService.update(id, dto, req.user.id);
  }

  @Delete()
  @ApiOperation({ summary: 'Soft-delete students by ids' })
  @ApiOkResponse({ type: DeleteResultDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'STUDENT_IN_USE',
  })
  @CheckPermissions([PermissionAction.DELETE, PermissionSubject.STUDENT])
  deleteByIds(@Body() dto: DeleteByIdsDto, @Req() req: IRequestWithUser) {
    return this.studentsService.deleteByIds(dto, req.user.id);
  }
}
