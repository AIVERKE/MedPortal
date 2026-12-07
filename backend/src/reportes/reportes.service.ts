import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface DirectorStatsFilter {
  fechaInicio?: string;
  fechaFin?: string;
  idPosta?: number;
  idEspecialidad?: number;
  agruparPor?: 'servicio' | 'consultorio';
}

const ATTENDED_STATES = ['ATENDIDO', 'A-FUERA-HORARIO', 'A-SIN-RESERVA'];
const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

@Injectable()
export class ReportesService {
  constructor(private readonly dataSource: DataSource) {}

  async getDirectorEstadisticas(filter: DirectorStatsFilter) {
    const agruparPor =
      filter.agruparPor === 'consultorio' ? 'consultorio' : 'servicio';

    const { whereSql: resWhere, params: resParams } = this.buildReservaFilters(
      'r',
      filter,
    );

    const attendedWhere = `${resWhere} AND r.estado IN ('ATENDIDO', 'A-FUERA-HORARIO', 'A-SIN-RESERVA')`;

    const [
      mensualRows,
      carreraRows,
      tipoPacienteRows,
      asistenciaRows,
      canceladasExtraRows,
      emergenciasRows,
      demandaDiasRows,
      demandaHorasRows,
      derivacionesRows,
    ] = await Promise.all([
      this.queryMensual(agruparPor, attendedWhere, resParams),
      this.queryPorCarrera(attendedWhere, resParams),
      this.queryPorTipoPaciente(attendedWhere, resParams),
      this.dataSource.query(
        `SELECT r.estado, COUNT(*)::int AS total
         FROM reservas_paciente r
         WHERE ${resWhere}
         GROUP BY r.estado`,
        resParams,
      ),
      this.queryCanceladasHistoricas(filter),
      this.queryEmergencias(filter),
      this.dataSource.query(
        `SELECT EXTRACT(DOW FROM r.fecha_cita)::int AS dow, COUNT(*)::int AS total
         FROM reservas_paciente r
         WHERE ${attendedWhere} AND r.fecha_cita IS NOT NULL
         GROUP BY dow
         ORDER BY dow ASC`,
        resParams,
      ),
      this.dataSource.query(
        `SELECT EXTRACT(HOUR FROM r.hora_inicio_cita)::int AS hora, COUNT(*)::int AS total
         FROM reservas_paciente r
         WHERE ${attendedWhere} AND r.hora_inicio_cita IS NOT NULL
         GROUP BY hora
         ORDER BY hora ASC`,
        resParams,
      ),
      this.queryDerivaciones(filter),
    ]);

    // 1. Mensual pivotado para Chart.js
    const mesesSet = new Set<string>();
    const seriesMap = new Map<string, Map<string, number>>();
    for (const row of mensualRows) {
      if (!row.mes) continue;
      mesesSet.add(row.mes);
      const label = row.grupo || 'Sin asignar';
      if (!seriesMap.has(label)) seriesMap.set(label, new Map());
      seriesMap.get(label)!.set(row.mes, Number(row.total));
    }
    const meses = Array.from(mesesSet).sort();
    const series = Array.from(seriesMap.entries()).map(([label, byMonth]) => ({
      label,
      data: meses.map((m) => byMonth.get(m) ?? 0),
    }));

    // 4. Asistencia vs inasistencia / cancelaciones
    const estadoCounts: Record<string, number> = {};
    for (const row of asistenciaRows) {
      estadoCounts[row.estado] = Number(row.total);
    }
    const canceladasHistoricas = Number(canceladasExtraRows?.[0]?.total ?? 0);
    const totalCanceladas =
      (estadoCounts['CANCELADA'] ?? 0) + canceladasHistoricas;

    const totalAtendidas = ATTENDED_STATES.reduce(
      (acc, st) => acc + (estadoCounts[st] ?? 0),
      0,
    );
    const totalProgramadasAtendidas =
      (estadoCounts['ATENDIDO'] ?? 0) + (estadoCounts['A-FUERA-HORARIO'] ?? 0);
    const totalSinReserva = estadoCounts['A-SIN-RESERVA'] ?? 0;
    const totalEmergencias = Number(emergenciasRows?.[0]?.total ?? 0);

    // 6. Días y horas de demanda
    const diasMap = new Map<number, number>(
      demandaDiasRows.map((r: any) => [Number(r.dow), Number(r.total)]),
    );
    // Orden Lun..Sáb..Dom
    const dayOrder = [1, 2, 3, 4, 5, 6, 0];
    const demandaDias = dayOrder.map((dow) => ({
      label: DAY_LABELS[dow],
      total: diasMap.get(dow) ?? 0,
    }));

    const demandaHoras = demandaHorasRows.map((r: any) => ({
      label: `${String(r.hora).padStart(2, '0')}:00`,
      total: Number(r.total),
    }));

    return {
      resumen: {
        totalAtendidas,
        totalCanceladas,
        totalAtrasoAbandono:
          (estadoCounts['ATRASO'] ?? 0) + (estadoCounts['ABANDONO'] ?? 0),
        totalEmergencias,
      },
      mensual: {
        agruparPor,
        meses,
        series,
      },
      porCarrera: carreraRows.map((r: any) => ({
        label: r.nombre_carrera,
        total: Number(r.total),
      })),
      porTipoPaciente: tipoPacienteRows.map((r: any) => ({
        label: r.tipo,
        total: Number(r.total),
      })),
      asistencia: [
        { label: 'Atendido a tiempo', total: estadoCounts['ATENDIDO'] ?? 0 },
        {
          label: 'Atendido fuera de horario',
          total: estadoCounts['A-FUERA-HORARIO'] ?? 0,
        },
        { label: 'Sin reserva', total: totalSinReserva },
        { label: 'Atraso', total: estadoCounts['ATRASO'] ?? 0 },
        { label: 'Abandono', total: estadoCounts['ABANDONO'] ?? 0 },
        { label: 'Cancelada', total: totalCanceladas },
      ],
      modalidad: [
        { label: 'Programadas atendidas', total: totalProgramadasAtendidas },
        { label: 'Sin reserva', total: totalSinReserva },
        { label: 'Emergencias', total: totalEmergencias },
      ],
      demandaDias,
      demandaHoras,
      derivacionesPorEspecialidad: derivacionesRows.map((r: any) => ({
        label: r.especialidad,
        total: Number(r.total),
      })),
    };
  }

  private buildReservaFilters(alias: string, filter: DirectorStatsFilter) {
    const clauses: string[] = [`${alias}.deleted_at IS NULL`];
    const params: any[] = [];

    if (filter.fechaInicio) {
      params.push(filter.fechaInicio);
      clauses.push(`${alias}.fecha_cita >= $${params.length}`);
    }
    if (filter.fechaFin) {
      params.push(filter.fechaFin);
      clauses.push(`${alias}.fecha_cita <= $${params.length}`);
    }
    if (filter.idPosta) {
      params.push(filter.idPosta);
      clauses.push(`${alias}.id_posta = $${params.length}`);
    }
    if (filter.idEspecialidad) {
      params.push(filter.idEspecialidad);
      clauses.push(`${alias}.id_especialidad = $${params.length}`);
    }

    return { whereSql: clauses.join(' AND '), params };
  }

  private async queryMensual(
    agruparPor: 'servicio' | 'consultorio',
    attendedWhere: string,
    params: any[],
  ) {
    if (agruparPor === 'consultorio') {
      return this.dataSource.query(
        `SELECT TO_CHAR(r.fecha_cita, 'YYYY-MM') AS mes,
                CASE
                  WHEN cons.numero_consultorio IS NOT NULL THEN CONCAT(
                    'Cons. ',
                    cons.numero_consultorio,
                    CASE WHEN cons.posta_nombre IS NOT NULL THEN CONCAT(' (', cons.posta_nombre, ')') ELSE '' END
                  )
                  ELSE 'Sin consultorio'
                END AS grupo,
                COUNT(*)::int AS total
         FROM reservas_paciente r
         LEFT JOIN LATERAL (
           SELECT ce.numero_consultorio, pm.nombre AS posta_nombre
           FROM asignacion_doctores_consultorio adc
           JOIN consultorios_especialidad ce ON ce.id_consultorio = adc.id_consultorio
           LEFT JOIN postas_medicas pm ON pm.id_posta = ce.id_posta
           WHERE adc.id_doctor = r.id_doctor
             AND adc.id_especialidad = r.id_especialidad
             AND adc.deleted_at IS NULL
           ORDER BY adc.activo DESC, adc.id_asignacion_doctores_consultorio DESC
           LIMIT 1
         ) cons ON true
         WHERE ${attendedWhere} AND r.fecha_cita IS NOT NULL
         GROUP BY mes, grupo
         ORDER BY mes ASC, total DESC`,
        params,
      );
    }

    return this.dataSource.query(
      `SELECT TO_CHAR(r.fecha_cita, 'YYYY-MM') AS mes,
              COALESCE(em.nombre, 'Sin servicio') AS grupo,
              COUNT(*)::int AS total
       FROM reservas_paciente r
       LEFT JOIN especialidades_medicas em ON em.id_especialidad_medica = r.id_especialidad
       WHERE ${attendedWhere} AND r.fecha_cita IS NOT NULL
       GROUP BY mes, grupo
       ORDER BY mes ASC, total DESC`,
      params,
    );
  }

  private async queryPorCarrera(attendedWhere: string, params: any[]) {
    return this.dataSource.query(
      `SELECT COALESCE(NULLIF(TRIM(c.nombre), ''), NULLIF(TRIM(e.carrera), ''), 'Sin carrera') AS nombre_carrera,
              COUNT(*)::int AS total
       FROM reservas_paciente r
       JOIN usuarios u ON u.id_usuario = r.id_usuario
       JOIN estudiantes e ON e.id_persona = u.id_persona AND e.deleted_at IS NULL
       LEFT JOIN carreras c ON c.id_carrera = e.id_carrera
       WHERE ${attendedWhere}
       GROUP BY nombre_carrera
       ORDER BY total DESC
       LIMIT 10`,
      params,
    );
  }

  private async queryPorTipoPaciente(attendedWhere: string, params: any[]) {
    return this.dataSource.query(
      `SELECT CASE
                WHEN e.id_estudiante IS NOT NULL THEN 'Estudiante'
                WHEN d.id_docente IS NOT NULL THEN 'Docente'
                WHEN a.id_administrativo IS NOT NULL THEN 'Administrativo'
                WHEN co.id_consultor IS NOT NULL THEN 'Consultor'
                ELSE 'Otro'
              END AS tipo,
              COUNT(*)::int AS total
       FROM reservas_paciente r
       JOIN usuarios u ON u.id_usuario = r.id_usuario
       LEFT JOIN estudiantes e ON e.id_persona = u.id_persona AND e.deleted_at IS NULL
       LEFT JOIN docentes d ON d.id_persona = u.id_persona AND d.deleted_at IS NULL
       LEFT JOIN administrativos a ON a.id_persona = u.id_persona AND a.deleted_at IS NULL
       LEFT JOIN consultores co ON co.id_persona = u.id_persona AND co.deleted_at IS NULL
       WHERE ${attendedWhere}
       GROUP BY tipo
       ORDER BY total DESC`,
      params,
    );
  }

  private async queryCanceladasHistoricas(filter: DirectorStatsFilter) {
    const { whereSql, params } = this.buildReservaFilters('rc', filter);
    return this.dataSource.query(
      `SELECT COUNT(*)::int AS total
       FROM reservas_paciente_canceladas rc
       WHERE ${whereSql}`,
      params,
    );
  }

  private async queryEmergencias(filter: DirectorStatsFilter) {
    const clauses: string[] = ['em.deleted_at IS NULL'];
    const params: any[] = [];

    if (filter.fechaInicio) {
      params.push(filter.fechaInicio);
      clauses.push(`em.fecha_atencion >= $${params.length}`);
    }
    if (filter.fechaFin) {
      params.push(filter.fechaFin);
      clauses.push(`em.fecha_atencion <= $${params.length}`);
    }
    if (filter.idEspecialidad) {
      params.push(filter.idEspecialidad);
      clauses.push(`doc.id_especialidad_medica = $${params.length}`);
    }
    if (filter.idPosta) {
      params.push(filter.idPosta);
      clauses.push(
        `EXISTS (
          SELECT 1
          FROM asignacion_doctores_consultorio adc
          JOIN consultorios_especialidad ce ON ce.id_consultorio = adc.id_consultorio
          WHERE adc.id_doctor = em.id_doctor
            AND ce.id_posta = $${params.length}
            AND adc.deleted_at IS NULL
        )`,
      );
    }

    return this.dataSource.query(
      `SELECT COUNT(*)::int AS total
       FROM emergencias em
       LEFT JOIN doctores doc ON doc.id_doctor = em.id_doctor
       WHERE ${clauses.join(' AND ')}`,
      params,
    );
  }

  private async queryDerivaciones(filter: DirectorStatsFilter) {
    const clauses: string[] = ['dv.deleted_at IS NULL'];
    const params: any[] = [];

    if (filter.fechaInicio) {
      params.push(filter.fechaInicio);
      clauses.push(`dv.fecha_emision::date >= $${params.length}`);
    }
    if (filter.fechaFin) {
      params.push(filter.fechaFin);
      clauses.push(`dv.fecha_emision::date <= $${params.length}`);
    }
    if (filter.idEspecialidad) {
      params.push(filter.idEspecialidad);
      clauses.push(`dv.id_especialidad = $${params.length}`);
    }
    if (filter.idPosta) {
      params.push(filter.idPosta);
      clauses.push(
        `EXISTS (
          SELECT 1
          FROM asignacion_doctores_consultorio adc
          JOIN consultorios_especialidad ce ON ce.id_consultorio = adc.id_consultorio
          WHERE adc.id_doctor = dv.id_doctor_emisor
            AND ce.id_posta = $${params.length}
            AND adc.deleted_at IS NULL
        )`,
      );
    }

    return this.dataSource.query(
      `SELECT COALESCE(em.nombre, 'Sin especialidad') AS especialidad,
              COUNT(*)::int AS total
       FROM derivaciones dv
       LEFT JOIN especialidades_medicas em ON em.id_especialidad_medica = dv.id_especialidad
       WHERE ${clauses.join(' AND ')}
       GROUP BY especialidad
       ORDER BY total DESC
       LIMIT 10`,
      params,
    );
  }
}

