import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFechaInicioAsignacionDoctor1780500000000
  implements MigrationInterface
{
  name = 'AddFechaInicioAsignacionDoctor1780500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasCol = await queryRunner.hasColumn(
      'asignacion_doctores_consultorio',
      'fecha_inicio',
    );
    if (hasCol) return;

    await queryRunner.query(`
      ALTER TABLE "asignacion_doctores_consultorio"
      ADD "fecha_inicio" date
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasCol = await queryRunner.hasColumn(
      'asignacion_doctores_consultorio',
      'fecha_inicio',
    );
    if (!hasCol) return;

    await queryRunner.query(`
      ALTER TABLE "asignacion_doctores_consultorio"
      DROP COLUMN "fecha_inicio"
    `);
  }
}

