import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ReservaPaciente } from '../appointments/entities/reserva-paciente.entity';
import { AsignacionDoctorConsultorio } from '../medical/entities/asignacion-doctor-consultorio.entity';
import { NotificationsService } from './notifications.service';
import { UsuariosService } from '../../usuarios/usuarios.service';
import {
  formatLaPazDateKey,
  getLaPazDateParts,
  normalizeDateStr,
  parseAppointmentDateTime,
  isWithinWindow,
} from './utils/notification-date.util';

const DIAS_SEMANA_KEY = [
  'DOMINGO',
  'LUNES',
  'MARTES',
  'MIERCOLES',
  'JUEVES',
  'VIERNES',
  'SABADO',
];

function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const parts = String(timeStr).split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function normalizeDiasSemana(dias: string | null | undefined): string[] {
  if (!dias) return [];
  return dias
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean);
}

@Injectable()
export class NotificationsSchedulerService {
  private readonly logger = new Logger(NotificationsSchedulerService.name);
  private running = false;

  constructor(
    @InjectRepository(ReservaPaciente)
    private readonly reservaRepository: Repository<ReservaPaciente>,
    @InjectRepository(AsignacionDoctorConsultorio)
    private readonly asignacionRepository: Repository<AsignacionDoctorConsultorio>,
    private readonly notificationsService: NotificationsService,
    private readonly usuariosService: UsuariosService,
  ) {}

  private async loadUpcomingPendingReservas(
    dateKeys: string[],
  ): Promise<ReservaPaciente[]> {
    return this.reservaRepository.find({
      where: {
        estado: 'PENDIENTE',
        fechaCita: In(dateKeys) as any,
      },
      relations: [
        'usuario',
        'usuario.persona',
        'doctor',
        'doctor.persona',
        'especialidad',
        'posta',
      ],
    });
  }

  @Cron('0 * * * * *')
  async processMinuteNotifications(): Promise<void> {
    if (this.running) return;
    this.running = true;

    try {
      const nowDate = new Date();
      const nowMs = nowDate.getTime();
      const todayKey = formatLaPazDateKey(nowDate);
      const tomorrowKey = formatLaPazDateKey(
        new Date(nowMs + 24 * 60 * 60 * 1000),
      );

      const reservas = await this.loadUpcomingPendingReservas([
        todayKey,
        tomorrowKey,
      ]);

      await this.processAppointmentReminders(reservas, nowMs);
      await this.processDoctorMidShiftNotifications(nowDate, todayKey);
    } catch (err) {
      this.logger.error('Error en NotificationsSchedulerService', err);
    } finally {
      this.running = false;
    }
  }

  private async processAppointmentReminders(
    reservas: ReservaPaciente[],
    nowMs: number,
  ): Promise<void> {
    const windowMinutes = 2;

    for (const reserva of reservas) {
      const appointmentMs = parseAppointmentDateTime(
        reserva.fechaCita,
        reserva.horaInicioCita,
      )?.getTime();
      if (!appointmentMs) continue;

      const idPaciente = reserva.usuario?.idUsuario;

      // Paciente: 24 horas antes
      if (idPaciente) {
        const target24h = appointmentMs - 24 * 60 * 60 * 1000;
        if (isWithinWindow(target24h, nowMs, windowMinutes)) {
          await this.notificationsService.notifyReminder24h(
            reserva,
            'paciente',
            idPaciente,
          );
        }
      }

      // Paciente y Doctor: 10 minutos antes
      const target10m = appointmentMs - 10 * 60 * 1000;
      if (isWithinWindow(target10m, nowMs, windowMinutes)) {
        if (idPaciente) {
          await this.notificationsService.notifyReminder10m(
            reserva,
            'paciente',
            idPaciente,
          );
        }

        const idPersonaDoctor = reserva.doctor?.persona?.idPersona;
        if (idPersonaDoctor) {
          const doctorUsuario =
            await this.usuariosService.findOneByPersona(idPersonaDoctor);
          if (doctorUsuario && !doctorUsuario.deletedAt) {
            await this.notificationsService.notifyReminder10m(
              reserva,
              'doctor',
              doctorUsuario.idUsuario,
            );
          }
        }
      }
    }
  }

  private async processDoctorMidShiftNotifications(
    nowDate: Date,
    todayKey: string,
  ): Promise<void> {
    const { year, month, day, hour, minute } = getLaPazDateParts(nowDate);
    const nowMin = hour * 60 + minute;
    const dayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const todayDayName = DIAS_SEMANA_KEY[dayIndex];

    const asignaciones = await this.asignacionRepository.find({
      where: { activo: true },
      relations: ['doctor', 'doctor.persona'],
    });

    const dueAsignaciones = asignaciones.filter((asig) => {
      if (asig.fechaInicio && normalizeDateStr(asig.fechaInicio) > todayKey) {
        return false;
      }
      const dias = normalizeDiasSemana(asig.diasSemana);
      if (dias.length > 0 && !dias.includes(todayDayName)) {
        return false;
      }
      const startMin = parseTimeToMinutes(asig.horaInicio);
      const endMin = parseTimeToMinutes(asig.horaFin);
      if (startMin === null || endMin === null || endMin <= startMin) {
        return false;
      }
      const midMin = Math.round((startMin + endMin) / 2);
      return Math.abs(nowMin - midMin) <= 1;
    });

    if (dueAsignaciones.length === 0) return;

    const reservasHoy = await this.reservaRepository.find({
      where: {
        fechaCita: todayKey as any,
        estado: In(['PENDIENTE', 'PRESENTE']) as any,
      },
      relations: ['doctor'],
    });

    const countByDoctor = new Map<number, number>();
    for (const r of reservasHoy) {
      const idDoctor = r.doctor?.idDoctor;
      if (!idDoctor) continue;
      countByDoctor.set(idDoctor, (countByDoctor.get(idDoctor) ?? 0) + 1);
    }

    for (const asig of dueAsignaciones) {
      const idDoctor = asig.doctor?.idDoctor;
      const idPersona = asig.doctor?.persona?.idPersona;
      if (!idDoctor || !idPersona) continue;

      const doctorUsuario =
        await this.usuariosService.findOneByPersona(idPersona);
      if (!doctorUsuario || doctorUsuario.deletedAt) continue;

      const restantes = countByDoctor.get(idDoctor) ?? 0;
      await this.notificationsService.notifyDoctorMidShiftRemaining(
        doctorUsuario.idUsuario,
        idDoctor,
        asig.idAsignacionDoctoresConsultorio,
        todayKey,
        restantes,
      );
    }
  }

  /** Expuesto para pruebas manuales en desarrollo */
  async runAllRemindersNow(): Promise<void> {
    await this.processMinuteNotifications();
  }
}
