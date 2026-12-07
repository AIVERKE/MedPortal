import { defineStore } from 'pinia'
import { useAuthStore } from './auth'

const API_BASE = import.meta.env.VITE_API_URL

export const useDerivacionesStore = defineStore('derivaciones', () => {
    const authStore = useAuthStore()

    const verificarDerivacion = async (especialidadId) => {
        // Soporta diferentes nombres de campo para el ID de usuario
        const userId = authStore.user?.id || authStore.user?.idUsuario || authStore.user?.id_usuario

        if (!userId) return false

        try {
            const res = await fetch(`${API_BASE}/medical/derivaciones/check/${userId}/${especialidadId}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${authStore.token}`,
                    'Content-Type': 'application/json'
                }
            })

            if (!res.ok) return false

            const text = await res.text()
            return text.trim().toLowerCase() === 'true'
        } catch (error) {
            console.error('Error en verificarDerivacion:', error)
            return false
        }
    }

    const fetchDerivacionesUsuario = async (idUsuario) => {
        if (!idUsuario) return []
        try {
            const res = await fetch(`${API_BASE}/medical/derivaciones/usuario/${idUsuario}`, {
                method: 'GET',
                headers: authStore.authHeaders()
            })
            if (!res.ok) return []
            return await res.json()
        } catch (error) {
            console.error('Error en fetchDerivacionesUsuario:', error)
            return []
        }
    }

    const crearDerivacion = async ({ idUsuario, idEspecialidad, idPersonaEmisor, motivoReferencia }) => {
        try {
            const res = await fetch(`${API_BASE}/medical/derivaciones`, {
                method: 'POST',
                headers: authStore.authHeaders(),
                body: JSON.stringify({
                    idUsuario: Number(idUsuario),
                    idEspecialidad: Number(idEspecialidad),
                    idPersonaEmisor: Number(idPersonaEmisor),
                    ...(motivoReferencia?.trim() ? { motivoReferencia: motivoReferencia.trim() } : {})
                })
            })

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}))
                let message = errorData.message || 'No se pudo registrar la derivación'
                if (Array.isArray(message)) message = message.join('. ')
                return { success: false, message }
            }

            const data = await res.json()
            return { success: true, data }
        } catch (error) {
            console.error('Error en crearDerivacion:', error)
            return { success: false, message: 'Error de conexión al registrar la derivación' }
        }
    }

    return {
        verificarDerivacion,
        fetchDerivacionesUsuario,
        crearDerivacion
    }
})
