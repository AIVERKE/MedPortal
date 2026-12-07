import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useAuthStore } from './auth'

const API_BASE = import.meta.env.VITE_API_URL

const mapNotification = (data) => ({
  id: data.idNotificacion,
  tipo: data.tipo,
  titulo: data.titulo,
  mensaje: data.mensaje,
  leida: data.leida,
  metadata: data.metadata ?? {},
  idReservaPaciente: data.reservaPaciente?.idReservaPaciente ?? data.metadata?.idReservaPaciente ?? null,
  fechaCreacion: data.fechaCreacion,
  fechaLeida: data.fechaLeida,
})

export const useNotificationsStore = defineStore('notifications', () => {
  const authStore = useAuthStore()
  const notifications = ref([])
  const unreadCount = ref(0)
  const loading = ref(false)
  const error = ref(null)

  const currentPopup = ref(null)
  const toastVisible = ref(false)
  const toastTitle = ref('')
  const toastMessage = ref('')
  const toastClickable = ref(false)
  const toastNotification = ref(null)
  const shownToastIds = ref(new Set())

  const showToastForNew = (newUnread) => {
    if (!newUnread || newUnread.length === 0) return

    for (const item of newUnread) {
      shownToastIds.value.add(item.id)
    }

    if (newUnread.length === 1) {
      const item = newUnread[0]
      toastTitle.value = item.titulo
      toastMessage.value = item.mensaje
      toastClickable.value = true
      toastNotification.value = item
      toastVisible.value = true
      return
    }

    toastTitle.value = 'Nuevas notificaciones'
    toastMessage.value = `Tienes ${newUnread.length} notificaciones nuevas. Revísalas en la campana.`
    toastClickable.value = false
    toastNotification.value = null
    toastVisible.value = true
  }

  const closeToast = () => {
    toastVisible.value = false
  }

  const openNotificationDetail = async (notif) => {
    if (!notif) return
    toastVisible.value = false
    currentPopup.value = notif
    if (!notif.leida) {
      await markAsRead(notif.id)
    }
  }

  const handleToastClick = async () => {
    if (!toastClickable.value || !toastNotification.value) return
    await openNotificationDetail(toastNotification.value)
  }

  const dismissCurrentPopup = async () => {
    if (!currentPopup.value) return
    const id = currentPopup.value.id
    const target = notifications.value.find((n) => n.id === id)
    if (target && !target.leida) {
      await markAsRead(id)
    }
    currentPopup.value = null
  }

  const fetchNotifications = async (soloNoLeidas = false, soloHoy = true) => {
    loading.value = true
    error.value = null
    try {
      const params = new URLSearchParams()
      if (soloNoLeidas) params.set('soloNoLeidas', 'true')
      if (soloHoy) params.set('soloHoy', 'true')
      const qs = params.toString()
      const query = qs ? `?${qs}` : ''
      const res = await fetch(`${API_BASE}/notificaciones${query}`, {
        headers: authStore.authHeaders(),
      })
      if (!res.ok) throw new Error('Error al cargar notificaciones')
      const data = await res.json()
      notifications.value = data.map(mapNotification)
      return { success: true }
    } catch (err) {
      error.value = err.message
      return { success: false }
    } finally {
      loading.value = false
    }
  }

  const fetchUnreadCount = async () => {
    try {
      const res = await fetch(`${API_BASE}/notificaciones/no-leidas/count`, {
        headers: authStore.authHeaders(),
      })
      if (!res.ok) return
      const data = await res.json()
      unreadCount.value = data.count ?? 0
    } catch (err) {
      console.error('Error al obtener contador de notificaciones:', err)
    }
  }

  const markAsRead = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/notificaciones/${id}/leida`, {
        method: 'PATCH',
        headers: authStore.authHeaders(),
      })
      if (!res.ok) throw new Error('No se pudo marcar la notificación como leída')

      const notif = notifications.value.find((n) => n.id === id)
      if (notif && !notif.leida) {
        notif.leida = true
        if (unreadCount.value > 0) unreadCount.value -= 1
      }

      return { success: true }
    } catch (err) {
      error.value = err.message
      return { success: false }
    }
  }

  const markAllAsRead = async () => {
    try {
      const res = await fetch(`${API_BASE}/notificaciones/marcar-todas-leidas`, {
        method: 'PATCH',
        headers: authStore.authHeaders(),
      })
      if (!res.ok) throw new Error('No se pudieron marcar las notificaciones')

      notifications.value.forEach((n) => { n.leida = true })
      unreadCount.value = 0
      toastVisible.value = false
      currentPopup.value = null

      return { success: true }
    } catch (err) {
      error.value = err.message
      return { success: false }
    }
  }

  const poll = async () => {
    if (!authStore.token) return

    await fetchUnreadCount()

    const result = await fetchNotifications(false, true)
    if (!result.success) return

    const newUnread = notifications.value.filter(
      (n) => !n.leida && !shownToastIds.value.has(n.id),
    )
    showToastForNew(newUnread)
  }

  const reset = () => {
    notifications.value = []
    unreadCount.value = 0
    loading.value = false
    error.value = null
    currentPopup.value = null
    toastVisible.value = false
    toastTitle.value = ''
    toastMessage.value = ''
    toastClickable.value = false
    toastNotification.value = null
    shownToastIds.value = new Set()
  }

  return {
    notifications,
    unreadCount,
    loading,
    error,
    currentPopup,
    toastVisible,
    toastTitle,
    toastMessage,
    toastClickable,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    markAllAsRead,
    openNotificationDetail,
    handleToastClick,
    closeToast,
    dismissCurrentPopup,
    poll,
    reset,
  }
})
