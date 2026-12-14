import { useLocation } from 'react-router-dom';
import PurchasingLayout from './layout/PurchasingLayout';
import { findMenuByPath } from './menu';

export default function PurchasingPlaceholder() {
  const { pathname } = useLocation();
  const { title, parent } = findMenuByPath(pathname);

  return (
    <PurchasingLayout>
      <div className="min-h-[420px] rounded-2xl border border-dashed border-slate-300 bg-white/60 flex flex-col items-center justify-center text-center p-10">
        <h2 className="text-xl font-bold text-slate-700 mb-2">{title}</h2>
        {parent && <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">{parent}</p>}
        <p className="text-sm text-slate-500 max-w-md">
          Halaman ini masih dalam pengembangan. Konten akan segera ditambahkan.
        </p>
      </div>
    </PurchasingLayout>
  );
}
