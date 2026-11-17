import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { Derivacion } from './entities/derivacion.entity';
import { EspecialidadMedica } from './entities/especialidad-medica.entity';
import { Doctor } from './entities/doctor.entity';
import { Usuario } from '../users/entities/usuario.entity';
import { CreateDerivacionDto } from './dto/create-derivacion.dto';
import { UpdateDerivacionDto } from './dto/update-derivacion.dto';

const DIAS_VIGENCIA_DERIVACION = 30;

@Injectable()
export class DerivacionesService {
  constructor(
    @InjectRepository(Derivacion)
    private readonly derivacionRepository: Repository<Derivacion>,
    @InjectRepository(EspecialidadMedica)
    private readonly especialidadRepository: Repository<EspecialidadMedica>,
    @InjectRepository(Doctor)
    private readonly doctorRepository: Repository<Doctor>,
  ) { }

  private getFechaLimiteVigencia(): Date {
    return new Date(Date.now() - DIAS_VIGENCIA_DERIVACION * 24 * 60 * 60 * 1000);
  }

  async create(createDerivacionDto: CreateDerivacionDto): Promise<Derivacion> {
    const { idUsuario, idEspecialidad, idPersonaEmisor, fechaEmision, ...rest } = createDerivacionDto;

    const usuario = await this.derivacionRepository.manager
      .getRepository(Usuario)
      .findOne({ where: { idUsuario } });
    if (!usuario) {
      throw new NotFoundException(`Usuario con ID ${idUsuario} no encontrado`);
    }

    const especialidad = await this.especialidadRepository.findOne({
      where: { idEspecialidadMedica: idEspecialidad },
    });
    if (!especialidad) {
      throw new NotFoundException(
        `Especialidad con ID ${idEspecialidad} no encontrada`,
      );
    }

    const doctor = await this.doctorRepository.findOne({
      where: { persona: { idPersona: idPersonaEmisor } },
      relations: ['persona'],
    });
    if (!doctor) {
      throw new NotFoundException(`Doctor con ID de persona ${idPersonaEmisor} no encontrado`);
    }

    const existente = await this.derivacionRepository.findOne({
      where: {
        idUsuario,
        idEspecialidad,
        estado: 'PENDIENTE',
        fechaEmision: MoreThanOrEqual(this.getFechaLimiteVigencia()),
      },
    });
    if (existente) {
      throw new BadRequestException(
        'El paciente ya cuenta con una derivación pendiente vigente para esta especialidad.',
      );
    }

    const derivacionData = {
      idUsuario,
      idEspecialidad,
      idDoctorEmisor: doctor.idDoctor,
      estado: 'PENDIENTE',
      ...rest,
      ...(fechaEmision ? { fechaEmision: new Date(fechaEmision) } : {}),
    };

    const derivacion = this.derivacionRepository.create(derivacionData);

    return await this.derivacionRepository.save(derivacion);
  }

  async findAll(): Promise<Derivacion[]> {
    return await this.derivacionRepository.find({
      relations: ['usuario', 'usuario.persona', 'especialidad', 'doctorEmisor', 'doctorEmisor.persona'],
    });
  }

  async findOne(idDerivacion: number): Promise<Derivacion> {
    const derivacion = await this.derivacionRepository.findOne({
      where: { idDerivacion },
      relations: ['usuario', 'usuario.persona', 'especialidad', 'doctorEmisor', 'doctorEmisor.persona'],
    });

    if (!derivacion) {
      throw new NotFoundException(
        `Derivación con ID ${idDerivacion} no encontrada`,
      );
    }

    return derivacion;
  }

  async update(
    idDerivacion: number,
    updateDerivacionDto: UpdateDerivacionDto,
  ): Promise<Derivacion> {
    const derivacion = await this.findOne(idDerivacion);

    if (updateDerivacionDto.idEspecialidad) {
      const especialidad = await this.especialidadRepository.findOne({
        where: { idEspecialidadMedica: updateDerivacionDto.idEspecialidad },
      });
      if (!especialidad)
        throw new NotFoundException(
          `Especialidad con ID ${updateDerivacionDto.idEspecialidad} no encontrada`,
        );
    }

    if (updateDerivacionDto.idPersonaEmisor) {
      const doctor = await this.doctorRepository.findOne({
        where: { persona: { idPersona: updateDerivacionDto.idPersonaEmisor } },
        relations: ['persona'],
      });
      if (!doctor)
        throw new NotFoundException(
          `Doctor con ID de persona ${updateDerivacionDto.idPersonaEmisor} no encontrado`,
        );
      derivacion.doctorEmisor = doctor;
    }

    const { idPersonaEmisor, ...updateDerivacionRest } = updateDerivacionDto;
    const updateData: any = { ...updateDerivacionRest };

    if (updateDerivacionDto.fechaEmision) {
      updateData.fechaEmision = new Date(updateDerivacionDto.fechaEmision);
    }

    this.derivacionRepository.merge(derivacion, updateData);
    return await this.derivacionRepository.save(derivacion);
  }

  async findByPersona(idPersona: number): Promise<Derivacion[]> {
    return await this.derivacionRepository.find({
      where: { doctorEmisor: { persona: { idPersona: idPersona } } },
      relations: ['usuario', 'usuario.persona', 'especialidad'],
    });
  }

  async findPendientesByUsuario(idUsuario: number): Promise<Derivacion[]> {
    return await this.derivacionRepository.find({
      where: {
        idUsuario,
        estado: 'PENDIENTE',
        fechaEmision: MoreThanOrEqual(this.getFechaLimiteVigencia()),
      },
      relations: ['especialidad', 'doctorEmisor', 'doctorEmisor.persona'],
      order: { fechaEmision: 'DESC' },
    });
  }

  async remove(idDerivacion: number): Promise<void> {
    const derivacion = await this.findOne(idDerivacion);
    await this.derivacionRepository.softRemove(derivacion);
  }

  async hasDerivacion(
    idUsuario: number,
    idEspecialidad: number,
  ): Promise<boolean> {

    const especialidad = await this.especialidadRepository.findOne({
      where: { idEspecialidadMedica: idEspecialidad },
    });
    if (!especialidad) {
      throw new NotFoundException(
        `Especialidad con ID ${idEspecialidad} no encontrada`,
      );
    }

    const derivacion = await this.derivacionRepository.findOne({
      where: {
        idUsuario,
        idEspecialidad,
        estado: 'PENDIENTE',
        fechaEmision: MoreThanOrEqual(this.getFechaLimiteVigencia()),
      },
    });
    return !!derivacion;
  }
}
