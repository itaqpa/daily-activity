import { BarChart3, Building2, ClipboardCheck, LayoutGrid, ShoppingCart, Sun, Users } from 'lucide-react';

// Struktur navigasi modul Purchasing Report.
// `menu` adalah kunci izin: purchasing_<menu>_view.
// Dipakai oleh PurchasingLayout (render sidebar) dan halaman placeholder (judul).
export const PURCHASING_MENU = [
  { type: 'label', text: 'WORKSPACE' },
  {
    label: 'Overview',
    path: '/purchasing-dept', menu: 'overview',
    icon: LayoutGrid
  },
  {
    label: 'Purchasing',
    icon: ShoppingCart,
    children: [
      { label: 'Data PO', path: '/purchasing-dept/purchasing/data-po', menu: 'data_po' },
      { label: 'Document PO', path: '/purchasing-dept/purchasing/document-po', menu: 'document_po' },
      { label: 'Seleksi Vendor', path: '/purchasing-dept/purchasing/seleksi-vendor', menu: 'seleksi_vendor' },
      { label: 'Klaim Vendor', path: '/purchasing-dept/purchasing/klaim-vendor', menu: 'klaim_vendor' }
    ]
  },
  {
    label: 'Vendor Management',
    icon: Building2,
    children: [
      { label: 'Data Vendor', path: '/purchasing-dept/vendor-management/vendor-directory', menu: 'vendor_directory' },
      { label: 'Register SMAP', path: '/purchasing-dept/vendor-management/register-smap', menu: 'register_smap' },
      { label: 'Register SML', path: '/purchasing-dept/vendor-management/register-sml', menu: 'register_sml' }
    ]
  },
  {
    label: 'Vendor Development',
    icon: ClipboardCheck,
    children: [
      { label: 'Kunjungan Vendor', path: '/purchasing-dept/vendor-development/kunjungan-vendor', menu: 'kunjungan_vendor' },
      { label: 'Rencana Evaluasi', path: '/purchasing-dept/vendor-development/rencana-evaluasi', menu: 'rencana_evaluasi' }
    ]
  },
  {
    label: 'Laporan & KPI',
    icon: BarChart3,
    children: [
      { label: 'Laporan Bulanan', path: '/purchasing-dept/laporan-kpi/laporan-bulanan', menu: 'laporan_bulanan' },
      { label: 'KPI & Activity Plan', path: '/purchasing-dept/laporan-kpi/kpi-activity-plan', menu: 'kpi_activity_plan' }
    ]
  },
  { type: 'label', text: 'SYSTEM' },
  { label: 'User Management', path: '/purchasing-dept/user-management', menu: 'user_management', icon: Users },
  { label: 'Master Purchaser', path: '/purchasing-dept/master-purchaser', menu: 'master_purchaser', icon: Users },
  {
    label: 'Pengaturan',
    path: '/purchasing-dept/pengaturan',
    icon: Sun
  }
];

// Cari label halaman dari pathname. Mengembalikan { title, parent }.
export function findMenuByPath(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/purchasing-dept';
  for (const item of PURCHASING_MENU) {
    if (item.type === 'label') continue;
    if (item.path && (item.path === clean || `${item.path}/` === pathname)) {
      return { title: item.label, parent: null, menu: item.menu };
    }
    if (Array.isArray(item.children)) {
      const child = item.children.find((c) => c.path === clean);
      if (child) return { title: child.label, parent: item.label, menu: child.menu };
    }
  }
  return { title: 'Purchasing Report', parent: null };
}
