import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface AppointmentMailContext {
  pacienteNombre: string;
  doctorNombre: string;
  fecha: string;
  hora: string;
  posta: string;
  especialidad: string;
  cancelledByLabel?: string;
  previousFecha?: string;
  previousHora?: string;
  nota?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly configService: ConfigService) {
    this.initTransporter();
  }

  private initTransporter(): void {
    const host = this.configService.get<string>('MAIL_HOST');
    const user = this.configService.get<string>('MAIL_USER');
    const pass = this.configService.get<string>('MAIL_PASS');
    const port = Number(this.configService.get<string>('MAIL_PORT') ?? 587);
    const secure =
      String(this.configService.get<string>('MAIL_SECURE') ?? 'false') ===
      'true';

    if (!host || !user || !pass) {
      this.logger.warn(
        'MailService: SMTP incompleto (MAIL_HOST/USER/PASS). Los envíos se omitirán.',
      );
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass: pass.replace(/\s+/g, '') },
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 12_000,
    });
  }

  async sendMail(options: SendMailOptions): Promise<boolean> {
    const to = options.to?.trim();
    if (!to) {
      this.logger.warn(`Mail omitido (sin destinatario): ${options.subject}`);
      return false;
    }

    if (!this.transporter) {
      this.logger.warn(
        `Mail omitido (SMTP no configurado): ${options.subject} → ${to}`,
      );
      return false;
    }

    const from =
      this.configService.get<string>('MAIL_FROM') ||
      this.configService.get<string>('MAIL_USER') ||
      'MedPortal';

    try {
      await this.transporter.sendMail({
        from,
        to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });
      this.logger.log(`Correo enviado: ${options.subject} → ${to}`);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error enviando correo a ${to}: ${message}`);
      return false;
    }
  }

  async sendAppointmentCreatedToDoctor(
    to: string,
    ctx: AppointmentMailContext,
  ): Promise<boolean> {
    return this.sendMail({
      to,
      subject: `Nueva cita: ${ctx.pacienteNombre} — ${ctx.fecha} ${ctx.hora}`,
      html: this.wrapHtml(
        'Nueva reserva de cita',
        `<p><strong>${this.esc(ctx.pacienteNombre)}</strong> reservó una cita contigo.</p>
        ${this.appointmentDetails(ctx)}`,
      ),
      text: `${ctx.pacienteNombre} reservó una cita el ${ctx.fecha} a las ${ctx.hora} en ${ctx.posta} (${ctx.especialidad}).`,
    });
  }

  async sendAppointmentConfirmedToPatient(
    to: string,
    ctx: AppointmentMailContext,
  ): Promise<boolean> {
    return this.sendMail({
      to,
      subject: `Cita confirmada — ${ctx.fecha} ${ctx.hora}`,
      html: this.wrapHtml(
        'Cita confirmada',
        `<p>Tu cita con el Dr. <strong>${this.esc(ctx.doctorNombre)}</strong> quedó registrada.</p>
        ${this.appointmentDetails(ctx)}`,
      ),
      text: `Tu cita con Dr. ${ctx.doctorNombre} quedó registrada el ${ctx.fecha} a las ${ctx.hora} en ${ctx.posta} (${ctx.especialidad}).`,
    });
  }

  async sendReminder24h(
    to: string,
    ctx: AppointmentMailContext,
    recipientRole: 'paciente' | 'doctor',
  ): Promise<boolean> {
    const isDoctor = recipientRole === 'doctor';
    const subject = isDoctor
      ? `Recordatorio: consulta mañana con ${ctx.pacienteNombre}`
      : `Recordatorio: tu cita es mañana a las ${ctx.hora}`;
    const intro = isDoctor
      ? `<p>Tienes una consulta mañana con <strong>${this.esc(ctx.pacienteNombre)}</strong>.</p>`
      : `<p>Te recordamos que mañana tienes cita con el Dr. <strong>${this.esc(ctx.doctorNombre)}</strong>.</p>`;

    return this.sendMail({
      to,
      subject,
      html: this.wrapHtml('Recordatorio de cita (24 h)', `${intro}${this.appointmentDetails(ctx)}`),
      text: isDoctor
        ? `Consulta mañana con ${ctx.pacienteNombre} a las ${ctx.hora} en ${ctx.posta}.`
        : `Tu cita es mañana a las ${ctx.hora} con Dr. ${ctx.doctorNombre} en ${ctx.posta}.`,
    });
  }

  async sendAppointmentCancelled(
    to: string,
    ctx: AppointmentMailContext,
  ): Promise<boolean> {
    const by = ctx.cancelledByLabel ?? 'el sistema';
    const nota = ctx.nota
      ? `<p>Mensaje: ${this.esc(ctx.nota)}</p>`
      : '';
    return this.sendMail({
      to,
      subject: `Cita cancelada — ${ctx.fecha} ${ctx.hora}`,
      html: this.wrapHtml(
        'Cita cancelada',
        `<p>La siguiente cita fue cancelada por <strong>${this.esc(by)}</strong>.</p>
        ${nota}
        ${this.appointmentDetails(ctx)}`,
      ),
      text: `Cita cancelada por ${by}: ${ctx.fecha} ${ctx.hora} — ${ctx.pacienteNombre} / Dr. ${ctx.doctorNombre} en ${ctx.posta}.${ctx.nota ? ` Mensaje: ${ctx.nota}` : ''}`,
    });
  }

  async sendAppointmentRescheduled(
    to: string,
    ctx: AppointmentMailContext,
  ): Promise<boolean> {
    const prev =
      ctx.previousFecha && ctx.previousHora
        ? `<p>Horario anterior: <strong>${this.esc(ctx.previousFecha)}</strong> a las <strong>${this.esc(ctx.previousHora)}</strong>.</p>`
        : '';
    const nota = ctx.nota ? `<p>Mensaje: ${this.esc(ctx.nota)}</p>` : '';
    return this.sendMail({
      to,
      subject: `Cita reagendada — ${ctx.fecha} ${ctx.hora}`,
      html: this.wrapHtml(
        'Cita reagendada',
        `<p>Tu cita fue reagendada. Nuevo horario:</p>
        ${this.appointmentDetails(ctx)}
        ${prev}
        ${nota}`,
      ),
      text: `Cita reagendada. Nuevo: ${ctx.fecha} ${ctx.hora}. Anterior: ${ctx.previousFecha ?? ''} ${ctx.previousHora ?? ''}.${ctx.nota ? ` Mensaje: ${ctx.nota}` : ''}`,
    });
  }

  async sendAppointmentLocationChanged(
    to: string,
    ctx: AppointmentMailContext & { nuevoConsultorio?: string },
  ): Promise<boolean> {
    const ubicacionCompleta = ctx.nuevoConsultorio
      ? `${ctx.posta} – ${ctx.nuevoConsultorio}`
      : ctx.posta;
    return this.sendMail({
      to,
      subject: `Actualización de consultorio para tu cita médica — MedPortal UMSA`,
      html: this.wrapHtml(
        'Actualización de consultorio médico',
        `<p>Estimado/a <strong>${this.esc(ctx.pacienteNombre)}</strong>,</p>
        <p>Te informamos que, por motivos administrativos, el consultorio asignado para tu cita con el/la <strong>Dr./Dra. ${this.esc(ctx.doctorNombre)}</strong> (<strong>${this.esc(ctx.especialidad)}</strong>) ha sido trasladado.</p>
        <p><strong>Tu cita se mantiene confirmada para el mismo día y hora:</strong></p>
        ${this.appointmentDetails(ctx)}
        <p><strong>Nueva ubicación:</strong> ${this.esc(ubicacionCompleta)}</p>
        <p style="color:#555;font-size:13px;">Agradecemos tu comprensión y te esperamos en la nueva ubicación.</p>`,
      ),
      text: `Actualización de consultorio: Tu cita con Dr./Dra. ${ctx.doctorNombre} (${ctx.especialidad}) se mantiene confirmada para el ${ctx.fecha} a las ${ctx.hora}. Nueva ubicación: ${ubicacionCompleta}.`,
    });
  }

  async sendAppointmentLocationStartReminder(
    to: string,
    ctx: AppointmentMailContext & {
      fechaInicio: string;
      nuevoConsultorio?: string;
    },
  ): Promise<boolean> {
    const ubicacionCompleta = ctx.nuevoConsultorio
      ? `${ctx.posta} – ${ctx.nuevoConsultorio}`
      : ctx.posta;
    return this.sendMail({
      to,
      subject: `Recordatorio: Nuevo consultorio de atención a partir de hoy — MedPortal UMSA`,
      html: this.wrapHtml(
        'Recordatorio de traslado de consultorio',
        `<p>Estimado/a <strong>${this.esc(ctx.pacienteNombre)}</strong>,</p>
        <p>Te recordamos que <strong>a partir de hoy, ${this.esc(ctx.fechaInicio)}</strong>, las consultas del/de la <strong>Dr./Dra. ${this.esc(ctx.doctorNombre)}</strong> (<strong>${this.esc(ctx.especialidad)}</strong>) se realizan en su nueva ubicación:</p>
        <p><strong>Ubicación vigente:</strong> ${this.esc(ubicacionCompleta)}</p>
        ${this.appointmentDetails(ctx)}
        <p style="color:#555;font-size:13px;">Por favor, toma en cuenta este cambio al momento de asistir a tu consulta.</p>`,
      ),
      text: `Recordatorio: A partir de hoy ${ctx.fechaInicio}, las consultas de Dr./Dra. ${ctx.doctorNombre} (${ctx.especialidad}) se realizan en ${ubicacionCompleta}. Tu próxima cita es el ${ctx.fecha} a las ${ctx.hora}.`,
    });
  }

  async sendAppointmentDoctorChanged(
    to: string,
    ctx: AppointmentMailContext & {
      doctorAnteriorNombre: string;
      esTemporal?: boolean;
      requiereReagendar?: boolean;
    },
  ): Promise<boolean> {
    const notaExtra = ctx.requiereReagendar
      ? `<p style="color:#e65100;font-weight:bold;">Nota: Esta cita quedó fuera del horario habitual del nuevo médico asignado, por lo que podría ser reagendada.</p>`
      : '';
    const tipoTexto = ctx.esTemporal
      ? 'por cobertura temporal'
      : 'por suspensión de turno';
    return this.sendMail({
      to,
      subject: `Actualización de médico para tu cita — MedPortal UMSA`,
      html: this.wrapHtml(
        'Actualización de médico asignado',
        `<p>Estimado/a <strong>${this.esc(ctx.pacienteNombre)}</strong>,</p>
        <p>Te informamos que, ${tipoTexto}, tu cita originalmente programada con el/la <strong>Dr./Dra. ${this.esc(ctx.doctorAnteriorNombre)}</strong> será atendida por el/la <strong>Dr./Dra. ${this.esc(ctx.doctorNombre)}</strong>.</p>
        <p><strong>Tu cita se mantiene para el mismo día y hora:</strong></p>
        ${this.appointmentDetails(ctx)}
        ${notaExtra}`,
      ),
      text: `Actualización de cita: Tu cita del ${ctx.fecha} a las ${ctx.hora} ahora será atendida por Dr./Dra. ${ctx.doctorNombre} en ${ctx.posta}.`,
    });
  }

  async sendAppointmentCancelledByCollision(
    to: string,
    ctx: AppointmentMailContext & { motivo: string },
  ): Promise<boolean> {
    return this.sendMail({
      to,
      subject: `Cita cancelada por reorganización de agenda — ${ctx.fecha} ${ctx.hora}`,
      html: this.wrapHtml(
        'Cita cancelada',
        `<p>Estimado/a <strong>${this.esc(ctx.pacienteNombre)}</strong>,</p>
        <p>Lamentamos informarte que tu cita del <strong>${this.esc(ctx.fecha)}</strong> a las <strong>${this.esc(ctx.hora)}</strong> con el/la <strong>Dr./Dra. ${this.esc(ctx.doctorNombre)}</strong> tuvo que ser cancelada.</p>
        <p><strong>Motivo:</strong> ${this.esc(ctx.motivo)}</p>
        <p>Por favor, ingresa a <strong>MedPortal</strong> para agendar una nueva cita en el horario disponible de tu preferencia.</p>`,
      ),
      text: `Cita cancelada (${ctx.fecha} ${ctx.hora}): ${ctx.motivo}. Puedes agendar una nueva cita en MedPortal.`,
    });
  }

  async sendDoctorAppointmentsMigratedNotice(
    to: string,
    ctx: {
      doctorDestinoNombre: string;
      doctorOrigenNombre: string;
      cantidad: number;
      esTemporal?: boolean;
      fechaInicio?: string;
      fechaFin?: string;
      motivo?: string;
    },
  ): Promise<boolean> {
    const titulo = ctx.esTemporal
      ? 'Asignación de reemplazo temporal'
      : 'Citas migradas a tu agenda';
    const cuerpo = ctx.esTemporal
      ? `<p>Estimado/a <strong>Dr./Dra. ${this.esc(ctx.doctorDestinoNombre)}</strong>,</p>
        <p>Se te ha asignado como médico reemplazante del/de la <strong>Dr./Dra. ${this.esc(ctx.doctorOrigenNombre)}</strong> del <strong>${this.esc(ctx.fechaInicio || '')}</strong> al <strong>${this.esc(ctx.fechaFin || '')}</strong>.</p>
        ${ctx.motivo ? `<p><strong>Motivo:</strong> ${this.esc(ctx.motivo)}</p>` : ''}
        <p>Se han trasladado <strong>${ctx.cantidad}</strong> cita(s) pendiente(s) a tu agenda para dicho período.</p>`
      : `<p>Estimado/a <strong>Dr./Dra. ${this.esc(ctx.doctorDestinoNombre)}</strong>,</p>
        <p>Te informamos que se han agregado <strong>${ctx.cantidad}</strong> cita(s) pendiente(s) a tu turno, provenientes del/de la <strong>Dr./Dra. ${this.esc(ctx.doctorOrigenNombre)}</strong>.</p>
        <p>Puedes revisarlas directamente en tu agenda semanal de MedPortal.</p>`;
    return this.sendMail({
      to,
      subject: `${titulo} — MedPortal UMSA`,
      html: this.wrapHtml(titulo, cuerpo),
      text: `${titulo}: Se han agregado ${ctx.cantidad} cita(s) de Dr./Dra. ${ctx.doctorOrigenNombre} a tu agenda.`,
    });
  }

  async sendTemporarySuspensionCancelledToPatient(
    to: string,
    ctx: AppointmentMailContext & {
      fechaVuelta: string;
      conRecordatorioCita: boolean;
    },
  ): Promise<boolean> {
    const recordatorioHtml = ctx.conRecordatorioCita
      ? `<p><strong>Recordatorio de tu cita confirmada:</strong></p>${this.appointmentDetails(ctx)}`
      : '';
    const recordatorioText = ctx.conRecordatorioCita
      ? ` Recordatorio de tu cita: ${ctx.fecha} a las ${ctx.hora} en ${ctx.posta}.`
      : '';

    return this.sendMail({
      to,
      subject: `Reincorporación de médico titular — MedPortal UMSA`,
      html: this.wrapHtml(
        'Fin anticipado de suspensión temporal',
        `<p>Estimado/a <strong>${this.esc(ctx.pacienteNombre)}</strong>,</p>
        <p>Te informamos que la suspensión temporal del/de la <strong>Dr./Dra. ${this.esc(ctx.doctorNombre)}</strong> finaliza el día de hoy. A partir de mañana <strong>${this.esc(ctx.fechaVuelta)}</strong>, el médico titular vuelve a atender en su consultorio habitual.</p>
        ${recordatorioHtml}`,
      ),
      text: `Aviso: La suspensión temporal de Dr./Dra. ${ctx.doctorNombre} termina hoy. Desde mañana ${ctx.fechaVuelta} vuelve a su consultorio.${recordatorioText}`,
    });
  }

  async sendTemporarySuspensionCancelledToReplacement(
    to: string,
    ctx: {
      doctorReemplazoNombre: string;
      doctorTitularNombre: string;
      fechaVuelta: string;
      citasDevueltas: number;
    },
  ): Promise<boolean> {
    return this.sendMail({
      to,
      subject: `Fin anticipado de reemplazo temporal — MedPortal UMSA`,
      html: this.wrapHtml(
        'Fin de cobertura temporal',
        `<p>Estimado/a <strong>Dr./Dra. ${this.esc(ctx.doctorReemplazoNombre)}</strong>,</p>
        <p>Te informamos que la suspensión temporal del/de la <strong>Dr./Dra. ${this.esc(ctx.doctorTitularNombre)}</strong> finaliza el día de hoy, retomando su consultorio a partir de mañana <strong>${this.esc(ctx.fechaVuelta)}</strong>.</p>
        <p>Se han devuelto <strong>${ctx.citasDevueltas}</strong> cita(s) pendiente(s) a partir de mañana a la agenda del médico titular.</p>`,
      ),
      text: `Fin de reemplazo temporal: Dr./Dra. ${ctx.doctorTitularNombre} retoma su consultorio desde mañana ${ctx.fechaVuelta}. Se devolvieron ${ctx.citasDevueltas} cita(s) a su agenda.`,
    });
  }

  async sendAppointmentShiftChangedPending(
    to: string,
    ctx: AppointmentMailContext,
  ): Promise<boolean> {
    return this.sendMail({
      to,
      subject: `Aviso importante: cambio de turno del médico — ${ctx.fecha} ${ctx.hora}`,
      html: this.wrapHtml(
        'Aviso de cambio de turno',
        `<p>Estimado/a <strong>${this.esc(ctx.pacienteNombre)}</strong>,</p>
        <p>Le comunicamos que el Dr. <strong>${this.esc(ctx.doctorNombre)}</strong> ha cambiado su turno de atención.</p>
        <p>Su cita originalmente programada para el <strong>${this.esc(ctx.fecha)}</strong> a las <strong>${this.esc(ctx.hora)}</strong> será <strong>reagendada lo más antes posible</strong> por nuestro personal administrativo.</p>
        <p>Si lo prefiere, puede ingresar a la plataforma <strong>MedPortal</strong> para cancelarla y agendar una nueva cita en otro horario disponible de su preferencia.</p>
        ${this.appointmentDetails(ctx)}`,
      ),
      text: `Aviso: El Dr. ${ctx.doctorNombre} ha cambiado de turno. Su cita del ${ctx.fecha} a las ${ctx.hora} será reagendada lo más antes posible. Si lo prefiere, puede cancelarla desde MedPortal y agendar en otro horario.`,
    });
  }

  async sendPasswordReset(to: string, resetUrl: string): Promise<boolean> {
    return this.sendMail({
      to,
      subject: 'Recuperación de contraseña — MedPortal',
      html: this.wrapHtml(
        'Recuperación de contraseña',
        `<p>Recibimos una solicitud para restablecer tu contraseña.</p>
        <p><a href="${this.esc(resetUrl)}" style="display:inline-block;padding:12px 20px;background:#0d47a1;color:#fff;text-decoration:none;border-radius:8px;">Restablecer contraseña</a></p>
        <p style="color:#666;font-size:13px;">Si el botón no funciona, copia este enlace:<br/>${this.esc(resetUrl)}</p>
        <p style="color:#666;font-size:13px;">El enlace es de un solo uso y expira pronto. Si no solicitaste este cambio, ignora este correo.</p>`,
      ),
      text: `Restablece tu contraseña con este enlace (un solo uso): ${resetUrl}`,
    });
  }

  async sendPasswordResetToCi(
    to: string,
    opts: { nombre: string; username: string; wasReset: boolean },
  ): Promise<boolean> {
    const title = opts.wasReset
      ? 'Contraseña restablecida'
      : 'Cuenta de usuario creada';
    const intro = opts.wasReset
      ? '<p>Un administrador restableció tu contraseña de MedPortal.</p>'
      : '<p>Se creó tu cuenta de acceso a MedPortal.</p>';

    return this.sendMail({
      to,
      subject: `${title} — MedPortal`,
      html: this.wrapHtml(
        title,
        `${intro}
        <p>Hola <strong>${this.esc(opts.nombre || 'usuario')}</strong>, tus credenciales temporales son:</p>
        <ul>
          <li><strong>Usuario:</strong> ${this.esc(opts.username)}</li>
          <li><strong>Contraseña:</strong> tu número de CI (${this.esc(opts.username)})</li>
        </ul>
        <p>Por seguridad, cambia esta contraseña al iniciar sesión.</p>`,
      ),
      text: `${title}. Usuario: ${opts.username}. Contraseña temporal: tu CI (${opts.username}). Cámbiala al iniciar sesión.`,
    });
  }

  private appointmentDetails(ctx: AppointmentMailContext): string {
    return `<ul>
      <li><strong>Paciente:</strong> ${this.esc(ctx.pacienteNombre)}</li>
      <li><strong>Doctor:</strong> ${this.esc(ctx.doctorNombre)}</li>
      <li><strong>Fecha:</strong> ${this.esc(ctx.fecha)}</li>
      <li><strong>Hora:</strong> ${this.esc(ctx.hora)}</li>
      <li><strong>Posta:</strong> ${this.esc(ctx.posta)}</li>
      <li><strong>Especialidad:</strong> ${this.esc(ctx.especialidad)}</li>
    </ul>`;
  }

  private wrapHtml(title: string, body: string): string {
    return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"/><title>${this.esc(title)}</title></head>
<body style="font-family:Segoe UI,Arial,sans-serif;line-height:1.5;color:#222;max-width:560px;margin:0 auto;padding:24px;">
  <h1 style="font-size:20px;color:#0d47a1;">${this.esc(title)}</h1>
  ${body}
  <hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
  <p style="font-size:12px;color:#888;">MedPortal — Facultad de Ciencias Puras y Naturales</p>
</body>
</html>`;
  }

  private esc(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
