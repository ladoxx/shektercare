// All permission keys
export const PERMISSION_KEYS = [
  // Dog
  'dog_view', 'dog_create', 'dog_edit', 'dog_delete', 'dog_photo',
  // Cage & Shelter
  'cage_view', 'cage_status_change', 'cage_transfer', 'shelter_medication_manage',
  // Hospital
  'hospital_view', 'hospital_admit', 'hospital_discharge', 'hospital_notes',
  // Adoption
  'adoption_view', 'adoption_start', 'adoption_approve', 'foster_eligible_toggle',
  // Adopt Portal
  'adopt_portal_view', 'adopt_portal_manage',
  // Sponsor Portal (대모·대부 관리)
  'sponsor_portal_view', 'sponsor_portal_manage',
  // Reports
  'report_excel', 'report_system',
  // User Management
  'user_view', 'user_create', 'user_delete',
] as const;

export type PermissionKey = typeof PERMISSION_KEYS[number];

export type PermissionMap = Record<PermissionKey, boolean>;

// Default permissions per role
export const ROLE_DEFAULT_PERMISSIONS: Record<string, PermissionMap> = {
  SUPER_ADMIN: {
    dog_view: true, dog_create: true, dog_edit: true, dog_delete: true, dog_photo: true,
    cage_view: true, cage_status_change: true, cage_transfer: true, shelter_medication_manage: true,
    hospital_view: true, hospital_admit: true, hospital_discharge: true, hospital_notes: true,
    adoption_view: true, adoption_start: true, adoption_approve: true, foster_eligible_toggle: true,
    adopt_portal_view: true, adopt_portal_manage: true,
    sponsor_portal_view: true, sponsor_portal_manage: true,
    report_excel: true, report_system: true,
    user_view: true, user_create: true, user_delete: true,
  },
  SHELTER_ADMIN: {
    dog_view: true, dog_create: true, dog_edit: true, dog_delete: true, dog_photo: true,
    cage_view: true, cage_status_change: true, cage_transfer: true, shelter_medication_manage: true,
    hospital_view: true, hospital_admit: true, hospital_discharge: true, hospital_notes: true,
    adoption_view: true, adoption_start: true, adoption_approve: true, foster_eligible_toggle: true,
    adopt_portal_view: true, adopt_portal_manage: true,
    sponsor_portal_view: true, sponsor_portal_manage: true,
    report_excel: true, report_system: true,
    user_view: true, user_create: true, user_delete: true,
  },
  SHELTER_MANAGER: {
    dog_view: true, dog_create: true, dog_edit: true, dog_delete: false, dog_photo: true,
    cage_view: true, cage_status_change: true, cage_transfer: true, shelter_medication_manage: false,
    hospital_view: true, hospital_admit: true, hospital_discharge: true, hospital_notes: true,
    adoption_view: true, adoption_start: false, adoption_approve: false, foster_eligible_toggle: true,
    adopt_portal_view: false, adopt_portal_manage: false,
    sponsor_portal_view: false, sponsor_portal_manage: false,
    report_excel: true, report_system: false,
    user_view: true, user_create: true, user_delete: false,
  },
  ADOPTION_TEAM: {
    dog_view: true, dog_create: false, dog_edit: false, dog_delete: false, dog_photo: false,
    cage_view: true, cage_status_change: false, cage_transfer: false, shelter_medication_manage: false,
    hospital_view: true, hospital_admit: false, hospital_discharge: false, hospital_notes: false,
    adoption_view: true, adoption_start: true, adoption_approve: true, foster_eligible_toggle: true,
    adopt_portal_view: true, adopt_portal_manage: true,
    sponsor_portal_view: true, sponsor_portal_manage: true,
    report_excel: false, report_system: false,
    user_view: false, user_create: false, user_delete: false,
  },
  READ_ONLY: {
    dog_view: true, dog_create: false, dog_edit: false, dog_delete: false, dog_photo: false,
    cage_view: true, cage_status_change: false, cage_transfer: false, shelter_medication_manage: false,
    hospital_view: true, hospital_admit: false, hospital_discharge: false, hospital_notes: false,
    adoption_view: true, adoption_start: false, adoption_approve: false, foster_eligible_toggle: false,
    adopt_portal_view: false, adopt_portal_manage: false,
    sponsor_portal_view: false, sponsor_portal_manage: false,
    report_excel: false, report_system: false,
    user_view: false, user_create: false, user_delete: false,
  },
  STAFF: {
    dog_view: true, dog_create: false, dog_edit: false, dog_delete: false, dog_photo: false,
    cage_view: true, cage_status_change: false, cage_transfer: true, shelter_medication_manage: false,
    hospital_view: false, hospital_admit: false, hospital_discharge: false, hospital_notes: false,
    adoption_view: false, adoption_start: false, adoption_approve: false, foster_eligible_toggle: false,
    adopt_portal_view: false, adopt_portal_manage: false,
    sponsor_portal_view: false, sponsor_portal_manage: false,
    report_excel: false, report_system: false,
    user_view: false, user_create: false, user_delete: false,
  },
};

export function getEffectivePermissions(role: string, overrides: { permissionKey: string; value: boolean }[]): PermissionMap {
  const defaults = ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.READ_ONLY;
  const result = { ...defaults };
  for (const o of overrides) {
    if (o.permissionKey in result) {
      (result as any)[o.permissionKey] = o.value;
    }
  }
  return result;
}
