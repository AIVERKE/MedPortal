import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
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
import { AsignacionDoctorConsultorioService } from './asignacion-doctor-consultorio.service';
import { CreateAsignacionDoctorConsultorioDto } from './dto/create-asignacion-doctor-consultorio.dto';
import { PrevisualizarImpactoTurnoDto } from './dto/previsualizar-impacto-turno.dto';
import { RotarConsultorioDto } from './dto/rotar-consultorio.dto';
import { SuspenderTurnoDto } from './dto/suspender-turno.dto';
import { SuspenderTemporalDto } from './dto/suspender-temporal.dto';

@ApiTags('Asignación Doctores Consultorio')
@ApiBearerAuth()
@Controller('medical/asignacion-doctores-consultorio')
export class AsignacionDoctorConsultorioController {
  constructor(
    private readonly asignacionService: AsignacionDoctorConsultorioService,
  ) {}

  @ApiOperation({ summary: 'Crear nueva asignación de doctor a consultorio' })
  @ApiResponse({ status: 201, description: 'Asignación creada exitosamente.' })
  @ApiResponse({ status: 400, description: 'Solicitud incorrecta.' })
  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  create(@Body() createDto: CreateAsignacionDoctorConsultorioDto) {
    return this.asignacionService.create(createDto);
  }

  @ApiOperation({ summary: 'Obtener todas las asignaciones activas' })
  @ApiResponse({
    status: 200,
    description: 'Asignaciones obtenidas exitosamente.',
  })
  @Get()
  findAll() {
    return this.asignacionService.findAll();
  }

  @ApiOperation({
    summary:
      'Previsualizar citas futuras perjudicadas por un cambio de horario/días',
  })
  @ApiResponse({ status: 200, description: 'Impacto calculado.' })
  @Post(':id/previsualizar-impacto')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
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
  @UseGuards(AuthGuard('jwt'), RolesGuard)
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
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  cancelarSuspensionTemporal(
    @Param('idSuspension', ParseIntPipe) idSuspension: number,
  ) {
    return this.asignacionService.cancelarSuspensionTemporal(idSuspension);
  }
  @ApiOperation({ summary: 'Obtener suspensiones temporales activas' })
  @ApiResponse({ status: 200, description: 'Lista de suspensiones activas.' })
  @Get('suspensiones-activas')
  findAllSuspensionesActivas() {
    return this.asignacionService.findAllSuspensionesActivas();
  }

  @ApiOperation({
    summary:
      'Suspender turno definitivamente y migrar citas pendientes a otro médico',
  })
  @ApiResponse({ status: 200, description: 'Turno suspendido exitosamente.' })
  @Post(':id/suspender')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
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
  @UseGuards(AuthGuard('jwt'), RolesGuard)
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
  @UseGuards(AuthGuard('jwt'), RolesGuard)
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
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.asignacionService.remove(id);
  }
}
