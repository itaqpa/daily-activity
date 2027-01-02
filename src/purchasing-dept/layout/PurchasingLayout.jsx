import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, FileText, Grid2X2, LogOut, Menu, MoreHorizontal, ShoppingCart, Store, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import OfflineSyncIndicator from '../../components/OfflineSyncIndicator';
import { PURCHASING_MENU, findMenuByPath } from '../menu';
import usePurchasingPermissions from '../usePurchasingPermissions';
import './purchasing-layout.css';

export default function PurchasingLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({});

  const activePath = location.pathname.replace(/\/+$/, '') || '/purchasing-dept';
  const { title: currentTitle, menu: currentMenu } = findMenuByPath(activePath);
  const { canViewMenu } = usePurchasingPermissions(currentMenu);
  const visibleMenu = PURCHASING_MENU
    .map((item) => (item.children ? { ...item, children: item.children.filter((child) => canViewMenu(child.menu)) } : item))
    .filter((item) => (item.children ? item.children.length > 0 : canViewMenu(item.menu)));

  const name = user?.name || 'Pengguna';
  const activeRole = user?.active_jabatan || user?.jabatan || 'Staff';
  const roles = [];
  if (user?.jabatan) roles.push({ id: user.jabatan_id, name: user.jabatan });
  if (Array.isArray(user?.additional_roles_data)) {
    user.additional_roles_data.forEach((role) => {
      if (!roles.some((item) => Number(item.id) === Number(role.id))) {
        roles.push({ id: role.id, name: role.nama_jabatan });
      }
    });
  }

  const switchRole = (role) => {
    localStorage.setItem('user', JSON.stringify({ ...user, active_jabatan_id: role.id, active_jabatan: role.name }));
    window.location.reload();
  };
  const signOut = () => {
    logout();
    navigate('/');
  };
  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="purchasing-shell">
      {sidebarOpen && <button type="button" className="purchasing-shell__backdrop" aria-label="Tutup sidebar" onClick={closeSidebar} />}
      <aside className={`purchasing-shell__sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Navigasi Purchasing Report">
        <div className="purchasing-shell__brand">
          <Link to="/purchasing-dept" onClick={closeSidebar} className="purchasing-shell__brand-link">
            <img src="/logo/aqpa-indonesia-logo.png" alt="AQPA Indonesia" />
            <span>Purchasing Report<small>Procurement Workspace</small></span>
          </Link>
          <button type="button" className="purchasing-shell__close" aria-label="Tutup sidebar" onClick={closeSidebar}><X size={19} /></button>
        </div>

        <nav className="purchasing-shell__nav">
          {visibleMenu.map((item, idx) => {
            if (item.type === 'label') {
              return <span key={idx} className="purchasing-shell__nav-label">{item.text}</span>;
            }
            const Icon = item.icon;
            const groupActive = Array.isArray(item.children) && item.children.some((c) => c.path === activePath);
            const isLink = !Array.isArray(item.children);
            const isOpen = openGroups[item.label] ?? groupActive;

            if (isLink) {
              const isActive = activePath === item.path;
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  onClick={closeSidebar}
                  className={`purchasing-shell__nav-link ${isActive ? 'is-active' : ''}`}
                >
                  <Icon size={17} />{item.label}
                </Link>
              );
            }

            return (
              <div key={item.label}>
                <button
                  type="button"
                  className={`purchasing-shell__nav-parent ${groupActive ? 'is-active' : ''}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpenGroups((prev) => ({ ...prev, [item.label]: !isOpen }))}
                >
                  <Icon size={17} /><span>{item.label}</span><ChevronDown size={16} className={isOpen ? 'is-up' : ''} />
                </button>
                {isOpen && (
                  <div className="purchasing-shell__subnav">
                    {item.children.map((child) => (
                      <Link
                        key={child.path}
                        to={child.path}
                        onClick={closeSidebar}
                        className={activePath === child.path ? 'is-active' : ''}
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="purchasing-shell__account">
          <div className="purchasing-shell__role-heading">PERAN AKTIF</div>
          {roles.length > 1 ? <label className="purchasing-shell__role-label">Bertindak sebagai
            <select value={String(user?.active_jabatan_id || user?.jabatan_id || '')} onChange={(event) => {
              const role = roles.find((item) => String(item.id) === event.target.value);
              if (role) switchRole(role);
            }}>{roles.map((role) => <option key={role.id} value={String(role.id)}>{role.name}</option>)}</select>
          </label> : <div className="purchasing-shell__single-role">{activeRole}</div>}
          <div className="purchasing-shell__account-actions"><Link to="/portal" onClick={closeSidebar}><Grid2X2 size={15} /> Portal Modul</Link></div>
        </div>
      </aside>

      <div className="purchasing-shell__workspace">
        <header className="purchasing-shell__topbar">
          <div className="purchasing-shell__topbar-title"><button type="button" className="purchasing-shell__menu-button" aria-label="Buka sidebar" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button><span><strong>{currentTitle}</strong><small>Progres dan prioritas pengadaan</small></span></div>
          <div className="purchasing-shell__topbar-actions"><OfflineSyncIndicator /><div className="purchasing-shell__profile"><button type="button" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}><span className="purchasing-shell__avatar">{name.charAt(0).toUpperCase()}</span><span className="purchasing-shell__profile-name">{name}</span><ChevronDown size={15} /></button>{profileOpen && <div className="purchasing-shell__profile-menu"><button type="button" onClick={signOut}><LogOut size={15} /> Keluar Aplikasi</button></div>}</div></div>
        </header>
        <main className="purchasing-shell__content"><div className="purchasing-shell__content-inner">{canViewMenu(currentMenu) ? children : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900" role="alert">
            <p className="font-semibold">Anda belum punya akses ke {currentTitle}</p>
            <p className="mt-1 text-sm">Pilih menu lain, atau minta Admin Purchasing mengaktifkan izin View di User Privilege.</p>
          </div>
        )}</div></main>
        <nav className="purchasing-shell__mobile-nav" aria-label="Navigasi cepat Purchasing">
          {canViewMenu('overview') && <Link to="/purchasing-dept" className={activePath === '/purchasing-dept' ? 'is-active' : ''} onClick={closeSidebar}><Grid2X2 size={18} /><span>Overview</span></Link>}
          {canViewMenu('data_po') && <Link to="/purchasing-dept/purchasing/data-po" className={activePath.endsWith('/data-po') ? 'is-active' : ''} onClick={closeSidebar}><ShoppingCart size={18} /><span>Data PO</span></Link>}
          {canViewMenu('document_po') && <Link to="/purchasing-dept/purchasing/document-po" className={activePath.endsWith('/document-po') ? 'is-active' : ''} onClick={closeSidebar}><FileText size={18} /><span>Dokumen</span></Link>}
          {canViewMenu('vendor_directory') && <Link to="/purchasing-dept/vendor-management/vendor-directory" className={activePath.endsWith('/vendor-directory') ? 'is-active' : ''} onClick={closeSidebar}><Store size={18} /><span>Vendor</span></Link>}
          <button type="button" onClick={() => setSidebarOpen(true)}><MoreHorizontal size={18} /><span>Lainnya</span></button>
        </nav>
      </div>
    </div>
  );
}
