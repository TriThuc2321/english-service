import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { corsConfig } from './configs/cors.config.js';
import { getDbOption, databaseConfig } from './configs/database.config.js';
import { validateEnv } from './configs/env.validation.js';
import { googleConfig } from './configs/google.config.js';
import { jwtConfig } from './configs/jwt.config.js';
import { mailConfig } from './configs/mail.config.js';
import { storageConfig } from './configs/storage.config.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { JwtAuthGuard } from './modules/auth/guards/jwt.guard.js';
import { PermissionGuard } from './modules/auth/guards/permission.guard.js';
import { CampusModule } from './modules/campus/campus.module.js';
import { ClassesModule } from './modules/classes/classes.module.js';
import { CoursesModule } from './modules/courses/courses.module.js';
import { GradingModule } from './modules/grading/grading.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { ParagraphsModule } from './modules/paragraphs/paragraphs.module.js';
import { PassagesModule } from './modules/passages/passages.module.js';
import { PermissionsModule } from './modules/permissions/permissions.module.js';
import { ProgramsModule } from './modules/programs/programs.module.js';
import { QuestionGroupsModule } from './modules/question-groups/question-groups.module.js';
import { QuestionsModule } from './modules/questions/questions.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { StudentAttemptsModule } from './modules/student-attempts/student-attempts.module.js';
import { StudentTestsModule } from './modules/student-tests/student-tests.module.js';
import { StudentsModule } from './modules/students/students.module.js';
import { TestImportModule } from './modules/test-import/test-import.module.js';
import { TestPartsModule } from './modules/test-parts/test-parts.module.js';
import { TestSectionsModule } from './modules/test-sections/test-sections.module.js';
import { TestsModule } from './modules/tests/tests.module.js';
import { CaslModule } from './shared/casl/casl.module.js';
import { ThrottleGuard } from './shared/throttle/throttle.guard.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        databaseConfig,
        googleConfig,
        corsConfig,
        jwtConfig,
        storageConfig,
        mailConfig,
      ],
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        ...getDbOption(configService),
        retryAttempts: 1,
      }),
    }),
    AuthModule,
    RolesModule,
    PermissionsModule,
    PassagesModule,
    ParagraphsModule,
    TestsModule,
    StudentAttemptsModule,
    GradingModule,
    StudentTestsModule,
    TestSectionsModule,
    TestPartsModule,
    QuestionGroupsModule,
    QuestionsModule,
    TestImportModule,
    MediaModule,
    CampusModule,
    ProgramsModule,
    CoursesModule,
    ClassesModule,
    StudentsModule,
    CaslModule,
  ],
  controllers: [],
  providers: [
    { provide: APP_GUARD, useClass: ThrottleGuard },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
  ],
})
export class AppModule {}
