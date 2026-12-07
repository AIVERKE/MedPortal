import { ForbiddenException } from '@nestjs/common';
import { STAFF_ROLES } from '../constants/roles.constants';

/**
 * Allows staff roles (SUPERUSUARIO, DIRECTOR, DOCTOR) to access any user's
 * record, while restricting patients to their own `idUsuario`.
 */
export function assertSameUserOrStaff(
  user: { idUsuario?: number; rol?: string } | undefined,
  targetIdUsuario: number,
  message = 'No tienes permiso para acceder a la información de otro usuario.',
): void {
  const rol = String(user?.rol || '').toUpperCase();
  if ((STAFF_ROLES as readonly string[]).includes(rol)) {
    return;
  }
  if (Number(user?.idUsuario) !== Number(targetIdUsuario)) {
    throw new ForbiddenException(message);
  }
}

