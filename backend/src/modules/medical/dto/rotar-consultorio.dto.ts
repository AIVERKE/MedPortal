import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class RotarConsultorioDto {
  @ApiProperty({ description: 'ID del nuevo consultorio asignado', example: 2 })
  @IsInt()
  @IsNotEmpty()
  idConsultorio: number;

  @ApiPropertyOptional({ description: 'Descripción del turno', example: 'Mañana' })
  @IsString()
  @IsOptional()
  turno?: string;

  @ApiPropertyOptional({ description: 'Días de la semana', example: 'LUNES, MARTES' })
  @IsString()
  @IsOptional()
  diasSemana?: string;

  @ApiPropertyOptional({ description: 'Hora de inicio del turno', example: '08:00:00' })
  @IsString()
  @IsOptional()
  horaInicio?: string;

  @ApiPropertyOptional({ description: 'Hora de fin del turno', example: '12:00:00' })
  @IsString()
  @IsOptional()
  horaFin?: string;

  @ApiPropertyOptional({ description: 'Duración de cada cita en minutos', example: 30 })
  @IsInt()
  @IsOptional()
  duracionCita?: number;

  @ApiPropertyOptional({ description: 'Cupos disponibles por turno', example: 8 })
  @IsInt()
  @IsOptional()
  cuposDisponibles?: number;

  @ApiPropertyOptional({ description: 'Horas libres mensuales' })
  @IsInt()
  @IsOptional()
  horasLibresMensuales?: number | null;

  @ApiPropertyOptional({ description: 'Fecha de inicio en el nuevo consultorio (YYYY-MM-DD)', example: '2026-11-15' })
  @IsString()
  @IsOptional()
  fechaInicio?: string;
}

