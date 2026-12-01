import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddClassManagement1796097558342 implements MigrationInterface {
  name = 'AddClassManagement1796097558342';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "class_schedules" (
                "class_schedule_id" SERIAL NOT NULL,
                "class_id" uuid NOT NULL,
                "weekday" smallint NOT NULL,
                "start_time" TIME NOT NULL,
                "end_time" TIME NOT NULL,
                CONSTRAINT "chk_class_schedules_weekday" CHECK (
                    "weekday" BETWEEN 1 AND 7
                ),
                CONSTRAINT "chk_class_schedules_time" CHECK ("end_time" > "start_time"),
                CONSTRAINT "PK_1d2c6962a6868d4770cf207a749" PRIMARY KEY ("class_schedule_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_class_schedules_class_id" ON "class_schedules" ("class_id")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."class_teacher_role_enum" AS ENUM('MAIN', 'ASSISTANT')
        `);
    await queryRunner.query(`
            CREATE TABLE "class_teachers" (
                "class_id" uuid NOT NULL,
                "teacher_id" uuid NOT NULL,
                "role" "public"."class_teacher_role_enum" NOT NULL DEFAULT 'MAIN',
                CONSTRAINT "PK_90e87fe0862968c7c246be1c102" PRIMARY KEY ("class_id", "teacher_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_class_teachers_teacher_id" ON "class_teachers" ("teacher_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_class_teachers_main" ON "class_teachers" ("class_id")
            WHERE "role" = 'MAIN'
        `);
    await queryRunner.query(`
            CREATE TABLE "programs" (
                "program_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "code" character varying(50) NOT NULL,
                "name" character varying(255) NOT NULL,
                "description" text,
                "sort_order" integer NOT NULL DEFAULT '0',
                "status" "public"."status_enum" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "PK_7cefe357b34ab6d55fea9f40d2f" PRIMARY KEY ("program_id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_programs_code" ON "programs" ("code")
            WHERE "status" != 'DELETED'
        `);
    await queryRunner.query(`
            CREATE TABLE "levels" (
                "level_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "program_id" uuid NOT NULL,
                "code" character varying(50) NOT NULL,
                "name" character varying(255) NOT NULL,
                "min_age" smallint,
                "max_age" smallint,
                "sort_order" integer NOT NULL DEFAULT '0',
                "status" "public"."status_enum" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "PK_5f4d4290a9bd9530919c2fd6e2e" PRIMARY KEY ("level_id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_levels_program_code" ON "levels" ("program_id", "code")
            WHERE "status" != 'DELETED'
        `);
    await queryRunner.query(`
            CREATE TABLE "courses" (
                "course_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "level_id" uuid NOT NULL,
                "code" character varying(50) NOT NULL,
                "name" character varying(255) NOT NULL,
                "total_sessions" smallint,
                "sessions_per_week" smallint,
                "session_minutes" smallint,
                "sort_order" integer NOT NULL DEFAULT '0',
                "status" "public"."status_enum" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "PK_42dc69837b2e7bc603686ddaf53" PRIMARY KEY ("course_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_courses_level_id" ON "courses" ("level_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_courses_code" ON "courses" ("code")
            WHERE "status" != 'DELETED'
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."delivery_mode_enum" AS ENUM('OFFLINE', 'ONLINE')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."class_state_enum" AS ENUM('PLANNED', 'ONGOING', 'FINISHED', 'CANCELLED')
        `);
    await queryRunner.query(`
            CREATE TABLE "classes" (
                "class_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "code" character varying(50) NOT NULL,
                "name" character varying(255) NOT NULL,
                "course_id" uuid NOT NULL,
                "campus_id" uuid,
                "delivery_mode" "public"."delivery_mode_enum" NOT NULL DEFAULT 'OFFLINE',
                "start_date" date NOT NULL,
                "end_date" date,
                "capacity" smallint,
                "state" "public"."class_state_enum" NOT NULL DEFAULT 'PLANNED',
                "note" text,
                "status" "public"."status_enum" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "chk_classes_offline_campus" CHECK (
                    "delivery_mode" = 'ONLINE'
                    OR "campus_id" IS NOT NULL
                ),
                CONSTRAINT "PK_1c29abc497051d41c2d6e276a05" PRIMARY KEY ("class_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_classes_campus_id" ON "classes" ("campus_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_classes_course_id" ON "classes" ("course_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_classes_code" ON "classes" ("code")
            WHERE "status" != 'DELETED'
        `);
    await queryRunner.query(`
            CREATE TABLE "guardians" (
                "guardian_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "full_name" character varying(255) NOT NULL,
                "phone" character varying(20) NOT NULL,
                "email" character varying(255),
                "user_id" uuid,
                "note" text,
                "status" "public"."status_enum" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "PK_853d64fd3033001e26a841c01d0" PRIMARY KEY ("guardian_id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_guardians_user_id" ON "guardians" ("user_id")
            WHERE "user_id" IS NOT NULL
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_guardians_phone" ON "guardians" ("phone")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."guardian_relationship_enum" AS ENUM('FATHER', 'MOTHER', 'OTHER')
        `);
    await queryRunner.query(`
            CREATE TABLE "student_guardians" (
                "student_id" uuid NOT NULL,
                "guardian_id" uuid NOT NULL,
                "relationship" "public"."guardian_relationship_enum" NOT NULL,
                "is_primary" boolean NOT NULL DEFAULT false,
                CONSTRAINT "PK_aa0b42c8310d3fb35b846bdce5b" PRIMARY KEY ("student_id", "guardian_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_student_guardians_guardian_id" ON "student_guardians" ("guardian_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_student_guardians_primary" ON "student_guardians" ("student_id")
            WHERE "is_primary"
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."gender_enum" AS ENUM('MALE', 'FEMALE', 'OTHER')
        `);
    await queryRunner.query(`
            CREATE TABLE "students" (
                "student_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "code" character varying(50) NOT NULL,
                "first_name" character varying(255) NOT NULL,
                "last_name" character varying(255),
                "date_of_birth" date,
                "gender" "public"."gender_enum",
                "phone" character varying(20),
                "email" character varying(255),
                "home_campus_id" uuid,
                "user_id" uuid,
                "note" text,
                "status" "public"."status_enum" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "PK_ba36f3e3743f80d1cdc51020103" PRIMARY KEY ("student_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_students_phone" ON "students" ("phone")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_students_user_id" ON "students" ("user_id")
            WHERE "user_id" IS NOT NULL
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_students_code" ON "students" ("code")
            WHERE "status" != 'DELETED'
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."enrollment_state_enum" AS ENUM('ACTIVE', 'TRANSFERRED', 'DROPPED', 'COMPLETED')
        `);
    await queryRunner.query(`
            CREATE TABLE "class_enrollments" (
                "enrollment_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "class_id" uuid NOT NULL,
                "student_id" uuid NOT NULL,
                "state" "public"."enrollment_state_enum" NOT NULL DEFAULT 'ACTIVE',
                "enrolled_at" date NOT NULL,
                "ended_at" date,
                "transferred_to_id" uuid,
                "note" text,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "PK_1e2347a9ff918dd3d5948c8491a" PRIMARY KEY ("enrollment_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_class_enrollments_class_id" ON "class_enrollments" ("class_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_class_enrollments_student_id" ON "class_enrollments" ("student_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_class_enrollments_active" ON "class_enrollments" ("class_id", "student_id")
            WHERE "state" = 'ACTIVE'
        `);
    await queryRunner.query(`
            ALTER TABLE "class_schedules"
            ADD CONSTRAINT "FK_8311cc83d9350de70f2a77e8c5e" FOREIGN KEY ("class_id") REFERENCES "classes"("class_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "class_teachers"
            ADD CONSTRAINT "FK_1192d6f4432d1de68d66e9a9cd7" FOREIGN KEY ("class_id") REFERENCES "classes"("class_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "class_teachers"
            ADD CONSTRAINT "FK_504b6c1a3616565a5a1cedcaa63" FOREIGN KEY ("teacher_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "levels"
            ADD CONSTRAINT "FK_96a288d50829642727c54d7fe86" FOREIGN KEY ("program_id") REFERENCES "programs"("program_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "courses"
            ADD CONSTRAINT "FK_41909d41b68fc950fd9bc684721" FOREIGN KEY ("level_id") REFERENCES "levels"("level_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classes"
            ADD CONSTRAINT "FK_bd4c6c725acd427f07264770ceb" FOREIGN KEY ("course_id") REFERENCES "courses"("course_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "classes"
            ADD CONSTRAINT "FK_599373c5636b0859be7820a56ee" FOREIGN KEY ("campus_id") REFERENCES "campuses"("campus_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "guardians"
            ADD CONSTRAINT "FK_f1d05a3a2d70db0a25479b67189" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "student_guardians"
            ADD CONSTRAINT "FK_8194052bdd62204f061dd44e0c9" FOREIGN KEY ("student_id") REFERENCES "students"("student_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "student_guardians"
            ADD CONSTRAINT "FK_ec3cd56a2093be19f778af57c63" FOREIGN KEY ("guardian_id") REFERENCES "guardians"("guardian_id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "students"
            ADD CONSTRAINT "FK_f0ab22ab349a9ef68af4bcb1d9a" FOREIGN KEY ("home_campus_id") REFERENCES "campuses"("campus_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "students"
            ADD CONSTRAINT "FK_fb3eff90b11bddf7285f9b4e281" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "class_enrollments"
            ADD CONSTRAINT "FK_dfd6aaba34336d3c77b06c5038c" FOREIGN KEY ("class_id") REFERENCES "classes"("class_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "class_enrollments"
            ADD CONSTRAINT "FK_65522583556b72ff2e3ce25d218" FOREIGN KEY ("student_id") REFERENCES "students"("student_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "class_enrollments"
            ADD CONSTRAINT "FK_b2ecc308710f8ff9d5a62830d91" FOREIGN KEY ("transferred_to_id") REFERENCES "class_enrollments"("enrollment_id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "class_enrollments" DROP CONSTRAINT "FK_b2ecc308710f8ff9d5a62830d91"
        `);
    await queryRunner.query(`
            ALTER TABLE "class_enrollments" DROP CONSTRAINT "FK_65522583556b72ff2e3ce25d218"
        `);
    await queryRunner.query(`
            ALTER TABLE "class_enrollments" DROP CONSTRAINT "FK_dfd6aaba34336d3c77b06c5038c"
        `);
    await queryRunner.query(`
            ALTER TABLE "students" DROP CONSTRAINT "FK_fb3eff90b11bddf7285f9b4e281"
        `);
    await queryRunner.query(`
            ALTER TABLE "students" DROP CONSTRAINT "FK_f0ab22ab349a9ef68af4bcb1d9a"
        `);
    await queryRunner.query(`
            ALTER TABLE "student_guardians" DROP CONSTRAINT "FK_ec3cd56a2093be19f778af57c63"
        `);
    await queryRunner.query(`
            ALTER TABLE "student_guardians" DROP CONSTRAINT "FK_8194052bdd62204f061dd44e0c9"
        `);
    await queryRunner.query(`
            ALTER TABLE "guardians" DROP CONSTRAINT "FK_f1d05a3a2d70db0a25479b67189"
        `);
    await queryRunner.query(`
            ALTER TABLE "classes" DROP CONSTRAINT "FK_599373c5636b0859be7820a56ee"
        `);
    await queryRunner.query(`
            ALTER TABLE "classes" DROP CONSTRAINT "FK_bd4c6c725acd427f07264770ceb"
        `);
    await queryRunner.query(`
            ALTER TABLE "courses" DROP CONSTRAINT "FK_41909d41b68fc950fd9bc684721"
        `);
    await queryRunner.query(`
            ALTER TABLE "levels" DROP CONSTRAINT "FK_96a288d50829642727c54d7fe86"
        `);
    await queryRunner.query(`
            ALTER TABLE "class_teachers" DROP CONSTRAINT "FK_504b6c1a3616565a5a1cedcaa63"
        `);
    await queryRunner.query(`
            ALTER TABLE "class_teachers" DROP CONSTRAINT "FK_1192d6f4432d1de68d66e9a9cd7"
        `);
    await queryRunner.query(`
            ALTER TABLE "class_schedules" DROP CONSTRAINT "FK_8311cc83d9350de70f2a77e8c5e"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_class_enrollments_active"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_class_enrollments_student_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_class_enrollments_class_id"
        `);
    await queryRunner.query(`
            DROP TABLE "class_enrollments"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."enrollment_state_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_students_code"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_students_user_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_students_phone"
        `);
    await queryRunner.query(`
            DROP TABLE "students"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."gender_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_student_guardians_primary"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_student_guardians_guardian_id"
        `);
    await queryRunner.query(`
            DROP TABLE "student_guardians"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."guardian_relationship_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_guardians_phone"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_guardians_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "guardians"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_classes_code"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_classes_course_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_classes_campus_id"
        `);
    await queryRunner.query(`
            DROP TABLE "classes"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."class_state_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."delivery_mode_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_courses_code"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_courses_level_id"
        `);
    await queryRunner.query(`
            DROP TABLE "courses"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_levels_program_code"
        `);
    await queryRunner.query(`
            DROP TABLE "levels"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_programs_code"
        `);
    await queryRunner.query(`
            DROP TABLE "programs"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_class_teachers_main"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_class_teachers_teacher_id"
        `);
    await queryRunner.query(`
            DROP TABLE "class_teachers"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."class_teacher_role_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_class_schedules_class_id"
        `);
    await queryRunner.query(`
            DROP TABLE "class_schedules"
        `);
  }
}
