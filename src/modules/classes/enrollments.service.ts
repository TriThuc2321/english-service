import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager, In, Not } from 'typeorm';

import type {
  EnrollmentDto,
  EnrollmentResultDto,
} from './dto/enrollment-response.dto.js';
import type {
  EnrollStudentDto,
  TransferEnrollmentDto,
  UpdateEnrollmentDto,
} from './dto/enrollment.dto.js';

import { ClassEnrollment } from '../../entities/class-enrollment.entity.js';
import { ClassEntity } from '../../entities/class.entity.js';
import { Student } from '../../entities/student.entity.js';
import { auditCreate, auditUpdate } from '../../shared/db/audit-actors.js';
import {
  conflict,
  isUniqueViolation,
  notFound,
} from '../../shared/errors/http-errors.js';
import { ClassState, EnrollmentState } from '../../types/class.type.js';
import { Status } from '../../types/common.type.js';
import { ClassWarningCode, type WarningDto } from './dto/warning.dto.js';

const CLOSED_STATES = [ClassState.FINISHED, ClassState.CANCELLED];
const TODAY = () => 'CURRENT_DATE';

@Injectable()
export class EnrollmentsService {
  constructor(@InjectDataSource() private dataSource: DataSource) {}

  async enroll(
    classId: string,
    dto: EnrollStudentDto,
    actorId: string,
  ): Promise<EnrollmentResultDto> {
    const { id, warnings } = await this.dataSource.transaction(async (m) => {
      const [cls] = await this.lockClasses(m, [classId]);
      return this.insert(m, cls, dto, actorId);
    });
    return { enrollment: await this.findById(id), warnings };
  }

  async transfer(
    id: string,
    { classId, date }: TransferEnrollmentDto,
    actorId: string,
  ): Promise<EnrollmentResultDto> {
    const created = await this.dataSource.transaction(async (m) => {
      const current = await this.findEnrollment(m, id);
      if (current.classId === classId) {
        throw conflict('SAME_CLASS', 'The student is already in this class');
      }
      const classes = await this.lockClasses(m, [current.classId, classId]);
      const target = classes.find((c) => c.id === classId)!;
      const active = await this.lockActive(m, id);

      const next = await this.insert(
        m,
        target,
        { studentId: active.studentId, enrolledAt: date },
        actorId,
      );
      await m.update(ClassEnrollment, id, {
        state: EnrollmentState.TRANSFERRED,
        endedAt: date ?? TODAY,
        transferredToId: next.id,
        auditMetadata: auditUpdate(actorId),
      });
      return next;
    });
    return {
      enrollment: await this.findById(created.id),
      warnings: created.warnings,
    };
  }

  async close(id: string, dto: UpdateEnrollmentDto, actorId: string) {
    await this.dataSource.transaction(async (m) => {
      await this.lockActive(m, id);
      await m.update(ClassEnrollment, id, {
        state: dto.state,
        endedAt: dto.endedAt ?? TODAY,
        ...(dto.note !== undefined && { note: dto.note }),
        auditMetadata: auditUpdate(actorId),
      });
    });
    return this.findById(id);
  }

  async listByClass(classId: string, state?: EnrollmentState) {
    const exists = await this.dataSource
      .getRepository(ClassEntity)
      .existsBy({ id: classId, status: Not(Status.DELETED) });
    if (!exists) {
      throw notFound('CLASS_NOT_FOUND', `Class ${classId} not found`);
    }
    const qb = this.query().where('e.classId = :classId', { classId });
    if (state) {
      qb.andWhere('e.state = :state', { state });
    }
    const rows = await qb
      .orderBy('e.enrolledAt', 'ASC')
      .addOrderBy('student.firstName', 'ASC')
      .getMany();
    return rows.map(toDto);
  }

  async listByStudent(studentId: string): Promise<EnrollmentDto[]> {
    const rows = await this.query()
      .where('e.studentId = :studentId', { studentId })
      .orderBy('e.enrolledAt', 'DESC')
      .addOrderBy('e.auditMetadata.createdAt', 'DESC')
      .getMany();
    return rows.map(toDto);
  }

  async findById(id: string): Promise<EnrollmentDto> {
    const row = await this.query().where('e.id = :id', { id }).getOne();
    if (!row) {
      throw notFound('ENROLLMENT_NOT_FOUND', `Enrollment ${id} not found`);
    }
    return toDto(row);
  }

  private query() {
    return this.dataSource
      .getRepository(ClassEnrollment)
      .createQueryBuilder('e')
      .innerJoin('e.class', 'cl')
      .innerJoin('cl.course', 'course')
      .innerJoin('e.student', 'student')
      .select([
        'e.id',
        'e.state',
        'e.enrolledAt',
        'e.endedAt',
        'e.transferredToId',
        'e.note',
        'e.auditMetadata.createdAt',
        'cl.id',
        'cl.code',
        'cl.name',
        'course.id',
        'course.code',
        'course.name',
        'student.id',
        'student.code',
        'student.firstName',
        'student.lastName',
      ]);
  }

  private async insert(
    m: EntityManager,
    cls: ClassEntity,
    dto: EnrollStudentDto,
    actorId: string,
  ): Promise<{ id: string; warnings: WarningDto[] }> {
    if (CLOSED_STATES.includes(cls.state)) {
      throw conflict('CLASS_NOT_OPEN', `Class ${cls.code} is ${cls.state}`);
    }
    // FOR SHARE so a concurrent student delete waits for this enrollment and sees it.
    const student = await m
      .createQueryBuilder(Student, 's')
      .setLock('pessimistic_read')
      .where({ id: dto.studentId, status: Not(Status.DELETED) })
      .getOne();
    if (!student) {
      throw notFound('STUDENT_NOT_FOUND', `Student ${dto.studentId} not found`);
    }
    const duplicate = await m.existsBy(ClassEnrollment, {
      classId: cls.id,
      studentId: dto.studentId,
      state: EnrollmentState.ACTIVE,
    });
    if (duplicate) {
      throw alreadyEnrolled();
    }

    let id: string;
    try {
      const result = await m.insert(ClassEnrollment, {
        classId: cls.id,
        studentId: dto.studentId,
        enrolledAt: dto.enrolledAt ?? TODAY,
        note: dto.note ?? null,
        auditMetadata: auditCreate(actorId),
      });
      id = result.identifiers[0].id as string;
    } catch (err) {
      if (isUniqueViolation(err, 'uq_class_enrollments_active')) {
        throw alreadyEnrolled();
      }
      throw err;
    }

    const warnings: WarningDto[] = [];
    if (cls.capacity != null) {
      const count = await m.countBy(ClassEnrollment, {
        classId: cls.id,
        state: EnrollmentState.ACTIVE,
      });
      if (count > cls.capacity) {
        warnings.push({
          code: ClassWarningCode.CLASS_FULL,
          message: `Class ${cls.code} now has ${count} students for ${cls.capacity} places`,
        });
      }
    }
    return { id, warnings };
  }

  // Locked in id order so two opposite transfers can't deadlock.
  private async lockClasses(m: EntityManager, ids: string[]) {
    const classes = await m
      .createQueryBuilder(ClassEntity, 'cl')
      .setLock('pessimistic_write')
      .where({ id: In(ids), status: Not(Status.DELETED) })
      .orderBy('cl.id', 'ASC')
      .getMany();
    const missing = ids.find((id) => !classes.some((c) => c.id === id));
    if (missing) {
      throw notFound('CLASS_NOT_FOUND', `Class ${missing} not found`);
    }
    return classes;
  }

  private async findEnrollment(m: EntityManager, id: string) {
    const enrollment = await m.findOneBy(ClassEnrollment, { id });
    if (!enrollment) {
      throw notFound('ENROLLMENT_NOT_FOUND', `Enrollment ${id} not found`);
    }
    return enrollment;
  }

  private async lockActive(m: EntityManager, id: string) {
    const enrollment = await m
      .createQueryBuilder(ClassEnrollment, 'e')
      .setLock('pessimistic_write')
      .where({ id })
      .getOne();
    if (!enrollment) {
      throw notFound('ENROLLMENT_NOT_FOUND', `Enrollment ${id} not found`);
    }
    if (enrollment.state !== EnrollmentState.ACTIVE) {
      throw conflict(
        'ENROLLMENT_NOT_ACTIVE',
        `This enrollment is already ${enrollment.state}`,
      );
    }
    return enrollment;
  }
}

const alreadyEnrolled = () =>
  conflict('ALREADY_ENROLLED', 'The student is already in this class');

const toDto = (e: ClassEnrollment): EnrollmentDto => ({
  id: e.id,
  state: e.state,
  enrolledAt: e.enrolledAt,
  endedAt: e.endedAt ?? null,
  transferredToId: e.transferredToId ?? null,
  note: e.note ?? null,
  class: {
    id: e.class.id,
    code: e.class.code,
    name: e.class.name,
    course: {
      id: e.class.course.id,
      code: e.class.course.code,
      name: e.class.course.name,
    },
  },
  student: {
    id: e.student.id,
    code: e.student.code,
    firstName: e.student.firstName,
    lastName: e.student.lastName ?? null,
  },
});
