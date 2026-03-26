import { useAuth } from '@/lib/auth';
import { PermissionKey } from '@/types';
import { UserRole } from '@/types';

export function usePermission(key: PermissionKey): boolean {
  const { user, permissions } = useAuth();
  // SUPER_ADMIN always has all permissions
  if (user?.role === UserRole.SUPER_ADMIN) return true;
  return permissions[key] ?? false;
}

export function usePermissions(keys: PermissionKey[]): Record<PermissionKey, boolean> {
  const { user, permissions } = useAuth();
  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;
  return Object.fromEntries(
    keys.map(k => [k, isSuperAdmin ? true : (permissions[k] ?? false)])
  ) as Record<PermissionKey, boolean>;
}
