import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Query,
  Delete,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { ADMIN_ROLES, ALL_ROLES } from '../../auth/constants/roles.constants';
import { AsignacionDoctorConsultorioService } from './asignacion-doctor-consultorio.service';
import { CreateAsignacionDoctorConsultorioDto } from './dto/create-asignacion-doctor-consultorio.dto';
import { PrevisualizarImpactoTurnoDto } from './dto/previsualizar-impacto-turno.dto';
import { RotarConsultorioDto } from './dto/rotar-consultorio.dto';
import { SuspenderTurnoDto } from './dto/suspender-turno.dto';
import { SuspenderTemporalDto } from './dto/suspender-temporal.dto';

@ApiTags('Asignación Doctores Consultorio')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('medical/asignacion-doctores-consultorio')
export class AsignacionDoctorConsultorioController {
  constructor(
    private readonly asignacionService: AsignacionDoctorConsultorioService,
  ) {}

  @ApiOperation({ summary: 'Crear nueva asignación de doctor a consultorio' })
  @ApiResponse({ status: 201, description: 'Asignación creada exitosamente.' })
  @ApiResponse({ status: 400, description: 'Solicitud incorrecta.' })
  @Post()
  @Roles(...ADMIN_ROLES)
  create(@Body() createDto: CreateAsignacionDoctorConsultorioDto) {
    return this.asignacionService.create(createDto);
  }

  @ApiOperation({ summary: 'Obtener todas las asignaciones activas' })
  @ApiResponse({
    status: 200,
    description: 'Asignaciones obtenidas exitosamente.',
  })
  @Get()
  @Roles(...ALL_ROLES)
  findAll(@Query('idEspecialidadMedica') idEspecialidadMedica?: string) {
    const parsedId =
      idEspecialidadMedica !== undefined && idEspecialidadMedica !== ''
        ? Number(idEspecialidadMedica)
        : undefined;
    return this.asignacionService.findAll(
      parsedId !== undefined && !Number.isNaN(parsedId) ? parsedId : undefined,
    );
  }

  @ApiOperation({
    summary:
      'Previsualizar citas futuras perjudicadas por un cambio de horario/días',
  })
  @ApiResponse({ status: 200, description: 'Impacto calculado.' })
  @Post(':id/previsualizar-impacto')
  @Roles(...ADMIN_ROLES)
  previsualizarImpacto(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PrevisualizarImpactoTurnoDto,
  ) {
    return this.asignacionService.previsualizarImpacto(id, dto);
  }

  @ApiOperation({
    summary:
      'Rotar doctor a nuevo consultorio médico: crea nuevo turno, desactiva anterior y migra/notifica citas',
  })
  @ApiResponse({
    status: 200,
    description: 'Rotación realizada exitosamente.',
  })
  @Post(':id/rotar-consultorio')
  @Roles(...ADMIN_ROLES)
  rotarConsultorio(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RotarConsultorioDto,
  ) {
    return this.asignacionService.rotarConsultorio(id, dto);
  }

  @ApiOperation({
    summary:
      'Cancelar suspensión temporal anticipadamente (el titular retoma mañana)',
  })
  @ApiResponse({
    status: 200,
    description: 'Suspensión temporal cancelada exitosamente.',
  })
  @Post('suspensiones/:idSuspension/cancelar')
  @Roles(...ADMIN_ROLES)
  cancelarSuspensionTemporal(
    @Param('idSuspension', ParseIntPipe) idSuspension: number,
  ) {
    return this.asignacionService.cancelarSuspensionTemporal(idSuspension);
  }
  @ApiOperation({ summary: 'Obtener suspensiones temporales activas' })
  @ApiResponse({ status: 200, description: 'Lista de suspensiones activas.' })
  @Get('suspensiones-activas')
  @Roles(...ALL_ROLES)
  findAllSuspensionesActivas() {
    return this.asignacionService.findAllSuspensionesActivas();
  }

  @ApiOperation({
    summary:
      'Suspender turno definitivamente y migrar citas pendientes a otro médico',
  })
  @ApiResponse({ status: 200, description: 'Turno suspendido exitosamente.' })
  @Post(':id/suspender')
  @Roles(...ADMIN_ROLES)
  suspenderTurno(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SuspenderTurnoDto,
  ) {
    return this.asignacionService.suspenderTurno(id, dto);
  }

  @ApiOperation({
    summary:
      'Suspender turno temporalmente asignando un médico reemplazante en un rango de fechas',
  })
  @ApiResponse({
    status: 200,
    description: 'Suspensión temporal registrada exitosamente.',
  })
  @Post(':id/suspender-temporal')
  @Roles(...ADMIN_ROLES)
  suspenderTemporalmente(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SuspenderTemporalDto,
  ) {
    return this.asignacionService.suspenderTemporalmente(id, dto);
  }

  @ApiOperation({ summary: 'Obtener asignación por ID' })
  @ApiResponse({
    status: 200,
    description: 'Asignación obtenida exitosamente.',
  })
  @ApiResponse({ status: 404, description: 'Asignación no encontrada.' })
  @Get(':id')
  @Roles(...ALL_ROLES)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.asignacionService.findOne(id);
  }

  @ApiOperation({ summary: 'Actualizar asignación existente' })
  @ApiResponse({
    status: 200,
    description: 'Asignación actualizada exitosamente.',
  })
  @ApiResponse({ status: 400, description: 'Solicitud incorrecta.' })
  @ApiResponse({ status: 404, description: 'Asignación no encontrada.' })
  @Put(':id')
  @Roles(...ADMIN_ROLES)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: Partial<CreateAsignacionDoctorConsultorioDto>,
  ) {
    return this.asignacionService.update(id, updateDto);
  }

  @ApiOperation({ summary: 'Eliminar asignación (borrado lógico)' })
  @ApiResponse({
    status: 200,
    description: 'Asignación eliminada exitosamente.',
  })
  @ApiResponse({ status: 404, description: 'Asignación no encontrada.' })
  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.asignacionService.remove(id);
  }
}
