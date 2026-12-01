import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ClassEntity } from '../../entities/class.entity.js';
import { ClassTeachersService } from './class-teachers.service.js';
import { ClassesController } from './classes.controller.js';
import { ClassesService } from './classes.service.js';

@Module({
  controllers: [ClassesController],
  providers: [ClassesService, ClassTeachersService],
  imports: [TypeOrmModule.forFeature([ClassEntity])],
})
export class ClassesModule {}
