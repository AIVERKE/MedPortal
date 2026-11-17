<template>
    <v-card flat class="fill-height d-flex flex-column bg-white">
        <!-- Header -->
        <v-card-title class="px-6 py-4 border-b d-flex align-center justify-space-between">
            <div>
                <h2 class="text-h6 font-weight-bold text-slate-900">Detalle del Médico</h2>
                <p class="text-caption text-grey-darken-1">Portal de Gestión de Médicos</p>
            </div>
            <v-btn icon="mdi-close" variant="text" color="grey" @click="$emit('close')"></v-btn>
        </v-card-title>

        <!-- Content -->
        <v-card-text class="pa-6 overflow-y-auto">
            <div class="space-y-8">
                <!-- Doctor Summary -->
                <section>
                    <v-sheet color="blue-lighten-5" rounded="xl" class="pa-4 d-flex align-center ga-4 mb-3">
                        <PersonaAvatar :foto="avatarFoto" :nombres="avatarNombres"
                            :primer-apellido="avatarPrimerApellido" :size="64" rounded="lg" />
                        <div>
                            <h3 class="text-subtitle-1 font-weight-bold text-slate-900">{{ doctor?.nombre
                                || 'Selecciona un médico' }}</h3>
                            <p class="text-caption font-weight-bold text-purple-darken-1 mb-1">{{ doctor?.especialidad
                                || '-' }}</p>
                            <div class="d-flex align-center ga-1 text-caption text-grey">
                                <v-icon size="14">mdi-badge-account-outline</v-icon>
                                <span>ID: #{{ doctor?.id || '---' }}</span>
                            </div>
                        </div>
                    </v-sheet>

                    <v-btn
                        v-if="doctor?.id"
                        block
                        color="primary"
                        variant="tonal"
                        rounded="xl"
                        prepend-icon="mdi-calendar-account"
                        class="text-none font-weight-bold mb-4"
                        @click="irAAgendaDoctor"
                    >
                        Ver Agenda de Citas del Médico
                    </v-btn>

                    <v-row dense>
                        <v-col cols="12">
                            <v-sheet border rounded="lg" class="pa-4 experiencia-sheet">
                                <p class="text-overline text-grey-lighten-1 font-weight-bold lh-1 mb-2">Experiencia</p>
                                <div class="experiencia-texto text-body-2 font-weight-bold">
                                    {{ doctor?.experiencia || 'No especificada' }}
                                </div>
                            </v-sheet>
                        </v-col>
                    </v-row>
                </section>

                <!-- "Horarios" Section -->
                <section class="mt-6">
                    <div class="d-flex align-center ga-3 mb-4">
                        <v-icon color="primary">mdi-calendar-clock</v-icon>
                        <span class="text-overline font-weight-black text-grey-darken-1">Horarios ({{
                            misAsignaciones.length }})</span>
                        <v-spacer />
                        <v-btn
                            v-if="doctor?.id"
                            size="small"
                            variant="text"
                            color="primary"
                            class="text-none font-weight-bold me-1"
                            prepend-icon="mdi-calendar-month-outline"
                            @click="irAAgendaDoctor"
                        >
                            Ver Agenda
                        </v-btn>
                        <v-btn icon="mdi-plus" size="x-small" color="primary" variant="tonal" @click="abrirCrear" />
                    </div>

                    <v-expansion-panels v-if="misAsignaciones.length > 0" flat v-model="selectedAsignacionId"
                        class="ga-3">
                        <v-expansion-panel v-for="asig in misAsignaciones" :key="asig.id" :value="asig.id"
                            :bg-color="(obtenerConflictoTurno(asig) || obtenerSuspensionActivaTurno(asig)) ? 'amber-lighten-5' : 'grey-lighten-4'"
                            border rounded="xl" elevation="0"
                            :style="(obtenerConflictoTurno(asig) || obtenerSuspensionActivaTurno(asig)) ? 'border: 2px solid #f59e0b !important;' : ''">
                            <v-expansion-panel-title class="py-4">
                                <div class="d-flex flex-column ga-1 flex-grow-1">
                                    <div class="d-flex align-center flex-wrap ga-2">
                                        <span class="text-body-2 font-weight-black"
                                            :class="(obtenerConflictoTurno(asig) || obtenerSuspensionActivaTurno(asig)) ? 'text-amber-900' : 'text-primary'">
                                            {{ asig.turno }}
                                        </span>
                                        <v-chip v-if="obtenerSuspensionActivaTurno(asig)" size="x-small" color="warning"
                                            variant="flat" class="font-weight-black">
                                            <v-icon start size="12">mdi-calendar-clock</v-icon>
                                            Suspendido temporalmente hasta {{ formatDiaMesCorto(obtenerSuspensionActivaTurno(asig).fechaFin) }}
                                        </v-chip>
                                        <v-chip v-if="obtenerConflictoTurno(asig)" size="x-small" color="warning"
                                            variant="flat" class="font-weight-black">
                                            <v-icon start size="12">mdi-alert</v-icon>
                                            Choque
                                        </v-chip>
                                    </div>
                                    <div class="d-flex align-center flex-wrap ga-1 text-caption">
                                        <span class="d-inline-flex align-center ga-1">
                                            <span v-for="(dia, idx) in getDiasEstado(asig.diasSemana)" :key="idx"
                                                class="font-weight-black"
                                                :class="dia.activo ? 'text-primary' : 'text-error'">{{ dia.label }}<span
                                                    v-if="idx < 6"
                                                    class="text-grey-darken-1 font-weight-regular">,</span></span>
                                        </span>
                                        <span class="text-grey-darken-1">•</span>
                                        <span class="text-grey-darken-1">{{ formatHora(asig.horaInicio) }} - {{
                                            formatHora(asig.horaFin) }}</span>
                                    </div>
                                </div>
                                <div class="d-flex align-center ga-1 me-2">
                                    <v-tooltip text="Rotar consultorio o trasladar turno" location="top">
                                        <template #activator="{ props: tipProps }">
                                            <v-btn v-bind="tipProps" icon="mdi-swap-horizontal" size="x-small"
                                                variant="tonal" color="secondary" @click.stop="abrirRotar(asig)" />
                                        </template>
                                    </v-tooltip>
                                    <v-tooltip text="Editar horario y datos del turno" location="top">
                                        <template #activator="{ props: tipProps }">
                                            <v-btn v-bind="tipProps" icon="mdi-pencil-outline" size="x-small"
                                                variant="tonal" color="primary" @click.stop="abrirEditar(asig)" />
                                        </template>
                                    </v-tooltip>
                                    <v-tooltip text="Eliminar turno permanentemente" location="top">
                                        <template #activator="{ props: tipProps }">
                                            <v-btn v-bind="tipProps" icon="mdi-delete-outline" size="x-small"
                                                variant="tonal" color="error"
                                                @click.stop="confirmarEliminarAsignacion(asig)" />
                                        </template>
                                    </v-tooltip>
                                </div>
                            </v-expansion-panel-title>

                            <v-expansion-panel-text>
                                <div class="pt-2 border-t mt-2">
                                    <div v-if="obtenerConflictoTurno(asig)"
                                        class="text-caption font-weight-bold text-amber-900 bg-amber-lighten-4 pa-2 rounded-lg mb-3 d-flex align-center ga-2">
                                        <v-icon color="warning" size="18">mdi-alert</v-icon>
                                        <span>Consultorio ocupado por {{ obtenerConflictoTurno(asig).doctorNombre }} ({{ obtenerConflictoTurno(asig).horario }})</span>
                                    </div>
                                    <div class="space-y-3">
                                        <div class="d-flex justify-space-between align-center">
                                            <span class="text-caption text-grey">Consultorio</span>
                                            <span class="text-body-2 font-weight-bold text-slate-900">
                                                {{ asig.consultorio?.posta?.nombre }} - {{
                                                    asig.consultorio?.numeroConsultorio }}
                                            </span>
                                        </div>
                                        <div class="d-flex justify-space-between align-center">
                                            <span class="text-caption text-grey">Duración de Cita</span>
                                            <v-chip size="x-small" color="secondary" variant="tonal">
                                                {{ asig.duracionCita }} min
                                            </v-chip>
                                        </div>
                                        <div class="d-flex justify-space-between align-center">
                                            <span class="text-caption text-grey">Cupos Disponibles</span>
                                            <span class="text-body-2 font-weight-bold text-slate-900">{{
                                                asig.cuposDisponibles }}</span>
                                        </div>
                                    </div>
                                </div>
                            </v-expansion-panel-text>
                        </v-expansion-panel>
                    </v-expansion-panels>

                    <v-sheet v-else border rounded="xl" class="pa-8 text-center bg-grey-lighten-4 border-dashed">
                        <v-icon size="32" color="grey-lighten-1" class="mb-2">mdi-calendar-blank</v-icon>
                        <p class="text-caption text-grey-darken-1">No hay horarios registrados</p>
                    </v-sheet>
                </section>

                <!-- Información Personal -->
                <section class="mt-6">
                    <div class="d-flex align-center ga-3 mb-4">
                        <v-icon color="primary">mdi-account-details-outline</v-icon>
                        <span class="text-overline font-weight-black text-grey-darken-1">Información Personal</span>
                        <v-spacer />
                        <v-btn icon="mdi-pencil-outline" size="x-small" color="primary" variant="tonal"
                            @click="showModalPersonal = true" />
                    </div>
                    <v-sheet border rounded="xl" class="pa-4 bg-slate-50">
                        <v-row dense>
                            <v-col cols="12" sm="6">
                                <div class="mb-3">
                                    <p class="text-overline text-grey mb-0">C.I.</p>
                                    <p class="text-body-2 font-weight-bold">{{ personasStore.selectedPersona?.ci || '-'
                                        }}</p>
                                </div>
                                <div class="mb-3">
                                    <p class="text-overline text-grey mb-0">Género</p>
                                    <p class="text-body-2 font-weight-bold">{{ personasStore.selectedPersona?.genero ||
                                        '-' }}</p>
                                </div>
                                <div>
                                    <p class="text-overline text-grey mb-0">Fecha de Nacimiento</p>
                                    <p class="text-body-2 font-weight-bold">{{
                                        personasStore.selectedPersona?.fechaNacimiento || '-' }}</p>
                                </div>
                            </v-col>
                            <v-col cols="12" sm="6">
                                <div class="mb-3">
                                    <p class="text-overline text-grey mb-0">Celular</p>
                                    <p class="text-body-2 font-weight-bold">{{ personasStore.selectedPersona?.celular ||
                                        'No registrado' }}</p>
                                </div>
                                <div class="mb-3">
                                    <p class="text-overline text-grey mb-0">Email</p>
                                    <p class="text-body-2 font-weight-bold text-truncate">{{
                                        personasStore.selectedPersona?.email || 'No registrado' }}</p>
                                </div>
                                <div>
                                    <p class="text-overline text-grey mb-0">Dirección</p>
                                    <p class="text-body-2 font-weight-bold">{{ personasStore.selectedPersona?.direccion
                                        || 'No especificada' }}</p>
                                </div>
                            </v-col>
                        </v-row>
                    </v-sheet>
                </section>

                <!-- Información Académica / Profesional -->
                <section class="mt-6">
                    <div class="d-flex align-center ga-3 mb-4">
                        <v-icon color="primary">mdi-school-outline</v-icon>
                        <span class="text-overline font-weight-black text-grey-darken-1">Información Académica -
                            Profesional</span>
                        <v-spacer />
                        <v-btn icon="mdi-pencil-outline" size="x-small" color="primary" variant="tonal"
                            @click="showModalAcademica = true" />
                    </div>
                    <v-sheet border rounded="xl" class="pa-4 bg-slate-50">
                        <v-row dense>
                            <v-col cols="12" sm="6">
                                <div class="mb-3">
                                    <p class="text-overline text-grey mb-0">Matrícula Profesional</p>
                                    <p class="text-body-2 font-weight-bold">{{ rawDoctor?.matriculaProfesional || '-' }}
                                    </p>
                                </div>
                                <div>
                                    <p class="text-overline text-grey mb-0">Título Profesional</p>
                                    <p class="text-body-2 font-weight-bold">{{ rawDoctor?.tituloProfesional || '-' }}
                                    </p>
                                </div>
                            </v-col>
                            <v-col cols="12" sm="6">
                                <div class="mb-3">
                                    <p class="text-overline text-grey mb-0">Universidad de Origen</p>
                                    <p class="text-body-2 font-weight-bold">{{ rawDoctor?.universidadOrigen || '-' }}
                                    </p>
                                </div>
                                <div>
                                    <p class="text-overline text-grey mb-0">Teléfono de Emergencia</p>
                                    <p class="text-body-2 font-weight-bold">{{ rawDoctor?.telefonoEmergencia || '-' }}
                                    </p>
                                </div>
                            </v-col>
                        </v-row>
                    </v-sheet>
                </section>

            </div>
        </v-card-text>

        <!-- Footer -->
        <v-card-actions class="pa-6 border-t d-flex ga-3">
            <v-btn variant="outlined" color="grey" class="flex-1 text-none font-weight-bold" rounded="lg"
                @click="$emit('close')">
                Cancelar
            </v-btn>
            <v-btn color="error" variant="tonal" class="flex-1 text-none font-weight-bold" rounded="lg"
                @click="showDeleteConfirm = true">
                Eliminar Médico
            </v-btn>
            <v-btn color="primary" class="flex-[2] text-none font-weight-bold" rounded="lg"
                @click="showConfirmacion = true">
                Confirmar Asignación
            </v-btn>
        </v-card-actions>
    </v-card>

    <!-- Modal Editar / Crear / Rotar Turno -->
    <ModalEditarTurno v-model="modalAbierto" :turno="turnoEditando" :id-doctor="doctor?.id" @saved="onTurnoGuardado" />
    <ModalEditarTurno v-model="modalCrear" :id-doctor="doctor?.id" @saved="onTurnoGuardado" />
    <ModalEditarTurno v-model="modalRotar" :turno="turnoRotando" :id-doctor="doctor?.id"
        :cambiar-consultorio="true" :reservas="doctorReservas" @saved="onTurnoGuardado" />

    <!-- Modales de Información -->
    <ModalInformacionPersonal v-model="showModalPersonal" :persona="personasStore.selectedPersona"
        @saved="onPersonalSaved" />
    <ModalInformacionAcademica v-model="showModalAcademica" :doctor="rawDoctor"
        @save="data => prepareConfirm(data, 'academica')" />

    <!-- Flujo de confirmación -->
    <ModalConfirmación v-model="showConfirmacion" title="¿Estás seguro?"
        message="¿Deseas guardar los cambios realizados en la información del médico?" type="warning"
        confirm-text="Aceptar" @confirm="onConfirm" @cancel="showConfirmacion = false" />

    <ModalMensaje v-model="showMessage" title="Aviso" message="Información actualizada correctamente." type="success"
        @confirm="showMessage = false" />

    <ModalConfirmación v-model="showDeleteConfirm" title="¿Eliminar médico?"
        message="¿Estás seguro de que deseas eliminar este registro? Esta acción no se puede deshacer." type="error"
        confirm-text="Eliminar" @confirm="onDeleteConfirm" @cancel="showDeleteConfirm = false" />

    <ModalConfirmación v-model="showDeleteAsignacionConfirm" title="¿Eliminar horario?"
        message="¿Estás seguro de que deseas eliminar este horario de atención?" type="error" confirm-text="Eliminar"
        @confirm="onDeleteAsignacionConfirm" @cancel="showDeleteAsignacionConfirm = false" />

    <!-- Modal Suspender Turno cuando tiene citas pendientes -->
    <v-dialog v-model="showModalSuspenderDetalle" max-width="560" persistent scrollable class="rounded-xl">
      <v-card class="rounded-xl overflow-hidden">
        <v-card-title class="pa-0">
          <v-toolbar color="primary" flat dark>
            <v-icon start class="ms-4">mdi-account-switch</v-icon>
            <span class="text-h6 font-weight-bold">Suspender Turno</span>
            <v-spacer />
            <v-btn icon="mdi-close" variant="text" @click="showModalSuspenderDetalle = false" />
          </v-toolbar>
        </v-card-title>

        <v-card-text class="pa-6 pa-md-8">
          <v-alert type="warning" variant="tonal" rounded="xl" class="mb-5" border="start">
            <template #prepend>
              <v-icon color="warning" size="24">mdi-alert</v-icon>
            </template>
            <div class="text-subtitle-2 font-weight-bold mb-1">Este turno tiene citas pendientes</div>
            <div class="text-body-2">
              No se puede eliminar directamente porque tiene <strong>{{ citasPendientesTurnoCount }}</strong> cita(s) pendiente(s). Selecciona el médico destino al que se migrarán esas reservas para suspender el turno de forma segura.
            </div>
          </v-alert>

          <v-autocomplete
            v-model="idDoctorDestinoDetalle"
            :items="doctoresDestinoDetalle"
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
            v-if="doctorDestinoDetalleOtraEsp"
            type="warning"
            variant="tonal"
            rounded="xl"
            border="start"
          >
            <template #prepend>
              <v-icon color="warning" size="24">mdi-alert</v-icon>
            </template>
            <div class="text-subtitle-2 font-weight-bold mb-1">Especialidad diferente</div>
            <div class="text-body-2">
              El médico seleccionado pertenece a otra especialidad. Puedes continuar si deseas migrarle las citas de todas formas.
            </div>
          </v-alert>
        </v-card-text>

        <v-divider />

        <v-card-actions class="pa-6 d-flex gap-3">
          <v-btn variant="text" color="grey-darken-1" rounded="xl" class="text-none font-weight-bold flex-grow-1"
            size="large" @click="showModalSuspenderDetalle = false">
            Cancelar
          </v-btn>
          <v-btn color="primary" variant="flat" rounded="xl" class="text-none font-weight-bold flex-grow-1"
            size="large" elevation="4" :loading="submittingSuspDetalle" :disabled="!idDoctorDestinoDetalle"
            @click="confirmarSuspensionDesdeDetalle">
            Confirmar suspensión
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <ModalMensaje v-model="msgSuspDetalle.show" :title="msgSuspDetalle.title"
        :message="msgSuspDetalle.message" :type="msgSuspDetalle.type"
        @confirm="msgSuspDetalle.show = false" />
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAsignacionDoctoresStore } from '@/stores/asignacion_doctores_consultorio';
import { useDoctoresStore } from '@/stores/doctores';
import { usePersonasStore } from '@/stores/personas';
import { useReservasStore } from '@/stores/reservas';
import ModalEditarTurno from '@/components/doctores/ModalEditarTurno.vue';
import ModalInformacionPersonal from '@/components/doctores/ModalInformacionPersonal.vue';
import ModalInformacionAcademica from '@/components/doctores/ModalInformacionAcademica.vue';
import ModalConfirmación from '@/components/common/ModalConfirmación.vue';
import ModalMensaje from '@/components/common/ModalMensaje.vue';
import PersonaAvatar from '@/components/common/PersonaAvatar.vue';

const router = useRouter();
const asignacionStore = useAsignacionDoctoresStore();
const doctoresStore = useDoctoresStore();
const personasStore = usePersonasStore();
const reservasStore = useReservasStore();

const props = defineProps({
    doctor: {
        type: Object,
        default: () => ({})
    }
});

const emit = defineEmits(['close', 'confirm']);

const irAAgendaDoctor = () => {
    const docId = props.doctor?.id;
    if (docId) {
        sessionStorage.setItem('agenda-staff-doctor-id', String(docId));
        router.push({ path: '/doctor/agenda', query: { idDoctor: docId } });
    } else {
        router.push('/doctor/agenda');
    }
};

const selectedAsignacionId = ref(null);
const modalAbierto = ref(false);
const turnoEditando = ref(null);
const modalCrear = ref(false);
const rawDoctor = ref(null);

const showModalPersonal = ref(false);
const showModalAcademica = ref(false);
const showConfirmacion = ref(false);
const showMessage = ref(false);
const showDeleteConfirm = ref(false);
const showDeleteAsignacionConfirm = ref(false);
const asigParaEliminar = ref(null);
const pendingUpdate = ref(null);
const updateType = ref(null);

const personaData = computed(() => {
    return personasStore.selectedPersona
        || rawDoctor.value?.persona
        || null
})

const avatarFoto = computed(() => personaData.value?.foto || props.doctor?.foto || null)

const avatarNombres = computed(() =>
    personaData.value?.nombres || props.doctor?.nombres || '')

const avatarPrimerApellido = computed(() =>
    personaData.value?.primerApellido || props.doctor?.primerApellido || '')

const prepareConfirm = (data, type) => {
    pendingUpdate.value = data;
    updateType.value = type;
    showConfirmacion.value = true;
};

const onPersonalSaved = async () => {
    const idPersona = personasStore.selectedPersona?.id || personasStore.selectedPersona?.idPersona || personasStore.selectedPersona?.id_persona;
    if (idPersona) {
        await personasStore.fetchPersonaById(idPersona);
    }
};

const onConfirm = async () => {
    showConfirmacion.value = false;
    try {
        if (updateType.value === 'personal') {
            const idPersona = personasStore.selectedPersona?.id || personasStore.selectedPersona?.idPersona || personasStore.selectedPersona?.id_persona;
            if (idPersona) {
                await personasStore.updatePersona(idPersona, pendingUpdate.value);
            }
        } else if (updateType.value === 'academica') {
            const idDoctor = props.doctor?.id;
            if (idDoctor) {
                await doctoresStore.updateDoctor(idDoctor, pendingUpdate.value);
            }
        }

        // Refrescar datos
        if (props.doctor?.id) {
            const doc = await doctoresStore.fetchDoctorById(props.doctor.id);
            if (doc) {
                rawDoctor.value = doc;
                if (doc.persona) {
                    personasStore.selectedPersona = doc.persona;
                }
            }
        }

        showModalPersonal.value = false;
        showModalAcademica.value = false;
        showMessage.value = true;
    } catch (error) {
        console.error('Error al actualizar:', error);
    }
};

const onDeleteConfirm = async () => {
    showDeleteConfirm.value = false;
    try {
        if (props.doctor?.id) {
            await doctoresStore.deleteDoctor(props.doctor.id);
            emit('close'); // Cerrar el detalle
            await doctoresStore.fetchDoctores(); // Refrescar lista
        }
    } catch (error) {
        console.error('Error al eliminar doctor:', error);
    }
};

const showModalSuspenderDetalle = ref(false);
const turnoSuspenderDetalle = ref(null);
const idDoctorDestinoDetalle = ref(null);
const citasPendientesTurnoCount = ref(0);
const submittingSuspDetalle = ref(false);
const msgSuspDetalle = ref({ show: false, title: '', message: '', type: 'info' });

const doctoresDestinoDetalle = computed(() =>
    doctoresStore.doctores
        .filter((d) => Number(d.id) !== Number(props.doctor?.id))
        .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es')),
);

const doctorDestinoDetalleOtraEsp = computed(() => {
    if (!idDoctorDestinoDetalle.value || !turnoSuspenderDetalle.value) return false;
    const doc = doctoresStore.doctores.find((d) => Number(d.id) === Number(idDoctorDestinoDetalle.value));
    if (!doc) return false;
    const espId = turnoSuspenderDetalle.value.idEspecialidad ?? turnoSuspenderDetalle.value.especialidad?.idEspecialidadMedica;
    if (espId && doc.idEspecialidad) return Number(espId) !== Number(doc.idEspecialidad);
    const espNombre = turnoSuspenderDetalle.value.especialidad?.nombre;
    if (espNombre && doc.especialidad) return espNombre.toLowerCase().trim() !== doc.especialidad.toLowerCase().trim();
    return false;
});

const toMinutesLocal = (t) => {
    if (!t) return NaN;
    const [h, m] = String(t).split(':').map(Number);
    return h * 60 + (m || 0);
};

const contarCitasPendientesTurno = (asig, reservasList) => {
    if (!asig || !Array.isArray(reservasList)) return 0;
    const hoy = new Date();
    const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const ahoraMin = hoy.getHours() * 60 + hoy.getMinutes();
    const diasTurno = String(asig.diasSemana || '')
        .split(',')
        .map((d) => d.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
        .filter(Boolean);
    const tIni = toMinutesLocal(asig.horaInicio);
    const tFin = toMinutesLocal(asig.horaFin);
    const DIAS = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];

    return reservasList.filter((r) => {
        if (String(r.estado || '').toUpperCase() !== 'PENDIENTE') return false;
        const fStr = r.fechaCita ? String(r.fechaCita).slice(0, 10) : null;
        if (!fStr || fStr < hoyStr) return false;
        if (fStr === hoyStr && r.horaFinCita && toMinutesLocal(r.horaFinCita) <= ahoraMin) return false;
        const [y, m, d] = fStr.split('-').map(Number);
        const dia = DIAS[new Date(y, m - 1, d).getDay()];
        if (diasTurno.length && !diasTurno.includes(dia)) return false;
        if (r.horaInicioCita && Number.isFinite(tIni) && Number.isFinite(tFin)) {
            const cIni = toMinutesLocal(r.horaInicioCita);
            if (cIni < tIni || cIni >= tFin) return false;
        }
        return true;
    }).length;
};

const confirmarEliminarAsignacion = async (asig) => {
    const idPersona = personaData.value?.idPersona || personaData.value?.id || props.doctor?.idPersona;
    let reservasList = [];
    if (idPersona) {
        reservasList = (await reservasStore.fetchReservasByDoctor(idPersona)) || [];
    }
    const count = contarCitasPendientesTurno(asig, reservasList);
    if (count > 0) {
        citasPendientesTurnoCount.value = count;
        turnoSuspenderDetalle.value = asig;
        idDoctorDestinoDetalle.value = null;
        showModalSuspenderDetalle.value = true;
        return;
    }
    asigParaEliminar.value = asig;
    showDeleteAsignacionConfirm.value = true;
};

const confirmarSuspensionDesdeDetalle = async () => {
    if (!turnoSuspenderDetalle.value?.id || !idDoctorDestinoDetalle.value) return;
    submittingSuspDetalle.value = true;
    try {
        const res = await asignacionStore.suspenderTurno(turnoSuspenderDetalle.value.id, {
            idDoctorDestino: Number(idDoctorDestinoDetalle.value),
        });
        if (res.success) {
            showModalSuspenderDetalle.value = false;
            const d = res.data || {};
            msgSuspDetalle.value = {
                show: true,
                title: 'Turno Suspendido',
                message: `El turno fue suspendido y desactivado. ${d.citasMigradas ?? 0} cita(s) migrada(s)${d.citasCanceladas ? ` y ${d.citasCanceladas} cancelada(s) por choque` : ''}.`,
                type: 'success',
            };
        } else {
            msgSuspDetalle.value = {
                show: true,
                title: 'Error',
                message: res.error || 'No se pudo suspender el turno.',
                type: 'error',
            };
        }
    } finally {
        submittingSuspDetalle.value = false;
    }
};

const onDeleteAsignacionConfirm = async () => {
    showDeleteAsignacionConfirm.value = false;
    if (asigParaEliminar.value) {
        try {
            await asignacionStore.deleteAsignacion(asigParaEliminar.value.id);
            // El store ya filtra localmente, pero por si acaso refrescamos
            await asignacionStore.fetchAsignaciones();
        } catch (error) {
            console.error('Error al eliminar asignación:', error);
        } finally {
            asigParaEliminar.value = null;
        }
    }
};

const misAsignaciones = computed(() => {
    if (!props.doctor?.id) return [];
    return asignacionStore.asignaciones.filter(
        a => Number(a.idDoctor) === Number(props.doctor.id) && a.activo !== false
    );
});

const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const formatDiaMesCorto = (fechaStr) => {
    if (!fechaStr) return '';
    const clean = String(fechaStr).slice(0, 10);
    const parts = clean.split('-').map(Number);
    if (parts.length !== 3 || !parts[1] || !parts[2]) return clean;
    return `${String(parts[2]).padStart(2, '0')} ${MESES_CORTOS[parts[1] - 1] || ''}`;
};

const obtenerSuspensionActivaTurno = (asig) => {
    if (!asig?.id) return null;
    return (asignacionStore.suspensionesActivas || []).find(
        (s) =>
            s.activo !== false &&
            Number(s.asignacion?.idAsignacionDoctoresConsultorio ?? s.idAsignacion) === Number(asig.id),
    ) || null;
};

const obtenerConflictoTurno = (asig) => {
    if (!asig || !asig.idConsultorio || asig.activo === false) return null;
    const horaIni = String(asig.horaInicio || '').slice(0, 5);
    const horaFin = String(asig.horaFin || '').slice(0, 5);
    const diasAsig = String(asig.diasSemana || '')
        .split(',')
        .map(d => d.trim().toUpperCase())
        .filter(Boolean);

    const conflicto = asignacionStore.asignaciones.find((other) => {
        if (!other || other.activo === false || other.id === asig.id) return false;
        if (Number(other.idConsultorio) !== Number(asig.idConsultorio)) return false;
        if (Number(other.idDoctor) === Number(asig.idDoctor)) return false;

        const diasOther = String(other.diasSemana || '')
            .split(',')
            .map(d => d.trim().toUpperCase())
            .filter(Boolean);
        const hayDias = diasAsig.some(d => diasOther.includes(d));
        if (!hayDias && diasAsig.length > 0 && diasOther.length > 0) return false;

        const otherIni = String(other.horaInicio || '').slice(0, 5);
        const otherFin = String(other.horaFin || '').slice(0, 5);
        if (horaIni && horaFin && otherIni && otherFin) {
            if (horaIni >= otherFin || horaFin <= otherIni) return false;
        }

        return true;
    });

    if (!conflicto) return null;
    const nombreDoc = conflicto.doctor?.persona
        ? `${conflicto.doctor.persona.nombres || ''} ${conflicto.doctor.persona.primerApellido || ''}`.trim()
        : conflicto.doctor?.nombre || `Doctor #${conflicto.idDoctor}`;

    return {
        doctorNombre: nombreDoc,
        horario: `${String(conflicto.horaInicio || '').slice(0, 5)} - ${String(conflicto.horaFin || '').slice(0, 5)}`,
    };
};

watch(() => props.doctor?.id, async (newVal) => {
    selectedAsignacionId.value = null;
    rawDoctor.value = null;
    personasStore.selectedPersona = null;

    if (newVal) {
        try {
            if (!asignacionStore.suspensionesActivas.length) {
                void asignacionStore.fetchSuspensionesActivas();
            }
            const doc = await doctoresStore.fetchDoctorById(newVal);
            if (doc) {
                rawDoctor.value = doc;

                // Intentar obtener persona del objeto doctor
                if (doc.persona && (doc.persona.idPersona || doc.persona.id)) {
                    personasStore.selectedPersona = doc.persona;
                } else {
                    // Si no está la persona completa, buscarla por ID
                    const idPersona = doc.idPersona || doc.id_persona || (doc.persona && (doc.persona.idPersona || doc.persona.id));
                    if (idPersona) {
                        await personasStore.fetchPersonaById(idPersona);
                    }
                }
            }
        } catch (error) {
            console.error('Error fetching doctor or persona details:', error);
        }
    }
}, { immediate: true });

const DIAS_SEMANA_LETRAS = [
    { key: 'LUNES', label: 'L' },
    { key: 'MARTES', label: 'M' },
    { key: 'MIERCOLES', label: 'M' },
    { key: 'JUEVES', label: 'J' },
    { key: 'VIERNES', label: 'V' },
    { key: 'SABADO', label: 'S' },
    { key: 'DOMINGO', label: 'D' },
];

const getDiasEstado = (diasSemanaStr) => {
    const activos = String(diasSemanaStr || '')
        .split(',')
        .map(d => d.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
        .filter(Boolean);
    return DIAS_SEMANA_LETRAS.map(d => ({
        label: d.label,
        activo: activos.includes(d.key),
    }));
};

const formatHora = (hora) => String(hora || '').slice(0, 5);

const modalRotar = ref(false);
const turnoRotando = ref(null);
const doctorReservas = ref([]);

const abrirRotar = async (asig) => {
    turnoRotando.value = asig;
    const idPersona = personaData.value?.idPersona || personaData.value?.id || props.doctor?.idPersona;
    if (idPersona) {
        const res = await reservasStore.fetchReservasByDoctor(idPersona);
        doctorReservas.value = res || [];
    }
    modalRotar.value = true;
};

const abrirEditar = (asig) => {
    turnoEditando.value = asig;
    modalAbierto.value = true;
};

const abrirCrear = () => {
    modalCrear.value = true;
};

const onTurnoGuardado = async () => {
    await asignacionStore.fetchAsignaciones();
};

const selectedClinic = ref('c1');
const notes = ref('');
</script>

<style scoped>
.space-y-8>*+* {
    margin-top: 2rem;
}

.lh-1 {
    line-height: 1;
}

.experiencia-sheet {
    min-height: 140px;
}

.experiencia-texto {
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 220px;
    overflow-y: auto;
    line-height: 1.45;
}

:deep(.v-selection-control) {
    display: none !important;
}

.v-card--outlined {
    border-width: 2px !important;
}
</style>
