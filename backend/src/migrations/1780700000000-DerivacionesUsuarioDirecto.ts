import { MigrationInterface, QueryRunner } from 'typeorm';

export class DerivacionesUsuarioDirecto1780700000000 implements MigrationInterface {
  name = 'DerivacionesUsuarioDirecto1780700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "derivaciones" DROP CONSTRAINT IF EXISTS "FK_b856400e734831362efee9da53d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" DROP CONSTRAINT IF EXISTS "FK_b87fc5413fc869275144f3d715d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" DROP COLUMN IF EXISTS "id_hcl"`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" DROP COLUMN IF EXISTS "id_consulta_origen"`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" ADD COLUMN IF NOT EXISTS "id_usuario" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" ADD COLUMN IF NOT EXISTS "id_reserva" integer`,
    );
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'FK_derivaciones_id_usuario'
        ) THEN
          ALTER TABLE "derivaciones"
          ADD CONSTRAINT "FK_derivaciones_id_usuario"
          FOREIGN KEY ("id_usuario") REFERENCES "usuarios"("id_usuario")
          ON DELETE NO ACTION ON UPDATE NO ACTION;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "derivaciones" DROP CONSTRAINT IF EXISTS "FK_derivaciones_id_usuario"`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" DROP COLUMN IF EXISTS "id_reserva"`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" DROP COLUMN IF EXISTS "id_usuario"`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" ADD COLUMN IF NOT EXISTS "id_consulta_origen" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "derivaciones" ADD COLUMN IF NOT EXISTS "id_hcl" integer`,
    );
  }
}

