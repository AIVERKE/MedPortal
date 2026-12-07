import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { ADMIN_ROLES, ALL_ROLES } from '../../auth/constants/roles.constants';
import { ConsejoDiarioService } from './consejo-diario.service';
import { CreateConsejoDiarioDto } from './dto/create-consejo-diario.dto';
import { UpdateConsejoDiarioDto } from './dto/update-consejo-diario.dto';

@ApiTags('Consejo Diario')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('consejo-diario')
export class ConsejoDiarioController {
  constructor(private readonly consejoDiarioService: ConsejoDiarioService) {}

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Crear un nuevo consejo diario' })
  @ApiResponse({
    status: 201,
    description: 'El consejo ha sido creado exitosamente.',
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos.' })
  create(@Body() createConsejoDiarioDto: CreateConsejoDiarioDto) {
    return this.consejoDiarioService.create(createConsejoDiarioDto);
  }

  @Get('consejo_aleatorio')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Obtener un consejo diario aleatorio' })
  @ApiResponse({
    status: 200,
    description: 'Retorna un consejo aleatorio de la base de datos.',
  })
  getRandomConsejo() {
    return this.consejoDiarioService.getRandomConsejo();
  }

  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Listar todos los consejos diarios' })
  @ApiResponse({
    status: 200,
    description: 'Retorna una lista de todos los consejos.',
  })
  findAll() {
    return this.consejoDiarioService.findAll();
  }

  @Get(':id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Obtener un consejo diario por su ID' })
  @ApiParam({ name: 'id', description: 'ID del consejo diario' })
  @ApiResponse({ status: 200, description: 'Retorna el consejo solicitado.' })
  @ApiResponse({ status: 404, description: 'Consejo no encontrado.' })
  findOne(@Param('id') id: string) {
    return this.consejoDiarioService.findOne(+id);
  }

  @Patch(':id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Actualizar un consejo diario existente' })
  @ApiParam({ name: 'id', description: 'ID del consejo diario a actualizar' })
  @ApiResponse({
    status: 200,
    description: 'El consejo ha sido actualizado exitosamente.',
  })
  @ApiResponse({ status: 404, description: 'Consejo no encontrado.' })
  update(
    @Param('id') id: string,
    @Body() updateConsejoDiarioDto: UpdateConsejoDiarioDto,
  ) {
    return this.consejoDiarioService.update(+id, updateConsejoDiarioDto);
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Eliminar un consejo diario' })
  @ApiParam({ name: 'id', description: 'ID del consejo diario a eliminar' })
  @ApiResponse({
    status: 200,
    description: 'El consejo ha sido eliminado exitosamente.',
  })
  @ApiResponse({ status: 404, description: 'Consejo no encontrado.' })
  remove(@Param('id') id: string) {
    return this.consejoDiarioService.remove(+id);
  }
}
