import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { AsignacionDoctorConsultorio } from './asignacion-doctor-consultorio.entity';
import { Doctor } from './doctor.entity';

@Entity('suspensiones_turno_doctor')
export class SuspensionTurnoDoctor {
  @PrimaryGeneratedColumn({ name: 'id_suspension_turno' })
  idSuspensionTurno: number;

  @ManyToOne(() => AsignacionDoctorConsultorio)
  @JoinColumn({ name: 'id_asignacion' })
  asignacion: AsignacionDoctorConsultorio;

  @ManyToOne(() => Doctor)
  @JoinColumn({ name: 'id_doctor_titular' })
  doctorTitular: Doctor;

  @ManyToOne(() => Doctor)
  @JoinColumn({ name: 'id_doctor_reemplazo' })
  doctorReemplazo: Doctor;

  @Column({ name: 'fecha_inicio', type: 'date' })
  fechaInicio: string;

  @Column({ name: 'fecha_fin', type: 'date' })
  fechaFin: string;

  @Column({ name: 'motivo', type: 'text', nullable: true })
  motivo: string | null;

  @Column({ name: 'activo', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;
}

