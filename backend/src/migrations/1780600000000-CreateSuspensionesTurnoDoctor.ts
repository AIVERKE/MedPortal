import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSuspensionesTurnoDoctor1780600000000
  implements MigrationInterface
{
  name = 'CreateSuspensionesTurnoDoctor1780600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "suspensiones_turno_doctor" (
        "id_suspension_turno" SERIAL PRIMARY KEY,
        "id_asignacion" integer NOT NULL REFERENCES "asignacion_doctores_consultorio"("id_asignacion_doctores_consultorio") ON DELETE CASCADE,
        "id_doctor_titular" integer NOT NULL REFERENCES "doctores"("id_doctor") ON DELETE CASCADE,
        "id_doctor_reemplazo" integer NOT NULL REFERENCES "doctores"("id_doctor") ON DELETE CASCADE,
        "fecha_inicio" date NOT NULL,
        "fecha_fin" date NOT NULL,
        "motivo" text,
        "activo" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "suspensiones_turno_doctor"
    `);
  }
}

