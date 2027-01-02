import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import React, { useEffect } from 'react';
import { apiUrl } from './api';

function PageTrackingListener() {
  const location = useLocation();

  useEffect(() => {
    // Hindari log page view jika di halaman login atau root
    if (location.pathname === '/' || location.pathname === '/login') return;
    
    // Tentukan judul halaman yang simpel berdasarkan pathname
    const pathParts = location.pathname.split('/').filter(Boolean);
    let title = pathParts.map(p => p.charAt(0).toUpperCase() + p.slice(1).replace(/-/g, ' ')).join(' > ');
    if (!title) title = 'Beranda';

    fetch(apiUrl('/global-logs/page-view'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        url: location.pathname,
        title: title
      })
    }).catch(err => console.error('Failed to log page view:', err));
  }, [location.pathname]);

  return null;
}

import Login from './pages/Login';
import Dashboard from './marketing/pages/Dashboard';
import DataSales from './marketing/pages/master-data/DataSales';
import DataCustomer from './marketing/pages/master-data/DataCustomer';
import DataManpower from './master-admin/DataManpower';
import UserManagement from './master-admin/user-management/UserManagement';
import SurveyQuestionPage from './master-admin/survey-question/SurveyQuestionPage';
import IndustrialMappingPage from './industrial-mapping/IndustrialMappingPage';
import PurchasingHome from './purchasing-dept/PurchasingHome';
import PurchasingPlaceholder from './purchasing-dept/PurchasingPlaceholder';
import PurchasingDataPo from './purchasing-dept/PurchasingDataPo';
import PurchasingDocumentPo from './purchasing-dept/PurchasingDocumentPo';
import PurchasingVendorDirectory from './purchasing-dept/PurchasingVendorDirectory';
import PurchasingSeleksiVendor from './purchasing-dept/PurchasingSeleksiVendor';
import PurchasingKlaimVendor from './purchasing-dept/PurchasingKlaimVendor';
import PurchasingKunjunganVendor from './purchasing-dept/PurchasingKunjunganVendor';
import PurchasingRegisterSmap from './purchasing-dept/PurchasingRegisterSmap';
import PurchasingRegisterSml from './purchasing-dept/PurchasingRegisterSml';
import PurchasingRencanaEvaluasi from './purchasing-dept/PurchasingRencanaEvaluasi';
import PurchasingLaporanBulanan from './purchasing-dept/PurchasingLaporanBulanan';
import PurchasingUserManagement from './purchasing-dept/PurchasingUserManagement';
import PurchasingMasterPurchaser from './purchasing-dept/PurchasingMasterPurchaser';


import CatatAktivitas from './marketing/pages/activities/CatatAktivitas';
import RiwayatAktivitas from './marketing/pages/activities/RiwayatAktivitas';
import Laporan from './marketing/pages/reports/Laporan';
import Settings from './marketing/pages/Settings';
import Portal from './pages/Portal';
import SurveyKepuasan, { SurveyGuard } from './survey-kepuasan/SurveyKepuasan';
import { PublicSurvey } from './survey-kepuasan/form';
import ListInstallPage from './install-project/ListInstallPage';
import InstallProjectV2Page from './install-project-v2/InstallProjectV2Page';
import ShowInstallPage from './install-project/components/ShowInstallPage';
import FormDailyInputPage from './install-project/components/DailyProgress/FormDailyInputPage';
import ListCostMPPage from './install-project/ListCostMPPage';
import LaporanProjectPage from './install-project/LaporanProjectPage';
import ManajemenAkses from './master-admin/ManajemenAkses';
import HistorynLogPage from './master-admin/HistorynLogPage';
import StandaloneAddActivity from './install-project/pages/StandaloneAddActivity';
import StandaloneAddCost from './install-project/pages/StandaloneAddCost';

import SurveyProductList from './survey-product/SurveyProductList';
import SurveyProductShow from './survey-product/SurveyProductShow';
import SurveyProductReports from './survey-product/SurveyProductReports';
import SurveyProductHome from './survey-product/SurveyProductHome';
import DataSurveyor from './master-admin/surveyor/DataSurveyor';
import FormSurveyProductPage from './survey-product/formsurveyproduct/FormSurveyProductPage';

function ProtectedRoute() {
  // Ikut dirender ulang saat sesi dihapus, supaya langsung kembali ke halaman login.
  useAuth();
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

import { AuthProvider, useAuth } from './context/AuthContext';
import ModuleGuard from './components/layouts/commons/ModuleGuard';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <PageTrackingListener />
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/survei-pelanggan" element={<PublicSurvey />} />
          
          <Route path="/portal" element={<ProtectedRoute />}>
            <Route index element={<Portal />} />
          </Route>

          <Route path="/marketing" element={<ProtectedRoute />}>
            <Route element={<ModuleGuard requiredPermissions={['dashboard_view', 'aktivitas_view', 'riwayat_aktivitas_view', 'laporan_marketing_view', 'customer_view', 'sales_view']} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              
              {/* Master Data */}
              <Route path="master-data/sales" element={<DataSales />} />
              <Route path="master-data/customer" element={<DataCustomer />} />
              <Route path="master-data/manpower" element={<DataManpower />} />
              
              {/* Activities & Reports */}
              <Route path="activities/new" element={<CatatAktivitas />} />
              <Route path="activities" element={<RiwayatAktivitas />} />
              <Route path="reports" element={<Laporan />} />
              <Route path="settings" element={<Settings />} />
            </Route>
          </Route>

          <Route path="/installation-project-v2" element={<ProtectedRoute />}>
            <Route index element={<InstallProjectV2Page />} />
          </Route>

          <Route path="/installation-project" element={<ProtectedRoute />}>
            <Route element={<ModuleGuard requiredPermissions={['install_project_view', 'daily_progress_view', 'laporan_project_view', 'pengeluaran_view', 'manpower_view']} />}>
              <Route index element={<ListInstallPage />} />
              <Route path="reports" element={<LaporanProjectPage />} />
              <Route path="add-activity" element={<StandaloneAddActivity />} />
              <Route path="add-cost" element={<StandaloneAddCost />} />
              <Route path=":id" element={<ShowInstallPage />} />
              <Route path=":id/daily-progress/new" element={<FormDailyInputPage />} />
            </Route>
          </Route>

          <Route path="/data-pengeluaran" element={<ProtectedRoute />}>
            <Route element={<ModuleGuard requiredPermissions={['pengeluaran_view']} />}>
              <Route index element={<ListCostMPPage />} />
            </Route>
          </Route>

          <Route path="/master-admin" element={<ProtectedRoute />}>
            <Route element={<ModuleGuard requiredPermissions={['user_view', 'akses_view', 'history_view', 'survey_question_view']} />}>
              <Route path="manajemen-akses" element={<ManajemenAkses />} />
              <Route path="history-log" element={<HistorynLogPage />} />
              <Route path="users" element={<UserManagement />} />
              <Route path="survey-question" element={<SurveyQuestionPage />} />
            </Route>
          </Route>

          <Route path="/survey-kepuasan" element={<ProtectedRoute />}>
            <Route element={<SurveyGuard />}>
              <Route index element={<SurveyKepuasan />} />
            </Route>
          </Route>

          <Route path="/survey-product" element={<ProtectedRoute />}>
            <Route element={<ModuleGuard requiredPermissions={['survey_product_view', 'surveyor_view']} />}>
              <Route index element={<SurveyProductList />} />
              <Route path="home" element={<SurveyProductHome />} />
              <Route path="create" element={<FormSurveyProductPage />} />
              <Route path="reports" element={<SurveyProductReports />} />
              <Route path="master-data/surveyor" element={<DataSurveyor />} />
              <Route path=":id" element={<SurveyProductShow />} />
            </Route>
          </Route>

          <Route path="/industrial-mapping" element={<ProtectedRoute />}>
            <Route element={<ModuleGuard requiredPermissions={['industrial_mapping_view']} />}>
              <Route index element={<IndustrialMappingPage />} />
            </Route>
          </Route>

          <Route path="/purchasing-dept" element={<ProtectedRoute />}>
            <Route element={<ModuleGuard requiredPermissions={['purchasing_view']} />}>
              <Route index element={<PurchasingHome />} />
              <Route path="purchasing/data-po" element={<PurchasingDataPo />} />
              <Route path="purchasing/document-po" element={<PurchasingDocumentPo />} />
              <Route path="purchasing/seleksi-vendor" element={<PurchasingSeleksiVendor />} />
              <Route path="purchasing/klaim-vendor" element={<PurchasingKlaimVendor />} />
              <Route path="vendor-management/vendor-directory" element={<PurchasingVendorDirectory />} />
              <Route path="vendor-management/register-smap" element={<PurchasingRegisterSmap />} />
              <Route path="vendor-management/register-sml" element={<PurchasingRegisterSml />} />
              <Route path="vendor-development/kunjungan-vendor" element={<PurchasingKunjunganVendor />} />
              <Route path="vendor-development/rencana-evaluasi" element={<PurchasingRencanaEvaluasi />} />
              <Route path="vendor-development/penilaian-vendor" element={<PurchasingPlaceholder />} />
              <Route path="vendor-development/laporan-evaluasi" element={<PurchasingPlaceholder />} />
              <Route path="vendor-development/payment-tempo" element={<PurchasingPlaceholder />} />
              <Route path="vendor-development/program-vendor-ppn" element={<PurchasingPlaceholder />} />
              <Route path="laporan-kpi/laporan-bulanan" element={<PurchasingLaporanBulanan />} />
              <Route path="laporan-kpi/kpi-activity-plan" element={<PurchasingPlaceholder />} />
              <Route path="user-management" element={<PurchasingUserManagement />} />
              <Route path="master-purchaser" element={<PurchasingMasterPurchaser />} />
              <Route path="pengaturan" element={<PurchasingPlaceholder />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
