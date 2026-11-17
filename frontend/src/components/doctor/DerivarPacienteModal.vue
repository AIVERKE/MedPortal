<template>
  <v-dialog :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)" max-width="640"
    scrollable>
    <v-card rounded="xl" class="overflow-hidden">
      <v-card-title class="d-flex align-center justify-space-between px-6 py-4 bg-primary text-white">
        <div class="d-flex align-center ga-3">
          <v-icon>mdi-account-arrow-right-outline</v-icon>
          <div>
            <div class="text-subtitle-1 font-weight-bold">Derivar Paciente</div>
            <div v-if="paciente?.nombre" class="text-caption" style="opacity: 0.9;">
              {{ paciente.nombre }}
            </div>
          </div>
        </div>
        <v-btn icon="mdi-close" variant="text" color="white" density="comfortable"
          @click="$emit('update:modelValue', false)" />
      </v-card-title>

      <v-card-text class="pa-6">
        <v-alert v-if="errorMsg" type="error" variant="tonal" density="compact" class="mb-4" closable
          @click:close="errorMsg = ''">
          {{ errorMsg }}
        </v-alert>
        <v-alert v-if="successMsg" type="success" variant="tonal" density="compact" class="mb-4" closable
          @click:close="successMsg = ''">
          {{ successMsg }}
        </v-alert>

        <v-textarea v-model="motivoReferencia" label="Motivo de referencia (opcional)"
          placeholder="Ej. Evaluación complementaria o seguimiento por especialidad..." variant="outlined"
          density="comfortable" rows="2" auto-grow hide-details class="mb-4" />

        <v-text-field v-model="search" placeholder="Buscar especialidad..." prepend-inner-icon="mdi-magnify"
          variant="outlined" density="compact" hide-details clearable class="mb-4" />

        <div v-if="loading" class="d-flex justify-center py-8">
          <v-progress-circular indeterminate color="primary" />
        </div>

        <v-list v-else-if="especialidadesActivas.length > 0" lines="two" class="border rounded-lg py-0"
          max-height="340">
          <template v-for="(spec, idx) in especialidadesActivas" :key="spec.id">
            <v-list-item class="px-4 py-2">
              <v-list-item-title class="font-weight-bold text-body-2">
                {{ spec.nombre }}
              </v-list-item-title>
              <v-list-item-subtitle class="mt-1">
                <v-chip v-if="spec.visible" size="x-small" color="warning" variant="tonal"
                  prepend-icon="mdi-lock-check-outline" class="font-weight-bold">
                  Requiere derivación
                </v-chip>
                <v-chip v-else size="x-small" color="grey-darken-1" variant="tonal" class="font-weight-medium">
                  Acceso libre
                </v-chip>
              </v-list-item-subtitle>

              <template #append>
                <v-btn v-if="derivadasMap[spec.id]" color="success" variant="tonal" size="small" rounded="lg"
                  prepend-icon="mdi-check-circle" disabled class="text-none font-weight-bold">
                  Ya derivado
                </v-btn>
                <v-btn v-else color="primary" variant="flat" size="small" rounded="lg" prepend-icon="mdi-send-outline"
                  :loading="derivandoId === spec.id" :disabled="derivandoId !== null" class="text-none font-weight-bold"
                  @click="handleDerivar(spec)">
                  Derivar
                </v-btn>
              </template>
            </v-list-item>
            <v-divider v-if="idx < especialidadesActivas.length - 1" />
          </template>
        </v-list>

        <div v-else class="text-center py-6 text-medium-emphasis text-body-2">
          No hay especialidades activas que coincidan con la búsqueda.
        </div>
      </v-card-text>

      <v-divider />
      <v-card-actions class="px-6 py-3 justify-end">
        <v-btn variant="text" color="grey-darken-1" class="text-none font-weight-bold"
          @click="$emit('update:modelValue', false)">
          Cerrar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useEspecialidadStore } from '@/stores/especialidad'
import { useDerivacionesStore } from '@/stores/derivaciones'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  paciente: { type: Object, default: null }
})

const emit = defineEmits(['update:modelValue', 'derivacion-created'])

const especialidadStore = useEspecialidadStore()
const derivacionesStore = useDerivacionesStore()
const authStore = useAuthStore()

const loading = ref(false)
const derivandoId = ref(null)
const motivoReferencia = ref('')
const search = ref('')
const errorMsg = ref('')
const successMsg = ref('')
const derivadasMap = ref({})

const idUsuarioPaciente = computed(() => props.paciente?.idUsuario ?? props.paciente?.id ?? null)

const especialidadesActivas = computed(() => {
  const term = search.value.trim().toLowerCase()
  return (especialidadStore.especialidades || [])
    .filter((e) => e.activo === true && (!term || e.nombre?.toLowerCase().includes(term)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
})

const cargarDatos = async () => {
  loading.value = true
  errorMsg.value = ''
  successMsg.value = ''
  try {
    const promises = [especialidadStore.fetchEspecialidades()]
    if (idUsuarioPaciente.value) {
      promises.push(derivacionesStore.fetchDerivacionesUsuario(idUsuarioPaciente.value))
    }
    const [, pendientes] = await Promise.all(promises)
    const map = {}
    if (Array.isArray(pendientes)) {
      pendientes.forEach((d) => {
        if (d.idEspecialidad) map[d.idEspecialidad] = true
      })
    }
    derivadasMap.value = map
  } catch (err) {
    errorMsg.value = 'No se pudieron cargar las especialidades o derivaciones.'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      motivoReferencia.value = ''
      search.value = ''
      cargarDatos()
    }
  }
)

const handleDerivar = async (spec) => {
  if (!idUsuarioPaciente.value || !authStore.user?.idPersona) {
    errorMsg.value = 'No se pudo identificar al paciente o al doctor emisor.'
    return
  }

  derivandoId.value = spec.id
  errorMsg.value = ''
  successMsg.value = ''

  const res = await derivacionesStore.crearDerivacion({
    idUsuario: idUsuarioPaciente.value,
    idEspecialidad: spec.id,
    idPersonaEmisor: authStore.user.idPersona,
    motivoReferencia: motivoReferencia.value
  })

  derivandoId.value = null

  if (res.success) {
    derivadasMap.value = { ...derivadasMap.value, [spec.id]: true }
    successMsg.value = `Paciente derivado a ${spec.nombre} exitosamente (vigencia: 30 días).`
    emit('derivacion-created', spec)
  } else {
    errorMsg.value = res.message || 'No se pudo registrar la derivación.'
  }
}
</script>
