import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty } from 'class-validator';

export class SuspenderTurnoDto {
  @ApiProperty({
    description: 'ID del doctor destino al cual se migrarán las reservas pendientes',
    example: 3,
  })
  @IsInt()
  @IsNotEmpty()
  idDoctorDestino: number;
}

