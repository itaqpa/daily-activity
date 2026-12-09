import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, ClipboardList, Database, Download, FileBarChart, FileQuestion, FileText, Grid2X2, History, Home, LogOut, Menu, Shield, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import OfflineSyncIndicator from '../../components/OfflineSyncIndicator';
import './survey-product-layout.css';

export default function SurveyProductLayout({ children }) {
  const { user, logout, hasPermission, getPermissionScope } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [surveyMenuOpen, setSurveyMenuOpen] = useState(true);
  const [masterMenuOpen, setMasterMenuOpen] = useState(true);

  const name = user?.name || 'Pengguna';
  const activeRole = user?.active_jabatan || user?.jabatan || 'Staff';
  const isHome = location.pathname === '/survey-product/home';
  const surveyScope = getPermissionScope('survey_product_view');
  const isTeamView = surveyScope === 'ALL' || surveyScope === 'DIVISION' || surveyScope === 'DIVISI';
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
  const handleInstallClick = () => {
    const installButton = document.getElementById('pwa-install-btn');
    if (installButton) installButton.click();
    else alert('Aplikasi sudah terinstall atau tidak mendukung instalasi.');
  };
  const showMasterData = ['surveyor_view', 'survey_question_view', 'user_view', 'akses_view', 'history_view'].some(hasPermission);
  const surveyActive = location.pathname === '/survey-product' ||
    location.pathname.startsWith('/survey-product/create') ||
    (/^\/survey-product\/[^/]+$/.test(location.pathname) && !['/survey-product/reports', '/survey-product/home'].includes(location.pathname));

  return (
    <div className="survey-shell">
      {sidebarOpen && <button type="button" className="survey-shell__backdrop" aria-label="Tutup sidebar" onClick={closeSidebar} />}
      <aside className={`survey-shell__sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Navigasi Survey Product">
        <div className="survey-shell__brand">
          <Link to="/survey-product" onClick={closeSidebar} className="survey-shell__brand-link">
            <img src="/logo/aqpa-indonesia-logo.png" alt="AQPA Indonesia" />
            <span>Survey Product<small>Product Workspace</small></span>
          </Link>
          <button type="button" className="survey-shell__close" aria-label="Tutup sidebar" onClick={closeSidebar}><X size={19} /></button>
        </div>

        <nav className="survey-shell__nav">
          {hasPermission('survey_product_view') && <Link to="/survey-product/home" onClick={closeSidebar} className={`survey-shell__nav-link ${location.pathname === '/survey-product/home' ? 'is-active' : ''}`}><Home size={17} />Beranda</Link>}
          {hasPermission('survey_product_view') && <>
            <button type="button" className="survey-shell__nav-parent" aria-expanded={surveyMenuOpen} onClick={() => setSurveyMenuOpen(!surveyMenuOpen)}>
              <ClipboardList size={17} /><span>Survey Product</span><ChevronDown size={16} className={surveyMenuOpen ? 'is-up' : ''} />
            </button>
            {surveyMenuOpen && <div className="survey-shell__subnav">
              <Link to="/survey-product" onClick={closeSidebar} className={surveyActive ? 'is-active' : ''}><FileText size={16} />Survey</Link>
              <Link to="/survey-product/reports" onClick={closeSidebar} className={location.pathname.includes('/survey-product/reports') ? 'is-active' : ''}><FileBarChart size={16} />Laporan Survey</Link>
            </div>}
          </>}
          {showMasterData && <div className="survey-shell__nav-section">
            <button type="button" className="survey-shell__nav-parent" aria-expanded={masterMenuOpen} onClick={() => setMasterMenuOpen(!masterMenuOpen)}><Database size={17} /><span>Data Master</span><ChevronDown size={16} className={masterMenuOpen ? 'is-up' : ''} /></button>
            {masterMenuOpen && <div className="survey-shell__subnav">
              {hasPermission('surveyor_view') && <Link to="/survey-product/master-data/surveyor" onClick={closeSidebar} className={location.pathname.startsWith('/survey-product/master-data/surveyor') ? 'is-active' : ''}><Users size={16} />Data Surveyor</Link>}
              {hasPermission('survey_question_view') && <Link to="/master-admin/survey-question" onClick={closeSidebar} className={location.pathname.startsWith('/master-admin/survey-question') ? 'is-active' : ''}><FileQuestion size={16} />Survey Question</Link>}
              {hasPermission('user_view') && <Link to="/master-admin/users" onClick={closeSidebar} className={location.pathname.startsWith('/master-admin/users') ? 'is-active' : ''}><Users size={16} />User Management</Link>}
              {hasPermission('akses_view') && <Link to="/master-admin/manajemen-akses" onClick={closeSidebar} className={location.pathname.startsWith('/master-admin/manajemen-akses') ? 'is-active' : ''}><Shield size={16} />Manajemen Akses</Link>}
              {hasPermission('history_view') && <Link to="/master-admin/history-log" onClick={closeSidebar} className={location.pathname.startsWith('/master-admin/history-log') ? 'is-active' : ''}><History size={16} />History & Activity Log</Link>}
            </div>}
          </div>}
          <button type="button" className="survey-shell__nav-link survey-shell__install" onClick={handleInstallClick}><Download size={17} />Install Apps</button>
        </nav>

        <div className="survey-shell__account">
          <div className="survey-shell__role-heading">PERAN AKTIF</div>
          {roles.length > 1 ? <label className="survey-shell__role-label">Bertindak sebagai
            <select value={String(user?.active_jabatan_id || user?.jabatan_id || '')} onChange={(event) => {
              const role = roles.find((item) => String(item.id) === event.target.value);
              if (role) switchRole(role);
            }}>{roles.map((role) => <option key={role.id} value={String(role.id)}>{role.name}</option>)}</select>
          </label> : <div className="survey-shell__single-role">{activeRole}</div>}
          <div className="survey-shell__account-actions"><Link to="/portal" onClick={closeSidebar}><Grid2X2 size={15} /> Portal Modul</Link></div>
        </div>
      </aside>

      <div className="survey-shell__workspace">
        <header className="survey-shell__topbar">
          <div className="survey-shell__topbar-title"><button type="button" className="survey-shell__menu-button" aria-label="Buka sidebar" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button><span><strong>{isHome ? 'Dashboard' : 'Survey Product'}</strong><small>{isHome ? (isTeamView ? 'Progres dan prioritas survey tim' : 'Progres dan prioritas survey saya') : 'Workspace survey produk'}</small></span></div>
          <div className="survey-shell__topbar-actions"><OfflineSyncIndicator />{isHome && hasPermission('survey_product_view') && <Link className="survey-shell__topbar-cta" to="/survey-product" aria-label="Buka Survey"><ArrowRight size={16} /><span>Buka Survey</span></Link>}<div className="survey-shell__profile"><button type="button" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}><span className="survey-shell__avatar">{name.charAt(0).toUpperCase()}</span><span className="survey-shell__profile-name">{name}</span><ChevronDown size={15} /></button>{profileOpen && <div className="survey-shell__profile-menu"><button type="button" onClick={signOut}><LogOut size={15} /> Keluar Aplikasi</button></div>}</div></div>
        </header>
        <main className="survey-shell__content"><div className="survey-shell__content-inner">{children}</div></main>
      </div>
    </div>
  );
}
