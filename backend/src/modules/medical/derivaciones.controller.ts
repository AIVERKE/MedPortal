import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { ALL_ROLES, STAFF_ROLES } from '../../auth/constants/roles.constants';
import { assertSameUserOrStaff } from '../../auth/utils/ownership.util';
import { DerivacionesService } from './derivaciones.service';
import { CreateDerivacionDto } from './dto/create-derivacion.dto';
import { UpdateDerivacionDto } from './dto/update-derivacion.dto';
import { Derivacion } from './entities/derivacion.entity';

@ApiTags('Derivaciones')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('medical/derivaciones')
export class DerivacionesController {
  constructor(private readonly derivacionesService: DerivacionesService) { }

  @Post()
  @Roles(...STAFF_ROLES)
  @ApiOperation({ summary: 'Crear una nueva derivación' })
  @ApiResponse({
    status: 201,
    description: 'La derivación ha sido creada exitosamente.',
    type: Derivacion,
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos.' })
  @ApiResponse({
    status: 404,
    description: 'Usuario, Especialidad o Doctor no encontrado.',
  })
  async create(
    @Body() createDerivacionDto: CreateDerivacionDto,
  ): Promise<Derivacion> {
    return this.derivacionesService.create(createDerivacionDto);
  }

  @Get()
  @Roles(...STAFF_ROLES)
  @ApiOperation({ summary: 'Obtener todas las derivaciones' })
  @ApiResponse({
    status: 200,
    description: 'Lista de derivaciones.',
    type: [Derivacion],
  })
  async findAll(): Promise<Derivacion[]> {
    return this.derivacionesService.findAll();
  }

  @Get('usuario/:idUsuario')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Obtener derivaciones pendientes vigentes de un paciente (usuario)' })
  @ApiParam({ name: 'idUsuario', description: 'ID del usuario (paciente)' })
  @ApiResponse({
    status: 200,
    description: 'Lista de derivaciones pendientes vigentes.',
    type: [Derivacion],
  })
  async findPendientesByUsuario(
    @Param('idUsuario', ParseIntPipe) idUsuario: number,
    @Req() req: any,
  ): Promise<Derivacion[]> {
    assertSameUserOrStaff(
      req.user,
      idUsuario,
      'No tienes permiso para consultar derivaciones de otro usuario.',
    );
    return this.derivacionesService.findPendientesByUsuario(idUsuario);
  }

  @Get(':id')
  @Roles(...STAFF_ROLES)
  @ApiOperation({ summary: 'Obtener una derivación por su ID' })
  @ApiParam({ name: 'id', description: 'ID de la derivación' })
  @ApiResponse({
    status: 200,
    description: 'La derivación solicitada.',
    type: Derivacion,
  })
  @ApiResponse({ status: 404, description: 'Derivación no encontrada.' })
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<Derivacion> {
    return this.derivacionesService.findOne(id);
  }

  @Get('doctor/:idPersona')
  @Roles(...STAFF_ROLES)
  @ApiOperation({ summary: 'Obtener derivaciones realizadas por una persona (Doctor)' })
  @ApiParam({ name: 'idPersona', description: 'ID de la persona' })
  @ApiResponse({
    status: 200,
    description: 'Lista de derivaciones del doctor.',
    type: [Derivacion],
  })
  @ApiResponse({ status: 404, description: 'Doctor no encontrado.' })
  async findByPersona(
    @Param('idPersona', ParseIntPipe) idPersona: number,
  ): Promise<Derivacion[]> {
    return this.derivacionesService.findByPersona(idPersona);
  }

  @Put(':id')
  @Roles(...STAFF_ROLES)
  @ApiOperation({ summary: 'Actualizar una derivación existente' })
  @ApiParam({ name: 'id', description: 'ID de la derivación' })
  @ApiResponse({
    status: 200,
    description: 'La derivación ha sido actualizada exitosamente.',
    type: Derivacion,
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos.' })
  @ApiResponse({
    status: 404,
    description: 'Derivación o entidades relacionadas no encontradas.',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDerivacionDto: UpdateDerivacionDto,
  ): Promise<Derivacion> {
    return this.derivacionesService.update(id, updateDerivacionDto);
  }

  @Delete(':id')
  @Roles(...STAFF_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar una derivación (Soft Delete)' })
  @ApiParam({ name: 'id', description: 'ID de la derivación' })
  @ApiResponse({
    status: 204,
    description: 'La derivación ha sido eliminada exitosamente.',
  })
  @ApiResponse({ status: 404, description: 'Derivación no encontrada.' })
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.derivacionesService.remove(id);
  }

  @ApiOperation({
    summary:
      'Verificar si un paciente (usuario) tiene una derivación pendiente vigente para una especialidad',
  })
  @ApiResponse({
    status: 200,
    description: 'Booleano que indica si existe la derivación vigente.',
    type: Boolean,
  })
  @Get('check/:idUsuario/:idEspecialidad')
  @Roles(...ALL_ROLES)
  async checkDerivacion(
    @Param('idUsuario', ParseIntPipe) idUsuario: number,
    @Param('idEspecialidad', ParseIntPipe) idEspecialidad: number,
    @Req() req: any,
  ): Promise<boolean> {
    assertSameUserOrStaff(
      req.user,
      idUsuario,
      'No tienes permiso para verificar derivaciones de otro usuario.',
    );
    return this.derivacionesService.hasDerivacion(idUsuario, idEspecialidad);
  }
}
