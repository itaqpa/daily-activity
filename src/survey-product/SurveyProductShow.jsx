import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { generateLppLhpHTML } from './components/format/ReportLPPLHP';
import LppLhpFormSection from './components/LppLhpFormSection';
import {
  ArrowLeft,
  Download,
  FileText,
  ClipboardCheck,
  CheckCircle2,
  Circle,
  PackageOpen,
  Box,
  Calendar,
  MapPin,
  Building2,
  User,
  Phone,
  Users,
  Clock,
  AlertCircle,
  Eye,
  Printer,
  Check,
  Copy,
  ChevronRight,
  Layers,
  BarChart3,
  AlertTriangle,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Sparkles,
  ShieldCheck,
  Tag,
  Info,
  ListChecks,
  CheckSquare,
  Edit,
  X
} from 'lucide-react';
import MainLayout from '../components/layouts/MainLayout';
import { apiUrl } from '../api';
import { PRODUCT_LIST } from './components/StepData';
import { fetchSurveyProducts } from './utils/surveyProductHelper';
import DynamicProductForm from './components/modals/DynamicProductForm';
import { exportToPDF, generatePreviewHTML } from './utils/pdfExport';

const surveyDetailStyles = String.raw`
/* SurveyProductShow.css — scoped to detail content only.
   Existing MainLayout, survey-shell, sidebar and topbar remain untouched. */
.survey-detail {
  --sd-blue: #087df5;
  --sd-blue-dark: #075fbd;
  --sd-ink: #24364e;
  --sd-muted: #60768c;
  --sd-line: #dce6f0;
  --sd-soft: #f1f6fc;
  --sd-white: #fff;
  --sd-radius: 14px;
  --sd-shadow: 0 4px 14px #3157780a;
  box-sizing: border-box;
  width: 100%;
  max-width: 1500px;
  min-width: 0;
  margin-inline: auto;
  padding: 0 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--sd-ink);
  font-size: 14px;
  line-height: 1.5;
}
.survey-detail__layout { container-type: inline-size; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.survey-detail *, .survey-detail *::before, .survey-detail *::after { box-sizing: border-box; }
.survey-detail button { cursor: pointer; }
.survey-detail button:disabled { opacity: .5; cursor: not-allowed; }
.survey-detail button:focus-visible { outline: 2px solid var(--sd-blue); outline-offset: 3px; }
.survey-detail__header { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.survey-detail__breadcrumb { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--sd-muted); font-size: 12px; font-weight: 500; }
.survey-detail__breadcrumb > span:last-child { color: var(--sd-ink); font-weight: 650; }
.survey-detail__back, .survey-detail__copy { display: inline-flex; align-items: center; justify-content: center; flex: none; background: #fff; border: 1px solid var(--sd-line); color: var(--sd-muted); border-radius: 8px; }
.survey-detail__back { width: 36px; height: 36px; margin-right: 3px; }
.survey-detail__copy { width: 30px; height: 30px; }
.survey-detail__back:hover, .survey-detail__copy:hover { color: var(--sd-blue-dark); background: var(--sd-soft); }
.survey-detail__heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.survey-detail__identity { min-width: 0; flex: 1 1 300px; display: flex; flex-direction: column; gap: 5px; }
.survey-detail__title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.survey-detail__title-row h1 { margin: 0; font-size: clamp(23px, 2.4vw, 32px); line-height: 1.18; font-weight: 780; letter-spacing: -.035em; overflow-wrap: anywhere; }
.survey-detail__status { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 650; border-width: 1px; border-style: solid; border-radius: 20px; padding: 3px 9px; max-width: 100%; overflow-wrap: anywhere; }
.survey-detail__number { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; color: var(--sd-muted); font-size: 13px; }
.survey-detail__number strong { color: var(--sd-ink); font-weight: 650; overflow-wrap: anywhere; min-width: 0; }
.survey-detail__meta { display: flex; flex-wrap: wrap; gap: 8px 20px; font-size: 13px; color: var(--sd-muted); }
.survey-detail__meta span { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; }
.survey-detail__meta svg { flex: none; }
.survey-detail__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.survey-detail__btn { min-height: 42px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid #ccdae9; border-radius: 9px; background: #fff; padding: 8px 13px; color: var(--sd-ink); font: inherit; font-size: 13px; font-weight: 650; white-space: nowrap; transition: background .15s, border-color .15s; }
.survey-detail__btn svg { flex: none; }
.survey-detail__btn:hover { background: #eff6ff; border-color: #aacff6; }
.survey-detail__btn--primary { border-color: var(--sd-blue); background: var(--sd-blue); color: #fff; }
.survey-detail__btn--primary:hover { background: var(--sd-blue-dark); border-color: var(--sd-blue-dark); }
/* One metric surface: four independent cells; no nested KPI and no repeated progress bar. */
.survey-detail__metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); background: #fff; border: 1px solid var(--sd-line); border-radius: var(--sd-radius); box-shadow: var(--sd-shadow); overflow: hidden; }
.survey-detail__metric { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-width: 0; border: 0; border-right: 1px solid var(--sd-line); background: transparent; color: var(--sd-ink); padding: 15px 18px; text-align: left; font: inherit; transition: background .15s; }
.survey-detail__metric:last-child { border-right: 0; }
.survey-detail__metric:hover { background: #f5f9ff; }
.survey-detail__metric:focus-visible { outline-offset: -3px !important; }
.survey-detail__metric-label { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; font-size: 12px; font-weight: 650; color: var(--sd-muted); overflow-wrap: anywhere; }
.survey-detail__metric-label svg { color: #6589b5; flex: none; }
.survey-detail__metric strong { display: block; font-size: 27px; font-weight: 760; letter-spacing: -.035em; line-height: 1.25; font-variant-numeric: tabular-nums; }
.survey-detail__metric-total { font-size: .65em; color: var(--sd-muted); font-weight: 550; margin-left: 1px; }
.survey-detail__metric small { color: var(--sd-muted); font-size: 12px; }
.survey-detail__metric--progress strong { color: var(--sd-blue-dark); }
.survey-detail__progress { height: 6px; width: 100%; max-width: 220px; background: #e6eef7; border-radius: 8px; overflow: hidden; margin-block: 1px; }
.survey-detail__progress > span { display: block; height: 100%; background: var(--sd-blue); border-radius: inherit; transition: width .2s; }
/* Horizontal scroll is confined to navigation, not the whole page. */
.survey-detail__navigation { position: sticky; top: 0; z-index: 15; min-width: 0; border: 1px solid var(--sd-line); background: #fff; border-radius: 12px; box-shadow: var(--sd-shadow); }
.survey-detail__nav-scroll { display: flex; align-items: stretch; gap: 2px; padding: 5px; overflow-x: auto; scrollbar-width: thin; overscroll-behavior-inline: contain; }
.survey-detail__tab { flex: 1 0 auto; min-height: 43px; display: flex; align-items: center; justify-content: center; gap: 7px; padding: 8px 12px; border: 0; background: transparent; border-radius: 8px; color: var(--sd-muted); font: inherit; font-size: 13px; font-weight: 650; white-space: nowrap; }
.survey-detail__tab svg { flex: none; }
.survey-detail__tab:hover { background: #f0f6fd; color: var(--sd-blue-dark); }
.survey-detail__tab.is-active { color: #fff; background: var(--sd-blue); }
.survey-detail__tab:focus-visible { outline-offset: -3px !important; }
.survey-detail__body { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.survey-detail__overview { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.survey-detail__panel { min-width: 0; padding: 20px; border: 1px solid var(--sd-line); border-radius: var(--sd-radius); background: var(--sd-white); box-shadow: var(--sd-shadow); }
.survey-detail__panel-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; border-bottom: 1px solid var(--sd-line); padding-bottom: 13px; margin-bottom: 14px; }
.survey-detail__panel-heading h2 { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 16px; font-weight: 750; color: var(--sd-ink); line-height: 1.35; }
.survey-detail__panel-heading h2 svg { color: var(--sd-blue); flex: none; }
.survey-detail__panel-heading p { color: var(--sd-muted); font-size: 12px; margin: 4px 0 0; }
.survey-detail__link { display: inline-flex; align-items: center; gap: 3px; border: none; padding: 4px 0; background: transparent; color: var(--sd-blue-dark); font: inherit; font-size: 12px; font-weight: 650; white-space: nowrap; }
.survey-detail__link:hover { text-decoration: underline; }
.survey-detail__facts { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 15px 20px; margin: 0; }
.survey-detail__facts > div { min-width: 0; }
.survey-detail__facts dt { margin: 0 0 3px; color: var(--sd-muted); font-size: 12px; font-weight: 500; }
.survey-detail__facts dd { margin: 0; color: var(--sd-ink); font-weight: 650; font-size: 14px; overflow-wrap: anywhere; }
.survey-detail__team { display: flex; align-items: center; gap: 10px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--sd-line); }
.survey-detail__team > svg { color: var(--sd-blue); flex: none; }
.survey-detail__team > div { min-width: 0; }
.survey-detail__team span, .survey-detail__team strong { display: block; overflow-wrap: anywhere; }
.survey-detail__team span { color: var(--sd-muted); font-size: 12px; }
.survey-detail__team strong { font-size: 13px; font-weight: 650; }
.survey-detail__workflow-list { display: flex; flex-direction: column; }
.survey-detail__workflow-row { width: 100%; display: flex; align-items: center; text-align: left; gap: 10px; padding: 10px 2px; background: transparent; border: 0; border-bottom: 1px solid #e8eef5; color: var(--sd-ink); font: inherit; }
.survey-detail__workflow-row:last-child { border-bottom: 0; }
.survey-detail__workflow-row:hover { background: #f5f9ff; }
.survey-detail__step-number { width: 34px; height: 34px; flex: none; display: grid; place-items: center; border-radius: 8px; background: #edf5ff; color: var(--sd-blue-dark); font-size: 12px; font-weight: 750; }
.survey-detail__workflow-text { min-width: 0; flex: 1; }
.survey-detail__workflow-text strong, .survey-detail__workflow-text small { display: block; overflow-wrap: anywhere; }
.survey-detail__workflow-text strong { font-size: 13px; font-weight: 650; }
.survey-detail__workflow-text small { font-size: 12px; color: var(--sd-muted); margin-top: 2px; }
.survey-detail__workflow-row > svg { flex: none; color: #8096ad; }
.survey-detail__attention { grid-column: 1 / -1; }
.survey-detail__attention .survey-detail__panel-heading h2 svg { color: #ae6814; }
.survey-detail__attention-row { display: flex; align-items: center; width: 100%; gap: 10px; min-height: 46px; padding: 9px 2px; border: 0; border-bottom: 1px solid #e8eef5; background: transparent; color: var(--sd-ink); text-align: left; font: inherit; font-size: 13px; }
.survey-detail__attention-row:last-child { border-bottom: 0; }
.survey-detail__attention-row:hover { background: #fffaf1; }
.survey-detail__attention-row > span { flex: 1; min-width: 0; }
.survey-detail__attention-row > strong { color: #9b5b14; white-space: nowrap; font-size: 13px; }
.survey-detail__attention-row svg { color: #8096ad; flex: none; }
.survey-detail__empty { color: var(--sd-muted); font-size: 13px; margin: 0; }
/* Existing step details: retain original fields / data and apply scoped visual refinements. */
.survey-detail__facts-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 0 20px; }
.survey-detail__wide-fact { grid-column: span 2; min-width: 0; }
.survey-detail__info-tile { min-width: 0; border: 0; border-bottom: 1px solid #e8eef5; background: none; padding: 12px 0; }
.survey-detail__step h2 { color: var(--sd-ink); font-weight: 750; font-size: 17px; }
.survey-detail__step h3 { color: var(--sd-ink); font-weight: 700; font-size: 13px; text-transform: none; letter-spacing: 0; }
.survey-detail__step table { font-size: 13px; border-collapse: collapse; }
.survey-detail__step th { color: #536b82; font-size: 11px; letter-spacing: .025em; text-transform: none; background: #f2f6fb; }
.survey-detail__step td { vertical-align: middle; }
.survey-detail__step button { min-height: 36px; }
.survey-detail__table-view { display: block; max-width: 100%; min-width: 0; }
.survey-detail__list-view { display: none; }
.survey-detail__report-preview { position: relative; height: clamp(480px, 70dvh, 850px); width: 100%; overflow: hidden; background: #edf2f8; border: 1px solid var(--sd-line); border-radius: 10px; }
.survey-detail__document-modal { height: 92dvh; border-radius: 14px; }
.survey-detail__document-toolbar button { min-height: 36px; }
.survey-detail__mobile-actions { display: none; }
/* Tablet layout driven by available content width rather than screen alone. */
@container (max-width: 900px) {
  .survey-detail__overview { grid-template-columns: minmax(0,1fr); }
  .survey-detail__attention { grid-column: auto; }
  .survey-detail__facts-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .survey-detail__wide-fact { grid-column: 1 / -1; }
  .survey-detail__metric { padding: 13px 12px; }
  .survey-detail__tab { flex: 0 0 auto; }
}
@container (max-width: 700px) {
  .survey-detail__table-view { display: none; }
  .survey-detail__list-view { display: block; }
  .survey-detail__metrics { grid-template-columns: repeat(4,minmax(0,1fr)); }
  .survey-detail__metric:nth-child(2) { border-right: 0; }
  .survey-detail__metric:nth-child(-n+2) { border-bottom: 1px solid var(--sd-line); }
  .survey-detail__metric { padding: 13px 14px; }
  .survey-detail__metric strong { font-size: 25px; }
  .survey-detail__panel { padding: 16px; }
}
@media (max-width: 1279px) { .survey-detail { padding-inline: 18px; } }
@media (max-width: 767px) {
  .survey-detail { padding: 0 12px 12px; gap: 12px; }
  .survey-detail__layout, .survey-detail__header, .survey-detail__body { gap: 12px; }
  .survey-detail__heading { gap: 12px; }
  .survey-detail__title-row h1 { font-size: 25px; }
  .survey-detail__identity { flex-basis: 100%; }
  .survey-detail__actions--desktop { display: none; }
  .survey-detail__mobile-actions { position: sticky; bottom: 0; z-index: 16; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 6px; padding: 8px 6px calc(8px + env(safe-area-inset-bottom, 0px)); border: 1px solid var(--sd-line); border-radius: 12px; background: #fff; box-shadow: 0 -4px 20px #31577812; margin-top: auto; }
  .survey-detail__mobile-actions .survey-detail__btn { min-width: 0; min-height: 46px; font-size: 12px; padding: 7px 4px; gap: 5px; white-space: normal; }
  .survey-detail__mobile-actions .survey-detail__btn svg { width: 15px; height: 15px; }
  .survey-detail__nav-scroll { padding: 4px; }
  .survey-detail__tab { min-height: 44px; padding-inline: 11px; }
  .survey-detail__back, .survey-detail__copy { min-width: 44px; min-height: 44px; }
  .survey-detail__panel { padding: 14px; }
  .survey-detail__facts { gap: 13px 12px; }
  .survey-detail__workflow-row { min-height: 58px; }
  .survey-detail__workflow-icon { display: none; }
  .survey-detail__step button { min-height: 44px; }
  .survey-detail__step h2 { font-size: 16px; }
  .survey-detail__report-preview { height: 62dvh; min-height: 360px; }
  .survey-detail__document-modal { height: 95dvh; border-radius: 9px; }
  .survey-detail__document-toolbar { flex-wrap: wrap; }
  .survey-detail__document-toolbar > div:first-child { flex: 1 1 100%; }
  .survey-detail__document-toolbar > div:last-child { margin-left: auto; }
  .survey-detail__document-toolbar button { min-height: 44px; }
}
@container (max-width: 370px) {
  .survey-detail__facts, .survey-detail__facts-grid { grid-template-columns: minmax(0,1fr); }
  .survey-detail__metric { padding: 12px; }
  .survey-detail__metric-label { gap: 4px; font-size: 12px; }
  .survey-detail__metric small { font-size: 11px; }
}
@media (prefers-reduced-motion: reduce) { .survey-detail *, .survey-detail *::before, .survey-detail *::after { transition: none !important; animation-duration: .01ms !important; } }

/* Detail Survey V3 */
.survey-detail__header { gap: 0; }
.survey-detail__cover {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: clamp(16px, 2vw, 28px);
  border-radius: 18px 18px 0 0;
  color: #fff;
  background: linear-gradient(105deg, #102f4a, #174965 64%, #196581);
}
.survey-detail__drawing {
  position: absolute;
  z-index: -1;
  pointer-events: none;
  left: 34%;
  top: -30%;
  width: 42%;
  height: 160%;
  color: #a3e7fa38;
  transform: rotate(-13deg);
}
.survey-detail__cover .survey-detail__breadcrumb { margin-bottom: 15px; }
.survey-detail__cover :is(.survey-detail__breadcrumb, .survey-detail__meta, .survey-detail__number) { color: #d7edfa; }
.survey-detail__cover :is(.survey-detail__number strong, .survey-detail__breadcrumb > span:last-child, h1) { color: white; }
.survey-detail__metrics { border-radius: 0 0 16px 16px; }
.survey-detail__workspace { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(215px, 1fr); gap: 14px; }
.survey-detail__column { display: grid; align-content: start; gap: 14px; min-width: 0; }
.survey-detail__caption { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 720; }
.survey-detail__task, .survey-detail__product-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  font: inherit;
}
.survey-detail__task {
  margin-top: 10px;
  border: 1px solid #efdfc5;
  border-radius: 10px;
  padding: 9px 12px;
  color: #6c4b20;
  background: #fff8eb;
  font-weight: 650;
}
.survey-detail__task > b { padding: 4px 8px; background: #00000009; border-radius: 6px; font-size: 18px; }
.survey-detail__task svg { margin-left: auto; flex: none; }
.survey-detail__task--forms { background: #eef6fc; border-color: #d1e4f1; color: #23587f; }
.survey-detail__product-row { padding: 12px 2px; border: 0; border-top: 1px solid #dce7ed; background: transparent; color: var(--sd-ink); }
.survey-detail__product-row:hover { background: #f4f9fc; }
.survey-detail__product-row strong, .survey-detail__product-row small { display: block; }
.survey-detail__product-row > span:nth-child(2) { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.survey-detail__product-row small { color: var(--sd-muted); font-size: 12px; }
.survey-detail__percent { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.survey-detail__percent progress { display: block; width: 52px; height: 5px; accent-color: #137f84; }
.survey-detail__code { padding: 6px; border-radius: 7px; background: #e6f1fa; color: #275a7b; font: 700 12px monospace; }
.survey-detail__panel.survey-detail__readiness { background: #133f53; color: #ebfbff; border-color: #133f53; }
.survey-detail__readiness p { margin: 12px 0; color: #c7e3ec; }
.survey-detail__readiness p strong { font-size: 34px; color: white; }
.survey-detail__readiness > span { font-size: 12px; }
.survey-detail__segments { display: flex; gap: 2px; margin: 10px 0; overflow: hidden; }
.survey-detail__segments i { flex: 1; height: 15px; background: #547484; border-radius: 2px; }
.survey-detail__segments .is-ready { background: #74decd; }
.survey-detail__readiness button { display: flex; align-items: center; justify-content: space-between; width: 100%; margin-top: 14px; padding-top: 10px; color: white; background: transparent; border: 0; border-top: 1px solid #507180; }
.survey-detail__search { width: min(100%, 440px); padding: 9px 12px; border: 1px solid #bacfdc; border-radius: 8px; color: var(--sd-ink); background: #f7fbfd; }
.survey-detail__product-filters { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
.survey-detail__product-filters button { padding: 6px 10px; border: 1px solid var(--sd-line); border-radius: 8px; background: white; }
.survey-detail__product-filters [aria-pressed="true"] { background: #e2f1fc; color: #104e77; border-color: #a5c8dd; }
@container (max-width: 560px) {
  .survey-detail__workspace { grid-template-columns: minmax(0,1fr); }
}
@container (max-width: 520px) {
  .survey-detail__product-row .survey-detail__scope, .survey-detail__product-row .survey-detail__code { display: none; }
  .survey-detail__drawing { left: 50%; width: 65%; }
}

@media (min-width: 601px) and (max-width: 1023px) {
  .survey-detail__workspace { grid-template-columns: minmax(0, 1.5fr) minmax(180px, .85fr); }
  .survey-detail__product-row .survey-detail__scope { display: none; }
  .survey-detail__metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .survey-detail__metric:nth-child(-n+2) { border-bottom: 0; }
  .survey-detail__metric:nth-child(2) { border-right: 1px solid var(--sd-line); }
}
@media (max-width: 600px) {
  .survey-detail__workspace { grid-template-columns: minmax(0, 1fr); }
  .survey-detail__metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .survey-detail__cover .survey-detail__actions { display: flex; flex-wrap: wrap; }
  .survey-detail__cover .survey-detail__btn { min-height: 44px; padding-inline: 10px; }
}
.survey-detail__navigation { border-radius: 0; border-width: 0 0 1px; box-shadow: none; }
.survey-detail__tab { border-radius: 0; border-bottom: 3px solid transparent; }
.survey-detail__tab.is-active { background: transparent; border-bottom-color: #147eab; color: #105b83; }
`;

const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);
};

const valueOrDash = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return '-';
  return value;
};

const getPersonName = (person) => {
  if (!person) return '-';
  if (typeof person === 'string') return person;
  return person.name || person.label || person.username || person.email || '-';
};

const getStatusBadge = (status) => {
  const norm = (status || '').toLowerCase();
  if (['closed', 'completed', 'complited', 'selesai'].includes(norm)) {
    return {
      label: status || 'Closed',
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
    };
  }
  if (['lapangan', 'on progress', 'progress'].includes(norm)) {
    return {
      label: status || 'On Progress',
      bg: 'bg-blue-50 text-blue-700 border-blue-200',
      icon: <Clock className="w-3.5 h-3.5 text-blue-600" />
    };
  }
  if (['persiapan', 'preparation'].includes(norm)) {
    return {
      label: status || 'Persiapan',
      bg: 'bg-purple-50 text-purple-700 border-purple-200',
      icon: <ClipboardCheck className="w-3.5 h-3.5 text-purple-600" />
    };
  }
  if (['batal', 'cancelled'].includes(norm)) {
    return {
      label: status || 'Batal',
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
    };
  }
  return {
    label: status || 'Draft',
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
  };
};

const countPhotos = (products) =>
  products.reduce((total, product) => {
    const formData = product.formData || {};
    return (
      total +
      Object.values(formData).reduce((sum, value) => {
        if (Array.isArray(value) && value.some((item) => item?.data || item?.url || item instanceof File)) {
          return sum + value.length;
        }
        return sum;
      }, 0)
    );
  }, 0);

const InfoTile = ({ label, value, icon: Icon, extraClass = '' }) => (
  <div className={`p-3 sm:p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 transition-all ${extraClass}`}>
    <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">
      {Icon && <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
      <span className="truncate">{label}</span>
    </div>
    <div className="mt-1 text-xs sm:text-sm font-semibold text-slate-800 break-words">{valueOrDash(value)}</div>
  </div>
);

const CheckBoxCell = () => (
  <td className="px-3 py-3 text-center">
    <span className="inline-flex h-4 w-4 rounded border border-slate-300 bg-white"></span>
  </td>
);

const getDefaultReportScale = () =>
  typeof window !== 'undefined' && window.innerWidth >= 768 ? 1.05 : 0.45;

export default function SurveyProductShow() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [survey, setSurvey] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [copiedSurveyNo, setCopiedSurveyNo] = useState(false);
  const [selectedProductDetail, setSelectedProductDetail] = useState(null);
  const [checklistQuery, setChecklistQuery] = useState('');
  const [onlyEmptyForms, setOnlyEmptyForms] = useState(false);
  const [checklistFilter, setChecklistFilter] = useState('all'); // 'all', 'ready', 'unready'
  const [reportPreviewScale, setReportPreviewScale] = useState(getDefaultReportScale);
  const [popupType, setPopupType] = useState(null); // null | 'checklist' | 'report'
  const [popupScale, setPopupScale] = useState(1);
  const popupIframeRef = useRef(null);
  const [availableProducts, setAvailableProducts] = useState(PRODUCT_LIST);

  useEffect(() => {
    let isMounted = true;
    fetchSurveyProducts().then(prods => {
      if (isMounted && Array.isArray(prods) && prods.length > 0) {
        setAvailableProducts(prods);
      }
    });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    const handleResize = () => setReportPreviewScale(getDefaultReportScale());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!/^\d+$/.test(String(id || ''))) {
      navigate('/survey-product/home', { replace: true });
      return;
    }
    const fetchSurvey = async () => {
      setIsLoading(true);
      setError('');
      try {
        const response = await fetch(apiUrl(`survey-engine/product-drafts/${id}`));
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Gagal mengambil detail survey product');
        setSurvey(result);
      } catch (err) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSurvey();
  }, [id, navigate]);

  const stepData = survey?.data || {};
  const lapanganData = survey?.lapangan || {};
  const { user } = useAuth();
  const activeRole = (user?.active_jabatan || user?.jabatan || user?.role || '').toLowerCase();
  const isAdmin = activeRole.includes('admin');
  const assignedLeaderSurveyors = useMemo(() => {
    if (Array.isArray(stepData.leader_surveyor) && stepData.leader_surveyor.length > 0) {
      return stepData.leader_surveyor;
    }
    return stepData.leader_surveyor_id ? [{ id: stepData.leader_surveyor_id }] : [];
  }, [stepData.leader_surveyor, stepData.leader_surveyor_id]);
  const currentUserId = user?.id ?? user?.user_id ?? user?.userId;
  const isLeaderSurveyor = currentUserId != null && assignedLeaderSurveyors.some((leader) => {
    const leaderId = leader?.id ?? leader?.value ?? leader?.user_id ?? leader?.userId;
    return leaderId != null && String(leaderId) === String(currentUserId);
  });
  const canEditLppLhp = isAdmin || isLeaderSurveyor;

  const [lppLhpData, setLppLhpData] = useState({});
  const [isSavingLppLhp, setIsSavingLppLhp] = useState(false);
  const [isLppLhpLocked, setIsLppLhpLocked] = useState(false);
  const [lppLhpModalOpen, setLppLhpModalOpen] = useState(false);
  const [lppLhpMode, setLppLhpMode] = useState('lhp');
  const lppLhpIframeRef = useRef(null);

  useEffect(() => {
    if (survey?.data?.lpp_lhp_data) {
      setLppLhpData(survey.data.lpp_lhp_data);
      const hasData = Object.values(survey.data.lpp_lhp_data).some(
        (v) => v !== null && v !== undefined && String(v).trim() !== ''
      );
      if (hasData) {
        setIsLppLhpLocked(true);
      }
    }
  }, [survey]);

  const handleSaveLppLhp = async (dataOverride = null) => {
    if (!canEditLppLhp) {
      alert('Form LPP & LHP hanya dapat diisi oleh Leader Surveyor atau Admin.');
      return;
    }
    const dataToSave = dataOverride || lppLhpData;
    setIsSavingLppLhp(true);
    try {
      const response = await fetch(apiUrl(`survey-engine/product-drafts/${id}/lpp-lhp`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lpp_lhp_data: dataToSave }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal menyimpan data LPP/LHP');
      setIsLppLhpLocked(true);
      alert('Data LPP/LHP berhasil disimpan.');
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSavingLppLhp(false);
    }
  };

  const lhpKeys = ['drawing', 'sizeChange', 'condition', 'measurement', 'utilities', 'transport', 'risk', 'manpower', 'duration', 'tools', 'safety', 'working', 'homebase'];
  const lhpFilledCount = lhpKeys.filter((k) => String(lppLhpData[k] || '').trim() !== '').length;
  const lppKeys = ['admin', 'lppDate', 'prod', 'log', 'admmkt'];
  const lppFilledCount = lppKeys.filter((k) => String(lppLhpData[k] || '').trim() !== '').length;

  const lppLhpHtml = useMemo(() => {
    if (!lppLhpModalOpen) return '';
    return generateLppLhpHTML({ stepData, lppLhpData, mode: lppLhpMode });
  }, [lppLhpModalOpen, stepData, lppLhpData, lppLhpMode]);

  const persiapanItems = useMemo(() => {
    const items = survey?.persiapan?.items || [];
    const state = survey?.persiapan?.state || {};
    return items.map((item) => ({
      ...item,
      digunakan: Boolean(state[item.id]?.digunakan),
      qty: state[item.id]?.qty || 0
    }));
  }, [survey]);

  const selectedProducts = useMemo(() => {
    return (stepData.selectedProducts || []).map((code) => {
      return (availableProducts || PRODUCT_LIST).find((p) => p.code === code) || { code, name: code, category: 'Lainnya' };
    });
  }, [stepData.selectedProducts, availableProducts]);

  const actualProducts = useMemo(() => {
    return lapanganData.productProgress || [];
  }, [lapanganData.productProgress]);

  const actualSchedules = useMemo(() => {
    return lapanganData.actualSchedules || [];
  }, [lapanganData.actualSchedules]);

  const plannedSchedules = useMemo(() => {
    return stepData.schedules || [];
  }, [stepData.schedules]);

  // Leaders & Members
  const leaderSurveyors = useMemo(() => {
    if (Array.isArray(stepData.leader_surveyor) && stepData.leader_surveyor.length > 0) {
      return stepData.leader_surveyor;
    }
    if (stepData.leader_surveyor_name || stepData.nama_surveyor) {
      return [{ id: stepData.leader_surveyor_id || 1, name: stepData.leader_surveyor_name || stepData.nama_surveyor }];
    }
    return [];
  }, [stepData]);

  const anggotaSurveyors = useMemo(() => {
    if (Array.isArray(stepData.anggota_surveyor) && stepData.anggota_surveyor.length > 0) {
      return stepData.anggota_surveyor;
    }
    return [];
  }, [stepData]);

  // Summary Metrics
  const uniqueActualCodes = useMemo(() => {
    return [...new Set(actualProducts.map((p) => p.code).filter(Boolean))];
  }, [actualProducts]);

  const avgCompleteness = useMemo(() => {
    if (!actualProducts.length) return 0;
    const sum = actualProducts.reduce((acc, p) => acc + Number(p.percent || 0), 0);
    return Math.round(sum / actualProducts.length);
  }, [actualProducts]);

  const incompleteCount = useMemo(() => {
    return actualProducts.filter((p) => Number(p.percent || 0) < 100).length;
  }, [actualProducts]);

  const completedCount = useMemo(() => {
    return actualProducts.filter((p) => Number(p.percent || 0) >= 100).length;
  }, [actualProducts]);

  const photoCount = useMemo(() => {
    return countPhotos(actualProducts);
  }, [actualProducts]);

  const readyPersiapanCount = useMemo(() => {
    return persiapanItems.filter((i) => i.digunakan).length;
  }, [persiapanItems]);

  const filteredPersiapanItems = useMemo(() => {
    const query = checklistQuery.trim().toLocaleLowerCase('id');
    return persiapanItems.filter((item) => {
      if (checklistFilter === 'ready' && !item.digunakan) return false;
      if (checklistFilter === 'unready' && item.digunakan) return false;
      return [item.label, item.jenis, item.ket_tambahan].some((value) =>
        String(value ?? '').toLocaleLowerCase('id').includes(query)
      );
    });
  }, [persiapanItems, checklistFilter, checklistQuery]);

  const reportHtml = useMemo(() => {
    if (!survey) return '';
    return generatePreviewHTML(stepData, lapanganData, null, reportPreviewScale);
  }, [survey, stepData, lapanganData, reportPreviewScale]);

  const handleCopySurveyNo = () => {
    if (!stepData.no_survey) return;
    navigator.clipboard.writeText(stepData.no_survey);
    setCopiedSurveyNo(true);
    setTimeout(() => setCopiedSurveyNo(false), 2000);
  };

  const getChecklistHtml = (scale = 1) => {
    const rows = persiapanItems
      .map(
        (item, index) => `
      <tr>
        <td style="text-align: center;">${index + 1}</td>
        <td><strong>${item.label || ''}</strong></td>
        <td>${item.jenis || ''}</td>
        <td>${item.ket_tambahan || '-'}</td>
        <td style="text-align: center;">${item.digunakan ? '<span style="color: #059669; font-weight: bold;">Siap</span>' : '<span style="color: #6b7280;">Tidak</span>'}</td>
        <td style="text-align: center;">${item.qty || '-'}</td>
        <td class="check"></td>
        <td class="check"></td>
        <td class="check"></td>
      </tr>
    `
      )
      .join('');

    return `
      <!doctype html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Checklist Persiapan ${stepData.no_survey || ''}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #111827; margin: 24px; font-size: 11px; background: #fff; zoom: ${scale}; }
          .header-box { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          h1 { font-size: 18px; margin: 0 0 4px; font-weight: 800; color: #0f172a; }
          .sub { margin: 0; color: #475569; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 11px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle; }
          th { background: #f8fafc; text-align: left; font-weight: 700; color: #334155; }
          .check { width: 50px; height: 26px; }
          .footer { margin-top: 24px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
          @media print { body { margin: 10mm; zoom: 1 !important; } }
        </style>
      </head>
      <body>
        <div class="header-box">
          <h1>CHECKLIST PERSIAPAN SURVEY PRODUCT</h1>
          <p class="sub">
            <strong>No. Survey:</strong> ${stepData.no_survey || '-'} &nbsp;|&nbsp;
            <strong>Client:</strong> ${stepData.nama_client || '-'} &nbsp;|&nbsp;
            <strong>Plant/Area:</strong> ${stepData.plant_area || '-'} &nbsp;|&nbsp;
            <strong>Tgl Mulai:</strong> ${formatDate(stepData.tanggal_mulai)}
          </p>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 35px; text-align: center;">No</th>
              <th>Nama Item / Peralatan</th>
              <th>Jenis</th>
              <th>Kategori / Detail</th>
              <th style="width: 55px; text-align: center;">Siap</th>
              <th style="width: 45px; text-align: center;">Qty</th>
              <th style="width: 60px; text-align: center;">Admin</th>
              <th style="width: 60px; text-align: center;">Logistic</th>
              <th style="width: 60px; text-align: center;">Surveyor</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="footer">
          <div>Dicetak pada: ${new Date().toLocaleString('id-ID')}</div>
          <div>Sistem Daily Activity - Survey Product</div>
        </div>
      </body>
      </html>
    `;
  };

  const handlePrintPopup = () => {
    if (popupIframeRef.current?.contentWindow) {
      popupIframeRef.current.contentWindow.focus();
      popupIframeRef.current.contentWindow.print();
    }
  };

  const openChecklistPopup = () => {
    setPopupScale(1);
    setPopupType('checklist');
  };

  const openReportPopup = () => {
    setPopupScale(1);
    setPopupType('report');
  };

  if (isLoading) {
    return (
      <MainLayout currentModule="Survey Product">
        <div className="flex flex-col items-center justify-center min-h-[400px] rounded-2xl border border-slate-100 bg-white p-8 sm:p-12 text-center shadow-sm">
          <div className="w-10 h-10 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
          <h3 className="text-base font-bold text-slate-800">Memuat Detail Survey Product...</h3>
          <p className="text-sm text-slate-500 mt-1">Mengambil data Step 1 s/d Step 5 secara lengkap</p>
        </div>
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout currentModule="Survey Product">
        <div className="rounded-2xl border border-rose-100 bg-white p-6 sm:p-10 text-center shadow-sm">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900">Gagal Memuat Survey</h2>
          <p className="text-sm text-rose-600 mt-1 max-w-md mx-auto">{error}</p>
          <button
            onClick={() => navigate('/survey-product')}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali ke Daftar
          </button>
        </div>
      </MainLayout>
    );
  }

  const statusBadge = getStatusBadge(stepData.status);

  const TABS = [
    { id: 'overview', label: 'Ringkasan', icon: Layers },
    { id: 'step1', label: 'Data Survey', icon: FileText },
    { id: 'step2', label: 'Persiapan', icon: ClipboardCheck },
    { id: 'step3', label: 'Lapangan', icon: PackageOpen },
    { id: 'step4', label: 'Resume', icon: BarChart3 },
    { id: 'step5', label: 'Laporan', icon: FileText },
    { id: 'lpp_lhp', label: 'LPP & LHP', icon: ClipboardCheck },
    { id: 'all', label: 'Semua tahap', icon: ListChecks }
  ];
  const prepRemaining = persiapanItems.length - readyPersiapanCount;
  const completenessDisplay = Math.max(0, Math.min(100, Number(avgCompleteness) || 0));
  const emptyForms = actualProducts.filter((item) => Number(item.percent || 0) === 0);
  const visibleProducts = onlyEmptyForms ? emptyForms : actualProducts;
  const openChecklist = (filter) => {
    setChecklistQuery('');
    setChecklistFilter(filter);
    changeTab('step2');
  };
  const contentRefId = 'survey-detail-content';
  const changeTab = (tab) => {
    setActiveTab(tab);
    // Scroll the existing MainLayout content, not the window.
    const nav = document.getElementById('survey-detail-navigation');
    const scrollParent = nav?.closest('.survey-shell__content');
    if (nav && scrollParent) {
      // Only bring the navigation back if the reader is below the header.
      if (scrollParent.scrollTop > 0 && nav.getBoundingClientRect().top <= scrollParent.getBoundingClientRect().top + 12) {
        scrollParent.scrollTo({ top: 0, behavior: 'instant' });
      }
    }
  };

  return (
    <MainLayout currentModule="Survey Product">
      <div className="survey-detail">
        <style>{surveyDetailStyles}</style>
        <div className="survey-detail__layout">
          <header className="survey-detail__header">
            <div className="survey-detail__cover">
              <svg className="survey-detail__drawing" aria-hidden="true" viewBox="0 0 260 200" fill="none" stroke="currentColor" strokeWidth="1.2"><circle cx="130" cy="100" r="78" />
                <circle cx="130" cy="100" r="73" />
                <circle cx="130" cy="100" r="49" />
                <circle cx="130" cy="100" r="46" />
                <circle cx="130" cy="100" r="62" strokeDasharray="4 5" />
                <circle cx="192.0" cy="100.0" r="6" />
                <circle cx="173.8" cy="143.8" r="6" />
                <circle cx="130.0" cy="162.0" r="6" />
                <circle cx="86.2" cy="143.8" r="6" />
                <circle cx="68.0" cy="100.0" r="6" />
                <circle cx="86.2" cy="56.2" r="6" />
                <circle cx="130.0" cy="38.0" r="6" />
                <circle cx="173.8" cy="56.2" r="6" />
                <path d="M28 100h204M130 4v192" strokeDasharray="12 4 2 4" />
              </svg>
              <div className="survey-detail__breadcrumb">
                <button type="button" className="survey-detail__back" onClick={() => navigate('/survey-product')} aria-label="Kembali ke daftar survey"><ArrowLeft size={18} /></button>
                <span>Survey Product</span><ChevronRight size={14} aria-hidden="true" /><span>Detail Survey</span>
              </div>
              <div className="survey-detail__heading">
                <div className="survey-detail__identity">
                  <div className="survey-detail__title-row">
                    <h1>{stepData.nama_client || 'Detail Survey'}</h1>
                    <span className={`survey-detail__status ${statusBadge.bg}`}>{statusBadge.icon}{statusBadge.label}</span>
                  </div>
                  <div className="survey-detail__number">
                    <span>No. Survey</span><strong>{stepData.no_survey || `Survey #${id}`}</strong>
                    <button type="button" className="survey-detail__copy" onClick={handleCopySurveyNo} disabled={!stepData.no_survey} aria-label={copiedSurveyNo ? 'Nomor survey disalin' : 'Salin nomor survey'} title="Salin nomor survey">{copiedSurveyNo ? <Check size={15} /> : <Copy size={15} />}</button>
                    <span className="sr-only" role="status">{copiedSurveyNo ? 'Nomor survey disalin' : ''}</span>
                  </div>
                  <div className="survey-detail__meta">
                    <span><MapPin size={15} />{valueOrDash(stepData.plant_area)}</span>
                    <span><Calendar size={15} />{formatDate(stepData.tanggal_mulai)}</span>
                  </div>
                </div>
                <div className="survey-detail__actions">
                  <button type="button" className="survey-detail__btn" onClick={openChecklistPopup}><Printer size={16} /> Cetak checklist</button>
                  <button type="button" className="survey-detail__btn" onClick={openReportPopup}><FileText size={16} /> Ekspor PDF</button>
                  <button type="button" className="survey-detail__btn survey-detail__btn--primary" onClick={() => navigate(`/survey-product/create?id=${id}`)}><Edit size={16} /> Edit Survey</button>
                </div>
              </div>
            </div>
            <div className="survey-detail__metrics">
              <button type="button" className="survey-detail__metric" onClick={() => changeTab('step1')}>
                <span className="survey-detail__metric-label"><Box size={16} /> Rencana</span>
                <strong>{selectedProducts.length}</strong><small>Jenis produk</small>
              </button>
              <button type="button" className="survey-detail__metric" onClick={() => changeTab('step3')}>
                <span className="survey-detail__metric-label"><PackageOpen size={16} /> Aktual</span>
                <strong>{actualProducts.length}</strong><small>Item survey</small>
              </button>
              <button type="button" className="survey-detail__metric" onClick={() => changeTab('step2')}>
                <span className="survey-detail__metric-label"><ClipboardCheck size={16} /> Persiapan</span>
                <strong>{readyPersiapanCount}<span className="survey-detail__metric-total">/{persiapanItems.length}</span></strong><small>Checklist siap</small>
              </button>
              <button type="button" className="survey-detail__metric survey-detail__metric--progress" onClick={() => changeTab('step4')}>
                <span className="survey-detail__metric-label"><BarChart3 size={16} /> Kelengkapan</span>
                <strong>{avgCompleteness}%</strong>
                <span className="survey-detail__progress" role="progressbar" aria-label="Rata-rata kelengkapan data produk aktual" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completenessDisplay}><span style={{ width: `${completenessDisplay}%` }} /></span>
                <small>Rata-rata form produk</small>
              </button>
            </div>
          </header>

          <nav id="survey-detail-navigation" className="survey-detail__navigation" aria-label="Navigasi detail survey">
            <div className="survey-detail__nav-scroll">
              {TABS.map(({ id: tab, label, icon: Icon }) => (
                <button type="button" key={tab} onClick={() => changeTab(tab)} aria-pressed={activeTab === tab} aria-controls={contentRefId} className={`survey-detail__tab ${activeTab === tab ? 'is-active' : ''}`}>
                  <Icon size={16} aria-hidden="true" /><span>{label}</span>
                </button>
              ))}
            </div>
          </nav>
          <div id={contentRefId} className="survey-detail__body">
            {activeTab === 'overview' && (
              <div className="survey-detail__workspace">
                <div className="survey-detail__column">
                  <section className="survey-detail__panel">
                    <h2 className="survey-detail__caption"><AlertCircle size={18} /> Perlu ditindaklanjuti</h2>
                    {prepRemaining > 0 && (
                      <button type="button" className="survey-detail__task" onClick={() => openChecklist('unready')}>
                        <b>{prepRemaining}</b><span>Checklist belum siap</span><ChevronRight size={17} />
                      </button>
                    )}
                    {emptyForms.length > 0 && (
                      <button type="button" className="survey-detail__task survey-detail__task--forms" onClick={() => { setOnlyEmptyForms(true); changeTab('step3'); }}>
                        <b>{emptyForms.length}</b><span>Form produk dengan progres 0%</span><ChevronRight size={17} />
                      </button>
                    )}
                    {lhpFilledCount < lhpKeys.length && (
                      <button type="button" className="survey-detail__task" onClick={() => changeTab('lpp_lhp')}>
                        <b>{lhpKeys.length - lhpFilledCount}</b><span>Poin LHP belum diisi ({lhpFilledCount}/{lhpKeys.length})</span><ChevronRight size={17} />
                      </button>
                    )}
                    {lppFilledCount === 0 && (
                      <button type="button" className="survey-detail__task" onClick={() => changeTab('lpp_lhp')}>
                        <b>LPP</b><span>Form LPP (Admin) belum diisi</span><ChevronRight size={17} />
                      </button>
                    )}
                    {!prepRemaining && !emptyForms.length && lhpFilledCount === lhpKeys.length && lppFilledCount > 0 && (
                      <p className="survey-detail__empty">Tidak ada checklist, form 0%, atau LPP/LHP yang perlu ditinjau.</p>
                    )}
                  </section>
                  <section className="survey-detail__panel">
                    <div className="survey-detail__panel-heading">
                      <h2><PackageOpen size={18} /> Progres per produk</h2>
                      <button type="button" className="survey-detail__link" onClick={() => { setOnlyEmptyForms(false); changeTab('step3'); }}>Buka lapangan <ChevronRight size={15} /></button>
                    </div>
                    {actualProducts.map((item, index) => (
                      <button type="button" key={item.id ?? index} className="survey-detail__product-row" onClick={() => setSelectedProductDetail(item)}>
                        <span className="survey-detail__code">{item.code || '—'}</span>
                        <span><strong>{item.displayId || item.code}</strong><small>{item.name}</small></span>
                        <small className="survey-detail__scope">{selectedProducts.some((target) => target.code === item.code) ? 'Sesuai rencana' : 'Di luar rencana'}</small>
                        <span className="survey-detail__percent">{Number(item.percent || 0)}%<progress aria-label="Kelengkapan form" max="100" value={Number(item.percent || 0)} /></span>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                    {!actualProducts.length && <p className="survey-detail__empty">Belum ada produk aktual.</p>}
                  </section>
                </div>
                <div className="survey-detail__column">
                  <section className="survey-detail__panel survey-detail__readiness">
                    <h2 className="survey-detail__caption">Kesiapan lapangan</h2>
                    <p><strong>{readyPersiapanCount}</strong> / {persiapanItems.length} item siap</p>
                    {!!persiapanItems.length && <div className="survey-detail__segments" aria-hidden="true">
                      {persiapanItems.map((item, index) => <i key={item.id ?? index} className={index < readyPersiapanCount ? 'is-ready' : ''} />)}
                    </div>}
                    <span>{persiapanItems.length ? `${prepRemaining} item belum siap` : 'Belum ada checklist persiapan'}</span>
                    <button type="button" onClick={() => openChecklist(prepRemaining ? 'unready' : 'all')}>Periksa checklist <ChevronRight size={16} /></button>
                  </section>
                  <section className="survey-detail__panel">
                    <h2 className="survey-detail__caption"><Users size={18} /> Tim survey</h2>
                    {[['Leader surveyor', leaderSurveyors], ['Anggota surveyor', anggotaSurveyors]].map(([label, people]) => (
                      <div className="survey-detail__team" key={label}><User size={17} /><div><span>{label}</span><strong>{people.map(getPersonName).join(', ') || 'Belum ditentukan'}</strong></div></div>
                    ))}
                  </section>
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* STEP 1: DATA                                                  */}
            {/* ============================================================ */}
            {(activeTab === 'all' || activeTab === 'step1') && (
              <section className="rounded-2xl border border-[#d9e9f7] bg-white p-4 sm:p-5 md:p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900">Step 1: Data Rencana Survey</h2>
                      <p className="text-[11px] sm:text-xs text-slate-500">Informasi client, tim surveyor, jadwal, dan target produk</p>
                    </div>
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 shrink-0">
                    Step 1/5
                  </span>
                </div>

                {/* Grid Informasi & Tim (Clean 2-Column Split on Desktop) */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  {/* Left: Informasi Utama (Clean Key-Value Grid without nested boxes) */}
                  <div className="lg:col-span-2 rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">
                      Informasi Client & Lokasi
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5">
                      <div className="flex items-start gap-2.5">
                        <Building2 className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">Customer / Perusahaan</div>
                          <div className="text-sm font-bold text-slate-800 break-words">{valueOrDash(stepData.nama_client)}</div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <MapPin className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">Plant / Area</div>
                          <div className="text-sm font-bold text-slate-800 break-words">{valueOrDash(stepData.plant_area)}</div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <Calendar className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">Tanggal Mulai Survey</div>
                          <div className="text-sm font-bold text-slate-800">{formatDate(stepData.tanggal_mulai)}</div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <Tag className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">No Inquiry</div>
                          <div className="text-sm font-bold text-slate-800 break-words">{valueOrDash(stepData.no_inquiry)}</div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <User className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">PIC Client</div>
                          <div className="text-sm font-bold text-slate-800 break-words">{valueOrDash(stepData.pic_client)}</div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <Phone className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">Kontak PIC</div>
                          <div className="text-sm font-bold text-slate-800 break-words">{valueOrDash(stepData.kontak_pic)}</div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <User className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">Marketing / Sales</div>
                          <div className="text-sm font-bold text-slate-800 break-words">{valueOrDash(stepData.nama_marketing)}</div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5 sm:col-span-2 pt-2 border-t border-slate-200/70">
                        <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-400">Alamat Lengkap Lokasi</div>
                          <div className="text-sm font-medium text-slate-700 break-words">{valueOrDash(stepData.alamat_lokasi)}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Tim Surveyor Section */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span>Tim Pelaksana Survey</span>
                      </div>
                      <div className="space-y-4">
                        <div>
                          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Leader Surveyor</div>
                          <div className="flex flex-wrap gap-1.5">
                            {leaderSurveyors.length ? (
                              leaderSurveyors.map((leader, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/90 px-2.5 py-1 text-xs font-bold text-blue-800"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                  {getPersonName(leader)}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400 italic">Belum ditentukan</span>
                            )}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Anggota Surveyor</div>
                          <div className="flex flex-wrap gap-1.5">
                            {anggotaSurveyors.length ? (
                              anggotaSurveyors.map((member, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
                                >
                                  <User className="w-3 h-3 text-slate-400 shrink-0" />
                                  {getPersonName(member)}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400 italic">Belum ditentukan</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tujuan Survey */}
                {stepData.tujuan_survey && (
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 sm:p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Tujuan Pelaksanaan Survey</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{stepData.tujuan_survey}</p>
                  </div>
                )}

                {/* Produk Terencana */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Target Produk Terencana ({selectedProducts.length})
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                    {selectedProducts.length ? (
                      selectedProducts.map((p) => (
                        <div
                          key={p.code}
                          className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs hover:border-blue-200 transition-colors"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-black tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                              {p.code}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400">{p.category || 'Product'}</span>
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">{p.name || p.code}</div>
                        </div>
                      ))
                    ) : (
                      <div className="col-span-full py-3 text-center text-xs text-slate-400 italic">
                        Belum ada produk yang direncanakan.
                      </div>
                    )}
                  </div>
                </div>

                {/* Jadwal Rencana Survey (Responsive: Desktop Table + Mobile Cards) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Jadwal Rencana Pelaksanaan ({plannedSchedules.length} Hari)
                    </h3>
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-full text-left text-xs md:text-sm">
                      <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <tr>
                          <th className="px-4 py-3 w-20 text-center">Hari</th>
                          <th className="px-4 py-3 w-40">Tanggal Rencana</th>
                          <th className="px-4 py-3">Rencana Area</th>
                          <th className="px-4 py-3">Target Item / Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {plannedSchedules.length ? (
                          plannedSchedules.map((sch, idx) => (
                            <tr key={sch.id || idx} className="hover:bg-slate-50/60">
                              <td className="px-4 py-3 text-center font-bold text-slate-700">Hari {sch.hari || idx + 1}</td>
                              <td className="px-4 py-3 font-medium text-slate-800">{formatDate(sch.tanggal)}</td>
                              <td className="px-4 py-3 text-slate-700">{sch.rencana_area || '-'}</td>
                              <td className="px-4 py-3 text-slate-600">{sch.target_item || '-'}</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="4" className="px-4 py-6 text-center text-xs text-slate-400 italic">
                              Belum ada jadwal rencana.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card View */}
                  <div className="md:hidden space-y-2">
                    {plannedSchedules.length ? (
                      plannedSchedules.map((sch, idx) => (
                        <div key={sch.id || idx} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                              Hari {sch.hari || idx + 1}
                            </span>
                            <span className="text-slate-500 font-medium">{formatDate(sch.tanggal)}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-800 pt-1">
                            <span className="text-slate-400 font-normal">Area:</span> {sch.rencana_area || '-'}
                          </div>
                          <div className="text-xs text-slate-600">
                            <span className="text-slate-400 font-normal">Target:</span> {sch.target_item || '-'}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="py-4 text-center text-xs text-slate-400 italic">Belum ada jadwal rencana.</div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* ============================================================ */}
            {/* STEP 2: PERSIAPAN                                             */}
            {/* ============================================================ */}
            {(activeTab === 'all' || activeTab === 'step2') && (
              <section className="rounded-2xl border border-[#d9e9f7] bg-white p-4 sm:p-5 md:p-6 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 shrink-0">
                      <ClipboardCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900">Step 2: Checklist APD & Alat</h2>
                      <p className="text-[11px] sm:text-xs text-slate-500">Kesiapan perlengkapan, APD, dan perizinan lapangan</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={openChecklistPopup}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Cetak Checklist</span>
                    </button>
                    <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 shrink-0">
                      Step 2/5
                    </span>
                  </div>
                </div>

                {/* Kesiapan Metrics & Filter */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-slate-700">
                    <span>
                      Total: <strong className="text-slate-900">{persiapanItems.length}</strong>
                    </span>
                    <span>•</span>
                    <span className="text-emerald-700">
                      Siap: <strong>{readyPersiapanCount}</strong>
                    </span>
                    <span>•</span>
                    <span className="text-slate-500">
                      Belum: <strong>{persiapanItems.length - readyPersiapanCount}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 w-full sm:w-auto">
                    <button
                      onClick={() => setChecklistFilter('all')}
                      className={`flex-1 sm:flex-none px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-bold transition-colors ${checklistFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      Semua ({persiapanItems.length})
                    </button>
                    <button
                      onClick={() => setChecklistFilter('ready')}
                      className={`flex-1 sm:flex-none px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-bold transition-colors ${checklistFilter === 'ready' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      Siap ({readyPersiapanCount})
                    </button>
                    <button
                      onClick={() => setChecklistFilter('unready')}
                      className={`flex-1 sm:flex-none px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-bold transition-colors ${checklistFilter === 'unready' ? 'bg-slate-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      Belum ({persiapanItems.length - readyPersiapanCount})
                    </button>
                  </div>
                </div>

                <input type="search" className="survey-detail__search" aria-label="Cari item checklist" placeholder="Cari nama item, kategori, atau keterangan…" value={checklistQuery} onChange={(event) => setChecklistQuery(event.target.value)} />
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full text-left text-xs md:text-sm">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                      <tr>
                        <th className="px-4 py-3 w-12 text-center">No</th>
                        <th className="px-4 py-3">Nama Item / Dokumen</th>
                        <th className="px-4 py-3 w-40">Jenis / Kategori</th>
                        <th className="px-4 py-3 w-44">Keterangan</th>
                        <th className="px-4 py-3 w-28 text-center">Kesiapan</th>
                        <th className="px-4 py-3 w-20 text-center">Qty</th>
                        <th className="px-3 py-3 w-16 text-center text-[10px]">Admin</th>
                        <th className="px-3 py-3 w-16 text-center text-[10px]">Logistic</th>
                        <th className="px-3 py-3 w-16 text-center text-[10px]">Surveyor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPersiapanItems.length ? (
                        filteredPersiapanItems.map((item, idx) => (
                          <tr key={item.id || idx} className="hover:bg-slate-50/60 bg-white">
                            <td className="px-4 py-3 text-center text-slate-400 font-medium">{idx + 1}</td>
                            <td className="px-4 py-3 font-semibold text-slate-900">{item.label}</td>
                            <td className="px-4 py-3">
                              <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                                {item.jenis || '-'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-500 text-xs">{item.ket_tambahan || '-'}</td>
                            <td className="px-4 py-3 text-center">
                              {item.digunakan ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Siap
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                                  <Circle className="h-3 w-3 text-slate-400" /> Belum
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center font-bold text-slate-800">{item.qty || 1}</td>
                            <CheckBoxCell />
                            <CheckBoxCell />
                            <CheckBoxCell />
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="9" className="px-4 py-8 text-center text-xs text-slate-400 italic">
                            Tidak ada item checklist sesuai filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden space-y-2.5">
                  {filteredPersiapanItems.length ? (
                    filteredPersiapanItems.map((item, idx) => (
                      <div key={item.id || idx} className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 shadow-2xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-xs sm:text-sm text-slate-900 leading-snug">
                            {idx + 1}. {item.label}
                          </div>
                          {item.digunakan ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Siap
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-500 shrink-0">
                              <Circle className="h-3 w-3 text-slate-400" /> Belum
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 pt-0.5">
                          <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 font-medium">{item.jenis}</span>
                          <span>•</span>
                          <span>Qty: <strong>{item.qty || 1}</strong></span>
                          {item.ket_tambahan && (
                            <>
                              <span>•</span>
                              <span className="text-slate-600">{item.ket_tambahan}</span>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-400 italic">Tidak ada item checklist sesuai filter.</div>
                  )}
                </div>
              </section>
            )}

            {/* ============================================================ */}
            {/* STEP 3: LAPANGAN                                              */}
            {/* ============================================================ */}
            {(activeTab === 'all' || activeTab === 'step3') && (
              <section className="rounded-2xl border border-[#d9e9f7] bg-white p-4 sm:p-5 md:p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
                      <PackageOpen className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900">Step 3: Pelaksanaan Lapangan</h2>
                      <p className="text-[11px] sm:text-xs text-slate-500">Jadwal hari aktual dan progres pengisian spesifikasi tiap produk</p>
                    </div>
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 shrink-0">
                    Step 3/5
                  </span>
                </div>

                {/* Jadwal Aktual Pelaksanaan (Desktop Table + Mobile Cards) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Jadwal Hari Aktual Pelaksanaan ({actualSchedules.length} Hari)
                    </h3>
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-full text-left text-xs md:text-sm">
                      <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <tr>
                          <th className="px-4 py-3 w-20 text-center">Hari Ke</th>
                          <th className="px-4 py-3 w-40">Tanggal Aktual</th>
                          <th className="px-4 py-3">Kegiatan / Area Dikerjakan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {actualSchedules.length ? (
                          actualSchedules.map((sch, idx) => (
                            <tr key={sch.id || idx} className="hover:bg-slate-50/60">
                              <td className="px-4 py-3 text-center font-bold text-slate-700">Hari {sch.hari_ke || idx + 1}</td>
                              <td className="px-4 py-3 font-medium text-slate-800">{formatDate(sch.tanggal)}</td>
                              <td className="px-4 py-3 text-slate-700">{sch.kegiatan || '-'}</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="3" className="px-4 py-6 text-center text-xs text-slate-400 italic">
                              Belum ada jadwal aktual dicatat.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card View */}
                  <div className="md:hidden space-y-2">
                    {actualSchedules.length ? (
                      actualSchedules.map((sch, idx) => (
                        <div key={sch.id || idx} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                              Hari {sch.hari_ke || idx + 1}
                            </span>
                            <span className="text-slate-500 font-medium">{formatDate(sch.tanggal)}</span>
                          </div>
                          <div className="text-xs text-slate-700 pt-1">
                            <span className="text-slate-400 font-normal">Kegiatan:</span> {sch.kegiatan || '-'}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="py-4 text-center text-xs text-slate-400 italic">Belum ada jadwal aktual dicatat.</div>
                    )}
                  </div>
                </div>

                {/* Daftar Produk Progress Lapangan */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Daftar Produk Aktual Disurvey ({actualProducts.length} Item)
                    </h3>
                  </div>

                  <div className="survey-detail__product-filters" aria-label="Filter progres produk">
                    <button type="button" aria-pressed={!onlyEmptyForms} onClick={() => setOnlyEmptyForms(false)}>Semua ({actualProducts.length})</button>
                    <button type="button" aria-pressed={onlyEmptyForms} onClick={() => setOnlyEmptyForms(true)}>Progres 0% ({emptyForms.length})</button>
                  </div>
                  <div className="space-y-3">
                    {visibleProducts.length ? (
                      visibleProducts.map((prod) => {
                        const percent = Number(prod.percent || 0);
                        const is100 = percent >= 100;
                        const answers = prod.formData || {};
                        const answersCount = Object.keys(answers).filter(
                          (k) => answers[k] !== undefined && answers[k] !== '' && answers[k] !== null
                        ).length;

                        return (
                          <div
                            key={prod.id}
                            className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-2xs hover:border-blue-300 transition-all space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="flex items-start gap-2.5">
                                <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 font-extrabold text-xs border border-blue-100">
                                  {prod.code || 'PRD'}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                    <span className="font-extrabold text-xs sm:text-sm text-slate-900">
                                      {prod.displayId || `${prod.code}-${prod.id}`}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-600 truncate">• {prod.name || prod.code}</span>
                                    <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                      Hari ke-{prod.hari_ke || 1}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                                    <span className="flex items-center gap-1 truncate">
                                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      Lokasi: <strong className="text-slate-700">{prod.lokasi || '-'}</strong>
                                    </span>
                                    <span>•</span>
                                    <span>{answersCount} atribut diisi</span>
                                  </div>
                                </div>
                              </div>

                              {/* Progress bar info for Desktop */}
                              <div className="hidden sm:block w-32 md:w-36 text-right shrink-0">
                                <div className="flex justify-between items-center text-xs mb-1">
                                  <span className="text-[11px] font-semibold text-slate-500">Kelengkapan</span>
                                  <span
                                    className={`font-black ${is100 ? 'text-emerald-700' : percent >= 50 ? 'text-blue-700' : 'text-amber-700'
                                      }`}
                                  >
                                    {percent}%
                                  </span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${is100 ? 'bg-emerald-500' : percent >= 50 ? 'bg-blue-600' : 'bg-amber-500'
                                      }`}
                                    style={{ width: `${percent}%` }}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Mobile Progress Bar */}
                            <div className="sm:hidden pt-1">
                              <div className="flex justify-between items-center text-xs mb-1">
                                <span className="text-[11px] font-semibold text-slate-500">Kelengkapan Form</span>
                                <span
                                  className={`font-black ${is100 ? 'text-emerald-700' : percent >= 50 ? 'text-blue-700' : 'text-amber-700'
                                    }`}
                                >
                                  {percent}%
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${is100 ? 'bg-emerald-500' : percent >= 50 ? 'bg-blue-600' : 'bg-amber-500'
                                    }`}
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                            </div>

                            {/* Action: View Form Detail Button (Full width on mobile) */}
                            <div className="pt-1 border-t border-slate-100 flex sm:justify-end">
                              <button
                                onClick={() => setSelectedProductDetail(prod)}
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>Lihat Detail Isian Form</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-400 italic text-xs">
                        {onlyEmptyForms ? 'Tidak ada produk dengan progres 0%.' : 'Belum ada produk lapangan yang diinput.'}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* ============================================================ */}
            {/* STEP 4: SUMMARY                                               */}
            {/* ============================================================ */}
            {(activeTab === 'all' || activeTab === 'step4') && (
              <section className="rounded-2xl border border-[#d9e9f7] bg-white p-4 sm:p-5 md:p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-600 shrink-0">
                      <BarChart3 className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900">Step 4: Summary & Rekapitulasi</h2>
                      <p className="text-[11px] sm:text-xs text-slate-500">Perbandingan target rencana vs aktual dan temuan umum</p>
                    </div>
                  </div>
                  <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 shrink-0">
                    Step 4/5
                  </span>
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5">
                  <InfoTile label="Jenis Produk Aktual" value={`${uniqueActualCodes.length} Jenis`} icon={Box} />
                  <InfoTile label="Total Item Disurvey" value={`${actualProducts.length} Item`} icon={PackageOpen} />
                  <InfoTile label="Rata-rata Kelengkapan" value={`${avgCompleteness}%`} icon={BarChart3} />
                  <InfoTile label="Item Belum 100%" value={`${incompleteCount} Item`} icon={AlertTriangle} />
                </div>

                {/* Rekapitulasi Rencana vs Aktual (Desktop Table + Mobile Cards) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Matriks Perbandingan Produk: Rencana vs Aktual
                    </h3>
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-full text-left text-xs md:text-sm">
                      <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <tr>
                          <th className="px-4 py-3">Kode Produk</th>
                          <th className="px-4 py-3">Nama Produk</th>
                          <th className="px-4 py-3 text-center">Rencana</th>
                          <th className="px-4 py-3 text-center">Aktual</th>
                          <th className="px-4 py-3 text-center">Rata-rata Kelengkapan</th>
                          <th className="px-4 py-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(availableProducts || PRODUCT_LIST).filter(
                          (p) =>
                            (stepData.selectedProducts || []).includes(p.code) ||
                            actualProducts.some((ap) => ap.code === p.code)
                        ).map((p) => {
                          const isPlanned = (stepData.selectedProducts || []).includes(p.code);
                          const items = actualProducts.filter((ap) => ap.code === p.code);
                          const avgPct = items.length
                            ? Math.round(items.reduce((s, x) => s + Number(x.percent || 0), 0) / items.length)
                            : 0;

                          return (
                            <tr key={p.code} className="hover:bg-slate-50/60">
                              <td className="px-4 py-3 font-bold text-slate-900">{p.code}</td>
                              <td className="px-4 py-3 text-slate-700">{p.name}</td>
                              <td className="px-4 py-3 text-center">
                                {isPlanned ? (
                                  <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                                    Direncanakan
                                  </span>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-center font-bold text-slate-800">
                                {items.length ? `${items.length} item` : '-'}
                              </td>
                              <td className="px-4 py-3 text-center font-bold text-blue-700">
                                {items.length ? `${avgPct}%` : '-'}
                              </td>
                              <td className="px-4 py-3 text-center">
                                {items.length > 0 && avgPct >= 100 ? (
                                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                                    Lengkap
                                  </span>
                                ) : items.length > 0 ? (
                                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                                    In Progress
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-bold text-slate-400">Belum Ada Item</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card View */}
                  <div className="md:hidden space-y-2">
                    {(availableProducts || PRODUCT_LIST).filter(
                      (p) =>
                        (stepData.selectedProducts || []).includes(p.code) ||
                        actualProducts.some((ap) => ap.code === p.code)
                    ).map((p) => {
                      const isPlanned = (stepData.selectedProducts || []).includes(p.code);
                      const items = actualProducts.filter((ap) => ap.code === p.code);
                      const avgPct = items.length
                        ? Math.round(items.reduce((s, x) => s + Number(x.percent || 0), 0) / items.length)
                        : 0;

                      return (
                        <div key={p.code} className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">
                              {p.code}
                            </span>
                            {items.length > 0 && avgPct >= 100 ? (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                                Lengkap
                              </span>
                            ) : items.length > 0 ? (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                                In Progress
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">Belum Ada</span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-slate-900">{p.name}</div>
                          <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                            <span>Rencana: <strong>{isPlanned ? 'Ya' : 'Tidak'}</strong></span>
                            <span>Aktual: <strong>{items.length} item</strong></span>
                            <span>Rata-rata: <strong className="text-blue-700">{items.length ? `${avgPct}%` : '-'}</strong></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Catatan Umum & Outstanding */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 sm:p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Catatan Umum Lapangan</span>
                    </div>
                    {Array.isArray(stepData.catatanUmum) && stepData.catatanUmum.filter(Boolean).length > 0 ? (
                      <ul className="list-disc list-inside text-xs sm:text-sm text-slate-700 space-y-1">
                        {stepData.catatanUmum.filter(Boolean).map((cat, i) => (
                          <li key={i}>{cat}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Tidak ada catatan umum tambahan.</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 sm:p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Outstanding & Open Items</span>
                    </div>
                    {Array.isArray(stepData.outstandingUmum) && stepData.outstandingUmum.filter(Boolean).length > 0 ? (
                      <ul className="list-disc list-inside text-xs sm:text-sm text-slate-700 space-y-1">
                        {stepData.outstandingUmum.filter(Boolean).map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Tidak ada open items / pending issues.</p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* ============================================================ */}
            {/* STEP 5: LAPORAN                                               */}
            {/* ============================================================ */}
            {(activeTab === 'all' || activeTab === 'step5') && (
              <section className="rounded-2xl border border-[#d9e9f7] bg-white p-4 sm:p-5 md:p-6 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-orange-50 text-orange-600 shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base md:text-lg font-black text-slate-900">Step 5: Dokumen Laporan Resmi</h2>
                      <p className="text-[11px] sm:text-xs text-slate-500">Pratinjau laporan terstandar PDF lengkap dengan logo & foto</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                      <button
                        onClick={() => setReportPreviewScale((s) => Math.max(0.4, Number((s - 0.1).toFixed(2))))}
                        title="Perkecil Preview"
                        className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2 font-bold text-slate-600 text-[11px]">
                        {Math.round(reportPreviewScale * 100)}%
                      </span>
                      <button
                        onClick={() => setReportPreviewScale((s) => Math.min(1.5, Number((s + 0.1).toFixed(2))))}
                        title="Perbesar Preview"
                        className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      onClick={openReportPopup}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-3.5 py-2 text-xs md:text-sm font-bold text-white shadow-xs transition-colors hover:bg-orange-700"
                    >
                      <Download className="h-4 w-4 shrink-0" />
                      <span>Pratinjau & Cetak PDF</span>
                    </button>
                  </div>
                </div>

                {/* Container Iframe Laporan (Responsive Height on Mobile) */}
                <div className="relative h-[520px] sm:h-[680px] md:h-[820px] w-full overflow-hidden rounded-xl border border-[#cdd5df] bg-[#e8edf2] shadow-inner">
                  <iframe
                    srcDoc={reportHtml}
                    className="h-full w-full border-0 bg-white"
                    title="Preview Laporan Survey Product"
                  />
                </div>
              </section>
            )}

            {(activeTab === 'all' || activeTab === 'lpp_lhp') && canEditLppLhp && (
              <LppLhpFormSection
                stepData={stepData}
                lppLhpData={lppLhpData}
                onChange={setLppLhpData}
                onSave={handleSaveLppLhp}
                onOpenPrint={() => setLppLhpModalOpen(true)}
                isAdmin={isAdmin}
                isSaving={isSavingLppLhp}
                isLocked={isLppLhpLocked}
                onUnlock={() => setIsLppLhpLocked(false)}
              />
            )}

          </div>
        </div>
        {/* Modal Detail Isian Product Form (Read-only) */}
        {selectedProductDetail && (
          <DynamicProductForm
            key={`${selectedProductDetail.id}_${selectedProductDetail.code}`}
            product={selectedProductDetail}
            existingData={selectedProductDetail.formData || {}}
            schedules={actualSchedules}
            readOnly={true}
            noSurvey={stepData?.no_survey}
            onClose={() => setSelectedProductDetail(null)}
          />
        )}

        {/* Modal Popup Pratinjau Dokumen (Checklist / Laporan) - Mobile Optimized */}
        {popupType && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 md:p-6 animate-in fade-in duration-200">
            <div className="bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-5xl h-[95vh] sm:h-[92vh] flex flex-col overflow-hidden border border-slate-200">
              {/* Modal Header */}
              <div className="p-3 sm:p-4 md:px-6 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0 gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 font-bold shrink-0">
                    {popupType === 'checklist' ? (
                      <ClipboardCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
                    ) : (
                      <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-slate-900 text-xs sm:text-sm md:text-base truncate">
                      {popupType === 'checklist' ? 'Checklist Persiapan' : 'Laporan Survey'}
                    </h3>
                    <p className="text-[10px] sm:text-xs text-slate-500 font-medium truncate">
                      {stepData.no_survey || '-'} • {stepData.nama_client || '-'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Zoom Controls */}
                  <div className="hidden md:inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                    <button
                      onClick={() => setPopupScale((s) => Math.max(0.5, Number((s - 0.1).toFixed(2))))}
                      className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
                      title="Perkecil"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 font-bold text-slate-600 text-[11px] min-w-[36px] text-center">
                      {Math.round(popupScale * 100)}%
                    </span>
                    <button
                      onClick={() => setPopupScale((s) => Math.min(1.5, Number((s + 0.1).toFixed(2))))}
                      className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
                      title="Perbesar"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Print Button inside popup */}
                  <button
                    onClick={handlePrintPopup}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg sm:rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>Cetak</span>
                  </button>

                  {/* Close Button */}
                  <button
                    onClick={() => setPopupType(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg sm:rounded-xl transition-colors ml-0.5"
                    title="Tutup Pratinjau"
                  >
                    <X className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>
              </div>

              {/* Modal Body: Embedded Document Viewer */}
              <div className="flex-1 bg-slate-100/70 p-1.5 sm:p-3 md:p-4 overflow-hidden relative">
                <iframe
                  ref={popupIframeRef}
                  srcDoc={
                    popupType === 'checklist'
                      ? getChecklistHtml(popupScale)
                      : generatePreviewHTML(stepData, lapanganData, null, popupScale)
                  }
                  className="w-full h-full bg-white rounded-lg sm:rounded-xl shadow-xs border border-slate-200"
                  title="Document Preview Modal"
                />
              </div>
            </div>
          </div>
        )}
        {/* Modal Cetak LPP & LHP */}
        {lppLhpModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 md:p-6">
            <div className="w-full max-w-5xl h-[92dvh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
              <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">Pratinjau & Cetak LPP / LHP (A4)</h3>
                  <p className="text-[11px] text-slate-300">PNM/A01/F03-A-Rev.2 &amp; PNM/A01/F04-A-Rev.2</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={lppLhpMode}
                    onChange={(e) => setLppLhpMode(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-slate-800 text-white border border-slate-700 rounded-lg"
                  >
                    <option value="lhp">LHP (2 Halaman)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => lppLhpIframeRef.current?.contentWindow?.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Cetak / Simpan PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setLppLhpModalOpen(false)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-600 text-slate-300 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-slate-100 p-2 sm:p-4 overflow-hidden">
                <iframe
                  ref={lppLhpIframeRef}
                  srcDoc={lppLhpHtml}
                  className="w-full h-full bg-white rounded-xl border border-slate-200"
                  title="Preview LPP LHP"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
