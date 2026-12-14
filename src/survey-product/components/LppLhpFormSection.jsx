import React, { useState } from 'react';
import { Lock, Unlock, Save, Printer } from 'lucide-react';
import { formatDocSuffix } from './format/ReportLPPLHP';
import './LppLhpFormSection.css';

function RulingLines({ lines = 2 }) {
  return (
    <div className="ruling" aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <i key={idx} />
      ))}
    </div>
  );
}

export default function LppLhpFormSection({
  stepData = {},
  lppLhpData = {},
  onChange,
  onSave,
  onOpenPrint,
  isAdmin = false,
  isSaving = false,
  isLocked = false,
  onUnlock,
  hideHeader = false,
  hideSignature = false,
  hideLpp = false,
}) {
  const [viewMode, setViewMode] = useState('all'); // 'all' | 'lpp' | 'lhp'

  const docSuffix = formatDocSuffix(stepData);
  const noDocLpp = lppLhpData.no_doc_lpp ?? `LPP-A/${docSuffix}`;
  const noDocLhp = lppLhpData.no_doc_lhp ?? `LHP-A/${docSuffix}`;

  const leaderName =
    stepData.leader_surveyor_name ||
    stepData.leader_surveyor ||
    stepData.nama_surveyor ||
    '';
  const marketingName = stepData.nama_marketing || '';
  const customerName = stepData.nama_client || stepData.nama_perusahaan || stepData.customer || '';
  const locationName = stepData.plant_area || stepData.alamat_lokasi || stepData.alamat_perusahaan || stepData.lokasi || '';

  const updateField = (key, value) => {
    if (!onChange) return;
    onChange({
      ...lppLhpData,
      [key]: value,
    });
  };

  const toggleCheck = (key, val) => {
    const current = lppLhpData[key];
    updateField(key, current === val ? '' : val);
  };

  const lppDisabled = isLocked || !isAdmin;
  const lhpDisabled = isLocked;
  const getToday = () => {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  };
  const handleSave = () => {
    const nextData = { ...lppLhpData, tanggal_lhp: lppLhpData.tanggal_lhp || getToday() };
    if (onChange) onChange(nextData);
    if (onSave) onSave(nextData);
  };

  return (
    <div className={`aqpa-lpp-lhp-editor${hideSignature ? ' hide-signature' : ''}`}>
      {/* Sticky Toolbar */}
      {!hideHeader && <div className="toolbar">
        <div className="toolbar-title">
          Form LPP &amp; LHP
          <small>
            {isLocked
              ? 'Status: Terkunci (Tersimpan). Klik Edit / Revisi untuk membuka kembali.'
              : 'Isi langsung pada lembar di bawah, lalu klik Simpan.'}
          </small>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
              viewMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
            onClick={() => setViewMode('all')}
          >
            Semua
          </button>
          <button
            type="button"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
              viewMode === 'lpp' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
            onClick={() => setViewMode('lpp')}
          >
            LPP
          </button>
          <button
            type="button"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
              viewMode === 'lhp' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
            onClick={() => setViewMode('lhp')}
          >
            LHP
          </button>
        </div>

        {isLocked ? (
          <button
            type="button"
            onClick={onUnlock}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition"
          >
            <Unlock size={14} />
            Edit / Revisi
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60 transition"
          >
            <Save size={14} />
            {isSaving ? 'Menyimpan...' : 'Simpan'}
          </button>
        )}

        {onOpenPrint && (
          <button
            type="button"
            onClick={onOpenPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 hover:bg-slate-800 text-white transition"
          >
            <Printer size={14} />
            Cetak / PDF
          </button>
        )}
      </div>}

      {/* Papers Container */}
      <div className="papers">
        {/* SHEET 1: LPP */}
        {!hideLpp && (viewMode === 'all' || viewMode === 'lpp') && (
          <section className="sheet">
            <div className="letterhead">
              <img className="aqpa" src="/logo/LOGO AQPA HD.png" alt="AQPA" />
              <img className="tuv" src="/logo/tuv-logo-2025.jpg" alt="TUV" />
            </div>

            <div className="frame">
              <div className="reporttitle">
                <h1>LEMBAR PENYELESAIAN PEKERJAAN - SURVEY</h1>
                <div>
                  No. :{' '}
                  <span className="number">
                    <input
                      type="text"
                      className="inline-input"
                      style={{ textAlign: 'center', fontWeight: 700, width: '36mm' }}
                      value={noDocLpp}
                      onChange={(e) => updateField('no_doc_lpp', e.target.value)}
                      disabled={lppDisabled}
                    />
                  </span>
                </div>
              </div>

              <div className="ref">
                <strong>No. Reff. LTK Survey :</strong>
              </div>

              {!isAdmin && (
                <div
                  style={{
                    padding: '4px 8px',
                    fontSize: '8.5pt',
                    background: '#fef3c7',
                    color: '#92400e',
                    borderTop: '1px solid #222',
                  }}
                >
                  Catatan: Bagian LPP hanya dapat diisi/diubah oleh Admin.
                </div>
              )}

              <table className="worktable">
                <colgroup>
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '25%' }} />
                  <col style={{ width: '67%' }} />
                </colgroup>
                <tbody>
                  <tr>
                    <td className="center">1</td>
                    <td>Nama Customer</td>
                    <td>
                      <input
                        type="text"
                        className="inline-input"
                        value={customerName}
                        readOnly
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="center">2</td>
                    <td>Marketing</td>
                    <td>
                      <input
                        type="text"
                        className="inline-input"
                        value={marketingName}
                        readOnly
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="center">3</td>
                    <td>Tanggal Survey</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <input
                          type="text"
                          className="inline-input"
                          style={{ width: '28mm' }}
                          placeholder="dd/mm/yyyy"
                          maxLength={10}
                          value={lppLhpData.lppDate || ''}
                          onChange={(e) => updateField('lppDate', e.target.value)}
                          disabled={lppDisabled}
                        />
                        <span>s/d</span>
                        <input
                          type="text"
                          className="inline-input"
                          style={{ width: '28mm' }}
                          placeholder="dd/mm/yyyy"
                          maxLength={10}
                          value={lppLhpData.lppDateEnd || ''}
                          onChange={(e) => updateField('lppDateEnd', e.target.value)}
                          disabled={lppDisabled}
                        />
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td className="center">4</td>
                    <td>Surveyor</td>
                    <td>
                      <input
                        type="text"
                        className="inline-input"
                        value={leaderName}
                        readOnly
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="center">5</td>
                    <td>Admin/K3</td>
                    <td>
                      <input
                        type="text"
                        className="inline-input"
                        placeholder="Isi Admin/K3..."
                        value={lppLhpData.admin || ''}
                        onChange={(e) => updateField('admin', e.target.value)}
                        disabled={lppDisabled}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="center top" rowSpan={4}>
                      6
                    </td>
                    <td colSpan={2}>Laporan Pekerjaan : MAPPING &amp; PENGUKURAN</td>
                  </tr>
                  <tr className="dept">
                    <td>1. Produksi</td>
                    <td>
                      <textarea
                        className="inline-textarea"
                        rows={4}
                        placeholder="Catatan Produksi..."
                        value={lppLhpData.prod || ''}
                        onChange={(e) => updateField('prod', e.target.value)}
                        disabled={lppDisabled}
                      />
                    </td>
                  </tr>
                  <tr className="dept">
                    <td>2. Logistics</td>
                    <td>
                      <textarea
                        className="inline-textarea"
                        rows={4}
                        placeholder="Catatan Logistics..."
                        value={lppLhpData.log || ''}
                        onChange={(e) => updateField('log', e.target.value)}
                        disabled={lppDisabled}
                      />
                    </td>
                  </tr>
                  <tr className="dept">
                    <td>3. Adm Mkt</td>
                    <td>
                      <textarea
                        className="inline-textarea"
                        rows={4}
                        placeholder="Catatan Adm Mkt..."
                        value={lppLhpData.admmkt || ''}
                        onChange={(e) => updateField('admmkt', e.target.value)}
                        disabled={lppDisabled}
                      />
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="instruction">
                <div>
                  Setelah selesai menjalani perjalanan dinas surveyor/teknisi harus segera
                  melaporkan hasil survey kepada atasan masing-masing dan menyerahkan
                  salinan form laporan penyelesaian pekerjaan ini kepada Adm. Marketing
                  disertai laporan pertanggung jawaban biaya perjalanan dinas untuk
                  selanjutnya proses realisasi uang saku dinas.
                </div>
                <div className="reportdate">
                  <input
                    type="text"
                    className="inline-input"
                    style={{ width: '24mm', display: 'inline-block' }}
                    value={lppLhpData.lpp_kota ?? 'Bekasi'}
                    onChange={(e) => updateField('lpp_kota', e.target.value)}
                    disabled={lppDisabled}
                  />
                  ,{' '}
                  <input
                    type="text"
                    className="inline-input"
                    style={{ width: '28mm', display: 'inline-block' }}
                    placeholder="dd/mm/yyyy"
                    maxLength={10}
                    value={lppLhpData.lpp_tanggal_ttd || ''}
                    onChange={(e) => updateField('lpp_tanggal_ttd', e.target.value)}
                    disabled={lppDisabled}
                  />
                </div>
              </div>

              <div className="sighead">
                <span>Diajukan,</span>
                <span>Mengetahui,</span>
              </div>
              <div className="siggrid four">
                <div className="sig">
                  <div className="signspace" />
                  <div>
                    Nama :{' '}
                    <input
                      type="text"
                      className="inline-input"
                      style={{ width: '70%', display: 'inline-block' }}
                      value={lppLhpData.lpp_teknisi || ''}
                      onChange={(e) => updateField('lpp_teknisi', e.target.value)}
                      disabled={lppDisabled}
                    />
                  </div>
                  <div>Jabatan : Teknisi</div>
                </div>
                <div className="sig">
                  <div className="signspace" />
                  <div>
                    Nama :{' '}
                    <input
                      type="text"
                      className="inline-input"
                      style={{ width: '70%', display: 'inline-block' }}
                      value={lppLhpData.lpp_logistics_sign || ''}
                      onChange={(e) =>
                        updateField('lpp_logistics_sign', e.target.value)
                      }
                      disabled={lppDisabled}
                    />
                  </div>
                  <div>Jabatan : Logistics</div>
                </div>
                <div className="sig">
                  <div className="signspace" />
                  <div>
                    Nama :{' '}
                    <input
                      type="text"
                      className="inline-input"
                      style={{ width: '70%', display: 'inline-block' }}
                      value={marketingName}
                      readOnly
                    />
                  </div>
                  <div>Jabatan : Adm. Marketing</div>
                </div>
                <div className="sig">
                  <div className="signspace" />
                  <div>
                    Nama :{' '}
                    <input
                      type="text"
                      className="inline-input"
                      style={{ width: '70%', display: 'inline-block' }}
                      value={lppLhpData.lpp_manager_sign || ''}
                      onChange={(e) =>
                        updateField('lpp_manager_sign', e.target.value)
                      }
                      disabled={lppDisabled}
                    />
                  </div>
                  <div>Jabatan : Manager/Spv.</div>
                </div>
              </div>
            </div>

            <footer>
              <span>PNM/A01/F03-A-Rev.2</span>
              <span>Halaman : 1/1</span>
            </footer>
          </section>
        )}

        {/* SHEET 2: LHP - HALAMAN 1/2 (1-5) */}
        {(viewMode === 'all' || viewMode === 'lhp') && (
          <section className="sheet lhp">
            <div className="letterhead">
              <img className="aqpa" src="/logo/LOGO AQPA HD.png" alt="AQPA" />
              <img className="tuv" src="/logo/tuv-logo-2025.jpg" alt="TUV" />
            </div>

            <div className="frame">
              <div className="reporttitle">
                <h1>LAPORAN HASIL PEKERJAAN - SURVEY</h1>
                <div>
                  No. :{' '}
                  <span className="number">
                    <input
                      type="text"
                      className="inline-input"
                      style={{ textAlign: 'center', fontWeight: 700, width: '36mm' }}
                      value={noDocLhp}
                      onChange={(e) => updateField('no_doc_lhp', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </span>
                </div>
              </div>

              <div className="surveyframe">
                <div className="metadata">
                  <div className="metarow">
                    <span>No. Reff. LTK-SURVEY</span>
                    <span>:</span>
                    <span></span>
                  </div>
                  <div className="metarow">
                    <span>Surveyor</span>
                    <span>:</span>
                    <input
                      type="text"
                      className="inline-input"
                      value={leaderName}
                      readOnly
                    />
                  </div>
                  <div className="metarow">
                    <span>Tanggal Survey</span>
                    <span>:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="text"
                        className="inline-input"
                        style={{ width: '28mm' }}
                        placeholder="dd/mm/yyyy"
                        maxLength={10}
                        value={lppLhpData.lppDate || ''}
                        onChange={(e) => updateField('lppDate', e.target.value)}
                        disabled={lhpDisabled}
                      />
                      <span>s/d</span>
                      <input
                        type="text"
                        className="inline-input"
                        style={{ width: '28mm' }}
                        placeholder="dd/mm/yyyy"
                        maxLength={10}
                        value={lppLhpData.lppDateEnd || ''}
                        onChange={(e) => updateField('lppDateEnd', e.target.value)}
                        disabled={lhpDisabled}
                      />
                    </div>
                  </div>
                  <div className="metarow">
                    <span>Nama Customer</span>
                    <span>:</span>
                    <input
                      type="text"
                      className="inline-input"
                      value={customerName}
                      readOnly
                    />
                  </div>
                  <div className="metarow">
                    <span>Scope of work</span>
                    <span>:</span>
                    <input
                      type="text"
                      className="inline-input"
                      value={lppLhpData.scope_of_work ?? (stepData.scope_of_work || stepData.pekerjaan || '')}
                      onChange={(e) => updateField('scope_of_work', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                  <div className="metarow">
                    <span>Lokasi / Site / Area</span>
                    <span>:</span>
                    <input
                      type="text"
                      className="inline-input"
                      value={locationName}
                      readOnly
                    />
                  </div>
                  <div className="metarow">
                    <span>Engine Type</span>
                    <span>:</span>
                    <input
                      type="text"
                      className="inline-input"
                      value={lppLhpData.engine_type ?? (stepData.engine_type || '')}
                      onChange={(e) => updateField('engine_type', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                  <div className="metarow">
                    <span>Model Type</span>
                    <span>:</span>
                    <input
                      type="text"
                      className="inline-input"
                      value={lppLhpData.model_type ?? (stepData.model_type || '')}
                      onChange={(e) => updateField('model_type', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 1 */}
                <div className="question">
                  <div className="qlabel">
                    1). Ketersediaan Drawing :
                    <span className="checks">
                      <label>
                        <input
                          type="checkbox"
                          checked={lppLhpData.drawing === 'YA'}
                          onChange={() => toggleCheck('drawing', 'YA')}
                          disabled={lhpDisabled}
                        />
                        <span>Ada</span>
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={lppLhpData.drawing === 'TIDAK'}
                          onChange={() => toggleCheck('drawing', 'TIDAK')}
                          disabled={lhpDisabled}
                        />
                        <span>Tidak Ada</span>
                      </label>
                    </span>
                  </div>
                  <div className="subq">
                    <span>*) Jika ada drawing, tuliskan No. Referensi drawing :</span>
                    <input
                      type="text"
                      className="inline-input"
                      style={{ width: '45mm' }}
                      value={lppLhpData.drawing_note || ''}
                      onChange={(e) => updateField('drawing_note', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 2 */}
                <div className="question">
                  <div className="qlabel">
                    2). Apakah ada perubahan ukuran :
                    <span className="checks">
                      <label>
                        <input
                          type="checkbox"
                          checked={lppLhpData.sizeChange === 'YA'}
                          onChange={() => toggleCheck('sizeChange', 'YA')}
                          disabled={lhpDisabled}
                        />
                        <span>Ada</span>
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={lppLhpData.sizeChange === 'TIDAK'}
                          onChange={() => toggleCheck('sizeChange', 'TIDAK')}
                          disabled={lhpDisabled}
                        />
                        <span>Tidak Ada</span>
                      </label>
                    </span>
                  </div>
                  <div className="ruled" style={{ '--lines': 4 }}>
                    <RulingLines lines={4} />
                    <textarea
                      className="inline-textarea"
                      rows={4}
                      value={lppLhpData.sizeChange_note || ''}
                      onChange={(e) => updateField('sizeChange_note', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 3 */}
                <div className="question">
                  <div className="qlabel">3). Penjelasan kondisi unit</div>
                  <div className="ruled" style={{ '--lines': 5 }}>
                    <RulingLines lines={5} />
                    <textarea
                      className="inline-textarea"
                      rows={5}
                      value={lppLhpData.condition || ''}
                      onChange={(e) => updateField('condition', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 4 */}
                <div className="question">
                  <div className="qlabel">4). Hasil pengukuran</div>
                  <small>* Wajib melampirkan Sketsa, Foto &amp; Video</small>
                  <div className="ruled" style={{ '--lines': 5 }}>
                    <RulingLines lines={5} />
                    <textarea
                      className="inline-textarea"
                      rows={5}
                      value={lppLhpData.measurement || ''}
                      onChange={(e) => updateField('measurement', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 5 */}
                <div className="question">
                  <div className="qlabel">
                    5). Ketersediaan sumber listrik/angin/tools dari user
                  </div>
                  <div className="ruled" style={{ '--lines': 4 }}>
                    <RulingLines lines={4} />
                    <textarea
                      className="inline-textarea"
                      rows={4}
                      value={lppLhpData.utilities || ''}
                      onChange={(e) => updateField('utilities', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>
              </div>
            </div>

            <footer>
              <span>PNM/A01/F04-A-Rev.2</span>
              <span>Halaman : 1/2</span>
            </footer>
          </section>
        )}

        {/* SHEET 3: LHP - HALAMAN 2/2 (6-13) & TANDA TANGAN */}
        {(viewMode === 'all' || viewMode === 'lhp') && (
          <section className="sheet lhp">
            <div className="letterhead">
              <img className="aqpa" src="/logo/LOGO AQPA HD.png" alt="AQPA" />
              <img className="tuv" src="/logo/tuv-logo-2025.jpg" alt="TUV" />
            </div>

            <div className="frame">
              <div className="surveyframe continuation">
                {/* 6 */}
                <div className="question">
                  <div className="qlabel">6). Transportasi dan akomodasi</div>
                  <div className="ruled" style={{ '--lines': 4 }}>
                    <RulingLines lines={4} />
                    <textarea
                      className="inline-textarea"
                      rows={4}
                      value={lppLhpData.transport || ''}
                      onChange={(e) => updateField('transport', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 7 */}
                <div className="question">
                  <div className="qlabel">7). Potensi kesulitan pekerjaan</div>
                  <div className="ruled" style={{ '--lines': 5 }}>
                    <RulingLines lines={5} />
                    <textarea
                      className="inline-textarea"
                      rows={5}
                      value={lppLhpData.risk || ''}
                      onChange={(e) => updateField('risk', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 8 */}
                <div className="question">
                  <div className="qlabel">8). Estimasi jumlah manpower</div>
                  <div className="ruled" style={{ '--lines': 1 }}>
                    <RulingLines lines={1} />
                    <textarea
                      className="inline-textarea"
                      rows={1}
                      value={lppLhpData.manpower || ''}
                      onChange={(e) => updateField('manpower', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 9 */}
                <div className="question">
                  <div className="qlabel">9). Lama waktu pekerjaan</div>
                  <div className="ruled" style={{ '--lines': 1 }}>
                    <RulingLines lines={1} />
                    <textarea
                      className="inline-textarea"
                      rows={1}
                      value={lppLhpData.duration || ''}
                      onChange={(e) => updateField('duration', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 10 */}
                <div className="question">
                  <div className="qlabel">
                    10). Tools dan consumable yang dibutuhkan
                  </div>
                  <div className="ruled" style={{ '--lines': 4 }}>
                    <RulingLines lines={4} />
                    <textarea
                      className="inline-textarea"
                      rows={4}
                      value={lppLhpData.tools || ''}
                      onChange={(e) => updateField('tools', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 11 */}
                <div className="question">
                  <div className="qlabel">
                    11). Informasi bidang K3 yang harus dipenuhi
                  </div>
                  <div className="ruled" style={{ '--lines': 4 }}>
                    <RulingLines lines={4} />
                    <textarea
                      className="inline-textarea"
                      rows={4}
                      value={lppLhpData.safety || ''}
                      onChange={(e) => updateField('safety', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 12 */}
                <div className="question">
                  <div className="qlabel">
                    12). Perizinan waktu kerja :
                    <span className="checks">
                      <label>
                        <input
                          type="checkbox"
                          checked={lppLhpData.working === 'Normal'}
                          onChange={() => toggleCheck('working', 'Normal')}
                          disabled={lhpDisabled}
                        />
                        <span>Normal</span>
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={lppLhpData.working === 'Diperbolehkan lembur'}
                          onChange={() =>
                            toggleCheck('working', 'Diperbolehkan lembur')
                          }
                          disabled={lhpDisabled}
                        />
                        <span>Diperbolehkan lembur</span>
                      </label>
                    </span>
                  </div>
                  <div className="ruled" style={{ '--lines': 1 }}>
                    <RulingLines lines={1} />
                    <textarea
                      className="inline-textarea"
                      rows={1}
                      value={lppLhpData.workingNote || ''}
                      onChange={(e) => updateField('workingNote', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                {/* 13 */}
                <div className="question">
                  <div className="qlabel">13). Informasi terkait homebase</div>
                  <div className="ruled" style={{ '--lines': 3 }}>
                    <RulingLines lines={3} />
                    <textarea
                      className="inline-textarea"
                      rows={3}
                      value={lppLhpData.homebase || ''}
                      onChange={(e) => updateField('homebase', e.target.value)}
                      disabled={lhpDisabled}
                    />
                  </div>
                </div>

                <div className="reported">
                  <span>Tanggal dilaporkan :</span>
                  <input
                    type="text"
                    className="inline-input"
                    style={{ width: '28mm' }}
                    placeholder="dd/mm/yyyy"
                    maxLength={10}
                    value={lppLhpData.tanggal_lhp || ''}
                      onChange={() => {}}
                      readOnly
                      disabled={lhpDisabled}
                  />
                </div>

                <div className="siggrid three">
                  <div className="sign3">
                    <div>Dibuat Oleh</div>
                    <div className="signspace" />
                    <div className="namewrap">
                      ({' '}
                      <input
                        type="text"
                        className="inline-input"
                        style={{ textAlign: 'center', fontWeight: 700, width: '35mm' }}
                        value={leaderName}
                        readOnly
                        placeholder="Leader Project"
                      />{' '}
                      )
                    </div>
                    <div>Leader Project</div>
                  </div>
                  <div className="sign3">
                    <div>Mengetahui</div>
                    <div className="signspace" />
                    <div className="namewrap">
                      ({' '}
                      <input
                        type="text"
                        className="inline-input"
                        style={{ textAlign: 'center', width: '35mm' }}
                        value={marketingName}
                        readOnly
                        placeholder="Marketing"
                      />{' '}
                      )
                    </div>
                    <div>Marketing</div>
                  </div>
                  <div className="sign3">
                    <div>Mengetahui</div>
                    <div className="signspace" />
                    <div className="namewrap">
                      ({' '}
                      <input
                        type="text"
                        className="inline-input"
                        style={{ textAlign: 'center', width: '35mm' }}
                        value={lppLhpData.lhp_engineer_name || ''}
                        onChange={(e) =>
                          updateField('lhp_engineer_name', e.target.value)
                        }
                        disabled={lhpDisabled}
                        placeholder="Engineer"
                      />{' '}
                      )
                    </div>
                    <div>Engineer</div>
                  </div>
                </div>
              </div>
            </div>

            <footer>
              <span>PNM/A01/F04-A-Rev.2</span>
              <span>Halaman : 2/2</span>
            </footer>
          </section>
        )}
      </div>
    </div>
  );
}
