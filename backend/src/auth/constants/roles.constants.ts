export const ADMIN_ROLES = ['SUPERUSUARIO', 'DIRECTOR'] as const;

export const STAFF_ROLES = ['SUPERUSUARIO', 'DIRECTOR', 'DOCTOR'] as const;

export const PATIENT_ROLES = [
  'ESTUDIANTE',
  'DOCENTE',
  'ADMINISTRATIVO',
  'CONSULTOR',
] as const;

export const ALL_ROLES = [...STAFF_ROLES, ...PATIENT_ROLES] as const;

