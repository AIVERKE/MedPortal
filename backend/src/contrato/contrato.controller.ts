import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Delete,
  ParseIntPipe,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ADMIN_ROLES } from '../auth/constants/roles.constants';
import { ContratoService } from './contrato.service';
import { CreateContrato } from './dto/create-contrato/create-contrato';
import { UpdateContrato } from './dto/update-contrato/update-contrato.dto';

type UploadedPdf = {
  buffer: Buffer;
  mimetype: string;
  size: number;
};

@ApiTags('Contratos')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('contrato')
export class ContratoController {
  constructor(private readonly contratoService: ContratoService) {}

  @ApiOperation({ summary: 'Crear nuevo contrato' })
  @ApiResponse({ status: 201, description: 'Contrato creado exitosamente.' })
  @ApiResponse({ status: 400, description: 'Solicitud incorrecta.' })
  @Post()
  @Roles(...ADMIN_ROLES, 'CONSULTOR')
  @UseInterceptors(FileInterceptor('pdfContrato'))
  create(
    @Req() req,
    @Body() createContratoDto: CreateContrato,
    @UploadedFile() pdfContrato?: UploadedPdf,
  ) {
    return this.contratoService.create(
      createContratoDto,
      req.user,
      pdfContrato,
    );
  }

  @ApiOperation({ summary: 'Obtener todos los contratos' })
  @ApiResponse({
    status: 200,
    description: 'Contratos obtenidos exitosamente.',
    type: [CreateContrato],
  })
  @ApiResponse({ status: 404, description: 'No se encontraron contratos.' })
  @Get()
  @Roles(...ADMIN_ROLES)
  findAll(@Req() req) {
    return this.contratoService.findAll(req.user);
  }

  @ApiOperation({ summary: 'Obtener contratos por ID de Persona' })
  @ApiResponse({ status: 200, description: 'Contratos obtenidos exitosamente.' })
  @Get('persona/:idPersona')
  @Roles(...ADMIN_ROLES, 'CONSULTOR')
  findByPersona(
    @Req() req,
    @Param('idPersona', ParseIntPipe) idPersona: number,
  ) {
    return this.contratoService.findByPersona(idPersona, req.user);
  }

  @ApiOperation({ summary: 'Obtener contrato por ID' })
  @ApiResponse({
    status: 200,
    description: 'Contrato obtenido exitosamente.',
    type: CreateContrato,
  })
  @ApiResponse({ status: 404, description: 'Contrato no encontrado.' })
  @Get(':id')
  @Roles(...ADMIN_ROLES)
  findOne(@Req() req, @Param('id', ParseIntPipe) id: number) {
    return this.contratoService.findOne(id, req.user);
  }

  @ApiOperation({ summary: 'Actualizar contrato existente' })
  @ApiResponse({
    status: 200,
    description: 'Contrato actualizado exitosamente.',
  })
  @ApiResponse({ status: 400, description: 'Solicitud incorrecta.' })
  @Put(':id')
  @Roles(...ADMIN_ROLES, 'CONSULTOR')
  @UseInterceptors(FileInterceptor('pdfContrato'))
  update(
    @Req() req,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateContratoDto: UpdateContrato,
    @UploadedFile() pdfContrato?: UploadedPdf,
  ) {
    return this.contratoService.update(
      id,
      updateContratoDto,
      req.user,
      pdfContrato,
    );
  }

  @ApiOperation({ summary: 'Eliminar contrato por ID' })
  @ApiResponse({ status: 200, description: 'Contrato eliminado exitosamente.' })
  @Delete(':id')
  @Roles(...ADMIN_ROLES, 'CONSULTOR')
  remove(@Req() req, @Param('id', ParseIntPipe) id: number) {
    return this.contratoService.remove(id, req.user);
  }
}
