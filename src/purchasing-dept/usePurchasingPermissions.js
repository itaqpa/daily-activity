import { useAuth } from '../context/AuthContext';

export default function usePurchasingPermissions(menu) {
  const { user, hasPermission } = useAuth();
  const role = String(user?.role || '').trim().toLowerCase();
  const isSuperAdmin = Number(user?.jabatan_id) === 1
    || /super\s*admin/i.test(user?.jabatan || user?.nama_jabatan || '')
    || ['admin', 'superadmin', 'super admin', 'super-admin'].includes(role);
  const allowed = (action) => isSuperAdmin || hasPermission(`purchasing_${menu}_${action}`);
  return {
    isSuperAdmin,
    // Untuk memeriksa menu lain, mis. menyaring navigasi.
    canViewMenu: (key) => !key || isSuperAdmin || hasPermission(`purchasing_${key}_view`),
    canView: allowed('view'),
    canCreate: allowed('create'),
    canEdit: allowed('edit'),
    canDelete: allowed('delete'),
    canExport: allowed('export'),
    canSync: allowed('sync'),
    canChecklist: allowed('checklist')
  };
}
