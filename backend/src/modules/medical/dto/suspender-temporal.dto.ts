import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SuspenderTemporalDto {
  @ApiProperty({
    description: 'ID del doctor que reemplazará temporalmente al titular',
    example: 4,
  })
  @IsInt()
  @IsNotEmpty()
  idDoctorReemplazo: number;

  @ApiProperty({
    description: 'Fecha de inicio de la suspensión temporal (YYYY-MM-DD)',
    example: '2026-11-20',
  })
  @IsString()
  @IsNotEmpty()
  fechaInicio: string;

  @ApiProperty({
    description: 'Fecha de fin de la suspensión temporal (YYYY-MM-DD)',
    example: '2026-11-27',
  })
  @IsString()
  @IsNotEmpty()
  fechaFin: string;

  @ApiPropertyOptional({
    description: 'Motivo de la suspensión temporal',
    example: 'Comisión académica',
  })
  @IsString()
  @IsOptional()
  motivo?: string;
}

