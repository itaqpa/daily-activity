import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import MainLayout from '../components/layouts/MainLayout';
import { Eye, Edit, Trash2, Plus, FileSpreadsheet, MapPin, Calendar, Box, PackageOpen, Key, Search, MoreVertical, ChevronLeft, ChevronRight, RotateCcw, Lock, Home, ClipboardList, CheckCircle2, Grid2X2 } from 'lucide-react';
import TokenAccessModal from './components/token-access/TokenAccessModal';
import TokenInputModal from './components/token-access/TokenInputModal';
import { apiUrl } from '../api';
import { offlineEngine } from '../offline/offlineEngine';
import { offlineDb } from '../offline/db';

export default function SurveyProductList() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const dashboardView = searchParams.get('view');
  const viewLabels = { unfinished: 'Belum final', review: 'Siap direview', active: 'Pekerjaan aktif' };
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [limit, setLimit] = useState(15);
  const [page, setPage] = useState(1);
  const [openDropdownId, setOpenDropdownId] = useState(null);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenInputModalOpen, setTokenInputModalOpen] = useState(false);
  const [selectedSurvey, setSelectedSurvey] = useState(null);
  const dropdownRef = useRef(null);

  const storedUser = localStorage.getItem('user');
  const user = storedUser ? JSON.parse(storedUser) : null;
  const isSuperAdmin = user?.jabatan_name?.toLowerCase().includes('super admin') || 
                       user?.role === 'Super Admin' || 
                       user?.jabatan?.toLowerCase().includes('super admin') || 
                       user?.role === 'admin' || 
                       user?.role === 'superadmin' || 
                       user?.jabatan?.toLowerCase().includes('admin');

  useEffect(() => {
    const fetchSurveyProducts = async () => {
      setIsLoading(true);
      setErrorMessage('');
      try {
        let rawList = [];
        try {
          const response = await fetch(apiUrl('survey-engine/product-drafts'));
          if (response.ok) {
            const result = await response.json();
            rawList = Array.isArray(result.data) ? result.data : [];
            await offlineEngine.cacheReference('survey_products_list', 'survey_product', rawList);

            // Pre-cache item draft ke offlineDb agar saat offline dibuka, datanya langsung ada (tidak 0)
            rawList.forEach(item => {
              offlineDb.surveyDrafts.put({
                id: String(item.id),
                serverId: item.id,
                userId: Number(user?.id || 0),
                noSurvey: item.no_survey,
                status: item.status || 'Draft',
                data: {
                  no_survey: item.no_survey,
                  nama_client: item.nama_client,
                  plant_area: item.plant_area,
                  alamat_lokasi: item.alamat_lokasi,
                  tanggal_mulai: item.tanggal_mulai,
                  nama_surveyor: item.nama_surveyor,
                  nama_marketing: item.nama_marketing,
                  pic_client: item.pic_client,
                  kontak_pic: item.kontak_pic,
                  no_inquiry: item.no_inquiry,
                  tujuan_survey: item.tujuan_survey,
                  status: item.status,
                  selectedProducts: (item.selected_products || []).map(p => p.nama_produk || p.code || p),
                  schedules: item.schedules || []
                },
                persiapan: null,
                lapangan: null,
                syncStatus: 'synced',
                updatedAt: new Date().toISOString()
              }).catch(() => {});
            });
          }
        } catch (netErr) {
          console.warn('Network error fetching surveys, checking cache:', netErr);
          const cached = await offlineEngine.getReference('survey_products_list');
          if (cached && Array.isArray(cached)) {
            rawList = cached;
          }
        }

        // Ambil draft offline dari offlineDb
        const localDrafts = await offlineDb.surveyDrafts.toArray();
        const combinedMap = new Map();
        rawList.forEach(item => combinedMap.set(String(item.id), item));

        localDrafts.forEach(ld => {
          const idKey = String(ld.serverId || ld.id);
          if (ld.syncStatus === 'pending' || !combinedMap.has(idKey)) {
            combinedMap.set(idKey, {
              id: ld.serverId || ld.id,
              no_survey: ld.noSurvey || ld.data?.no_survey || 'Draft Lokal',
              nama_client: ld.data?.nama_client || '-',
              plant_area: ld.data?.plant_area || '-',
              status: ld.status || 'Draft',
              selected_products: ld.selected_products || [],
              schedules: ld.schedules || [],
              created_at: ld.updatedAt,
              isOfflineDraft: ld.syncStatus === 'pending'
            });
          }
        });

        const uniqueList = Array.from(combinedMap.values());
        setData(uniqueList);
      } catch (error) {
        setErrorMessage(error.message);
        setData([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSurveyProducts();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpenDropdownId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getPercentColor = (percent) => {
    if (percent >= 80) return 'text-green-600 bg-green-50 border-green-200';
    if (percent >= 50) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
    return 'text-red-600 bg-red-50 border-red-200';
  };

  const getStatusColor = (status) => {
    const normalized = (status || '').toLowerCase();
    if (['selesai', 'completed', 'complited', 'closed'].includes(normalized)) return 'text-green-700 bg-green-50 border-green-200';
    if (['lapangan', 'on progress'].includes(normalized)) return 'text-blue-700 bg-blue-50 border-blue-200';
    if (['persiapan', 'open'].includes(normalized)) return 'text-purple-700 bg-purple-50 border-purple-200';
    if (normalized === 'draft') return 'text-amber-700 bg-amber-50 border-amber-200';
    if (normalized === 'batal') return 'text-red-700 bg-red-50 border-red-200';
    return 'text-amber-700 bg-amber-50 border-amber-200';
  };

  const formatTanggal = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(date);
  };

  const getCompleteness = (value) => Math.max(0, Math.min(100, Number(value) || 0));

  const filteredData = data.filter(item => {
    const matchesSearch = (item.no_survey || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.lokasi || '').toLowerCase().includes(searchTerm.toLowerCase());
    const status = String(item.status || '').toLowerCase().trim();
    const matchesView = dashboardView === 'unfinished' ? !['closed', 'selesai', 'completed', 'complited'].includes(status) :
      dashboardView === 'review' ? ['completed', 'complited'].includes(status) :
      dashboardView === 'active' ? ['lapangan', 'on progress', 'persiapan', 'open'].includes(status) : true;
    return matchesSearch && matchesView;
  });

  const paginatedData = limit === 'all' 
    ? filteredData 
    : filteredData.slice((page - 1) * limit, page * limit);

  const isFinalStatus = (status) => ['closed', 'completed', 'complited', 'selesai'].includes((status || '').toLowerCase());
  const isCompletedStatus = (status) => ['completed', 'complited'].includes((status || '').toLowerCase());
  const getContinueStep = (status) => {
    const normalized = (status || '').toLowerCase();
    if (isFinalStatus(status)) return 'summary';
    if (['draft', 'open'].includes(normalized)) return null;
    return 'lapangan';
  };

  const handleEdit = (event, item, targetStep = null) => {
    event.preventDefault();
    event.stopPropagation();
    setOpenDropdownId(null);
    navigate(`/survey-product/create?id=${item.id}${targetStep ? `&step=${targetStep}` : ''}`);
  };

  const handleOpenTokenModal = (event, item) => {
    event.preventDefault();
    event.stopPropagation();
    setOpenDropdownId(null);
    setSelectedSurvey(item);
    setTokenModalOpen(true);
  };

  const handleOpenTokenInputModal = (event, item) => {
    event.preventDefault();
    event.stopPropagation();
    setOpenDropdownId(null);
    setSelectedSurvey(item);
    setTokenInputModalOpen(true);
  };

  const handleSurveyAction = (event, item) => {
    event.preventDefault();
    event.stopPropagation();
    const isClosed = isFinalStatus(item.status);
    if (isClosed) {
      handleEdit(event, item, 'summary');
    } else {
      handleOpenTokenInputModal(event, item);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus data survey product ini?')) {
      return;
    }
    
    try {
      const response = await fetch(apiUrl(`survey-engine/product-drafts/${id}`), {
        method: 'DELETE'
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Gagal menghapus data');
      
      // Update list
      setData(data.filter(item => item.id !== id));
      alert('Data berhasil dihapus');
    } catch (error) {
      alert(error.message);
    }
  };

  const handleUpdateStatus = async (event, item, nextStatus) => {
    event.preventDefault();
    event.stopPropagation();

    const actionLabel = nextStatus === 'Closed' ? 'Close Survey' : 'Buka Kembali';
    const confirmMessage = nextStatus === 'Closed'
      ? 'Survey akan dikunci sebagai Closed. Lanjutkan?'
      : 'Survey akan dibuka kembali ke status On Progress. Lanjutkan?';

    if (!window.confirm(confirmMessage)) return;

    try {
      const response = await fetch(apiUrl(`survey-engine/product-drafts/${item.id}/status`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Gagal menjalankan ${actionLabel}`);

      setData(prev => prev.map(row =>
        row.id === item.id ? { ...row, status: result.status || nextStatus } : row
      ));
      setOpenDropdownId(null);
    } catch (error) {
      alert(error.message);
    }
  };

  const ActionMenu = ({ item, isMobile }) => {
    if (!isSuperAdmin) {
      const isDraft = (item.status || '').toLowerCase() === 'draft';
      const isClosed = isFinalStatus(item.status);
      return (
        <div className={`absolute ${isMobile ? 'bottom-full mb-2 right-0' : 'top-full mt-1 right-0'} w-48 bg-white rounded-xl shadow-lg border border-gray-100 py-2 z-50`} ref={dropdownRef}>
          <button
            onMouseDown={(event) => handleSurveyAction(event, item)}
            className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
          >
            <Edit className={`w-4 h-4 ${isClosed ? 'text-gray-500' : 'text-blue-500'}`} /> {isClosed ? 'Lihat Laporan' : (isDraft ? 'Mulai pengisian' : 'Lanjutkan pengisian')}
          </button>
        </div>
      );
    }

    const isClosed = isFinalStatus(item.status);
    const isCompleted = isCompletedStatus(item.status);

    return (
      <div className={`absolute ${isMobile ? 'bottom-full mb-2 right-0' : 'top-full mt-1 right-0'} w-48 bg-white rounded-xl shadow-lg border border-gray-100 py-2 z-50`} ref={dropdownRef}>
        <button
          onMouseDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpenDropdownId(null);
            navigate(`/survey-product/${item.id}`);
          }}
          className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
        >
          <Eye className="w-4 h-4 text-blue-500" /> Detail
        </button>
        <button
          onMouseDown={(event) => {
            if (isCompleted) {
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            handleEdit(event, item, getContinueStep(item.status));
          }}
          disabled={isCompleted}
          className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2 ${
            isCompleted
              ? 'text-gray-400 cursor-not-allowed bg-gray-50'
              : 'text-gray-700 hover:bg-gray-50'
          }`}
        >
          <Edit className={`w-4 h-4 ${isCompleted ? 'text-gray-400' : 'text-yellow-500'}`} /> Edit
        </button>
        {isCompleted && (
          <>
            <button
              onMouseDown={(event) => handleUpdateStatus(event, item, 'On Progress')}
              className="w-full text-left px-4 py-2 text-sm text-emerald-700 hover:bg-emerald-50 flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4 text-emerald-600" /> Buka Kembali
            </button>
            <button
              onMouseDown={(event) => handleUpdateStatus(event, item, 'Closed')}
              className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
            >
              <Lock className="w-4 h-4 text-slate-600" /> Close Survey
            </button>
          </>
        )}
        <button
          onMouseDown={(event) => {
            if (isCompleted) {
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            handleOpenTokenModal(event, item);
          }}
          disabled={isCompleted}
          className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2 ${
            isCompleted
              ? 'text-gray-400 cursor-not-allowed bg-gray-50'
              : 'text-gray-700 hover:bg-gray-50'
          }`}
        >
          <Key className={`w-4 h-4 ${isCompleted ? 'text-gray-400' : 'text-purple-500'}`} /> Token Access
        </button>
        <div className="border-t border-gray-100 my-1"></div>
        <button 
          onMouseDown={(event) => {
            event.preventDefault();
            handleDelete(item.id);
            setOpenDropdownId(null);
          }}
          className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
        >
          <Trash2 className="w-4 h-4" /> Hapus
        </button>
      </div>
    );
  };

  return (
    <MainLayout currentModule="Survey Product">
      <div className="flex flex-col gap-6">
        
        {/* Header Section */}
        <div className="mx-2 md:mx-0 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
              <PackageOpen className="w-7 h-7 text-blue-600" />
              Daftar Survey Product
            </h1>
            <p className="text-gray-500 text-sm mt-1">Kelola dan pantau data hasil survey product lapangan.</p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <input
                type="text"
                placeholder="Cari no survey / lokasi..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
            
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors font-semibold text-sm shadow-sm">
                <FileSpreadsheet className="w-4 h-4 text-green-600" />
                <span className="hidden sm:inline">Export</span>
              </button>
              {isSuperAdmin && (
                <button 
                  onClick={() => navigate('/survey-product/create')}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-xl hover:bg-blue-700 transition-colors font-semibold text-sm shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span className="hidden sm:inline">Buat Survey</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {viewLabels[dashboardView] && <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <span className="flex-1">Filter Beranda: <strong>{viewLabels[dashboardView]}</strong></span>
          <button type="button" onClick={() => { setSearchParams({}); setPage(1); }} className="font-semibold text-blue-700 hover:text-blue-900">Tampilkan semua</button>
        </div>}

        {/* Desktop Table View */}
        <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto min-h-[600px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-xs uppercase tracking-wide">
                  <th className="py-3.5 px-4 font-semibold text-gray-500">No. Survey</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500">Customer / Client</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500">Plant / Area</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500">Marketing</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500">Leader Surveyor</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500 whitespace-nowrap">Tanggal</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500 text-center whitespace-nowrap">Product</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500 min-w-[120px]">Progress</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-500 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {isLoading && (
                  <tr>
                    <td colSpan="10" className="py-10 text-center text-gray-500">
                      Memuat data survey product...
                    </td>
                  </tr>
                )}
                {!isLoading && errorMessage && (
                  <tr>
                    <td colSpan="10" className="py-10 text-center text-red-500">
                      {errorMessage}
                    </td>
                  </tr>
                )}
                {!isLoading && !errorMessage && paginatedData.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-3.5 px-4">
                      {isSuperAdmin ? (
                        <button
                          onClick={() => navigate(`/survey-product/${item.id}`)}
                          className="font-bold text-blue-600 hover:text-blue-800 hover:underline text-left cursor-pointer transition-colors"
                          title="Lihat Detail Survey"
                        >
                          {item.no_survey}
                        </button>
                      ) : (
                        <span className="font-bold text-gray-800">{item.no_survey}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-gray-700 font-medium">{item.customer || '-'}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-700 font-medium">{item.lokasi || '-'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-gray-700">{item.marketing || '-'}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-gray-700">{item.leader_surveyor || '-'}</span>
                    </td>
                    <td className="py-3.5 px-4 text-gray-600 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-gray-400" />
                        {formatTanggal(item.tanggal)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(item.status)}`}>
                        {item.status || 'Draft'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5 text-sm text-gray-700">
                        <Box className="w-4 h-4 text-blue-500" />
                        <span className="font-semibold">{item.jumlah_item || 0}</span>
                        <span className="text-gray-400">·</span>
                        <span>{item.jumlah_jenis_product || 0} jenis</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 min-w-[112px]">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                          <div
                            className={`h-full rounded-full ${getCompleteness(item.percent_kelengkapan) >= 80 ? 'bg-green-500' : getCompleteness(item.percent_kelengkapan) >= 50 ? 'bg-amber-400' : 'bg-red-400'}`}
                            style={{ width: `${getCompleteness(item.percent_kelengkapan)}%` }}
                          />
                        </div>
                        <span className={`text-xs font-bold ${getCompleteness(item.percent_kelengkapan) >= 80 ? 'text-green-600' : getCompleteness(item.percent_kelengkapan) >= 50 ? 'text-amber-600' : 'text-red-600'}`}>
                          {getCompleteness(item.percent_kelengkapan)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center relative">
                      {isSuperAdmin ? (
                        <>
                          <button 
                            onClick={() => setOpenDropdownId(openDropdownId === item.id ? null : item.id)}
                            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                          >
                            <MoreVertical className="w-5 h-5" />
                          </button>
                          {openDropdownId === item.id && <ActionMenu item={item} isMobile={false} />}
                        </>
                      ) : (
                        <button
                          onClick={(event) => handleSurveyAction(event, item)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            isFinalStatus(item.status)
                              ? 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200'
                              : 'bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200'
                          }`}
                        >
                          <Edit className="w-3.5 h-3.5" /> 
                          {isFinalStatus(item.status) 
                            ? 'Lihat Laporan' 
                            : (['draft', 'open'].includes((item.status || '').toLowerCase()) ? 'Mulai pengisian' : 'Lanjutkan pengisian')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!isLoading && !errorMessage && paginatedData.length === 0 && (
                  <tr>
                    <td colSpan="10" className="py-10 text-center text-gray-500">
                      Belum ada survey product tersimpan
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          {/* Pagination Footer */}
          <div className="border-t border-gray-100 px-6 py-4 flex items-center justify-between bg-gray-50/50">
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600">Tampilkan:</span>
              <select 
                className="border border-gray-200 rounded-lg text-sm px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                value={limit}
                onChange={(e) => {
                  setLimit(e.target.value === 'all' ? 'all' : Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={15}>15</option>
                <option value={30}>30</option>
                <option value={90}>90</option>
                <option value={180}>180</option>
                <option value="all">All</option>
              </select>
            </div>
            
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">
                Menampilkan {filteredData.length === 0 ? 0 : (page - 1) * (limit === 'all' ? filteredData.length : limit) + 1} - {limit === 'all' ? filteredData.length : Math.min(page * limit, filteredData.length)} dari {filteredData.length}
              </span>
              <div className="flex items-center gap-1">
                <button 
                  disabled={page === 1}
                  onClick={() => setPage(p => p - 1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button 
                  disabled={limit === 'all' || page * limit >= filteredData.length}
                  onClick={() => setPage(p => p + 1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden space-y-4 px-2">
          {isLoading && (
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-center text-gray-500">
              Memuat data survey product...
            </div>
          )}
          {!isLoading && errorMessage && (
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-red-100 text-center text-red-500">
              {errorMessage}
            </div>
          )}
          {!isLoading && !errorMessage && paginatedData.map((item) => (
            <div key={item.id} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 relative overflow-visible">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 shrink-0 rounded-lg bg-blue-50 flex items-center justify-center">
                  <PackageOpen className="w-4 h-4 text-blue-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isSuperAdmin ? (
                      <button
                        onClick={() => navigate(`/survey-product/${item.id}`)}
                        className="font-bold text-blue-600 hover:text-blue-800 hover:underline text-base text-left truncate"
                        title="Lihat Detail Survey"
                      >
                        {item.no_survey}
                      </button>
                    ) : (
                      <h3 className="font-bold text-gray-800 text-base truncate">{item.no_survey}</h3>
                    )}
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${getStatusColor(item.status)}`}>
                      {item.status || 'Draft'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-gray-400 text-xs mt-1">
                    <Calendar className="w-3 h-3" />
                    {formatTanggal(item.tanggal)}
                  </div>
                </div>
                <div className="flex items-start gap-1.5 relative shrink-0">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold border ${getPercentColor(item.percent_kelengkapan)}`}>
                    {getCompleteness(item.percent_kelengkapan)}%
                  </span>
                  {isSuperAdmin ? (
                    <>
                      <button 
                        onClick={() => setOpenDropdownId(openDropdownId === item.id ? null : item.id)}
                        className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                      >
                        <MoreVertical className="w-5 h-5" />
                      </button>
                      {openDropdownId === item.id && <ActionMenu item={item} isMobile={true} />}
                    </>
                  ) : (
                    <button
                      onClick={(event) => handleSurveyAction(event, item)}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        isFinalStatus(item.status)
                          ? 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200'
                          : 'bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200'
                      }`}
                    >
                      <Edit className="w-3.5 h-3.5" />
                      {isFinalStatus(item.status)
                        ? 'Lihat'
                        : (['draft', 'open'].includes((item.status || '').toLowerCase()) ? 'Mulai' : 'Lanjut')}
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-gray-100 flex items-center divide-x divide-gray-200">
                <div className="flex items-center gap-1.5 flex-1 text-xs text-gray-600">
                  <Box className="w-4 h-4 text-blue-500" />
                  <span>{item.jumlah_item || 0} Item</span>
                </div>
                <div className="flex items-center gap-1.5 flex-1 pl-3 text-xs text-gray-600">
                  <PackageOpen className="w-4 h-4 text-purple-500" />
                  <span>{item.jumlah_jenis_product || 0} Produk</span>
                </div>
                <div className="ml-3 w-16 h-5 rounded-full bg-blue-50 overflow-hidden relative">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-blue-100" style={{ width: `${getCompleteness(item.percent_kelengkapan)}%` }} />
                  <span className="relative z-10 flex items-center justify-center h-full text-[10px] font-bold text-blue-600">{getCompleteness(item.percent_kelengkapan)}%</span>
                </div>
              </div>
            </div>
          ))}
          {!isLoading && !errorMessage && paginatedData.length === 0 && (
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-center text-gray-500">
              Belum ada survey product tersimpan
            </div>
          )}

          {/* Mobile Pagination */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 mt-4 flex flex-col gap-3">
             <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Tampilkan:</span>
              <select 
                className="border border-gray-200 rounded-lg text-sm px-2 py-1.5 outline-none focus:ring-2 focus:ring-blue-500"
                value={limit}
                onChange={(e) => {
                  setLimit(e.target.value === 'all' ? 'all' : Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={15}>15</option>
                <option value={30}>30</option>
                <option value={90}>90</option>
                <option value={180}>180</option>
                <option value="all">All</option>
              </select>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-gray-100">
               <span className="text-xs text-gray-500">
                {filteredData.length === 0 ? 0 : (page - 1) * (limit === 'all' ? filteredData.length : limit) + 1} - {limit === 'all' ? filteredData.length : Math.min(page * limit, filteredData.length)} dari {filteredData.length}
              </span>
              <div className="flex items-center gap-2">
                <button 
                  disabled={page === 1}
                  onClick={() => setPage(p => p - 1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button 
                  disabled={limit === 'all' || page * limit >= filteredData.length}
                  onClick={() => setPage(p => p + 1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100 disabled:opacity-50 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

      </div>

      <TokenAccessModal
        isOpen={tokenModalOpen}
        onClose={() => setTokenModalOpen(false)}
        surveyId={selectedSurvey?.id}
        noSurvey={selectedSurvey?.no_survey}
      />

      <TokenInputModal
        isOpen={tokenInputModalOpen}
        onClose={() => setTokenInputModalOpen(false)}
        surveyId={selectedSurvey?.id}
        noSurvey={selectedSurvey?.no_survey}
        userId={user?.id}
        targetStep={getContinueStep(selectedSurvey?.status)}
      />
      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around h-[62px] px-2 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(24,43,73,0.08)]" aria-label="Navigasi mobile">
        <Link to="/" className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-slate-500 text-[10px] font-bold">
          <Home className="w-[18px] h-[18px]" />
          <span>Dashboard</span>
        </Link>
        <Link to="/survey-product" className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-blue-600 text-[10px] font-bold">
          <ClipboardList className="w-[18px] h-[18px]" />
          <span>Survey</span>
        </Link>
        <Link to="/survey-product?view=review" className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-slate-500 text-[10px] font-bold">
          <CheckCircle2 className="w-[18px] h-[18px]" />
          <span>Review</span>
        </Link>
        <Link to="/portal" className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-slate-500 text-[10px] font-bold">
          <Grid2X2 className="w-[18px] h-[18px]" />
          <span>Portal</span>
        </Link>
      </nav>
    </MainLayout>
  );
}
