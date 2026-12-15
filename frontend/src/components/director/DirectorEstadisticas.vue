<template>
  <section class="mb-8">
    <!-- Barra de filtros globales -->
    <v-card class="rounded-xl shadow-premium premium-card position-relative mb-6" border>
      <div class="section-badge primary"></div>
      <v-card-text class="pa-5">
        <div class="d-flex align-center justify-space-between flex-wrap ga-3 mb-4">
          <div class="d-flex align-center ga-3">
            <v-avatar color="primary-lighten-4" size="38" rounded="lg">
              <v-icon color="primary">mdi-chart-box-outline</v-icon>
            </v-avatar>
            <div>
              <div class="text-subtitle-1 font-weight-black text-uppercase tracking-wider">
                Estadísticas de Atenciones
              </div>
              <div class="text-caption text-grey-darken-1">
                Filtra por período, posta o servicio para actualizar todos los gráficos
              </div>
            </div>
          </div>

          <v-btn
            variant="tonal"
            color="primary"
            size="small"
            rounded="lg"
            prepend-icon="mdi-refresh"
            class="text-none font-weight-bold"
            :loading="loading"
            @click="fetchStats"
          >
            Actualizar
          </v-btn>
        </div>

        <v-row dense>
          <v-col cols="12" sm="6" md="3">
            <v-text-field
              v-model="filters.fechaInicio"
              type="date"
              label="Desde"
              variant="outlined"
              density="compact"
              rounded="lg"
              hide-details
            />
          </v-col>
          <v-col cols="12" sm="6" md="3">
            <v-text-field
              v-model="filters.fechaFin"
              type="date"
              label="Hasta"
              variant="outlined"
              density="compact"
              rounded="lg"
              hide-details
            />
          </v-col>
          <v-col cols="12" sm="6" md="3">
            <v-select
              v-model="filters.idPosta"
              :items="postaOptions"
              item-title="title"
              item-value="value"
              label="Posta Médica"
              variant="outlined"
              density="compact"
              rounded="lg"
              clearable
              hide-details
            />
          </v-col>
          <v-col cols="12" sm="6" md="3">
            <v-select
              v-model="filters.idEspecialidad"
              :items="especialidadOptions"
              item-title="title"
              item-value="value"
              label="Servicio / Especialidad"
              variant="outlined"
              density="compact"
              rounded="lg"
              clearable
              hide-details
            />
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>

    <!-- Resumen rápido del período filtrado -->
    <v-row dense class="mb-4">
      <v-col cols="6" sm="3">
        <v-card class="rounded-xl pa-4" border>
          <div class="text-caption text-grey-darken-1 font-weight-bold">ATENDIDAS</div>
          <div class="text-h5 font-weight-black text-success">{{ stats.resumen.totalAtendidas }}</div>
        </v-card>
      </v-col>
      <v-col cols="6" sm="3">
        <v-card class="rounded-xl pa-4" border>
          <div class="text-caption text-grey-darken-1 font-weight-bold">CANCELADAS</div>
          <div class="text-h5 font-weight-black text-error">{{ stats.resumen.totalCanceladas }}</div>
        </v-card>
      </v-col>
      <v-col cols="6" sm="3">
        <v-card class="rounded-xl pa-4" border>
          <div class="text-caption text-grey-darken-1 font-weight-bold">ATRASO / ABANDONO</div>
          <div class="text-h5 font-weight-black text-warning">{{ stats.resumen.totalAtrasoAbandono }}</div>
        </v-card>
      </v-col>
      <v-col cols="6" sm="3">
        <v-card class="rounded-xl pa-4" border>
          <div class="text-caption text-grey-darken-1 font-weight-bold">EMERGENCIAS</div>
          <div class="text-h5 font-weight-black text-info">{{ stats.resumen.totalEmergencias }}</div>
        </v-card>
      </v-col>
    </v-row>

    <v-alert v-if="errorMsg" type="error" variant="tonal" rounded="lg" class="mb-4">
      {{ errorMsg }}
    </v-alert>

    <!-- Gráficos principales -->
    <v-row>
      <!-- 1. Atenciones mensuales por Servicio / Consultorio -->
      <v-col cols="12">
        <v-card class="rounded-xl shadow-premium premium-card pa-5" border>
          <div class="d-flex align-center justify-space-between flex-wrap ga-3 mb-4">
            <div>
              <div class="text-subtitle-1 font-weight-bold">
                Atenciones Mensuales por {{ filters.agruparPor === 'consultorio' ? 'Consultorio' : 'Servicio' }}
              </div>
              <div class="text-caption text-grey-darken-1">
                Evolución mensual según el agrupamiento seleccionado
              </div>
            </div>
            <v-btn-toggle
              v-model="filters.agruparPor"
              mandatory
              density="compact"
              color="primary"
              rounded="lg"
              variant="outlined"
            >
              <v-btn value="servicio" size="small" class="text-none">Por Servicio</v-btn>
              <v-btn value="consultorio" size="small" class="text-none">Por Consultorio</v-btn>
            </v-btn-toggle>
          </div>
          <div class="chart-box-lg">
            <Bar v-if="mensualChartData.labels.length" :data="mensualChartData" :options="stackedBarOptions" />
            <div v-else class="empty-chart">Sin atenciones registradas en el rango seleccionado</div>
          </div>
        </v-card>
      </v-col>

      <!-- 2. Atenciones por Carrera -->
      <v-col cols="12" lg="7">
        <v-card class="rounded-xl shadow-premium premium-card pa-5 fill-height" border>
          <div class="text-subtitle-1 font-weight-bold mb-1">Atenciones por Carrera (Top 10)</div>
          <div class="text-caption text-grey-darken-1 mb-4">Distribución de atenciones a estudiantes</div>
          <div class="chart-box-md">
            <Bar v-if="carreraChartData.labels.length" :data="carreraChartData" :options="horizontalBarOptions" />
            <div v-else class="empty-chart">Sin datos de carreras en este período</div>
          </div>
        </v-card>
      </v-col>

      <!-- 3. Atenciones por Tipo de Paciente -->
      <v-col cols="12" lg="5">
        <v-card class="rounded-xl shadow-premium premium-card pa-5 fill-height" border>
          <div class="text-subtitle-1 font-weight-bold mb-1">Atenciones por Tipo de Paciente</div>
          <div class="text-caption text-grey-darken-1 mb-4">Estudiante, Docente, Administrativo y Consultor</div>
          <div class="chart-box-md">
            <Doughnut v-if="tipoPacienteChartData.labels.length" :data="tipoPacienteChartData" :options="doughnutOptions" />
            <div v-else class="empty-chart">Sin datos en este período</div>
          </div>
        </v-card>
      </v-col>

      <!-- 4. Tasa de Asistencia vs Inasistencia y Cancelaciones -->
      <v-col cols="12" md="6">
        <v-card class="rounded-xl shadow-premium premium-card pa-5 fill-height" border>
          <div class="text-subtitle-1 font-weight-bold mb-1">Asistencia, Atrasos y Cancelaciones</div>
          <div class="text-caption text-grey-darken-1 mb-4">Desglose por estado final de la cita</div>
          <div class="chart-box-md">
            <Doughnut v-if="hasAsistenciaData" :data="asistenciaChartData" :options="doughnutOptions" />
            <div v-else class="empty-chart">Sin reservas en este período</div>
          </div>
        </v-card>
      </v-col>

      <!-- 5. Programadas vs Sin Reserva vs Emergencias -->
      <v-col cols="12" md="6">
        <v-card class="rounded-xl shadow-premium premium-card pa-5 fill-height" border>
          <div class="text-subtitle-1 font-weight-bold mb-1">Programadas vs. Sin Reserva vs. Emergencias</div>
          <div class="text-caption text-grey-darken-1 mb-4">Comparativa por modalidad de ingreso</div>
          <div class="chart-box-md">
            <Bar v-if="hasModalidadData" :data="modalidadChartData" :options="simpleBarOptions" />
            <div v-else class="empty-chart">Sin atenciones en este período</div>
          </div>
        </v-card>
      </v-col>

      <!-- 6. Días con mayor demanda -->
      <v-col cols="12" md="6">
        <v-card class="rounded-xl shadow-premium premium-card pa-5 fill-height" border>
          <div class="text-subtitle-1 font-weight-bold mb-1">Días con Mayor Demanda</div>
          <div class="text-caption text-grey-darken-1 mb-4">Total de atenciones por día de la semana</div>
          <div class="chart-box-sm">
            <Bar v-if="hasDiasData" :data="diasChartData" :options="simpleBarOptions" />
            <div v-else class="empty-chart">Sin datos en este período</div>
          </div>
        </v-card>
      </v-col>

      <!-- 7. Horas con mayor demanda -->
      <v-col cols="12" md="6">
        <v-card class="rounded-xl shadow-premium premium-card pa-5 fill-height" border>
          <div class="text-subtitle-1 font-weight-bold mb-1">Horas con Mayor Demanda</div>
          <div class="text-caption text-grey-darken-1 mb-4">Curva horaria de atenciones</div>
          <div class="chart-box-sm">
            <Line v-if="horasChartData.labels.length" :data="horasChartData" :options="lineOptions" />
            <div v-else class="empty-chart">Sin datos horarios en este período</div>
          </div>
        </v-card>
      </v-col>

      <!-- 8. Derivaciones por Especialidad -->
      <v-col cols="12">
        <v-card class="rounded-xl shadow-premium premium-card pa-5" border>
          <div class="text-subtitle-1 font-weight-bold mb-1">Derivaciones por Especialidad</div>
          <div class="text-caption text-grey-darken-1 mb-4">Especialidades médicas que reciben más derivaciones</div>
          <div class="chart-box-sm">
            <Bar v-if="derivacionesChartData.labels.length" :data="derivacionesChartData" :options="horizontalBarOptions" />
            <div v-else class="empty-chart">Sin derivaciones registradas en este período</div>
          </div>
        </v-card>
      </v-col>
    </v-row>
  </section>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { Bar, Doughnut, Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
  ArcElement,
  PointElement,
  LineElement,
  Filler,
} from 'chart.js'
import { useAuthStore } from '@/stores/auth'
import { usePostasStore } from '@/stores/postas'
import { useEspecialidadStore } from '@/stores/especialidad'

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
  ArcElement,
  PointElement,
  LineElement,
  Filler,
)

const API_BASE = import.meta.env.VITE_API_URL
const PALETTE = [
  '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444',
  '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1',
]

const authStore = useAuthStore()
const postasStore = usePostasStore()
const especialidadStore = useEspecialidadStore()

const toDateStr = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const today = new Date()
const sixMonthsAgo = new Date(today.getFullYear(), today.getMonth() - 5, 1)

const filters = reactive({
  fechaInicio: toDateStr(sixMonthsAgo),
  fechaFin: toDateStr(today),
  idPosta: null,
  idEspecialidad: null,
  agruparPor: 'servicio',
})

const loading = ref(false)
const errorMsg = ref('')
const stats = ref({
  resumen: { totalAtendidas: 0, totalCanceladas: 0, totalAtrasoAbandono: 0, totalEmergencias: 0 },
  mensual: { agruparPor: 'servicio', meses: [], series: [] },
  porCarrera: [],
  porTipoPaciente: [],
  asistencia: [],
  modalidad: [],
  demandaDias: [],
  demandaHoras: [],
  derivacionesPorEspecialidad: [],
})

const postaOptions = computed(() =>
  (postasStore.postas || []).map((p) => ({
    title: p.nombre,
    value: p.id ?? p.idPosta,
  })),
)

const especialidadOptions = computed(() =>
  (especialidadStore.especialidades || []).map((e) => ({
    title: e.nombre,
    value: e.id ?? e.idEspecialidadMedica,
  })),
)

const fetchStats = async () => {
  loading.value = true
  errorMsg.value = ''
  try {
    const params = new URLSearchParams()
    if (filters.fechaInicio) params.set('fechaInicio', filters.fechaInicio)
    if (filters.fechaFin) params.set('fechaFin', filters.fechaFin)
    if (filters.idPosta) params.set('idPosta', String(filters.idPosta))
    if (filters.idEspecialidad) params.set('idEspecialidad', String(filters.idEspecialidad))
    params.set('agruparPor', filters.agruparPor)

    const res = await fetch(`${API_BASE}/reportes/director/estadisticas?${params.toString()}`, {
      headers: authStore.authHeaders(),
    })
    if (!res.ok) throw new Error('No se pudieron cargar las estadísticas')
    stats.value = await res.json()
  } catch (err) {
    errorMsg.value = err.message || 'Error al cargar estadísticas'
  } finally {
    loading.value = false
  }
}

watch(
  () => [filters.fechaInicio, filters.fechaFin, filters.idPosta, filters.idEspecialidad, filters.agruparPor],
  () => { fetchStats() },
)

onMounted(() => { fetchStats() })

const mensualChartData = computed(() => ({
  labels: stats.value.mensual?.meses || [],
  datasets: (stats.value.mensual?.series || []).map((s, idx) => ({
    label: s.label,
    data: s.data,
    backgroundColor: PALETTE[idx % PALETTE.length],
    borderRadius: 6,
  })),
}))

const carreraChartData = computed(() => ({
  labels: (stats.value.porCarrera || []).map((i) => i.label),
  datasets: [{
    label: 'Atenciones',
    data: (stats.value.porCarrera || []).map((i) => i.total),
    backgroundColor: '#3b82f6',
    borderRadius: 6,
  }],
}))

const tipoPacienteChartData = computed(() => ({
  labels: (stats.value.porTipoPaciente || []).map((i) => i.label),
  datasets: [{
    data: (stats.value.porTipoPaciente || []).map((i) => i.total),
    backgroundColor: ['#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#64748b'],
  }],
}))

const hasAsistenciaData = computed(() =>
  (stats.value.asistencia || []).some((i) => i.total > 0),
)
const asistenciaChartData = computed(() => ({
  labels: (stats.value.asistencia || []).map((i) => i.label),
  datasets: [{
    data: (stats.value.asistencia || []).map((i) => i.total),
    backgroundColor: ['#10b981', '#06b6d4', '#3b82f6', '#f59e0b', '#f97316', '#ef4444'],
  }],
}))

const hasModalidadData = computed(() =>
  (stats.value.modalidad || []).some((i) => i.total > 0),
)
const modalidadChartData = computed(() => ({
  labels: (stats.value.modalidad || []).map((i) => i.label),
  datasets: [{
    label: 'Atenciones',
    data: (stats.value.modalidad || []).map((i) => i.total),
    backgroundColor: ['#3b82f6', '#10b981', '#ef4444'],
    borderRadius: 6,
  }],
}))

const hasDiasData = computed(() =>
  (stats.value.demandaDias || []).some((i) => i.total > 0),
)
const diasChartData = computed(() => ({
  labels: (stats.value.demandaDias || []).map((i) => i.label),
  datasets: [{
    label: 'Atenciones',
    data: (stats.value.demandaDias || []).map((i) => i.total),
    backgroundColor: '#6366f1',
    borderRadius: 6,
  }],
}))

const horasChartData = computed(() => ({
  labels: (stats.value.demandaHoras || []).map((i) => i.label),
  datasets: [{
    label: 'Atenciones',
    data: (stats.value.demandaHoras || []).map((i) => i.total),
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    fill: true,
    tension: 0.35,
  }],
}))

const derivacionesChartData = computed(() => ({
  labels: (stats.value.derivacionesPorEspecialidad || []).map((i) => i.label),
  datasets: [{
    label: 'Derivaciones',
    data: (stats.value.derivacionesPorEspecialidad || []).map((i) => i.total),
    backgroundColor: '#8b5cf6',
    borderRadius: 6,
  }],
}))

const baseOptions = { responsive: true, maintainAspectRatio: false }
const stackedBarOptions = {
  ...baseOptions,
  scales: { x: { stacked: false }, y: { beginAtZero: true, ticks: { precision: 0 } } },
}
const horizontalBarOptions = {
  ...baseOptions,
  indexAxis: 'y',
  plugins: { legend: { display: false } },
  scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
}
const simpleBarOptions = {
  ...baseOptions,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
}
const lineOptions = {
  ...baseOptions,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
}
const doughnutOptions = {
  ...baseOptions,
  plugins: { legend: { position: 'bottom' } },
}
</script>

<style scoped>
.chart-box-lg {
  height: 320px;
  position: relative;
}
.chart-box-md {
  height: 280px;
  position: relative;
}
.chart-box-sm {
  height: 240px;
  position: relative;
}
.empty-chart {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  font-size: 0.9rem;
}
.section-badge {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 4px;
}
.section-badge.primary {
  background-color: rgb(var(--v-theme-primary));
}
.shadow-premium {
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.12) !important;
}
.premium-card {
  background-color: white;
}
</style>

