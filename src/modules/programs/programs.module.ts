import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Course } from '../../entities/course.entity.js';
import { Level } from '../../entities/level.entity.js';
import { Program } from '../../entities/program.entity.js';
import { LevelsController } from './levels.controller.js';
import { LevelsService } from './levels.service.js';
import { ProgramsController } from './programs.controller.js';
import { ProgramsService } from './programs.service.js';

@Module({
  controllers: [ProgramsController, LevelsController],
  providers: [ProgramsService, LevelsService],
  exports: [LevelsService],
  imports: [TypeOrmModule.forFeature([Program, Level, Course])],
})
export class ProgramsModule {}
