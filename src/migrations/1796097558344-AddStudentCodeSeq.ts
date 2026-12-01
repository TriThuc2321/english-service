import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStudentCodeSeq1796097558344 implements MigrationInterface {
  name = 'AddStudentCodeSeq1796097558344';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SEQUENCE "student_code_seq" START 1`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP SEQUENCE "student_code_seq"`);
  }
}
