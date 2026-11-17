<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useReservasStore } from '@/stores/reservas'
import { useEmergenciasStore } from '@/stores/emergencias'
import { useAsignacionDoctoresStore } from '@/stores/asignacion_doctores_consultorio'
import { useDoctoresStore } from '@/stores/doctores'
import { usePersonasStore } from '@/stores/personas'
import { useTutorialStore } from '@/stores/tutorial'
import AgendaMes from '@/components/doctor/AgendaMes.vue'
import CalendarioAgendaDoctor from '@/components/doctor/CalendarioAgendaDoctor.vue'
import PersonaAvatar from '@/components/common/PersonaAvatar.vue'
import ModalEditarTurno from '@/components/doctores/ModalEditarTurno.vue'
import ModalMensaje from '@/components/common/ModalMensaje.vue'
import ModalConfirmacion from '@/components/common/ModalConfirmación.vue'

const authStore = useAuthStore()
const reservasStore = useReservasStore()
const emergenciasStore = useEmergenciasStore()
const asignacionStore = useAsignacionDoctoresStore()
const doctoresStore = useDoctoresStore()
const personasStore = usePersonasStore()
const tutorialStore = useTutorialStore()
const route = useRoute()
const router = useRouter()
const { smAndDown } = useDisplay()
const isMobile = computed(() => smAndDown.value)

const vistaActual = ref('mes')
const fechaSeleccionada = ref('')
const loading = ref(true)
const doctorReservas = ref([])
const doctorEmergencias = ref([])
const mostrarExtrasAgenda = ref(false)
const AGENDA_DOCTOR_KEY = 'agenda-staff-doctor-id'
const doctorStaffId = ref(null)

const esVistaStaff = computed(() =>
  ['DIRECTOR', 'SUPERUSUARIO'].includes(authStore.user?.rol),
)

const doctoresAgenda = computed(() =>
  [...doctoresStore.doctores].sort((a, b) =>
    (a.nombre || '').localeCompare(b.nombre || '', 'es'),
  ),
)

const doctorStaffSeleccionado = computed(() =>
  doctoresStore.doctores.find((d) => Number(d.id) === Number(doctorStaffId.value)) || null,
)

const formatHora = (hora) => String(hora || '').slice(0, 5)

const idPersonaAgenda = () => {
  if (esVistaStaff.value) return doctorStaffSeleccionado.value?.idPersona ?? null
  return authStore.user?.idPersona ?? null
}

const buildDoctorProfile = (source, asignacionesDoctor) => {
  const asignacion = asignacionesDoctor[0] || null
  const horariosInicio = asignacionesDoctor.map((a) => a.horaInicio).filter(Boolean)
  const horariosFin = asignacionesDoctor.map((a) => a.horaFin).filter(Boolean)
  const postaFromAsignacion =
    asignacion?.consultorio?.posta?.idPosta ??
    asignacion?.consultorio?.posta?.idPostaMedica

  return {
    id: source.id,
    idDoctor: source.id,
    idPersona: source.idPersona,
    nombre: source.nombre,
    nombres: source.nombres,
    primerApellido: source.primerApellido,
    foto: source.foto,
    turno: asignacion?.turno || 'Mañana',
    asignacion: asignacion
      ? {
          ...asignacion,
          horaInicio: horariosInicio.sort()[0] || asignacion.horaInicio,
          horaFin: horariosFin.sort().reverse()[0] || asignacion.horaFin,
        }
      : null,
    asignaciones: asignacionesDoctor,
    posta: asignacion?.consultorio?.posta?.nombre || source.posta,
    idPosta: postaFromAsignacion,
  }
}

// Booking (agendar) state
const showAgendarModal = ref(false)
const searchPacienteQuery = ref('')
const pacienteSeleccionadoParaAgendar = ref(null)
const agendarPacienteInitial = ref(null)
const pendingSlotAgendar = ref(null)

// Cambiar consultorio (modal visual)
const showModalCambiarConsultorio = ref(false)
const turnoSeleccionadoParaCambio = ref(null)
const showModalHistorialTurnos = ref(false)

// Mockups: Suspender y Suspender Temporalmente
const showModalSuspender = ref(false)
const showModalSuspenderTemporal = ref(false)
const turnoSeleccionadoSuspension = ref(null)
const suspenderForm = ref({
  idDoctorDestino: null,
})
const suspenderTemporalForm = ref({
  idDoctorReemplazo: null,
  fechaInicio: '',
  fechaFin: '',
  motivo: '',
})

const diasSemanaOptions = [
  { label: 'L', value: 'LUNES' },
  { label: 'M', value: 'MARTES' },
  { label: 'X', value: 'MIERCOLES' },
  { label: 'J', value: 'JUEVES' },
  { label: 'V', value: 'VIERNES' },
  { label: 'S', value: 'SABADO' },
  { label: 'D', value: 'DOMINGO' },
]

const getDiasTurnoArray = (diasSemanaStr) => {
  if (Array.isArray(diasSemanaStr)) return diasSemanaStr.map((d) => String(d).trim().toUpperCase())
  return String(diasSemanaStr || '')
    .split(',')
    .map((d) => d.trim().toUpperCase())
    .filter(Boolean)
}

const doctoresReemplazoOptions = computed(() => {
  const docActualId = Number(doctorProfile.value?.id)
  return doctoresAgenda.value.filter((d) => Number(d.id) !== docActualId)
})

const esDoctorOtraEspecialidad = (idDoctor) => {
  if (!idDoctor || !turnoSeleccionadoSuspension.value) return false
  const doc = doctoresAgenda.value.find((d) => Number(d.id) === Number(idDoctor))
  if (!doc) return false
  const espTurnoId =
    turnoSeleccionadoSuspension.value.idEspecialidad ??
    turnoSeleccionadoSuspension.value.especialidad?.idEspecialidadMedica
  if (espTurnoId && doc.idEspecialidad) {
    return Number(doc.idEspecialidad) !== Number(espTurnoId)
  }
  const espTurnoNombre = turnoSeleccionadoSuspension.value.especialidad?.nombre
  if (espTurnoNombre && doc.especialidad) {
    return doc.especialidad.toLowerCase().trim() !== espTurnoNombre.toLowerCase().trim()
  }
  return false
}

const doctorDestinoEsOtraEspecialidad = computed(() =>
  esDoctorOtraEspecialidad(suspenderForm.value.idDoctorDestino),
)

const doctorReemplazoEsOtraEspecialidad = computed(() =>
  esDoctorOtraEspecialidad(suspenderTemporalForm.value.idDoctorReemplazo),
)

const submittingSuspension = ref(false)
const msgModalSuspension = ref({
  show: false,
  title: '',
  message: '',
  type: 'info',
})

const confirmarSuspensionTurno = async () => {
  if (!turnoSeleccionadoSuspension.value?.id || !suspenderForm.value.idDoctorDestino) return
  submittingSuspension.value = true
  try {
    const res = await asignacionStore.suspenderTurno(turnoSeleccionadoSuspension.value.id, {
      idDoctorDestino: Number(suspenderForm.value.idDoctorDestino),
    })
    if (res.success) {
      showModalSuspender.value = false
      const d = res.data || {}
      msgModalSuspension.value = {
        show: true,
        title: 'Turno Suspendido',
        message: `El turno ha sido suspendido. ${d.citasMigradas ?? 0} cita(s) migrada(s) al médico destino${d.citasCanceladas ? ` y ${d.citasCanceladas} cita(s) cancelada(s) por choque de horario (notificadas por correo)` : ''}.`,
        type: 'success',
      }
      await fetchData()
    } else {
      msgModalSuspension.value = {
        show: true,
        title: 'Error al suspender',
        message: res.error || 'No se pudo completar la suspensión del turno.',
        type: 'error',
      }
    }
  } finally {
    submittingSuspension.value = false
  }
}

const confirmarSuspensionTemporal = async () => {
  if (
    !turnoSeleccionadoSuspension.value?.id ||
    !suspenderTemporalForm.value.idDoctorReemplazo ||
    !suspenderTemporalForm.value.fechaInicio ||
    !suspenderTemporalForm.value.fechaFin
  ) {
    return
  }
  submittingSuspension.value = true
  try {
    const res = await asignacionStore.suspenderTemporalmente(
      turnoSeleccionadoSuspension.value.id,
      {
        idDoctorReemplazo: Number(suspenderTemporalForm.value.idDoctorReemplazo),
        fechaInicio: suspenderTemporalForm.value.fechaInicio,
        fechaFin: suspenderTemporalForm.value.fechaFin,
        motivo: suspenderTemporalForm.value.motivo || undefined,
      },
    )
    if (res.success) {
      showModalSuspenderTemporal.value = false
      const d = res.data || {}
      msgModalSuspension.value = {
        show: true,
        title: 'Suspensión Temporal Registrada',
        message: `Suspensión temporal registrada. ${d.citasReasignadas ?? 0} cita(s) dentro del período fueron asignadas al médico reemplazante${d.citasCanceladas ? ` y ${d.citasCanceladas} cita(s) cancelada(s) por choque de horario` : ''}.`,
        type: 'success',
      }
      await fetchData()
    } else {
      msgModalSuspension.value = {
        show: true,
        title: 'Error al suspender temporalmente',
        message: res.error || 'No se pudo registrar la suspensión temporal.',
        type: 'error',
      }
    }
  } finally {
    submittingSuspension.value = false
  }
}

const obtenerSuspensionActivaTurno = (asig) => {
  if (!asig?.id) return null
  return (asignacionStore.suspensionesActivas || []).find(
    (s) =>
      s.activo !== false &&
      Number(s.asignacion?.idAsignacionDoctoresConsultorio ?? s.idAsignacion) === Number(asig.id),
  ) || null
}

const showConfirmCancelarSuspension = ref(false)
const suspensionParaCancelar = ref(null)

const solicitarCancelarSuspension = (susp) => {
  suspensionParaCancelar.value = susp
  showConfirmCancelarSuspension.value = true
}

const ejecutarCancelarSuspension = async () => {
  const susp = suspensionParaCancelar.value
  if (!susp?.idSuspensionTurno) return
  showConfirmCancelarSuspension.value = false
  submittingSuspension.value = true
  try {
    const res = await asignacionStore.cancelarSuspensionTemporal(susp.idSuspensionTurno)
    if (res.success) {
      const d = res.data || {}
      msgModalSuspension.value = {
        show: true,
        title: 'Suspensión Temporal Cancelada',
        message: `La suspensión temporal finalizará hoy. El médico titular retomará su consultorio mañana (${d.fechaVuelta || ''}) y se devolvieron ${d.citasDevueltas ?? 0} cita(s) a su agenda con aviso por correo.`,
        type: 'success',
      }
      await fetchData()
    } else {
      msgModalSuspension.value = {
        show: true,
        title: 'Error al cancelar suspensión',
        message: res.error || 'No se pudo cancelar la suspensión temporal.',
        type: 'error',
      }
    }
  } finally {
    submittingSuspension.value = false
    suspensionParaCancelar.value = null
  }
}

const reservasPendientesDoctor = computed(() =>
  (doctorReservas.value || []).filter(
    (r) => String(r.estado || '').toUpperCase() === 'PENDIENTE',
  ),
)

const abrirModalSuspender = (asig) => {
  turnoSeleccionadoSuspension.value = asig
  suspenderForm.value = { idDoctorDestino: null }
  showModalSuspender.value = true
}

const abrirModalSuspenderTemporal = (asig) => {
  turnoSeleccionadoSuspension.value = asig
  const hoyIso = new Date().toISOString().split('T')[0]
  suspenderTemporalForm.value = {
    idDoctorReemplazo: null,
    fechaInicio: hoyIso,
    fechaFin: '',
    motivo: '',
  }
  showModalSuspenderTemporal.value = true
}

const abrirCambiarConsultorio = (asig) => {
  turnoSeleccionadoParaCambio.value = asig
  showModalCambiarConsultorio.value = true
}

const doctorTurnosHistorial = computed(() => {
  const docId = doctorProfile.value?.id
  if (!docId) return []
  return asignacionStore.asignaciones
    .filter((a) => Number(a.idDoctor) === Number(docId) && a.activo === false)
    .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))
})

watch(
  vistaActual,
  (vista) => {
    tutorialStore.setAgendaVista(vista)
  },
  { immediate: true },
)

watch(
  () => tutorialStore.active,
  (active) => {
    if (!active) return
    tutorialStore.setAgendaVista(vistaActual.value)
  },
)

const pacientesFiltrados = computed(() => {
  const q = searchPacienteQuery.value.toLowerCase().trim()
  if (!q) return []
  return personasStore.personasConUsuario.filter((p) => {
    const name = `${p.nombres || ''} ${p.primerApellido || ''} ${p.segundoApellido || ''}`.toLowerCase()
    const ci = (p.ci || '').toLowerCase()
    return name.includes(q) || ci.includes(q)
  })
})

const abrirAgendarModal = async () => {
  showAgendarModal.value = true
  searchPacienteQuery.value = ''
  pacienteSeleccionadoParaAgendar.value = null
  if (personasStore.personasConUsuario.length === 0) {
    await personasStore.fetchPersonasConUsuario()
  }
}

const onSolicitarAgendarDesdeSlot = async (slot) => {
  pendingSlotAgendar.value = slot || null
  await abrirAgendarModal()
}

const abrirAgendarDesdeHeader = async () => {
  pendingSlotAgendar.value = null
  await abrirAgendarModal()
}

const cerrarAgendarModal = () => {
  showAgendarModal.value = false
  searchPacienteQuery.value = ''
  pacienteSeleccionadoParaAgendar.value = null
  pendingSlotAgendar.value = null
}

const seleccionarPaciente = (p) => {
  pacienteSeleccionadoParaAgendar.value = p
  searchPacienteQuery.value = ''
}

const confirmarPacienteSeleccionado = () => {
  if (tutorialStore.isDemoGestionCitas) {
    cerrarAgendarModal()
    return
  }

  const p = pacienteSeleccionadoParaAgendar.value
  if (!p) return

  const idUsuarioPaciente =
    p.usuario?.idUsuario ??
    p.usuario?.id ??
    p.idUsuario ??
    null

  if (!idUsuarioPaciente) {
    console.error('No se pudo resolver idUsuario del paciente seleccionado', p)
    return
  }

  agendarPacienteInitial.value = {
    idUsuario: Number(idUsuarioPaciente),
    nombre: `${p.nombres || ''} ${p.primerApellido || ''} ${p.segundoApellido || ''}`.trim(),
    slot: pendingSlotAgendar.value || null,
  }

  pendingSlotAgendar.value = null
  showAgendarModal.value = false

  if (vistaActual.value === 'mes') {
    const today = new Date().toISOString().split('T')[0]
    fechaSeleccionada.value = today
    vistaActual.value = 'dia'
  }
}

watch(
  () => tutorialStore.currentStep?.id,
  (stepId, prevId) => {
    if (prevId === 'gestion-agendar-modal' && stepId !== prevId) {
      cerrarAgendarModal()
    }
  },
)

const doctorProfile = computed(() => {
  if (esVistaStaff.value) {
    const doc = doctorStaffSeleccionado.value
    if (!doc) return null
    const asignacionesDoctor = asignacionStore.asignaciones.filter(
      (a) => Number(a.idDoctor) === Number(doc.id) && a.activo !== false,
    )
    return buildDoctorProfile(
      {
        id: doc.id,
        idPersona: doc.idPersona,
        nombre: doc.nombre,
        nombres: doc.nombres,
        primerApellido: doc.primerApellido,
        foto: doc.foto,
        posta: doc.posta,
      },
      asignacionesDoctor,
    )
  }

  const user = authStore.user
  if (!user) return null

  const idDoctor = user.doctor?.idDoctor
  const asignacionesDoctor = asignacionStore.asignaciones.filter(
    (a) => a.idDoctor === idDoctor && a.activo !== false,
  )

  return buildDoctorProfile(
    {
      id: idDoctor,
      idPersona: user.idPersona,
      nombre: `${user.nombres || ''} ${user.primerApellido || ''} ${user.segundoApellido || ''}`.trim(),
      nombres: user.nombres,
      primerApellido: user.primerApellido,
      foto: user.foto,
    },
    asignacionesDoctor,
  )
})

const especialidad = computed(() => {
  if (esVistaStaff.value) {
    const doc = doctorStaffSeleccionado.value
    const defaultDuracion = Number(doc?.tiempoCitaPorDefecto)
    return {
      id: doc?.idEspecialidad,
      nombre: doc?.especialidad || 'Especialidad',
      tiempoCitaPorDefecto: Number.isFinite(defaultDuracion) && defaultDuracion > 0
        ? defaultDuracion
        : 30,
    }
  }

  const esp = authStore.user?.doctor?.especialidad
  const defaultDuracion = Number(esp?.tiempoCitaPorDefecto)
  return {
    id: esp?.idEspecialidadMedica,
    nombre: esp?.nombre || 'Especialidad',
    tiempoCitaPorDefecto: Number.isFinite(defaultDuracion) && defaultDuracion > 0
      ? defaultDuracion
      : 30,
  }
})

const fetchData = async () => {
  const idPersona = idPersonaAgenda()
  if (!idPersona) {
    doctorReservas.value = []
    doctorEmergencias.value = []
    loading.value = false
    return
  }

  loading.value = true
  try {
    await Promise.all([
      asignacionStore.asignaciones.length === 0
        ? asignacionStore.fetchAsignaciones()
        : Promise.resolve(),
      asignacionStore.fetchSuspensionesActivas(),
      reservasStore.fetchReservasByDoctor(idPersona).then((data) => {
        doctorReservas.value = data || []
      }),
      emergenciasStore.fetchEmergenciasByDoctor(idPersona).then((data) => {
        doctorEmergencias.value = data || []
      }),
    ])
  } finally {
    loading.value = false
  }
}

watch(doctorStaffId, (id) => {
  if (!esVistaStaff.value) return
  if (id) sessionStorage.setItem(AGENDA_DOCTOR_KEY, String(id))
  else sessionStorage.removeItem(AGENDA_DOCTOR_KEY)
  vistaActual.value = 'mes'
  fetchData()
})

watch(
  () => route.query.idDoctor,
  (newId) => {
    if (!esVistaStaff.value || !newId) return
    const idNum = Number(newId)
    if (idNum && doctoresStore.doctores.some((d) => Number(d.id) === idNum)) {
      doctorStaffId.value = idNum
    }
  },
)

onMounted(async () => {
  if (esVistaStaff.value) {
    await Promise.all([
      doctoresStore.fetchDoctores(),
      asignacionStore.fetchAsignaciones(),
    ])
    const queryDoctorId = Number(route.query.idDoctor || route.query.doctor)
    const saved = Number(sessionStorage.getItem(AGENDA_DOCTOR_KEY))
    const targetId =
      queryDoctorId && doctoresStore.doctores.some((d) => Number(d.id) === queryDoctorId)
        ? queryDoctorId
        : saved && doctoresStore.doctores.some((d) => Number(d.id) === saved)
          ? saved
          : null

    if (targetId) {
      doctorStaffId.value = targetId
      sessionStorage.setItem(AGENDA_DOCTOR_KEY, String(targetId))
    } else {
      loading.value = false
    }
  } else {
    await fetchData()
  }

  if (esVistaStaff.value) return

  const { agendarPacienteId, agendarPacienteNombre } = route.query
  if (agendarPacienteId && agendarPacienteNombre) {
    agendarPacienteInitial.value = {
      idUsuario: Number(agendarPacienteId),
      nombre: agendarPacienteNombre
    }
    router.replace({ path: route.path, query: {} })
    const today = new Date().toISOString().split('T')[0]
    fechaSeleccionada.value = today
    vistaActual.value = 'dia'
  }
})

const irADia = async (fecha) => {
  fechaSeleccionada.value = fecha
  vistaActual.value = 'dia'
  const idPersona = idPersonaAgenda()
  if (idPersona) {
    const data = await reservasStore.fetchReservasByDoctor(idPersona)
    doctorReservas.value = data ? [...data] : []
  }
}

const volverAMes = () => {
  vistaActual.value = 'mes'
}

const onActualizado = async () => {
  const idPersona = idPersonaAgenda()
  if (!idPersona) return
  const data = await reservasStore.fetchReservasByDoctor(idPersona)
  doctorReservas.value = data ? [...data] : []
}

const onFechaActualizada = (fecha) => {
  if (fecha) {
    fechaSeleccionada.value = fecha
  }
}

const onTurnoRotado = async () => {
  await asignacionStore.fetchAsignaciones()
  await fetchData()
}

const obtenerConflictoTurno = (asig) => {
  if (!asig || !asig.idConsultorio || asig.activo === false) return null
  const horaIni = String(asig.horaInicio || '').slice(0, 5)
  const horaFin = String(asig.horaFin || '').slice(0, 5)
  const diasAsig = String(asig.diasSemana || '')
    .split(',')
    .map((d) => d.trim().toUpperCase())
    .filter(Boolean)

  const conflicto = asignacionStore.asignaciones.find((other) => {
    if (!other || other.activo === false || other.id === asig.id) return false
    if (Number(other.idConsultorio) !== Number(asig.idConsultorio)) return false
    if (Number(other.idDoctor) === Number(asig.idDoctor)) return false

    const diasOther = String(other.diasSemana || '')
      .split(',')
      .map((d) => d.trim().toUpperCase())
      .filter(Boolean)
    const hayDias = diasAsig.some((d) => diasOther.includes(d))
    if (!hayDias && diasAsig.length > 0 && diasOther.length > 0) return false

    const otherIni = String(other.horaInicio || '').slice(0, 5)
    const otherFin = String(other.horaFin || '').slice(0, 5)
    if (horaIni && horaFin && otherIni && otherFin) {
      if (horaIni >= otherFin || horaFin <= otherIni) return false
    }

    return true
  })

  if (!conflicto) return null
  const nombreDoc = conflicto.doctor?.persona
    ? `${conflicto.doctor.persona.nombres || ''} ${conflicto.doctor.persona.primerApellido || ''}`.trim()
    : conflicto.doctor?.nombre || `Doctor #${conflicto.idDoctor}`

  return {
    doctorNombre: nombreDoc,
    horario: `${String(conflicto.horaInicio || '').slice(0, 5)} - ${String(conflicto.horaFin || '').slice(0, 5)}`,
  }
}
</script>

<template>
  <v-container fluid class="agenda-doctor-page" :class="{ 'agenda-doctor-page--mobile': isMobile }">
    <!-- Desktop Title Header -->
    <div v-if="!isMobile" class="d-flex flex-column flex-md-row justify-space-between align-md-center mb-6 gap-4">
      <div>
        <h1 class="text-h4 font-weight-bold">{{ esVistaStaff ? 'Agenda' : 'Mi Agenda' }}</h1>
        <p class="text-subtitle-1 text-medium-emphasis mb-0">
          {{ esVistaStaff
            ? 'Horarios y citas del doctor seleccionado.'
            : 'Consulta tus citas, emergencias y atenciones sin reserva.' }}
        </p>
      </div>
      <div v-if="!esVistaStaff">
        <v-btn
          color="primary"
          prepend-icon="mdi-calendar-plus"
          rounded="lg"
          elevation="2"
          class="text-none font-weight-bold"
          data-tour="agenda-agendar-btn"
          @click="abrirAgendarDesdeHeader"
        >
          Agendar Cita
        </v-btn>
      </div>
    </div>

    <div v-else class="mb-3 d-flex align-center justify-space-between">
      <h1 class="text-h6 font-weight-bold mb-0">{{ esVistaStaff ? 'Agenda' : 'Mi Agenda' }}</h1>
      <v-btn
        v-if="!esVistaStaff"
        color="primary"
        size="small"
        prepend-icon="mdi-calendar-plus"
        rounded="lg"
        class="text-none font-weight-bold"
        data-tour="agenda-agendar-btn"
        @click="abrirAgendarDesdeHeader"
      >
        Agendar
      </v-btn>
    </div>

    <v-autocomplete
      v-if="esVistaStaff"
      v-model="doctorStaffId"
      :items="doctoresAgenda"
      item-title="nombre"
      item-value="id"
      label="Doctor"
      placeholder="Selecciona un doctor"
      prepend-inner-icon="mdi-doctor"
      variant="outlined"
      rounded="lg"
      clearable
      hide-details
      class="mb-4"
      :loading="doctoresStore.loading"
    >
      <template #item="{ props: itemProps, item }">
        <v-list-item v-bind="itemProps" :subtitle="item.raw.especialidad" />
      </template>
    </v-autocomplete>

    <v-overlay :model-value="loading" class="align-center justify-center" contained>
      <v-progress-circular indeterminate color="primary" size="48" />
    </v-overlay>

    <v-sheet
      v-if="esVistaStaff && !loading && !doctorProfile"
      border
      rounded="xl"
      class="pa-8 text-center"
    >
      <v-icon size="40" color="primary" class="mb-2">mdi-calendar-account</v-icon>
      <p class="text-subtitle-1 font-weight-bold mb-1">Selecciona un doctor</p>
      <p class="text-body-2 text-medium-emphasis mb-0">
        Elige un médico para ver sus horarios de atención y su agenda.
      </p>
    </v-sheet>

    <div v-if="!loading && doctorProfile">
      <div v-if="esVistaStaff" class="mb-4">
        <div class="d-flex align-center flex-wrap ga-3 mb-3">
          <div class="d-flex align-center ga-2">
            <v-icon color="primary">mdi-calendar-clock</v-icon>
            <span class="text-overline font-weight-black text-medium-emphasis">
              Horarios de {{ doctorProfile.nombre }}
            </span>
          </div>

          <v-btn
            variant="text"
            density="compact"
            color="primary"
            class="text-none font-weight-bold px-2 text-caption"
            prepend-icon="mdi-history"
            @click="showModalHistorialTurnos = true"
          >
            Ver historial de turnos ({{ doctorTurnosHistorial.length }})
          </v-btn>
        </div>
        <v-row v-if="doctorProfile.asignaciones?.length" dense>
          <v-col
            v-for="asig in doctorProfile.asignaciones"
            :key="asig.id"
            cols="12"
            sm="6"
            md="4"
          >
            <v-card
              border
              flat
              rounded="xl"
              class="pa-4 h-100 d-flex flex-column justify-space-between transition-swing"
              :style="obtenerConflictoTurno(asig) ? 'background-color: #fffbeb !important; border: 2px solid #f59e0b !important;' : ''"
            >
              <div>
                <div class="d-flex align-center justify-space-between mb-1">
                  <div class="text-body-2 font-weight-bold" :class="obtenerConflictoTurno(asig) ? 'text-amber-900' : 'text-primary'">
                    {{ asig.turno || 'Turno' }}
                  </div>
                  <v-chip
                    v-if="obtenerConflictoTurno(asig)"
                    size="x-small"
                    color="warning"
                    variant="flat"
                    class="font-weight-black"
                  >
                    <v-icon start size="12">mdi-alert</v-icon>
                    Choque de horario
                  </v-chip>
                </div>

                <div v-if="obtenerConflictoTurno(asig)" class="text-caption font-weight-bold text-amber-900 bg-amber-lighten-4 pa-2 rounded-lg mb-2 d-flex align-center ga-2">
                  <v-icon color="warning" size="18">mdi-alert</v-icon>
                  <span>Consultorio ocupado por {{ obtenerConflictoTurno(asig).doctorNombre }} ({{ obtenerConflictoTurno(asig).horario }})</span>
                </div>

                <div v-if="obtenerSuspensionActivaTurno(asig)" class="text-caption font-weight-bold text-orange-darken-4 bg-orange-lighten-5 pa-2 rounded-lg mb-2 border">
                  <div class="d-flex align-center ga-2">
                    <v-icon color="warning" size="18">mdi-calendar-clock</v-icon>
                    <span>
                      Suspendido del {{ String(obtenerSuspensionActivaTurno(asig).fechaInicio).slice(0, 10) }}
                      al {{ String(obtenerSuspensionActivaTurno(asig).fechaFin).slice(0, 10) }} ·
                      Reemplaza: {{ obtenerSuspensionActivaTurno(asig).doctorReemplazo?.persona ? `${obtenerSuspensionActivaTurno(asig).doctorReemplazo.persona.nombres} ${obtenerSuspensionActivaTurno(asig).doctorReemplazo.persona.primerApellido}` : 'Médico asignado' }}
                    </span>
                  </div>
                  <div class="d-flex justify-end mt-1">
                    <v-tooltip text="Finaliza la suspensión hoy; el médico titular vuelve mañana y recupera sus citas futuras" location="top">
                      <template #activator="{ props: tipProps }">
                        <v-btn
                          v-bind="tipProps"
                          size="x-small"
                          variant="tonal"
                          color="error"
                          rounded="lg"
                          class="text-none font-weight-bold"
                          prepend-icon="mdi-close-circle-outline"
                          @click="solicitarCancelarSuspension(obtenerSuspensionActivaTurno(asig))"
                        >
                          Cancelar suspensión
                        </v-btn>
                      </template>
                    </v-tooltip>
                  </div>
                </div>

                <div class="text-caption text-medium-emphasis mt-1">
                  {{ asig.diasSemana || 'Todos los días' }}
                </div>
                <div class="text-body-2 font-weight-medium mt-1">
                  {{ formatHora(asig.horaInicio) }} – {{ formatHora(asig.horaFin) }}
                </div>
                <div class="text-caption text-medium-emphasis mt-1">
                  {{ asig.consultorio?.posta?.nombre || doctorProfile.posta || 'Posta' }}
                  <span v-if="asig.consultorio?.numeroConsultorio">
                    · Consultorio {{ asig.consultorio.numeroConsultorio }}
                  </span>
                  <span v-if="asig.duracionCita"> · {{ asig.duracionCita }} min</span>
                  <span v-if="asig.fechaInicio"> · Desde: {{ asig.fechaInicio }}</span>
                </div>
              </div>

              <div class="mt-3 pt-2 border-t d-flex flex-wrap justify-end ga-2">
                <v-tooltip text="Rotar o cambiar el consultorio de este turno" location="top">
                  <template #activator="{ props: tipProps }">
                    <v-btn
                      v-bind="tipProps"
                      size="small"
                      variant="tonal"
                      color="primary"
                      rounded="lg"
                      class="text-none font-weight-bold"
                      prepend-icon="mdi-swap-horizontal"
                      @click="abrirCambiarConsultorio(asig)"
                    >
                      Cambiar consultorio
                    </v-btn>
                  </template>
                </v-tooltip>

                <v-tooltip text="Suspender este turno y migrar sus reservas a otro médico" location="top">
                  <template #activator="{ props: tipProps }">
                    <v-btn
                      v-bind="tipProps"
                      size="small"
                      variant="tonal"
                      color="error"
                      rounded="lg"
                      class="text-none font-weight-bold"
                      prepend-icon="mdi-account-switch"
                      @click="abrirModalSuspender(asig)"
                    >
                      Suspender
                    </v-btn>
                  </template>
                </v-tooltip>

                <v-tooltip text="Suspender temporalmente asignando un médico reemplazante en un rango de fechas" location="top">
                  <template #activator="{ props: tipProps }">
                    <v-btn
                      v-bind="tipProps"
                      size="small"
                      variant="tonal"
                      color="warning"
                      rounded="lg"
                      class="text-none font-weight-bold"
                      prepend-icon="mdi-calendar-clock"
                      @click="abrirModalSuspenderTemporal(asig)"
                    >
                      Suspender Temporalmente
                    </v-btn>
                  </template>
                </v-tooltip>
              </div>
            </v-card>
          </v-col>
        </v-row>
        <v-sheet v-else border rounded="xl" class="pa-6 text-center">
          <p class="text-body-2 text-medium-emphasis mb-0">Este doctor no tiene horarios registrados.</p>
        </v-sheet>
      </div>

      <AgendaMes
        v-if="vistaActual === 'mes'"
        :reservas="doctorReservas"
        :emergencias="doctorEmergencias"
        v-model:mostrar-extras="mostrarExtrasAgenda"
        @seleccionar-dia="irADia"
      />

      <CalendarioAgendaDoctor
        v-else
        :key="doctorProfile.id"
        :fecha-seleccionada="fechaSeleccionada"
        :doctor="doctorProfile"
        :especialidad="especialidad"
        :reservas="doctorReservas"
        :emergencias="doctorEmergencias"
        v-model:mostrar-extras-agenda="mostrarExtrasAgenda"
        :agendar-paciente-initial="agendarPacienteInitial"
        :solo-lectura="esVistaStaff"
        @volver="volverAMes"
        @actualizado="onActualizado"
        @fecha-actualizada="onFechaActualizada"
        @cancelar-agendar="agendarPacienteInitial = null"
        @solicitar-agendar="onSolicitarAgendarDesdeSlot"
      />
    </div>

    <!-- Modal Buscar Paciente -->
    <v-dialog v-model="showAgendarModal" max-width="600" persistent class="rounded-xl">
      <v-card class="rounded-xl pa-4" data-tour="agenda-agendar-modal">
        <v-card-title class="d-flex justify-space-between align-center border-b pb-3 px-0 mx-4">
          <span class="text-h6 font-weight-black text-primary">Buscar Paciente para Agendar</span>
          <v-btn icon="mdi-close" variant="text" @click="cerrarAgendarModal"></v-btn>
        </v-card-title>

        <v-card-text class="py-4">
          <v-text-field
            v-model="searchPacienteQuery"
            label="Buscar por Nombre o CI"
            placeholder="Introduce CI o nombre del paciente..."
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
            rounded="lg"
            hide-details
            class="mb-4"
          />

          <!-- Resultados de búsqueda -->
          <div v-if="pacientesFiltrados.length > 0" class="border rounded-lg overflow-hidden mb-4" style="max-height: 200px; overflow-y: auto;">
            <v-list density="comfortable">
              <v-list-item
                v-for="p in pacientesFiltrados"
                :key="p.idPersona"
                :title="`${p.nombres} ${p.primerApellido} ${p.segundoApellido || ''}`"
                :subtitle="`CI: ${p.ci || 'Sin CI'}`"
                class="border-b"
                @click="seleccionarPaciente(p)"
              >
                <template #prepend>
                  <PersonaAvatar :foto="p.foto" :nombres="p.nombres" :primer-apellido="p.primerApellido" :size="36" />
                </template>
              </v-list-item>
            </v-list>
          </div>

          <!-- Paciente Seleccionado Detalles -->
          <v-card v-if="pacienteSeleccionadoParaAgendar" variant="flat" color="blue-lighten-5" rounded="xl" class="pa-4">
            <div class="d-flex align-center">
              <PersonaAvatar
                :foto="pacienteSeleccionadoParaAgendar.foto"
                :nombres="pacienteSeleccionadoParaAgendar.nombres"
                :primer-apellido="pacienteSeleccionadoParaAgendar.primerApellido"
                :size="64"
                class="me-4 elevation-2 border"
              />
              <div>
                <div class="font-weight-black text-subtitle-1 text-primary">
                  {{ pacienteSeleccionadoParaAgendar.nombres }} {{ pacienteSeleccionadoParaAgendar.primerApellido }} {{ pacienteSeleccionadoParaAgendar.segundoApellido || '' }}
                </div>
                <div class="text-caption text-grey-darken-1">
                  CI: {{ pacienteSeleccionadoParaAgendar.ci }}
                </div>
                <div v-if="pacienteSeleccionadoParaAgendar.email" class="text-caption text-grey-darken-1">
                  Email: {{ pacienteSeleccionadoParaAgendar.email }}
                </div>
              </div>
            </div>
          </v-card>
        </v-card-text>

        <v-card-actions class="pt-2 d-flex gap-3 px-4 pb-2">
          <v-btn variant="text" color="grey-darken-1" rounded="lg" class="text-none font-weight-bold flex-grow-1" @click="cerrarAgendarModal">
            Cancelar
          </v-btn>
          <v-btn
            color="primary"
            variant="flat"
            rounded="lg"
            class="text-none font-weight-bold flex-grow-1"
            :disabled="!pacienteSeleccionadoParaAgendar"
            @click="confirmarPacienteSeleccionado"
          >
            Continuar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Modal Cambiar Consultorio -->
    <ModalEditarTurno
      v-model="showModalCambiarConsultorio"
      :turno="turnoSeleccionadoParaCambio"
      :id-doctor="doctorProfile?.id"
      :cambiar-consultorio="true"
      :reservas="doctorReservas"
      @saved="onTurnoRotado"
    />

    <!-- Modal Historial de Turnos -->
    <v-dialog v-model="showModalHistorialTurnos" max-width="650" scrollable class="rounded-xl">
      <v-card class="rounded-xl overflow-hidden">
        <v-card-title class="d-flex justify-space-between align-center px-6 py-4 border-b bg-grey-lighten-4">
          <div class="d-flex align-center ga-2">
            <v-icon color="primary">mdi-history</v-icon>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary">Historial de Turnos y Rotaciones</div>
              <div class="text-caption text-medium-emphasis">
                Doctor: {{ doctorProfile?.nombre || 'Seleccionado' }}
              </div>
            </div>
          </div>
          <v-btn icon="mdi-close" variant="text" size="small" @click="showModalHistorialTurnos = false" />
        </v-card-title>

        <v-card-text class="pa-6" style="max-height: 520px;">
          <div v-if="doctorTurnosHistorial.length > 0" class="d-flex flex-column ga-3">
            <v-card
              v-for="h in doctorTurnosHistorial"
              :key="h.id"
              variant="outlined"
              rounded="xl"
              class="pa-4 bg-grey-lighten-5"
            >
              <div class="d-flex justify-space-between align-start mb-2">
                <div>
                  <span class="font-weight-black text-body-2 text-capitalize text-grey-darken-3">
                    {{ h.turno || 'Turno' }}
                  </span>
                  <v-chip size="x-small" color="grey-darken-1" variant="flat" class="ms-2 font-weight-bold">
                    Desactivado / Rotado
                  </v-chip>
                </div>
                <div class="text-caption text-medium-emphasis font-weight-medium">
                  ID #{{ h.id }}
                </div>
              </div>

              <div class="text-caption text-grey-darken-2 mb-1">
                <v-icon size="14" class="me-1">mdi-calendar-week</v-icon>
                <strong>Días:</strong> {{ h.diasSemana || 'No especificado' }}
              </div>

              <div class="text-caption text-grey-darken-2 mb-1">
                <v-icon size="14" class="me-1">mdi-clock-outline</v-icon>
                <strong>Horario:</strong> {{ formatHora(h.horaInicio) }} – {{ formatHora(h.horaFin) }}
                <span v-if="h.duracionCita"> ({{ h.duracionCita }} min por cita)</span>
              </div>

              <div class="text-caption text-grey-darken-2">
                <v-icon size="14" class="me-1">mdi-map-marker-outline</v-icon>
                <strong>Locación:</strong>
                {{ h.consultorio?.posta?.nombre || 'Posta no especificada' }}
                <span v-if="h.consultorio?.numeroConsultorio">
                  · Consultorio {{ h.consultorio.numeroConsultorio }}
                </span>
                <span v-if="h.cuposDisponibles"> · {{ h.cuposDisponibles }} cupos</span>
              </div>
            </v-card>
          </div>

          <v-sheet v-else border rounded="xl" class="pa-8 text-center bg-grey-lighten-5">
            <v-icon size="48" color="grey-lighten-1" class="mb-2">mdi-history</v-icon>
            <p class="text-subtitle-2 font-weight-bold text-grey-darken-2 mb-1">
              No hay turnos anteriores
            </p>
            <p class="text-caption text-medium-emphasis mb-0">
              Este médico no cuenta con rotaciones previas o turnos desactivados en su historial.
            </p>
          </v-sheet>
        </v-card-text>

        <v-card-actions class="px-6 py-3 border-t bg-grey-lighten-4 justify-end">
          <v-btn
            variant="tonal"
            color="primary"
            rounded="lg"
            class="text-none font-weight-bold px-4"
            @click="showModalHistorialTurnos = false"
          >
            Cerrar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Mockup Modal: Suspender Turno y Migrar Reservas -->
    <v-dialog v-model="showModalSuspender" max-width="560" persistent scrollable class="rounded-xl">
      <v-card class="rounded-xl overflow-hidden">
        <v-card-title class="pa-0">
          <v-toolbar color="primary" flat dark>
            <v-icon start class="ms-4">mdi-account-switch</v-icon>
            <span class="text-h6 font-weight-bold">Suspender Turno</span>
            <v-spacer />
            <v-btn icon="mdi-close" variant="text" @click="showModalSuspender = false" />
          </v-toolbar>
        </v-card-title>

        <v-card-text class="pa-6 pa-md-8">
          <p class="text-subtitle-2 text-medium-emphasis mb-6">
            Revisa los datos del turno actual y selecciona el médico al que se migrarán las reservas pendientes.
          </p>

          <template v-if="turnoSeleccionadoSuspension">
            <!-- SECCIÓN: TURNO -->
            <div class="section-title mb-4">
              <v-icon size="18" class="me-2" color="primary">mdi-weather-sunset-up</v-icon>
              <span>Información del Turno</span>
            </div>
            <v-text-field
              :model-value="turnoSeleccionadoSuspension.turno || 'Turno'"
              label="Descripción del turno"
              variant="outlined"
              rounded="lg"
              bg-color="grey-lighten-4"
              prepend-inner-icon="mdi-clock-time-four-outline"
              readonly
              class="mb-4"
            />

            <!-- SECCIÓN: DÍAS -->
            <div class="section-title mb-4">
              <v-icon size="18" class="me-2" color="primary">mdi-calendar-multiselect</v-icon>
              <span>Días de Atención</span>
            </div>
            <div class="chips-wrapper pa-4 rounded-xl border bg-grey-lighten-5 mb-6">
              <div class="d-flex flex-wrap gap-2">
                <v-chip
                  v-for="d in diasSemanaOptions"
                  :key="d.value"
                  variant="flat"
                  :class="['day-chip', { active: getDiasTurnoArray(turnoSeleccionadoSuspension.diasSemana).includes(d.value) }]"
                >
                  <span class="font-weight-bold">{{ d.label }}</span>
                </v-chip>
              </div>
            </div>

            <!-- SECCIÓN: HORARIO -->
            <div class="section-title mb-4">
              <v-icon size="18" class="me-2" color="primary">mdi-clock-outline</v-icon>
              <span>Horario Académico</span>
            </div>
            <v-row class="mb-4">
              <v-col cols="6">
                <v-text-field
                  :model-value="formatHora(turnoSeleccionadoSuspension.horaInicio)"
                  label="Hora Inicio"
                  variant="outlined"
                  rounded="lg"
                  bg-color="grey-lighten-4"
                  prepend-inner-icon="mdi-clock-start"
                  readonly
                />
              </v-col>
              <v-col cols="6">
                <v-text-field
                  :model-value="formatHora(turnoSeleccionadoSuspension.horaFin)"
                  label="Hora Fin"
                  variant="outlined"
                  rounded="lg"
                  bg-color="grey-lighten-4"
                  prepend-inner-icon="mdi-clock-end"
                  readonly
                />
              </v-col>
            </v-row>

            <!-- SECCIÓN: LUGAR -->
            <div class="section-title mb-4">
              <v-icon size="18" class="me-2" color="primary">mdi-hospital-building</v-icon>
              <span>Lugar de Atención</span>
            </div>
            <v-row class="mb-4">
              <v-col cols="12" sm="6">
                <v-text-field
                  :model-value="turnoSeleccionadoSuspension.consultorio?.posta?.nombre || doctorProfile?.posta || 'No asignada'"
                  label="Posta Médica"
                  variant="outlined"
                  rounded="lg"
                  bg-color="grey-lighten-4"
                  prepend-inner-icon="mdi-map-marker-outline"
                  readonly
                  hide-details
                />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field
                  :model-value="turnoSeleccionadoSuspension.consultorio?.numeroConsultorio ? `N° ${turnoSeleccionadoSuspension.consultorio.numeroConsultorio}` : 'No asignado'"
                  label="Consultorio"
                  variant="outlined"
                  rounded="lg"
                  bg-color="grey-lighten-4"
                  prepend-inner-icon="mdi-door-open"
                  readonly
                  hide-details
                />
              </v-col>
            </v-row>
          </template>

          <!-- SECCIÓN: MIGRAR RESERVAS -->
          <div class="section-title mt-6 mb-4">
            <v-icon size="18" class="me-2" color="primary">mdi-account-arrow-right</v-icon>
            <span>Migración de Reservas</span>
          </div>
          <v-autocomplete
            v-model="suspenderForm.idDoctorDestino"
            :items="doctoresReemplazoOptions"
            item-title="nombre"
            item-value="id"
            label="Seleccionar doctor para migrar reservas"
            placeholder="Busca y selecciona un médico..."
            prepend-inner-icon="mdi-doctor"
            variant="outlined"
            rounded="lg"
            bg-color="white"
            clearable
            class="mb-4"
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item v-bind="itemProps" :subtitle="item.raw.especialidad" />
            </template>
          </v-autocomplete>

          <v-alert
            v-if="doctorDestinoEsOtraEspecialidad"
            type="warning"
            variant="tonal"
            rounded="xl"
            class="mb-4"
            border="start"
          >
            <template #prepend>
              <v-icon color="warning" size="24">mdi-alert</v-icon>
            </template>
            <div class="text-subtitle-2 font-weight-bold mb-1">Especialidad diferente</div>
            <div class="text-body-2">
              El médico seleccionado no pertenece a la especialidad de este turno (<strong>{{ turnoSeleccionadoSuspension?.especialidad?.nombre || 'Actual' }}</strong>). Puedes continuar si deseas asignarlo de todas formas.
            </div>
          </v-alert>

          <v-alert type="info" variant="tonal" rounded="xl" border="start">
            <template #prepend>
              <v-icon color="info" size="24">mdi-calendar-sync</v-icon>
            </template>
            <div class="text-subtitle-2 font-weight-bold mb-1">Resumen de Migración</div>
            <div class="text-body-2">
              Se migrarán <strong>{{ reservasPendientesDoctor.length }}</strong> cita(s) pendiente(s) al médico seleccionado. Si existe choque con una cita previa del médico destino, la cita entrante se cancelará con aviso por correo.
            </div>
          </v-alert>
        </v-card-text>

        <v-divider />

        <v-card-actions class="pa-6 d-flex gap-3">
          <v-btn
            variant="text"
            color="grey-darken-1"
            rounded="xl"
            class="text-none font-weight-bold flex-grow-1"
            size="large"
            @click="showModalSuspender = false"
          >
            Cancelar
          </v-btn>
          <v-btn
            color="primary"
            variant="flat"
            rounded="xl"
            class="text-none font-weight-bold flex-grow-1"
            size="large"
            elevation="4"
            :loading="submittingSuspension"
            :disabled="!suspenderForm.idDoctorDestino"
            @click="confirmarSuspensionTurno"
          >
            Confirmar suspensión
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Mockup Modal: Suspender Temporalmente -->
    <v-dialog v-model="showModalSuspenderTemporal" max-width="560" persistent scrollable class="rounded-xl">
      <v-card class="rounded-xl overflow-hidden">
        <v-card-title class="pa-0">
          <v-toolbar color="primary" flat dark>
            <v-icon start class="ms-4">mdi-calendar-clock</v-icon>
            <span class="text-h6 font-weight-bold">Suspender Temporalmente</span>
            <v-spacer />
            <v-btn icon="mdi-close" variant="text" @click="showModalSuspenderTemporal = false" />
          </v-toolbar>
        </v-card-title>

        <v-card-text class="pa-6 pa-md-8">
          <p class="text-subtitle-2 text-medium-emphasis mb-6">
            Asigna un médico reemplazante, el período de suspensión temporal y el motivo correspondiente.
          </p>

          <!-- SECCIÓN: TURNO -->
          <template v-if="turnoSeleccionadoSuspension">
            <div class="section-title mb-4">
              <v-icon size="18" class="me-2" color="primary">mdi-weather-sunset-up</v-icon>
              <span>Turno a Suspender</span>
            </div>
            <v-row class="mb-4">
              <v-col cols="12" sm="6">
                <v-text-field
                  :model-value="`${turnoSeleccionadoSuspension.turno || 'Turno'} (${formatHora(turnoSeleccionadoSuspension.horaInicio)} – ${formatHora(turnoSeleccionadoSuspension.horaFin)})`"
                  label="Turno y horario"
                  variant="outlined"
                  rounded="lg"
                  bg-color="grey-lighten-4"
                  prepend-inner-icon="mdi-clock-outline"
                  readonly
                  hide-details
                />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field
                  :model-value="doctorProfile?.nombre || ''"
                  label="Médico titular"
                  variant="outlined"
                  rounded="lg"
                  bg-color="grey-lighten-4"
                  prepend-inner-icon="mdi-doctor"
                  readonly
                  hide-details
                />
              </v-col>
            </v-row>
          </template>

          <!-- SECCIÓN: REEMPLAZANTE -->
          <div class="section-title mt-4 mb-4">
            <v-icon size="18" class="me-2" color="primary">mdi-account-convert</v-icon>
            <span>Médico Reemplazante</span>
          </div>
          <v-autocomplete
            v-model="suspenderTemporalForm.idDoctorReemplazo"
            :items="doctoresReemplazoOptions"
            item-title="nombre"
            item-value="id"
            label="Doctor que reemplaza al médico actual"
            placeholder="Selecciona el médico reemplazante..."
            prepend-inner-icon="mdi-doctor"
            variant="outlined"
            rounded="lg"
            bg-color="white"
            clearable
            class="mb-4"
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item v-bind="itemProps" :subtitle="item.raw.especialidad" />
            </template>
          </v-autocomplete>

          <v-alert
            v-if="doctorReemplazoEsOtraEspecialidad"
            type="warning"
            variant="tonal"
            rounded="xl"
            class="mb-4"
            border="start"
          >
            <template #prepend>
              <v-icon color="warning" size="24">mdi-alert</v-icon>
            </template>
            <div class="text-subtitle-2 font-weight-bold mb-1">Especialidad diferente</div>
            <div class="text-body-2">
              El médico seleccionado no pertenece a la especialidad de este turno (<strong>{{ turnoSeleccionadoSuspension?.especialidad?.nombre || 'Actual' }}</strong>). Puedes continuar si deseas asignarlo como reemplazante temporal.
            </div>
          </v-alert>

          <!-- SECCIÓN: PERÍODO Y MOTIVO -->
          <div class="section-title mb-4">
            <v-icon size="18" class="me-2" color="primary">mdi-calendar-range</v-icon>
            <span>Período y Motivo</span>
          </div>
          <v-row class="mb-2">
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="suspenderTemporalForm.fechaInicio"
                label="Fecha Inicio"
                type="date"
                variant="outlined"
                rounded="lg"
                bg-color="white"
                prepend-inner-icon="mdi-calendar-start"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="suspenderTemporalForm.fechaFin"
                label="Fecha Fin"
                type="date"
                variant="outlined"
                rounded="lg"
                bg-color="white"
                prepend-inner-icon="mdi-calendar-end"
              />
            </v-col>
          </v-row>

          <v-textarea
            v-model="suspenderTemporalForm.motivo"
            label="Motivo de suspensión temporal"
            placeholder="Ej: Vacaciones, baja médica, comisión académica..."
            variant="outlined"
            rounded="lg"
            bg-color="white"
            rows="3"
            prepend-inner-icon="mdi-text-box-outline"
            hide-details
          />
        </v-card-text>

        <v-divider />

        <v-card-actions class="pa-6 d-flex gap-3">
          <v-btn
            variant="text"
            color="grey-darken-1"
            rounded="xl"
            class="text-none font-weight-bold flex-grow-1"
            size="large"
            @click="showModalSuspenderTemporal = false"
          >
            Cancelar
          </v-btn>
          <v-btn
            color="primary"
            variant="flat"
            rounded="xl"
            class="text-none font-weight-bold flex-grow-1"
            size="large"
            elevation="4"
            :loading="submittingSuspension"
            :disabled="!suspenderTemporalForm.idDoctorReemplazo || !suspenderTemporalForm.fechaInicio || !suspenderTemporalForm.fechaFin"
            @click="confirmarSuspensionTemporal"
          >
            Confirmar suspensión
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <ModalMensaje
      v-model="msgModalSuspension.show"
      :title="msgModalSuspension.title"
      :message="msgModalSuspension.message"
      :type="msgModalSuspension.type"
      @confirm="msgModalSuspension.show = false"
    />

    <ModalConfirmacion
      v-model="showConfirmCancelarSuspension"
      title="¿Cancelar suspensión temporal?"
      message="La suspensión temporal quedará vigente hasta el final del día de hoy. A partir de mañana, el médico titular volverá a su consultorio y las citas futuras pendientes regresarán a su agenda (con aviso por correo a los pacientes)."
      type="warning"
      confirm-text="Sí, cancelar suspensión"
      cancel-text="Volver"
      :loading="submittingSuspension"
      @confirm="ejecutarCancelarSuspension"
      @cancel="showConfirmCancelarSuspension = false"
    />
  </v-container>
</template>

<style scoped>
.agenda-doctor-page {
  padding: 0;
  max-width: 100%;
}

.agenda-doctor-page--mobile {
  width: 100%;
  overflow-x: hidden;
}

.gap-2 {
  gap: 8px;
}

.gap-3 {
  gap: 12px;
}

.section-title {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  font-weight: 800;
  color: rgb(var(--v-theme-medium-emphasis));
  display: flex;
  align-items: center;
}

.day-chip {
  width: 44px;
  height: 44px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 12px !important;
  background: white !important;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1) !important;
  color: rgb(var(--v-theme-on-surface)) !important;
  pointer-events: none;
}

.day-chip.active {
  background: rgb(var(--v-theme-primary)) !important;
  color: white !important;
  border-color: rgb(var(--v-theme-primary)) !important;
  box-shadow: 0 4px 10px rgba(var(--v-theme-primary), 0.3);
}
</style>
