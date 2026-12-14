import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, CalendarDays, CheckCircle2, ClipboardList, Clock3, Grid2X2, Home, TriangleAlert } from 'lucide-react';
import MainLayout from '../components/layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../api';
import { offlineEngine } from '../offline/offlineEngine';
import './survey-product-home.css';

const isClosed = (status) => ['closed', 'selesai'].includes(String(status || '').toLowerCase().trim());
const isReview = (status) => ['completed', 'complited'].includes(String(status || '').toLowerCase().trim());
const clampPercent = (value) => Math.max(0, Math.min(100, Number(value) || 0));

export default function SurveyProductHome() {
  const { user, hasPermission, getPermissionScope } = useAuth();
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const canView = hasPermission('survey_product_view');
  const scope = getPermissionScope('survey_product_view') || 'NONE';
  const isTeamView = scope === 'ALL' || scope === 'DIVISION' || scope === 'DIVISI';

  useEffect(() => {
    let active = true;
    const cacheKey = `survey_dashboard_${user?.id || 'anonymous'}_${user?.divisi_id || 0}_${user?.active_jabatan_id || user?.jabatan_id || 0}_${scope}`;
    const load = async () => {
      if (!canView) {
        setLoading(false);
        return;
      }
      try {
        const response = await fetch(apiUrl('survey-engine/product-drafts'));
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Gagal memuat ringkasan survey.');
        const rows = Array.isArray(result.data) ? result.data : [];
        if (active) { setSurveys(rows); setOffline(false); setError(''); }
        offlineEngine.cacheReference(cacheKey, 'survey_product', rows, user?.id).catch(() => {});
      } catch (requestError) {
        const cached = await offlineEngine.getReference(cacheKey).catch(() => null);
        if (active) {
          if (Array.isArray(cached)) { setSurveys(cached); setOffline(true); }
          else setError(requestError.message);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [user?.id, user?.divisi_id, user?.active_jabatan_id, user?.jabatan_id, scope, canView]);

  const stats = useMemo(() => {
    const closed = surveys.filter((item) => isClosed(item.status)).length;
    const review = surveys.filter((item) => isReview(item.status)).length;
    const items = surveys.flatMap((survey) => Array.isArray(survey.product_progress) ? survey.product_progress : []);
    const completedItems = items.filter((item) => clampPercent(item.percent) >= 100).length;
    const productMap = new Map();
    items.forEach((item) => {
      const code = String(item.code || '').trim();
      if (!code) return;
      const entry = productMap.get(code) || { code, total: 0, done: 0 };
      entry.total += 1;
      if (clampPercent(item.percent) >= 100) entry.done += 1;
      productMap.set(code, entry);
    });
    return {
      closed, review, other: Math.max(0, surveys.length - closed - review),
      active: surveys.filter((item) => ['lapangan', 'on progress', 'persiapan', 'open'].includes(String(item.status || '').toLowerCase())).length,
      draft: surveys.filter((item) => String(item.status || '').toLowerCase() === 'draft').length,
      totalItems: items.length, completedItems,
      products: [...productMap.values()].sort((a, b) => b.total - a.total || a.code.localeCompare(b.code)).slice(0, 6),
    };
  }, [surveys]);
  const achievement = stats.totalItems ? Math.round(stats.completedItems / stats.totalItems * 100) : 0;
  return <MainLayout>
    <div className="survey-home">
      {offline && <p className="survey-home__notice">Mode offline: menampilkan data terakhir yang tersimpan untuk akun dan scope ini.</p>}
      {error && <p className="survey-home__notice" role="alert">{error}</p>}
      {!canView ? <div className="survey-home__empty">Ringkasan survey memerlukan izin Survey Product.</div> : <>
        <div className="survey-home__summary">
          <div className="survey-home__achievement"><div className="survey-home__achievement-top"><Activity size={18} /><span>ITEM ACHIEVEMENT</span></div><p>Capaian survey lapangan</p><strong>{loading ? '…' : achievement}<small>%</small></strong><div className="survey-home__track"><span style={{ width: `${achievement}%` }} /></div><small>{stats.completedItems} dari {stats.totalItems} item selesai</small></div>
          <div className="survey-home__card survey-home__assignment"><div className="survey-home__card-top"><h2>{isTeamView ? 'Total survey' : 'Penugasan saya'}</h2><ClipboardList size={18} /></div><strong>{loading ? '…' : surveys.length}<small> survey</small></strong><p>{stats.closed} closed · {surveys.length - stats.closed} belum closed</p><Link to="/survey-product">Buka register <ArrowRight size={15} /></Link></div>
          <div className="survey-home__card survey-home__final"><h2>Finalisasi survey</h2><div className="survey-home__final-body"><div className="survey-home__donut" style={{ '--closed': `${surveys.length ? stats.closed / surveys.length * 100 : 0}%`, '--review': `${surveys.length ? (stats.closed + stats.review) / surveys.length * 100 : 0}%` }}><span><strong>{stats.closed}/{surveys.length}</strong><small>Closed</small></span></div><div className="survey-home__legend"><span><i />Selesai <b>{stats.closed}</b></span><span><i />Review <b>{stats.review}</b></span><span><i />Lainnya <b>{stats.other}</b></span></div></div></div>
        </div>
        <div className="survey-home__detail">
          <section className="survey-home__card survey-home__products"><h2>Capaian per produk</h2><p>Item selesai dibanding seluruh item pada survey yang dapat Anda akses</p>{stats.products.length ? <><div className={`survey-home__product-list ${showAllProducts ? 'is-expanded' : ''}`}>{stats.products.map((product) => <div className="survey-home__product" key={product.code}><strong>{product.code}</strong><div className="survey-home__track"><span style={{ width: `${product.done / product.total * 100}%` }} /></div><small>{product.done}/{product.total} item</small></div>)}</div>{stats.products.length > 4 && <button type="button" className="survey-home__product-toggle" onClick={() => setShowAllProducts(!showAllProducts)}>{showAllProducts ? 'Tampilkan lebih sedikit' : `Lihat ${stats.products.length - 4} produk lainnya`}</button>}</> : <div className="survey-home__empty">Belum ada item produk untuk ditampilkan.</div>}</section>
          <section className="survey-home__card survey-home__attention"><h2>{isTeamView ? 'Prioritas tim' : 'Prioritas saya'}</h2><p>{isTeamView ? 'Pantau survey yang membutuhkan tindak lanjut' : 'Lanjutkan pekerjaan survey Anda'}</p><div className="survey-home__attention-list"><Link to="/survey-product?view=unfinished"><TriangleAlert size={18} /><span><strong>Belum final</strong><small>{stats.other} survey perlu ditindaklanjuti</small></span><ArrowRight size={17} /></Link><Link to="/survey-product?view=review"><CheckCircle2 size={18} /><span><strong>{isTeamView ? 'Menunggu review' : 'Siap direview'}</strong><small>{stats.review} survey selesai diisi</small></span><ArrowRight size={17} /></Link><Link to="/survey-product"><CalendarDays size={18} /><span><strong>Jadwal survey</strong><small>Lihat rencana pada daftar survey</small></span><ArrowRight size={17} /></Link><Link to="/survey-product?view=active"><Clock3 size={18} /><span><strong>Pekerjaan aktif</strong><small>{stats.active} survey berlangsung</small></span><ArrowRight size={17} /></Link></div></section>
        </div>
      </>}
      <nav className="survey-home__bottom-nav" aria-label="Navigasi mobile">
        <Link to="/" className="is-active"><Home size={18} /><span>Dashboard</span></Link>
        {canView && <Link to="/survey-product"><ClipboardList size={18} /><span>Survey</span></Link>}
        {canView && <Link to="/survey-product?view=review"><CheckCircle2 size={18} /><span>Review</span></Link>}
        <Link to="/portal"><Grid2X2 size={18} /><span>Portal</span></Link>
      </nav>
    </div>
  </MainLayout>;
}
