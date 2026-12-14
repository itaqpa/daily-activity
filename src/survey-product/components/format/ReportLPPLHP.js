const escapeHtml = (value) => {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Format nomor urut 3 digit / bulan 2 digit / tahun 2 digit
 * dari stepData.no_survey atau tanggal_mulai + id.
 */
export const formatDocSuffix = (stepData = {}) => {
  const rawNo = String(stepData.no_survey || '').trim();
  const match = rawNo.match(/(\d{1,3})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,4})/);
  if (match) {
    const seq = match[1].padStart(3, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3].slice(-2).padStart(2, '0');
    return `${seq}/${month}/${year}`;
  }

  const seq = String(stepData.id || '1').replace(/\D/g, '').slice(-3).padStart(3, '0');
  const dateObj = stepData.tanggal_mulai ? new Date(stepData.tanggal_mulai) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const month = String(validDate.getMonth() + 1).padStart(2, '0');
  const year = String(validDate.getFullYear()).slice(-2);
  return `${seq}/${month}/${year}`;
};

const renderRuledLines = (lines, text) => {
  const bars = Array.from({ length: lines }, () => '<i></i>').join('');
  return `<div class="ruled" style="--lines:${lines}"><div class="ruling">${bars}</div><span class="field multiline">${escapeHtml(text || '')}</span></div>`;
};

const checkBox = (checked, label) =>
  `<label><span class="chkbox">${checked ? '✓' : ''}</span><span>${escapeHtml(label)}</span></label>`;

export const generateLppLhpHTML = ({ stepData = {}, lppLhpData = {}, mode = 'all' }) => {
  const docSuffix = formatDocSuffix(stepData);
  const noDocLpp = lppLhpData.no_doc_lpp ?? `LPP-A/${docSuffix}`;
  const noDocLhp = lppLhpData.no_doc_lhp ?? `LHP-A/${docSuffix}`;

  const leaderName =
    stepData.leader_surveyor_name ||
    stepData.leader_surveyor ||
    stepData.nama_surveyor ||
    '';
  const marketingName = stepData.nama_marketing || '';
  const customerName = stepData.nama_perusahaan || stepData.customer || '';
  const locationName = stepData.alamat_perusahaan || stepData.lokasi || '';
  const scopeOfWork = lppLhpData.scope_of_work ?? (stepData.scope_of_work || stepData.pekerjaan || '');
  const engineType = lppLhpData.engine_type ?? (stepData.engine_type || '');
  const modelType = lppLhpData.model_type ?? (stepData.model_type || '');

  const dateRange = [lppLhpData.lppDate, lppLhpData.lppDateEnd].filter(Boolean).join(' s/d ');
  const kota = lppLhpData.lpp_kota ?? 'Bekasi';
  const tglTtd = lppLhpData.lpp_tanggal_ttd || '';

  const showLpp = mode === 'all' || mode === 'lpp';
  const showLhp = mode === 'all' || mode === 'lhp';

  const lppHtml = showLpp
    ? `
    <section class="sheet">
      <div class="letterhead">
        <img class="aqpa" src="/logo/LOGO AQPA HD.png" alt="AQPA" />
        <img class="tuv" src="/logo/tuv-logo-2025.jpg" alt="TUV" />
      </div>
      <div class="frame">
        <div class="reporttitle">
          <h1>LEMBAR PENYELESAIAN PEKERJAAN - SURVEY</h1>
          <div>No. : <span class="number">${escapeHtml(noDocLpp)}</span></div>
        </div>
        <div class="ref"><strong>No. Reff. LTK Survey :</strong></div>
        <table class="worktable">
          <colgroup>
            <col style="width:8%"><col style="width:25%"><col style="width:67%">
          </colgroup>
          <tbody>
            <tr><td class="center">1</td><td>Nama Customer</td><td>${escapeHtml(customerName)}</td></tr>
            <tr><td class="center">2</td><td>Marketing</td><td>${escapeHtml(marketingName)}</td></tr>
            <tr><td class="center">3</td><td>Tanggal Survey</td><td>${escapeHtml(dateRange)}</td></tr>
            <tr><td class="center">4</td><td>Surveyor</td><td>${escapeHtml(leaderName)}</td></tr>
            <tr><td class="center">5</td><td>Admin/K3</td><td>${escapeHtml(lppLhpData.admin || '')}</td></tr>
            <tr><td class="center top" rowspan="4">6</td><td colspan="2">Laporan Pekerjaan : MAPPING &amp; PENGUKURAN</td></tr>
            <tr class="dept"><td>1. Produksi</td><td>${escapeHtml(lppLhpData.prod || '')}</td></tr>
            <tr class="dept"><td>2. Logistics</td><td>${escapeHtml(lppLhpData.log || '')}</td></tr>
            <tr class="dept"><td>3. Adm Mkt</td><td>${escapeHtml(lppLhpData.admmkt || '')}</td></tr>
          </tbody>
        </table>
        <div class="instruction">
          <div>Setelah selesai menjalani perjalanan dinas surveyor/teknisi harus segera melaporkan hasil survey kepada atasan masing-masing dan menyerahkan salinan form laporan penyelesaian pekerjaan ini kepada Adm. Marketing disertai laporan pertanggung jawaban biaya perjalanan dinas untuk selanjutnya proses realisasi uang saku dinas.</div>
          <div class="reportdate">${escapeHtml(kota)}${tglTtd ? `, ${escapeHtml(tglTtd)}` : ','}</div>
        </div>
        <div class="sighead"><span>Diajukan,</span><span>Mengetahui,</span></div>
        <div class="siggrid four">
          <div class="sig"><div class="signspace"></div><div>Nama : ${escapeHtml(lppLhpData.lpp_teknisi || '')}</div><div>Jabatan : Teknisi</div></div>
          <div class="sig"><div class="signspace"></div><div>Nama : ${escapeHtml(lppLhpData.lpp_logistics_sign || '')}</div><div>Jabatan : Logistics</div></div>
          <div class="sig"><div class="signspace"></div><div>Nama : ${escapeHtml(marketingName)}</div><div>Jabatan : Adm. Marketing</div></div>
          <div class="sig"><div class="signspace"></div><div>Nama : ${escapeHtml(lppLhpData.lpp_manager_sign || '')}</div><div>Jabatan : Manager/Spv.</div></div>
        </div>
      </div>
      <footer><span>PNM/A01/F03-A-Rev.2</span><span>Halaman : 1/1</span></footer>
    </section>`
    : '';

  const lhpHtml = showLhp
    ? `
    <section class="sheet lhp">
      <div class="letterhead">
        <img class="aqpa" src="/logo/LOGO AQPA HD.png" alt="AQPA" />
        <img class="tuv" src="/logo/tuv-logo-2025.jpg" alt="TUV" />
      </div>
      <div class="frame">
        <div class="reporttitle">
          <h1>LAPORAN HASIL PEKERJAAN - SURVEY</h1>
          <div>No. : <span class="number">${escapeHtml(noDocLhp)}</span></div>
        </div>
        <div class="surveyframe">
          <div class="metadata">
            <div class="metarow"><span>No. Reff. LTK-SURVEY</span><span>:</span><span></span></div>
            <div class="metarow"><span>Surveyor</span><span>:</span><span>${escapeHtml(leaderName)}</span></div>
            <div class="metarow"><span>Tanggal Survey</span><span>:</span><span>${escapeHtml(dateRange)}</span></div>
            <div class="metarow"><span>Nama Customer</span><span>:</span><span>${escapeHtml(customerName)}</span></div>
            <div class="metarow"><span>Scope of work</span><span>:</span><span>${escapeHtml(scopeOfWork)}</span></div>
            <div class="metarow"><span>Lokasi / Site / Area</span><span>:</span><span>${escapeHtml(locationName)}</span></div>
            <div class="metarow"><span>Engine Type</span><span>:</span><span>${escapeHtml(engineType)}</span></div>
            <div class="metarow"><span>Model Type</span><span>:</span><span>${escapeHtml(modelType)}</span></div>
          </div>
          <div class="question">
            <div class="qlabel">1). Ketersediaan Drawing : <span class="checks">${checkBox(lppLhpData.drawing === 'YA', 'Ada')}${checkBox(lppLhpData.drawing === 'TIDAK', 'Tidak Ada')}</span></div>
            <div class="subq">*) Jika ada drawing, tuliskan No. Referensi drawing : ${escapeHtml(lppLhpData.drawing_note || '')}</div>
          </div>
          <div class="question">
            <div class="qlabel">2). Apakah ada perubahan ukuran : <span class="checks">${checkBox(lppLhpData.sizeChange === 'YA', 'Ada')}${checkBox(lppLhpData.sizeChange === 'TIDAK', 'Tidak Ada')}</span></div>
            ${renderRuledLines(4, lppLhpData.sizeChange_note)}
          </div>
          <div class="question">
            <div class="qlabel">3). Penjelasan kondisi unit</div>
            ${renderRuledLines(5, lppLhpData.condition)}
          </div>
          <div class="question">
            <div class="qlabel">4). Hasil pengukuran</div>
            <small>* Wajib melampirkan Sketsa, Foto &amp; Video</small>
            ${renderRuledLines(5, lppLhpData.measurement)}
          </div>
          <div class="question">
            <div class="qlabel">5). Ketersediaan sumber listrik/angin/tools dari user</div>
            ${renderRuledLines(4, lppLhpData.utilities)}
          </div>
        </div>
      </div>
      <footer><span>PNM/A01/F04-A-Rev.2</span><span>Halaman : 1/2</span></footer>
    </section>

    <section class="sheet lhp">
      <div class="letterhead">
        <img class="aqpa" src="/logo/LOGO AQPA HD.png" alt="AQPA" />
        <img class="tuv" src="/logo/tuv-logo-2025.jpg" alt="TUV" />
      </div>
      <div class="frame">
        <div class="surveyframe continuation">
          <div class="question"><div class="qlabel">6). Transportasi dan akomodasi</div>${renderRuledLines(4, lppLhpData.transport)}</div>
          <div class="question"><div class="qlabel">7). Potensi kesulitan pekerjaan</div>${renderRuledLines(5, lppLhpData.risk)}</div>
          <div class="question"><div class="qlabel">8). Estimasi jumlah manpower</div>${renderRuledLines(1, lppLhpData.manpower)}</div>
          <div class="question"><div class="qlabel">9). Lama waktu pekerjaan</div>${renderRuledLines(1, lppLhpData.duration)}</div>
          <div class="question"><div class="qlabel">10). Tools dan consumable yang dibutuhkan</div>${renderRuledLines(4, lppLhpData.tools)}</div>
          <div class="question"><div class="qlabel">11). Informasi bidang K3 yang harus dipenuhi</div>${renderRuledLines(4, lppLhpData.safety)}</div>
          <div class="question">
            <div class="qlabel">12). Perizinan waktu kerja : <span class="checks">${checkBox(lppLhpData.working === 'Normal', 'Normal')}${checkBox(lppLhpData.working === 'Diperbolehkan lembur', 'Diperbolehkan lembur')}</span></div>
            ${renderRuledLines(1, lppLhpData.workingNote)}
          </div>
          <div class="question"><div class="qlabel">13). Informasi terkait homebase</div>${renderRuledLines(3, lppLhpData.homebase)}</div>
          <div class="reported">Tanggal dilaporkan : ${escapeHtml(lppLhpData.tanggal_lhp || '')}</div>
          <div class="siggrid three">
            <div class="sign3"><div>Dibuat Oleh</div><div class="signspace"></div><div class="namewrap">( <strong>${escapeHtml(leaderName)}</strong> )</div><div>Leader Project</div></div>
            <div class="sign3"><div>Mengetahui</div><div class="signspace"></div><div class="namewrap">( ${escapeHtml(marketingName)} )</div><div>Marketing</div></div>
            <div class="sign3"><div>Mengetahui</div><div class="signspace"></div><div class="namewrap">( ${escapeHtml(lppLhpData.lhp_engineer_name || '')} )</div><div>Engineer</div></div>
          </div>
        </div>
      </div>
      <footer><span>PNM/A01/F04-A-Rev.2</span><span>Halaman : 2/2</span></footer>
    </section>`
    : '';

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>AQPA | Laporan Survey</title>
<style>
  *{box-sizing:border-box}
  html{font-family:Arial,Helvetica,sans-serif;color:#111}
  body{margin:0;background:#e8edf2;padding:16px}
  .sheet{width:210mm;min-height:297mm;background:#fff;margin:0 auto 18px;padding:7mm 9mm 8mm;display:flex;flex-direction:column;position:relative;font-size:10.2pt;line-height:1.25;box-shadow:0 4px 20px #18283c24;page-break-after:always}
  .letterhead{height:20mm;display:flex;align-items:flex-start;justify-content:space-between;flex-shrink:0}
  .lhp .letterhead{height:25mm}
  .letterhead .aqpa{width:42mm;height:auto;object-fit:contain}
  .letterhead .tuv{width:35mm;height:auto;object-fit:contain}
  .frame{border:1px solid #222}
  .reporttitle{text-align:center;padding:2.5mm 2mm 2mm;font-weight:700}
  .reporttitle h1{font-size:12pt;margin:0 0 2mm;line-height:1.2}
  .number{display:inline-block;min-width:28mm;text-align:center;border-bottom:1px dotted #777}
  .ref{padding:1mm 1.5mm}
  .worktable{width:100%;border-collapse:collapse;table-layout:fixed}
  .worktable td{border:1px solid #333;padding:1.2mm;vertical-align:middle}
  .worktable tr td:first-child{border-left:0}
  .worktable tr td:last-child{border-right:0}
  .worktable .center{text-align:center}
  .worktable .top{vertical-align:top}
  .worktable tr.dept td{height:35mm;vertical-align:top;white-space:pre-wrap}
  .worktable tr.dept td:first-child{border-left:1px solid #333}
  .instruction{font-size:9.8pt;padding:2mm 1.5mm;line-height:1.35}
  .reportdate{margin-top:4mm}
  .sighead{display:grid;grid-template-columns:1fr 3fr;text-align:center;border-top:1px solid #222;border-bottom:1px solid #222}
  .sighead span{padding:1mm}
  .sighead span+span{border-left:1px solid #222}
  .siggrid{display:grid}
  .four{grid-template-columns:repeat(4,minmax(0,1fr))}
  .sig+.sig{border-left:1px solid #222}
  .signspace{height:23mm}
  .sig>div:not(.signspace){border-top:1px solid #222;padding:.6mm 1mm;font-size:9pt}
  .surveyframe{padding:1.5mm 2mm 2mm}
  .metadata{display:grid;gap:1.1mm;margin:1mm 0 4mm}
  .metarow{display:grid;grid-template-columns:43mm 3mm minmax(0,1fr);align-items:baseline}
  .metarow:first-child{font-weight:bold}
  .question{margin:0 0 2mm}
  .qlabel{font-weight:400}
  .subq{margin:2mm 0 0 5mm}
  .checks{display:inline-flex;align-items:center;gap:3mm;margin-left:2mm;font-size:9pt;flex-wrap:wrap}
  .checks label{display:inline-flex;align-items:center;gap:1mm}
  .chkbox{width:3.3mm;height:3.3mm;border:1px solid #444;display:inline-grid;place-items:center;font-size:9pt;line-height:1}
  .ruled{margin:0.8mm 9mm 0 30mm;min-height:calc(var(--lines)*5.4mm);position:relative;line-height:5.4mm}
  .ruled .field.multiline{display:block;white-space:pre-wrap;line-height:5.4mm;min-height:calc(var(--lines)*5.4mm);position:relative;z-index:1}
  .ruling{position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;z-index:0}
  .ruling i{display:block;height:5.4mm;flex:none;border-bottom:0.25mm solid #555}
  .question small{font-size:8pt;display:block;margin-left:4mm}
  .continuation{padding-top:2.5mm}
  .reported{margin-top:2mm}
  .three{grid-template-columns:repeat(3,minmax(0,1fr));text-align:center;margin-top:3mm}
  .sign3 .signspace{height:22mm}
  .namewrap{display:flex;justify-content:center;gap:2mm;align-items:center}
  footer{margin-top:auto;display:flex;justify-content:space-between;font:9pt 'Times New Roman',serif;padding-top:3mm;flex-shrink:0}
  @page{size:A4 portrait;margin:0}
  @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;margin:0}}
</style>
</head>
<body>${lppHtml}${lhpHtml}</body>
</html>`;
};
