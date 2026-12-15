import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThanOrEqual, Repository } from 'typeorm';
import { AsignacionDoctorConsultorio } from './entities/asignacion-doctor-consultorio.entity';
import { SuspensionTurnoDoctor } from './entities/suspension-turno-doctor.entity';
import { CreateAsignacionDoctorConsultorioDto } from './dto/create-asignacion-doctor-consultorio.dto';
import { RotarConsultorioDto } from './dto/rotar-consultorio.dto';
import { SuspenderTurnoDto } from './dto/suspender-turno.dto';
import { SuspenderTemporalDto } from './dto/suspender-temporal.dto';
import { Doctor } from './entities/doctor.entity';
import { ConsultorioEspecialidad } from './entities/consultorio-especialidad.entity';
import { EspecialidadMedica } from './entities/especialidad-medica.entity';
import { ReservaPaciente } from '../appointments/entities/reserva-paciente.entity';
import { ReservaPacienteCancelada } from '../appointments/entities/reserva-paciente-canceladas.entity';
import { sanitizeAsignacionDoctorPublico } from '../../doctores/doctor-public.util';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { NotificationType } from '../notifications/enums/notification-type.enum';
import {
  formatDisplayDate,
  formatLaPazDateKey,
  formatTimeShort,
  getPersonaFullName,
  normalizeDateStr,
} from '../notifications/utils/notification-date.util';

const ESTADOS_OCUPAN_AGENDA = ['PENDIENTE', 'PRESENTE', 'ATRASO'] as const;

@Injectable()
export class AsignacionDoctorConsultorioService {
  private readonly logger = new Logger(
    AsignacionDoctorConsultorioService.name,
  );
  constructor(
    @InjectRepository(AsignacionDoctorConsultorio)
    private readonly asignacionRepository: Repository<AsignacionDoctorConsultorio>,
    @InjectRepository(Doctor)
    private readonly doctorRepository: Repository<Doctor>,
    @InjectRepository(ConsultorioEspecialidad)
    private readonly consultorioRepository: Repository<ConsultorioEspecialidad>,
    @InjectRepository(EspecialidadMedica)
    private readonly especialidadRepository: Repository<EspecialidadMedica>,
    @InjectRepository(ReservaPaciente)
    private readonly reservaPacienteRepository: Repository<ReservaPaciente>,
    @InjectRepository(ReservaPacienteCancelada)
    private readonly reservaCanceladaRepository: Repository<ReservaPacienteCancelada>,
    @InjectRepository(SuspensionTurnoDoctor)
    private readonly suspensionRepository: Repository<SuspensionTurnoDoctor>,
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
    private readonly mailService: MailService,
  ) {}

  async create(
    createDto: CreateAsignacionDoctorConsultorioDto,
  ): Promise<AsignacionDoctorConsultorio> {
    const doctor = await this.doctorRepository.findOne({
      where: { idDoctor: createDto.idDoctor },
    });
    if (!doctor)
      throw new NotFoundException(
        `Doctor con ID ${createDto.idDoctor} no encontrado`,
      );

    const consultorio = await this.consultorioRepository.findOne({
      where: { idConsultorio: createDto.idConsultorio },
    });
    if (!consultorio)
      throw new NotFoundException(
        `Consultorio con ID ${createDto.idConsultorio} no encontrado`,
      );

    const especialidad = await this.especialidadRepository.findOne({
      where: { idEspecialidadMedica: createDto.idEspecialidad },
    });
    if (!especialidad)
      throw new NotFoundException(
        `Especialidad con ID ${createDto.idEspecialidad} no encontrada`,
      );

    const nuevaAsignacion = this.asignacionRepository.create({
      ...createDto,
      doctor,
      consultorio,
      especialidad,
      fechaInicio: createDto.fechaInicio || null,
      activo: true,
    });

    return await this.asignacionRepository.save(nuevaAsignacion);
  }

  async findAll(
    idEspecialidadMedica?: number,
  ): Promise<AsignacionDoctorConsultorio[]> {
    const asignaciones = await this.asignacionRepository.find({
      where: idEspecialidadMedica
        ? { especialidad: { idEspecialidadMedica } }
        : undefined,
      relations: [
        'doctor',
        'doctor.persona',
        'consultorio',
        'consultorio.posta',
        'especialidad',
      ],
    });
    // Listado usado también por pacientes en Reservar: ocultar teléfono sin consentimiento
    return asignaciones.map((a) => sanitizeAsignacionDoctorPublico(a) as AsignacionDoctorConsultorio);
  }

  async findOne(id: number): Promise<AsignacionDoctorConsultorio> {
    const asignacion = await this.asignacionRepository.findOne({
      where: { idAsignacionDoctoresConsultorio: id },
      relations: [
        'doctor',
        'doctor.persona',
        'consultorio',
        'consultorio.posta',
        'especialidad',
      ],
    });

    if (!asignacion) {
      throw new NotFoundException(`Asignación con ID ${id} no encontrada`);
    }

    return asignacion;
  }

  async update(
    id: number,
    updateDto: Partial<CreateAsignacionDoctorConsultorioDto>,
  ): Promise<AsignacionDoctorConsultorio> {
    const asignacion = await this.findOne(id);

    if (updateDto.idDoctor) {
      const doctor = await this.doctorRepository.findOne({
        where: { idDoctor: updateDto.idDoctor },
      });
      if (!doctor)
        throw new NotFoundException(
          `Doctor con ID ${updateDto.idDoctor} no encontrado`,
        );
      asignacion.doctor = doctor;
    }

    if (updateDto.idConsultorio) {
      const consultorio = await this.consultorioRepository.findOne({
        where: { idConsultorio: updateDto.idConsultorio },
      });
      if (!consultorio)
        throw new NotFoundException(
          `Consultorio con ID ${updateDto.idConsultorio} no encontrado`,
        );
      asignacion.consultorio = consultorio;
    }

    if (updateDto.idEspecialidad) {
      const especialidad = await this.especialidadRepository.findOne({
        where: { idEspecialidadMedica: updateDto.idEspecialidad },
      });
      if (!especialidad)
        throw new NotFoundException(
          `Especialidad con ID ${updateDto.idEspecialidad} no encontrada`,
        );
      asignacion.especialidad = especialidad;
    }

    // Unmerge the IDs from the DTO to avoid conflicts with relations
    const { idDoctor, idConsultorio, idEspecialidad, ...rest } = updateDto;

    this.asignacionRepository.merge(asignacion, rest);
    return await this.asignacionRepository.save(asignacion);
  }

  async remove(id: number): Promise<AsignacionDoctorConsultorio> {
    const asignacion = await this.findOne(id);
    return await this.asignacionRepository.softRemove(asignacion);
  }

  /**
   * Citas futuras que quedarían fuera del nuevo horario/días del turno.
   * Solo considera citas que pertenecían a ESTE turno (horario anterior),
   * no las de otros turnos del mismo doctor (p. ej. tarde vs mañana).
   */
  async previsualizarImpacto(
    id: number,
    dto: {
      horaInicio?: string;
      horaFin?: string;
      diasSemana?: string;
    },
  ) {
    const asignacion = await this.findOne(id);
    const horaInicioNueva = this.normalizeHora(
      dto.horaInicio ?? asignacion.horaInicio,
    );
    const horaFinNueva = this.normalizeHora(dto.horaFin ?? asignacion.horaFin);
    const diasSemanaNuevos = dto.diasSemana ?? asignacion.diasSemana;

    const diasAnteriores = this.extraerDias(asignacion.diasSemana);
    const diasNuevos = this.extraerDias(diasSemanaNuevos);
    const turnoInicioAnterior = this.toMinutes(
      this.normalizeHora(asignacion.horaInicio),
    );
    const turnoFinAnterior = this.toMinutes(
      this.normalizeHora(asignacion.horaFin),
    );
    const turnoInicioNuevo = this.toMinutes(horaInicioNueva);
    const turnoFinNuevo = this.toMinutes(horaFinNueva);

    const hoy = new Date();
    const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const ahoraMin =
      hoy.getHours() * 60 + hoy.getMinutes();

    const reservas = await this.reservaPacienteRepository.find({
      where: {
        doctor: { idDoctor: asignacion.doctor.idDoctor },
        estado: In([...ESTADOS_OCUPAN_AGENDA]),
        fechaCita: MoreThanOrEqual(hoyStr as any),
      },
      relations: ['usuario', 'usuario.persona'],
      order: { fechaCita: 'ASC', horaInicioCita: 'ASC' },
    });

    const afectadas = reservas.filter((r) => {
      if (!r.fechaCita || !r.horaInicioCita || !r.horaFinCita) return false;
      const fechaStr =
        typeof r.fechaCita === 'string'
          ? String(r.fechaCita).slice(0, 10)
          : new Date(r.fechaCita).toISOString().slice(0, 10);

      // Solo futuro real: hoy solo si la cita aún no empezó
      if (fechaStr === hoyStr) {
        const iniHoy = this.toMinutes(this.normalizeHora(r.horaInicioCita));
        if (iniHoy <= ahoraMin) return false;
      }

      const dia = this.diaSemanaDeFecha(fechaStr);
      const ini = this.toMinutes(this.normalizeHora(r.horaInicioCita));
      const fin = this.toMinutes(this.normalizeHora(r.horaFinCita));

      // Debe pertenecer al turno que se edita (encajaba en el horario/días ANTERIORES)
      const diaEnTurnoAnterior =
        !diasAnteriores.length || diasAnteriores.includes(dia);
      const horaEnTurnoAnterior =
        ini >= turnoInicioAnterior && fin <= turnoFinAnterior;
      if (!diaEnTurnoAnterior || !horaEnTurnoAnterior) return false;

      // Perjudicada si el día ya no está cubierto o el intervalo ya no cabe
      const diaEnTurnoNuevo = !diasNuevos.length || diasNuevos.includes(dia);
      const horaEnTurnoNuevo =
        ini >= turnoInicioNuevo && fin <= turnoFinNuevo;
      return !diaEnTurnoNuevo || !horaEnTurnoNuevo;
    });

    return {
      cantidad: afectadas.length,
      mensaje:
        afectadas.length > 0
          ? `Hay ${afectadas.length} cita(s) de este turno que quedan fuera del nuevo horario. Lo recomendable es reagendarlas.`
          : null,
      ids: afectadas.map((r) => r.idReservaPaciente),
    };
  }

  /**
   * Rotación de consultorio:
   * 1. Desactiva el turno anterior.
   * 2. Crea un nuevo turno con los datos actualizados y el nuevo consultorio.
   * 3. Cancela las citas pendientes del turno anterior y crea nuevas con el nuevo consultorio (mismo día y hora).
   * 4. Para citas que queden fuera del horario, las marca pendientes de reagendación.
   * 5. Envía correos informativos a los pacientes.
   */
  async rotarConsultorio(id: number, dto: RotarConsultorioDto) {
    const asignacionAnterior = await this.asignacionRepository.findOne({
      where: { idAsignacionDoctoresConsultorio: id },
      relations: [
        'doctor',
        'doctor.persona',
        'consultorio',
        'consultorio.posta',
        'especialidad',
      ],
    });
    if (!asignacionAnterior) {
      throw new NotFoundException(`Asignación con ID ${id} no encontrada`);
    }

    const nuevoConsultorio = await this.consultorioRepository.findOne({
      where: { idConsultorio: dto.idConsultorio },
      relations: ['posta', 'especialidad'],
    });
    if (!nuevoConsultorio) {
      throw new NotFoundException(
        `Consultorio con ID ${dto.idConsultorio} no encontrado`,
      );
    }

    const horaInicioNueva = this.normalizeHora(
      dto.horaInicio ?? asignacionAnterior.horaInicio,
    );
    const horaFinNueva = this.normalizeHora(
      dto.horaFin ?? asignacionAnterior.horaFin,
    );
    const diasSemanaNuevos = dto.diasSemana ?? asignacionAnterior.diasSemana;
    const turnoNombre = dto.turno ?? asignacionAnterior.turno;
    const duracionCita = dto.duracionCita ?? asignacionAnterior.duracionCita;
    const cuposDisponibles =
      dto.cuposDisponibles ?? asignacionAnterior.cuposDisponibles;
    const horasLibresMensuales =
      dto.horasLibresMensuales !== undefined
        ? dto.horasLibresMensuales
        : asignacionAnterior.horasLibresMensuales;

    const diasAnteriores = this.extraerDias(asignacionAnterior.diasSemana);
    const diasNuevos = this.extraerDias(diasSemanaNuevos);
    const turnoInicioAnterior = this.toMinutes(
      this.normalizeHora(asignacionAnterior.horaInicio),
    );
    const turnoFinAnterior = this.toMinutes(
      this.normalizeHora(asignacionAnterior.horaFin),
    );
    const turnoInicioNuevo = this.toMinutes(horaInicioNueva);
    const turnoFinNuevo = this.toMinutes(horaFinNueva);

    const hoy = new Date();
    const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const fechaInicioStr = dto.fechaInicio
      ? dto.fechaInicio.slice(0, 10)
      : hoyStr;
    const ahoraMin = hoy.getHours() * 60 + hoy.getMinutes();

    // 1. Buscar todas las citas pendientes del doctor a partir de fechaInicio
    const reservasDoctor = await this.reservaPacienteRepository.find({
      where: {
        doctor: { idDoctor: asignacionAnterior.doctor.idDoctor },
        estado: 'PENDIENTE',
        fechaCita: MoreThanOrEqual(fechaInicioStr as any),
      },
      relations: [
        'usuario',
        'usuario.persona',
        'especialidad',
        'posta',
        'doctor',
        'doctor.persona',
      ],
      order: { fechaCita: 'ASC', horaInicioCita: 'ASC' },
    });

    // 2. Filtrar las citas que pertenecían a este turno anterior
    const citasDelTurno = reservasDoctor.filter((r) => {
      if (!r.fechaCita || !r.horaInicioCita || !r.horaFinCita) return false;
      const fechaStr = normalizeDateStr(r.fechaCita);

      // Si es hoy, solo si no ha finalizado
      if (fechaStr === hoyStr) {
        const iniHoy = this.toMinutes(this.normalizeHora(r.horaInicioCita));
        if (iniHoy <= ahoraMin) return false;
      }

      const dia = this.diaSemanaDeFecha(fechaStr);
      const ini = this.toMinutes(this.normalizeHora(r.horaInicioCita));
      const fin = this.toMinutes(this.normalizeHora(r.horaFinCita));

      const diaEnTurnoAnterior =
        !diasAnteriores.length || diasAnteriores.includes(dia);
      const horaEnTurnoAnterior =
        ini >= turnoInicioAnterior && fin <= turnoFinAnterior;

      return diaEnTurnoAnterior && horaEnTurnoAnterior;
    });

    const citasAMigrar: ReservaPaciente[] = [];
    const citasFueraTurno: ReservaPaciente[] = [];

    for (const r of citasDelTurno) {
      const fechaStr = normalizeDateStr(r.fechaCita);
      const dia = this.diaSemanaDeFecha(fechaStr);
      const ini = this.toMinutes(this.normalizeHora(r.horaInicioCita));
      const fin = this.toMinutes(this.normalizeHora(r.horaFinCita));

      const diaEnTurnoNuevo = !diasNuevos.length || diasNuevos.includes(dia);
      const horaEnTurnoNuevo = ini >= turnoInicioNuevo && fin <= turnoFinNuevo;

      if (diaEnTurnoNuevo && horaEnTurnoNuevo) {
        citasAMigrar.push(r);
      } else {
        citasFueraTurno.push(r);
      }
    }

    // 3. Ejecutar cambios en BD mediante transacción
    let nuevaAsignacionGuardada: AsignacionDoctorConsultorio;

    await this.dataSource.transaction(async (manager) => {
      // a) Desactivar turno anterior
      asignacionAnterior.activo = false;
      await manager.save(AsignacionDoctorConsultorio, asignacionAnterior);

      // b) Crear nuevo turno con los datos actualizados
      const nuevaAsig = manager.create(AsignacionDoctorConsultorio, {
        doctor: asignacionAnterior.doctor,
        consultorio: nuevoConsultorio,
        especialidad: asignacionAnterior.especialidad,
        turno: turnoNombre,
        diasSemana: diasSemanaNuevos,
        horaInicio: horaInicioNueva,
        horaFin: horaFinNueva,
        duracionCita,
        cuposDisponibles,
        horasLibresMensuales,
        fechaInicio: fechaInicioStr,
        activo: true,
      });
      nuevaAsignacionGuardada = await manager.save(
        AsignacionDoctorConsultorio,
        nuevaAsig,
      );

      // c) Procesar citas que entran en el nuevo turno:
      // Cancelar la cita anterior y crear otra nueva asignándole el nuevo consultorio (y posta)
      for (const r of citasAMigrar) {
        const cancelada = manager.create(ReservaPacienteCancelada, {
          usuario: r.usuario,
          especialidad: r.especialidad,
          posta: r.posta,
          doctor: r.doctor,
          fechaCita: r.fechaCita,
          horaInicioCita: r.horaInicioCita,
          horaFinCita: r.horaFinCita,
          fechaSolicitud: r.fechaSolicitud,
          fechaCancelacionCita: new Date(),
          motivoCancelacion:
            'Cita reasignada automáticamente por rotación de consultorio médico (cuestiones administrativas).',
          observaciones: r.observaciones,
          estado: 'CANCELADA',
        });
        await manager.save(ReservaPacienteCancelada, cancelada);

        // Desvincular referencias en notificaciones para evitar errores de FK
        await this.notificationsService.detachReservaReferences(
          r.idReservaPaciente,
        );
        // Eliminar registro anterior para no violar restricciones UNIQUE
        await manager.delete(ReservaPaciente, {
          idReservaPaciente: r.idReservaPaciente,
        });

        // Crear la nueva cita con la nueva posta/consultorio
        const nuevaReserva = manager.create(ReservaPaciente, {
          usuario: r.usuario,
          especialidad: r.especialidad,
          posta: nuevoConsultorio.posta,
          doctor: r.doctor,
          fechaCita: r.fechaCita,
          horaInicioCita: r.horaInicioCita,
          horaFinCita: r.horaFinCita,
          fechaSolicitud: r.fechaSolicitud,
          observaciones: r.observaciones,
          estado: 'PENDIENTE',
        });
        await manager.save(ReservaPaciente, nuevaReserva);
      }

      // d) Procesar citas que quedan fuera del nuevo turno
      for (const r of citasFueraTurno) {
        r.motivoReagendacion =
          'El doctor ha cambiado de turno. Su cita será reagendada lo más antes posible, o puede cancelarla y agendar en otro horario.';
        await manager.save(ReservaPaciente, r);
      }
    });

    // 4. Enviar correos y notificaciones en background después del commit
    void this.enviarNotificacionesRotacion(
      citasAMigrar,
      citasFueraTurno,
      nuevoConsultorio,
    );

    return {
      success: true,
      mensaje: 'Rotación de consultorio realizada exitosamente.',
      nuevaAsignacion: nuevaAsignacionGuardada!,
      citasMigradas: citasAMigrar.length,
      citasFueraTurno: citasFueraTurno.length,
    };
  }

  private async enviarNotificacionesRotacion(
    citasMigradas: ReservaPaciente[],
    citasFueraTurno: ReservaPaciente[],
    nuevoConsultorio: ConsultorioEspecialidad,
  ): Promise<void> {
    const nuevoConsultorioTexto = `N°${nuevoConsultorio.numeroConsultorio}${nuevoConsultorio.pisoUbicacion ? ` (Piso ${nuevoConsultorio.pisoUbicacion})` : ''}`;
    const nuevaPostaNombre = nuevoConsultorio.posta?.nombre || 'Posta médica';

    // 1. Citas que encajan en el nuevo turno
    for (const r of citasMigradas) {
      try {
        const email = r.usuario?.persona?.email?.trim();
        const pacienteNombre = getPersonaFullName(r.usuario?.persona);
        const doctorNombre = getPersonaFullName(r.doctor?.persona);
        const fecha = formatDisplayDate(r.fechaCita);
        const hora = formatTimeShort(r.horaInicioCita);

        if (r.usuario?.idUsuario) {
          await this.notificationsService.createIfNotExists({
            idUsuario: r.usuario.idUsuario,
            tipo: NotificationType.CITA_REAGENDADA,
            titulo: 'Cambio de consultorio de su cita',
            mensaje: `Por motivos administrativos se modificó el lugar de su cita con el Dr. ${doctorNombre}. Su cita se mantiene para el ${fecha} a las ${hora} en ${nuevaPostaNombre}, Consultorio ${nuevoConsultorioTexto}.`,
            metadata: {
              doctorNombre,
              fecha,
              hora,
              posta: nuevaPostaNombre,
              consultorio: nuevoConsultorioTexto,
            },
            claveDedup: `ROT_LOC_${r.idReservaPaciente}_${Date.now()}_${Math.random()}`,
          });
        }

        if (email) {
          await this.mailService.sendAppointmentLocationChanged(email, {
            pacienteNombre,
            doctorNombre,
            fecha,
            hora,
            posta: nuevaPostaNombre,
            especialidad: r.especialidad?.nombre || 'Consulta médica',
            nuevoConsultorio: nuevoConsultorioTexto,
          });
        }
      } catch (err) {
        // Ignorar fallo de envío individual
      }
    }

    // 2. Citas que quedaron fuera del nuevo turno
    for (const r of citasFueraTurno) {
      try {
        const email = r.usuario?.persona?.email?.trim();
        const pacienteNombre = getPersonaFullName(r.usuario?.persona);
        const doctorNombre = getPersonaFullName(r.doctor?.persona);
        const fecha = formatDisplayDate(r.fechaCita);
        const hora = formatTimeShort(r.horaInicioCita);

        if (r.usuario?.idUsuario) {
          await this.notificationsService.createIfNotExists({
            idUsuario: r.usuario.idUsuario,
            tipo: NotificationType.CITA_CANCELADA,
            titulo: 'Aviso: cambio de turno del médico',
            mensaje: `El Dr. ${doctorNombre} ha cambiado su turno de atención. Su cita del ${fecha} a las ${hora} será reagendada a la brevedad, o si lo prefiere puede cancelarla desde el sistema y agendar en otro horario.`,
            metadata: { doctorNombre, fecha, hora },
            claveDedup: `ROT_FUERA_${r.idReservaPaciente}_${Date.now()}_${Math.random()}`,
          });
        }

        if (email) {
          await this.mailService.sendAppointmentShiftChangedPending(email, {
            pacienteNombre,
            doctorNombre,
            fecha,
            hora,
            posta: r.posta?.nombre || 'Posta médica',
            especialidad: r.especialidad?.nombre || 'Consulta médica',
          });
        }
      } catch (err) {
        // Ignorar fallo de envío individual
      }
    }
  }

  private normalizeHora(value?: string | null): string {
    if (!value) return '00:00:00';
    const parts = String(value).split(':');
    const h = parts[0]?.padStart(2, '0') || '00';
    const m = parts[1]?.padStart(2, '0') || '00';
    const s = (parts[2] || '00').padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  private toMinutes(timeStr: string): number {
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + (m || 0);
  }

  private normalizarDia(texto: string): string {
    return texto
      .toUpperCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private extraerDias(diasSemana: string | null | undefined): string[] {
    if (!diasSemana) return [];
    return diasSemana
      .split(',')
      .map((d) => this.normalizarDia(d))
      .filter(Boolean);
  }

  private diaSemanaDeFecha(fechaCita: string): string {
    const dias = [
      'DOMINGO',
      'LUNES',
      'MARTES',
      'MIERCOLES',
      'JUEVES',
      'VIERNES',
      'SABADO',
    ];
    const d = new Date(fechaCita + 'T00:00:00');
    return dias[d.getDay()];
  }

  /**
   * Cron diario a las 07:00 AM (hora La Paz):
   * Envía un correo recordatorio a pacientes con citas pendientes en turnos cuya fechaInicio es hoy,
   * avisando que a partir de hoy las consultas con el doctor se trasladaron a la nueva ubicación.
   */
  @Cron('0 0 7 * * *', { timeZone: 'America/La_Paz' })
  async enviarRecordatoriosInicioTurno(): Promise<void> {
    const hoyStr = formatLaPazDateKey(new Date());
    const asignacionesQueInicianHoy = await this.asignacionRepository.find({
      where: { activo: true, fechaInicio: hoyStr },
      relations: [
        'doctor',
        'doctor.persona',
        'consultorio',
        'consultorio.posta',
        'especialidad',
      ],
    });

    if (!asignacionesQueInicianHoy.length) return;

    for (const asig of asignacionesQueInicianHoy) {
      if (!asig.doctor?.idDoctor || !asig.horaInicio || !asig.horaFin) continue;

      const diasTurno = this.extraerDias(asig.diasSemana);
      const inicioMin = this.toMinutes(this.normalizeHora(asig.horaInicio));
      const finMin = this.toMinutes(this.normalizeHora(asig.horaFin));

      const reservasPendientes = await this.reservaPacienteRepository.find({
        where: {
          doctor: { idDoctor: asig.doctor.idDoctor },
          estado: 'PENDIENTE',
          fechaCita: MoreThanOrEqual(hoyStr as any),
        },
        relations: [
          'usuario',
          'usuario.persona',
          'doctor',
          'doctor.persona',
          'especialidad',
          'posta',
        ],
        order: { fechaCita: 'ASC', horaInicioCita: 'ASC' },
      });

      const nombreDoctor = getPersonaFullName(asig.doctor.persona) || 'Médico';
      const nombrePosta = asig.consultorio?.posta?.nombre || 'Posta médica';
      const numConsultorio = asig.consultorio?.numeroConsultorio
        ? `Consultorio ${asig.consultorio.numeroConsultorio}`
        : undefined;
      const fechaInicioFmt = formatDisplayDate(hoyStr);

      for (const r of reservasPendientes) {
        const fechaStr = normalizeDateStr(r.fechaCita);
        if (!fechaStr || !r.horaInicioCita || !r.horaFinCita) continue;

        const dia = this.diaSemanaDeFecha(fechaStr);
        const ini = this.toMinutes(this.normalizeHora(r.horaInicioCita));
        const fin = this.toMinutes(this.normalizeHora(r.horaFinCita));

        const enDias = !diasTurno.length || diasTurno.includes(dia);
        const enHorario = ini >= inicioMin && fin <= finMin;
        if (!enDias || !enHorario) continue;

        const email = r.usuario?.persona?.email?.trim();
        if (!email) continue;

        try {
          await this.mailService.sendAppointmentLocationStartReminder(email, {
            pacienteNombre: getPersonaFullName(r.usuario?.persona) || 'Paciente',
            doctorNombre: nombreDoctor,
            especialidad:
              asig.especialidad?.nombre ||
              r.especialidad?.nombre ||
              'Consulta médica',
            posta: nombrePosta,
            fecha: formatDisplayDate(r.fechaCita),
            hora: `${formatTimeShort(r.horaInicioCita)} - ${formatTimeShort(r.horaFinCita)}`,
            fechaInicio: fechaInicioFmt,
            nuevoConsultorio: numConsultorio,
          });
        } catch (err) {
          this.logger.warn(
            `Error enviando recordatorio de inicio de turno (${asig.idAsignacionDoctoresConsultorio}) a ${email}: ${err}`,
          );
        }
      }
    }
  }

  async findAllSuspensionesActivas(): Promise<SuspensionTurnoDoctor[]> {
    const hoyStr = formatLaPazDateKey(new Date());
    return this.suspensionRepository.find({
      where: {
        activo: true,
        fechaFin: MoreThanOrEqual(hoyStr as any),
      },
      relations: [
        'asignacion',
        'doctorTitular',
        'doctorTitular.persona',
        'doctorReemplazo',
        'doctorReemplazo.persona',
      ],
      order: { fechaInicio: 'ASC' },
    });
  }

  private async getReservasDelTurno(
    asignacion: AsignacionDoctorConsultorio,
    desdeFecha: string,
    hastaFecha?: string,
  ): Promise<ReservaPaciente[]> {
    const diasTurno = this.extraerDias(asignacion.diasSemana);
    const turnoInicio = this.toMinutes(this.normalizeHora(asignacion.horaInicio));
    const turnoFin = this.toMinutes(this.normalizeHora(asignacion.horaFin));
    const hoyStr = formatLaPazDateKey(new Date());
    const ahora = new Date();
    const ahoraMin = ahora.getHours() * 60 + ahora.getMinutes();

    const reservasDoctor = await this.reservaPacienteRepository.find({
      where: {
        doctor: { idDoctor: asignacion.doctor.idDoctor },
        estado: 'PENDIENTE',
        fechaCita: MoreThanOrEqual(desdeFecha as any),
      },
      relations: [
        'usuario',
        'usuario.persona',
        'especialidad',
        'posta',
        'doctor',
        'doctor.persona',
      ],
      order: { fechaCita: 'ASC', horaInicioCita: 'ASC' },
    });

    return reservasDoctor.filter((r) => {
      if (!r.fechaCita || !r.horaInicioCita || !r.horaFinCita) return false;
      const fechaStr = normalizeDateStr(r.fechaCita);
      if (!fechaStr) return false;
      if (hastaFecha && fechaStr > hastaFecha) return false;

      if (fechaStr === hoyStr) {
        const iniHoy = this.toMinutes(this.normalizeHora(r.horaInicioCita));
        if (iniHoy <= ahoraMin) return false;
      }

      const dia = this.diaSemanaDeFecha(fechaStr);
      const ini = this.toMinutes(this.normalizeHora(r.horaInicioCita));
      const fin = this.toMinutes(this.normalizeHora(r.horaFinCita));
      const enDias = !diasTurno.length || diasTurno.includes(dia);
      const enHoras = ini >= turnoInicio && fin <= turnoFin;
      return enDias && enHoras;
    });
  }

  private citaEncajaEnAsignaciones(
    reserva: ReservaPaciente,
    asignaciones: AsignacionDoctorConsultorio[],
  ): boolean {
    if (!asignaciones.length || !reserva.fechaCita || !reserva.horaInicioCita || !reserva.horaFinCita) {
      return false;
    }
    const fechaStr = normalizeDateStr(reserva.fechaCita);
    const dia = this.diaSemanaDeFecha(fechaStr);
    const ini = this.toMinutes(this.normalizeHora(reserva.horaInicioCita));
    const fin = this.toMinutes(this.normalizeHora(reserva.horaFinCita));

    return asignaciones.some((asig) => {
      const dias = this.extraerDias(asig.diasSemana);
      const tIni = this.toMinutes(this.normalizeHora(asig.horaInicio));
      const tFin = this.toMinutes(this.normalizeHora(asig.horaFin));
      const enDias = !dias.length || dias.includes(dia);
      const enHoras = ini >= tIni && fin <= tFin;
      return enDias && enHoras;
    });
  }

  /**
   * Suspender Turno (definitivo):
   * - Desactiva el turno del doctor titular (activo = false).
   * - No crea un turno nuevo al doctor destino.
   * - Migra las citas pendientes al doctor destino conservando día y hora.
   * - Si existe choque de horario con otra cita del doctor destino, la cita entrante se cancela y se notifica por correo.
   * - Si no choca pero cae fuera del horario habitual del doctor destino, se marca con motivoReagendacion ("REAGENDAR").
   * - Notifica al doctor destino la cantidad de citas migradas.
   */
  async suspenderTurno(id: number, dto: SuspenderTurnoDto) {
    const asignacion = await this.asignacionRepository.findOne({
      where: { idAsignacionDoctoresConsultorio: id },
      relations: [
        'doctor',
        'doctor.persona',
        'consultorio',
        'consultorio.posta',
        'especialidad',
      ],
    });
    if (!asignacion) {
      throw new NotFoundException(`Asignación con ID ${id} no encontrada`);
    }

    const doctorDestino = await this.doctorRepository.findOne({
      where: { idDoctor: dto.idDoctorDestino },
      relations: ['persona', 'especialidad'],
    });
    if (!doctorDestino) {
      throw new NotFoundException(
        `Doctor destino con ID ${dto.idDoctorDestino} no encontrado`,
      );
    }

    const asignacionesDestino = await this.asignacionRepository.find({
      where: {
        doctor: { idDoctor: doctorDestino.idDoctor },
        activo: true,
      },
    });

    const hoyStr = formatLaPazDateKey(new Date());
    const citasTurno = await this.getReservasDelTurno(asignacion, hoyStr);

    const reservasDestinoExistentes = await this.reservaPacienteRepository.find({
      where: {
        doctor: { idDoctor: doctorDestino.idDoctor },
        estado: In([...ESTADOS_OCUPAN_AGENDA]),
        fechaCita: MoreThanOrEqual(hoyStr as any),
      },
    });

    const ocupadosDestino = new Set(
      reservasDestinoExistentes.map(
        (rd) =>
          `${normalizeDateStr(rd.fechaCita)}|${this.normalizeHora(rd.horaInicioCita)}`,
      ),
    );

    const citasMigradas: Array<{
      reserva: ReservaPaciente;
      requiereReagendar: boolean;
    }> = [];
    const citasCanceladas: ReservaPaciente[] = [];

    await this.dataSource.transaction(async (manager) => {
      asignacion.activo = false;
      await manager.save(AsignacionDoctorConsultorio, asignacion);

      for (const r of citasTurno) {
        const key = `${normalizeDateStr(r.fechaCita)}|${this.normalizeHora(r.horaInicioCita)}`;
        if (ocupadosDestino.has(key)) {
          const cancelada = manager.create(ReservaPacienteCancelada, {
            usuario: r.usuario,
            especialidad: r.especialidad,
            posta: r.posta,
            doctor: r.doctor,
            fechaCita: r.fechaCita,
            horaInicioCita: r.horaInicioCita,
            horaFinCita: r.horaFinCita,
            fechaSolicitud: r.fechaSolicitud,
            fechaCancelacionCita: new Date(),
            motivoCancelacion:
              'Cita cancelada por choque de horario tras suspensión de turno del médico original.',
            observaciones: r.observaciones,
            estado: 'CANCELADA',
          });
          await manager.save(ReservaPacienteCancelada, cancelada);
          await this.notificationsService.detachReservaReferences(
            r.idReservaPaciente,
          );
          await manager.delete(ReservaPaciente, {
            idReservaPaciente: r.idReservaPaciente,
          });
          citasCanceladas.push(r);
        } else {
          ocupadosDestino.add(key);
          const encaja = this.citaEncajaEnAsignaciones(r, asignacionesDestino);
          if (!encaja) {
            r.motivoReagendacion =
              'Cita migrada por suspensión de turno; se encuentra fuera del horario habitual del nuevo médico (REAGENDAR).';
          }
          r.doctor = doctorDestino;
          const saved = await manager.save(ReservaPaciente, r);
          citasMigradas.push({ reserva: saved, requiereReagendar: !encaja });
        }
      }
    });

    const nombreOrigen = getPersonaFullName(asignacion.doctor?.persona) || 'Médico';
    const nombreDestino = getPersonaFullName(doctorDestino.persona) || 'Médico';

    void this.notificarSuspension(
      nombreOrigen,
      nombreDestino,
      doctorDestino,
      citasMigradas,
      citasCanceladas,
      false,
    );

    return {
      message: 'Turno suspendido y reservas procesadas correctamente',
      turnoSuspendidoId: asignacion.idAsignacionDoctoresConsultorio,
      citasMigradas: citasMigradas.length,
      citasCanceladas: citasCanceladas.length,
    };
  }

  /**
   * Suspender Temporalmente:
   * - Registra la suspensión en `suspensiones_turno_doctor`.
   * - Reasigna las citas pendientes dentro de [fechaInicio, fechaFin] al doctor reemplazante.
   * - Si hay choque con otra cita del reemplazante, cancela la entrante y notifica por correo.
   * - Las citas posteriores a fechaFin permanecen con el médico titular.
   */
  async suspenderTemporalmente(id: number, dto: SuspenderTemporalDto) {
    const asignacion = await this.asignacionRepository.findOne({
      where: { idAsignacionDoctoresConsultorio: id },
      relations: [
        'doctor',
        'doctor.persona',
        'consultorio',
        'consultorio.posta',
        'especialidad',
      ],
    });
    if (!asignacion) {
      throw new NotFoundException(`Asignación con ID ${id} no encontrada`);
    }

    const doctorReemplazo = await this.doctorRepository.findOne({
      where: { idDoctor: dto.idDoctorReemplazo },
      relations: ['persona', 'especialidad'],
    });
    if (!doctorReemplazo) {
      throw new NotFoundException(
        `Doctor reemplazante con ID ${dto.idDoctorReemplazo} no encontrado`,
      );
    }

    const fechaInicioStr = dto.fechaInicio.slice(0, 10);
    const fechaFinStr = dto.fechaFin.slice(0, 10);

    const citasEnRango = await this.getReservasDelTurno(
      asignacion,
      fechaInicioStr,
      fechaFinStr,
    );

    const reservasReemplazoExistentes =
      await this.reservaPacienteRepository.find({
        where: {
          doctor: { idDoctor: doctorReemplazo.idDoctor },
          estado: In([...ESTADOS_OCUPAN_AGENDA]),
          fechaCita: MoreThanOrEqual(fechaInicioStr as any),
        },
      });

    const ocupadosReemplazo = new Set(
      reservasReemplazoExistentes.map(
        (rd) =>
          `${normalizeDateStr(rd.fechaCita)}|${this.normalizeHora(rd.horaInicioCita)}`,
      ),
    );

    const citasMigradas: Array<{
      reserva: ReservaPaciente;
      requiereReagendar: boolean;
    }> = [];
    const citasCanceladas: ReservaPaciente[] = [];
    let suspensionGuardada: SuspensionTurnoDoctor;

    await this.dataSource.transaction(async (manager) => {
      const nuevaSuspension = manager.create(SuspensionTurnoDoctor, {
        asignacion,
        doctorTitular: asignacion.doctor,
        doctorReemplazo,
        fechaInicio: fechaInicioStr,
        fechaFin: fechaFinStr,
        motivo: dto.motivo?.trim() || null,
        activo: true,
      });
      suspensionGuardada = await manager.save(
        SuspensionTurnoDoctor,
        nuevaSuspension,
      );

      for (const r of citasEnRango) {
        const key = `${normalizeDateStr(r.fechaCita)}|${this.normalizeHora(r.horaInicioCita)}`;
        if (ocupadosReemplazo.has(key)) {
          const cancelada = manager.create(ReservaPacienteCancelada, {
            usuario: r.usuario,
            especialidad: r.especialidad,
            posta: r.posta,
            doctor: r.doctor,
            fechaCita: r.fechaCita,
            horaInicioCita: r.horaInicioCita,
            horaFinCita: r.horaFinCita,
            fechaSolicitud: r.fechaSolicitud,
            fechaCancelacionCita: new Date(),
            motivoCancelacion:
              'Cita cancelada por choque de horario con el médico reemplazante durante suspensión temporal.',
            observaciones: r.observaciones,
            estado: 'CANCELADA',
          });
          await manager.save(ReservaPacienteCancelada, cancelada);
          await this.notificationsService.detachReservaReferences(
            r.idReservaPaciente,
          );
          await manager.delete(ReservaPaciente, {
            idReservaPaciente: r.idReservaPaciente,
          });
          citasCanceladas.push(r);
        } else {
          ocupadosReemplazo.add(key);
          r.doctor = doctorReemplazo;
          const saved = await manager.save(ReservaPaciente, r);
          citasMigradas.push({ reserva: saved, requiereReagendar: false });
        }
      }
    });

    const nombreOrigen = getPersonaFullName(asignacion.doctor?.persona) || 'Médico';
    const nombreDestino = getPersonaFullName(doctorReemplazo.persona) || 'Médico';

    void this.notificarSuspension(
      nombreOrigen,
      nombreDestino,
      doctorReemplazo,
      citasMigradas,
      citasCanceladas,
      true,
      fechaInicioStr,
      fechaFinStr,
      dto.motivo,
    );

    return {
      message: 'Suspensión temporal registrada correctamente',
      suspension: suspensionGuardada!,
      citasReasignadas: citasMigradas.length,
      citasCanceladas: citasCanceladas.length,
    };
  }

  private async notificarSuspension(
    nombreOrigen: string,
    nombreDestino: string,
    doctorDestino: Doctor,
    citasMigradas: Array<{
      reserva: ReservaPaciente;
      requiereReagendar: boolean;
    }>,
    citasCanceladas: ReservaPaciente[],
    esTemporal: boolean,
    fechaInicio?: string,
    fechaFin?: string,
    motivo?: string,
  ): Promise<void> {
    for (const item of citasMigradas) {
      const r = item.reserva;
      const email = r.usuario?.persona?.email?.trim();
      if (!email) continue;
      try {
        await this.mailService.sendAppointmentDoctorChanged(email, {
          pacienteNombre: getPersonaFullName(r.usuario?.persona) || 'Paciente',
          doctorNombre: nombreDestino,
          doctorAnteriorNombre: nombreOrigen,
          especialidad: r.especialidad?.nombre || 'Consulta médica',
          posta: r.posta?.nombre || 'Posta médica',
          fecha: formatDisplayDate(r.fechaCita),
          hora: `${formatTimeShort(r.horaInicioCita)} - ${formatTimeShort(r.horaFinCita)}`,
          esTemporal,
          requiereReagendar: item.requiereReagendar,
        });
      } catch (err) {
        this.logger.warn(`Error enviando correo de cambio de médico a ${email}: ${err}`);
      }
    }

    for (const r of citasCanceladas) {
      const email = r.usuario?.persona?.email?.trim();
      if (!email) continue;
      try {
        await this.mailService.sendAppointmentCancelledByCollision(email, {
          pacienteNombre: getPersonaFullName(r.usuario?.persona) || 'Paciente',
          doctorNombre: nombreOrigen,
          especialidad: r.especialidad?.nombre || 'Consulta médica',
          posta: r.posta?.nombre || 'Posta médica',
          fecha: formatDisplayDate(r.fechaCita),
          hora: `${formatTimeShort(r.horaInicioCita)} - ${formatTimeShort(r.horaFinCita)}`,
          motivo: esTemporal
            ? 'Choque de horario con el médico reemplazante durante una suspensión temporal del turno.'
            : 'Choque de horario al migrar las citas tras la suspensión del turno del médico original.',
        });
      } catch (err) {
        this.logger.warn(`Error enviando correo de cancelación por choque a ${email}: ${err}`);
      }
    }

    const emailDocDestino = doctorDestino.persona?.email?.trim();
    if (emailDocDestino) {
      try {
        await this.mailService.sendDoctorAppointmentsMigratedNotice(
          emailDocDestino,
          {
            doctorDestinoNombre: nombreDestino,
            doctorOrigenNombre: nombreOrigen,
            cantidad: citasMigradas.length,
            esTemporal,
            fechaInicio: fechaInicio ? formatDisplayDate(fechaInicio) : undefined,
            fechaFin: fechaFin ? formatDisplayDate(fechaFin) : undefined,
            motivo,
          },
        );
      } catch (err) {
        this.logger.warn(`Error enviando correo al doctor destino ${emailDocDestino}: ${err}`);
      }
    }
  }

  /**
   * Cancelar suspensión temporal:
   * - La suspensión queda vigente hasta el día de hoy; el médico titular vuelve mañana (hoy + 1).
   * - Marca la suspensión con activo = false para conservar historial.
   * - Devuelve al médico titular las citas PENDIENTE dentro de [mañana, fechaFin] que tenía el reemplazante.
   * - Envía correos a los pacientes afectados (con recordatorio de cita si es >= hoy) y al médico reemplazante.
   */
  async cancelarSuspensionTemporal(idSuspension: number) {
    const suspension = await this.suspensionRepository.findOne({
      where: { idSuspensionTurno: idSuspension },
      relations: [
        'asignacion',
        'asignacion.consultorio',
        'asignacion.consultorio.posta',
        'asignacion.especialidad',
        'doctorTitular',
        'doctorTitular.persona',
        'doctorReemplazo',
        'doctorReemplazo.persona',
      ],
    });
    if (!suspension) {
      throw new NotFoundException(
        `Suspensión temporal con ID ${idSuspension} no encontrada`,
      );
    }

    const hoyDate = new Date();
    const hoyStr = formatLaPazDateKey(hoyDate);
    const mananaDate = new Date(hoyStr + 'T00:00:00');
    mananaDate.setDate(mananaDate.getDate() + 1);
    const mananaStr = `${mananaDate.getFullYear()}-${String(mananaDate.getMonth() + 1).padStart(2, '0')}-${String(mananaDate.getDate()).padStart(2, '0')}`;
    const fechaFinOriginal = normalizeDateStr(suspension.fechaFin);

    const asignacion = suspension.asignacion;
    const diasTurno = this.extraerDias(asignacion?.diasSemana);
    const turnoInicio = asignacion?.horaInicio
      ? this.toMinutes(this.normalizeHora(asignacion.horaInicio))
      : 0;
    const turnoFin = asignacion?.horaFin
      ? this.toMinutes(this.normalizeHora(asignacion.horaFin))
      : 24 * 60;

    // Buscar citas PENDIENTE actualmente en poder del reemplazante desde mañana hasta fechaFinOriginal
    const citasARetornar =
      fechaFinOriginal && mananaStr <= fechaFinOriginal
        ? (
            await this.reservaPacienteRepository.find({
              where: {
                doctor: { idDoctor: suspension.doctorReemplazo.idDoctor },
                estado: 'PENDIENTE',
                fechaCita: MoreThanOrEqual(mananaStr as any),
              },
              relations: [
                'usuario',
                'usuario.persona',
                'especialidad',
                'posta',
                'doctor',
                'doctor.persona',
              ],
              order: { fechaCita: 'ASC', horaInicioCita: 'ASC' },
            })
          ).filter((r) => {
            if (!r.fechaCita || !r.horaInicioCita || !r.horaFinCita)
              return false;
            const fStr = normalizeDateStr(r.fechaCita);
            if (!fStr || fStr > fechaFinOriginal) return false;
            const dia = this.diaSemanaDeFecha(fStr);
            const ini = this.toMinutes(this.normalizeHora(r.horaInicioCita));
            const fin = this.toMinutes(this.normalizeHora(r.horaFinCita));
            const enDias = !diasTurno.length || diasTurno.includes(dia);
            const enHoras = ini >= turnoInicio && fin <= turnoFin;
            return enDias && enHoras;
          })
        : [];

    // Verificar ocupados del titular por seguridad
    const ocupadosTitularSet = new Set(
      (
        await this.reservaPacienteRepository.find({
          where: {
            doctor: { idDoctor: suspension.doctorTitular.idDoctor },
            estado: In([...ESTADOS_OCUPAN_AGENDA]),
            fechaCita: MoreThanOrEqual(mananaStr as any),
          },
        })
      ).map(
        (rd) =>
          `${normalizeDateStr(rd.fechaCita)}|${this.normalizeHora(rd.horaInicioCita)}`,
      ),
    );

    const citasDevueltas: ReservaPaciente[] = [];
    const citasCanceladas: ReservaPaciente[] = [];

    await this.dataSource.transaction(async (manager) => {
      suspension.activo = false;
      await manager.save(SuspensionTurnoDoctor, suspension);

      for (const r of citasARetornar) {
        const key = `${normalizeDateStr(r.fechaCita)}|${this.normalizeHora(r.horaInicioCita)}`;
        if (ocupadosTitularSet.has(key)) {
          const cancelada = manager.create(ReservaPacienteCancelada, {
            usuario: r.usuario,
            especialidad: r.especialidad,
            posta: r.posta,
            doctor: r.doctor,
            fechaCita: r.fechaCita,
            horaInicioCita: r.horaInicioCita,
            horaFinCita: r.horaFinCita,
            fechaSolicitud: r.fechaSolicitud,
            fechaCancelacionCita: new Date(),
            motivoCancelacion:
              'Cita cancelada por choque de horario al cancelar anticipadamente la suspensión temporal.',
            observaciones: r.observaciones,
            estado: 'CANCELADA',
          });
          await manager.save(ReservaPacienteCancelada, cancelada);
          await this.notificationsService.detachReservaReferences(
            r.idReservaPaciente,
          );
          await manager.delete(ReservaPaciente, {
            idReservaPaciente: r.idReservaPaciente,
          });
          citasCanceladas.push(r);
        } else {
          ocupadosTitularSet.add(key);
          r.doctor = suspension.doctorTitular;
          const saved = await manager.save(ReservaPaciente, r);
          citasDevueltas.push(saved);
        }
      }
    });

    const nombreTitular =
      getPersonaFullName(suspension.doctorTitular?.persona) || 'Médico titular';
    const nombreReemplazo =
      getPersonaFullName(suspension.doctorReemplazo?.persona) ||
      'Médico reemplazante';
    const fechaVueltaFmt = formatDisplayDate(mananaStr);

    // Enviar correos en segundo plano
    void (async () => {
      for (const r of citasDevueltas) {
        const email = r.usuario?.persona?.email?.trim();
        if (!email) continue;
        const fStr = normalizeDateStr(r.fechaCita);
        const conRecordatorio = Boolean(fStr && fStr >= hoyStr);
        try {
          await this.mailService.sendTemporarySuspensionCancelledToPatient(
            email,
            {
              pacienteNombre:
                getPersonaFullName(r.usuario?.persona) || 'Paciente',
              doctorNombre: nombreTitular,
              especialidad: r.especialidad?.nombre || 'Consulta médica',
              posta:
                asignacion?.consultorio?.posta?.nombre ||
                r.posta?.nombre ||
                'Posta médica',
              fecha: formatDisplayDate(r.fechaCita),
              hora: `${formatTimeShort(r.horaInicioCita)} - ${formatTimeShort(r.horaFinCita)}`,
              fechaVuelta: fechaVueltaFmt,
              conRecordatorioCita: conRecordatorio,
            },
          );
        } catch (err) {
          this.logger.warn(
            `Error enviando correo de cancelación de suspensión a ${email}: ${err}`,
          );
        }
      }

      const emailReemplazo = suspension.doctorReemplazo?.persona?.email?.trim();
      if (emailReemplazo) {
        try {
          await this.mailService.sendTemporarySuspensionCancelledToReplacement(
            emailReemplazo,
            {
              doctorReemplazoNombre: nombreReemplazo,
              doctorTitularNombre: nombreTitular,
              fechaVuelta: fechaVueltaFmt,
              citasDevueltas: citasDevueltas.length,
            },
          );
        } catch (err) {
          this.logger.warn(
            `Error enviando correo de fin de reemplazo a ${emailReemplazo}: ${err}`,
          );
        }
      }
    })();

    return {
      message:
        'Suspensión temporal cancelada; el médico titular retoma su turno a partir de mañana',
      fechaVuelta: mananaStr,
      citasDevueltas: citasDevueltas.length,
      citasCanceladas: citasCanceladas.length,
    };
  }
}
