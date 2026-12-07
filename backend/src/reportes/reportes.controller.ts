import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ADMIN_ROLES } from '../auth/constants/roles.constants';
import { ReportesService } from './reportes.service';

@ApiTags('Reportes')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(...ADMIN_ROLES)
@Controller('reportes')
export class ReportesController {
  constructor(private readonly reportesService: ReportesService) {}

  @Get('director/estadisticas')
  @ApiOperation({
    summary:
      'Obtener estadísticas agregadas de atenciones, demanda y derivaciones para el dashboard del director',
  })
  @ApiQuery({ name: 'fechaInicio', required: false })
  @ApiQuery({ name: 'fechaFin', required: false })
  @ApiQuery({ name: 'idPosta', required: false, type: Number })
  @ApiQuery({ name: 'idEspecialidad', required: false, type: Number })
  @ApiQuery({
    name: 'agruparPor',
    required: false,
    enum: ['servicio', 'consultorio'],
  })
  getDirectorEstadisticas(
    @Query('fechaInicio') fechaInicio?: string,
    @Query('fechaFin') fechaFin?: string,
    @Query('idPosta') idPosta?: string,
    @Query('idEspecialidad') idEspecialidad?: string,
    @Query('agruparPor') agruparPor?: 'servicio' | 'consultorio',
  ) {
    const parsedPosta = idPosta ? Number(idPosta) : undefined;
    const parsedEsp = idEspecialidad ? Number(idEspecialidad) : undefined;
    return this.reportesService.getDirectorEstadisticas({
      fechaInicio: fechaInicio?.trim() || undefined,
      fechaFin: fechaFin?.trim() || undefined,
      idPosta:
        parsedPosta && Number.isInteger(parsedPosta) && parsedPosta > 0
          ? parsedPosta
          : undefined,
      idEspecialidad:
        parsedEsp && Number.isInteger(parsedEsp) && parsedEsp > 0
          ? parsedEsp
          : undefined,
      agruparPor: agruparPor === 'consultorio' ? 'consultorio' : 'servicio',
    });
  }
}

