import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ClassEntity } from '../../entities/class.entity.js';
import { ClassTeachersService } from './class-teachers.service.js';
import { ClassesController } from './classes.controller.js';
import { ClassesService } from './classes.service.js';
import { EnrollmentsController } from './enrollments.controller.js';
import { EnrollmentsService } from './enrollments.service.js';

@Module({
  controllers: [ClassesController, EnrollmentsController],
  providers: [ClassesService, ClassTeachersService, EnrollmentsService],
  exports: [EnrollmentsService],
  imports: [TypeOrmModule.forFeature([ClassEntity])],
})
export class ClassesModule {}
