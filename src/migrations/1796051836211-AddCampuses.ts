import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCampuses1796051836211 implements MigrationInterface {
  name = 'AddCampuses1796051836211';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "campuses" (
                "campus_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "code" character varying(50) NOT NULL,
                "name" character varying(255) NOT NULL,
                "address" character varying(500),
                "phone" character varying(30),
                "status" "public"."status_enum" NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by_id" uuid,
                "updated_at" TIMESTAMP WITH TIME ZONE,
                "updated_by_id" uuid,
                CONSTRAINT "PK_c1c36784ccc036625b9ab8a7cb1" PRIMARY KEY ("campus_id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_campuses_code" ON "campuses" ("code")
            WHERE "status" != 'DELETED'
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campuses_status" ON "campuses" ("status")
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."idx_campuses_status"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_campuses_code"
        `);
    await queryRunner.query(`
            DROP TABLE "campuses"
        `);
  }
}
