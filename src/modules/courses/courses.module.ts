import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ClassEntity } from '../../entities/class.entity.js';
import { Course } from '../../entities/course.entity.js';
import { ProgramsModule } from '../programs/programs.module.js';
import { CoursesController } from './courses.controller.js';
import { CoursesService } from './courses.service.js';

@Module({
  controllers: [CoursesController],
  providers: [CoursesService],
  imports: [TypeOrmModule.forFeature([Course, ClassEntity]), ProgramsModule],
})
export class CoursesModule {}
