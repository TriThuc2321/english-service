import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Campus } from '../../entities/campus.entity.js';
import { CampusController } from './campus.controller.js';
import { CampusService } from './campus.service.js';

@Module({
  controllers: [CampusController],
  providers: [CampusService],
  exports: [CampusService],
  imports: [TypeOrmModule.forFeature([Campus])],
})
export class CampusModule {}
