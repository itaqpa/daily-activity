import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Minus, RotateCcw } from 'lucide-react';
import { fmt } from './constants';

export default function IndustrialMap({ mapData, data, rows, selectedKab, onSelectKab }) {
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const [vb, setVb] = useState({ x: 0, y: 0, w: 1000, h: 372 });
  const [drag, setDrag] = useState(null);
  const movedRef = useRef(0);
  const [tip, setTip] = useState(null);

  const landPathD = mapData?.d || '';

  const pins = useMemo(() => {
    if (!mapData || !data) return [];
    const { box, W, H } = mapData;
    const pj = (lon, lat) => [
      ((lon - box[0]) / (box[1] - box[0])) * W,
      ((box[3] - lat) / (box[3] - box[2])) * H
    ];

    const grouped = {};
    rows.forEach((r) => {
      const k = `${r[7]}|${r[6]}`;
      if (!grouped[k]) {
        grouped[k] = { kab: r[7], p: r[6], y: r[10], x: r[11], n: 0, c: {} };
      }
      grouped[k].n++;
      grouped[k].c[r[3]] = (grouped[k].c[r[3]] || 0) + 1;
    });

    const list = Object.values(grouped).sort((a, b) => b.n - a.n);
    const z = 1000 / vb.w;
    const mx = list.length ? list[0].n : 1;
    const k = Math.min(9, 26 / Math.sqrt(mx)) / Math.sqrt(z);

    return list.map((p) => {
      const [cx, cy] = pj(p.x, p.y);
      const r = Math.max(1.6 / Math.sqrt(z), Math.sqrt(p.n) * k * 0.5);
      return { ...p, cx, cy, r };
    });
  }, [mapData, data, rows, vb.w]);

  const zoom = (factor, cx, cy) => {
    setVb((prev) => {
      const nw = Math.min(1000, Math.max(40, prev.w * factor));
      const ratio = nw / prev.w;
      const centerX = cx ?? prev.x + prev.w / 2;
      const centerY = cy ?? prev.y + prev.h / 2;
      return {
        x: centerX - (centerX - prev.x) * ratio,
        y: centerY - (centerY - prev.y) * ratio,
        w: nw,
        h: nw * 0.372
      };
    });
  };

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const b = el.getBoundingClientRect();
      setVb((prev) => {
        const cx = prev.x + ((e.clientX - b.left) / b.width) * prev.w;
        const cy = prev.y + ((e.clientY - b.top) / b.height) * prev.h;
        const factor = e.deltaY > 0 ? 1.25 : 0.8;
        const nw = Math.min(1000, Math.max(40, prev.w * factor));
        const ratio = nw / prev.w;
        return {
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
          w: nw,
          h: nw * 0.372
        };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    setDrag({ x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y });
    movedRef.current = 0;
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (drag && svgRef.current) {
      const s = vb.w / svgRef.current.clientWidth;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      movedRef.current = Math.abs(dx) + Math.abs(dy);
      setVb((prev) => ({ ...prev, x: drag.vx - dx * s, y: drag.vy - dy * s }));
      setTip(null);
      return;
    }
  };

  const handlePointerUp = () => {
    setDrag(null);
  };

  const handlePinHover = (e, p) => {
    if (drag || !containerRef.current || !data) return;
    const b = containerRef.current.getBoundingClientRect();
    const topCats = Object.entries(p.c)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([c, n]) => `${data.cats[c]}: ${fmt(n)}`);
    let x = e.clientX - b.left + 12;
    let y = e.clientY - b.top + 12;
    if (x + 240 > b.width) x = Math.max(8, x - 250);
    if (y + 110 > b.height) y = Math.max(8, y - 120);
    setTip({
      x,
      y,
      kab: p.kab,
      prov: data.provs[p.p],
      n: p.n,
      topCats
    });
  };

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col bg-white border border-stone-300 rounded-lg overflow-hidden shadow-xs"
    >
      <svg
        ref={svgRef}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setDrag(null);
          setTip(null);
        }}
        role="img"
        aria-label="Peta sebaran pabrik prospek per kabupaten/kota"
        className={`w-full flex-1 min-h-[340px] sm:min-h-[390px] touch-none select-none ${
          drag ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{
          background: 'linear-gradient(180deg, #dce8ef 0%, #c7dae6 100%)'
        }}
      >
        <g>
          {landPathD && (
            <path
              d={landPathD}
              fill="#f5f2eb"
              stroke="#b7afa2"
              strokeWidth="0.6"
              vectorEffect="non-scaling-stroke"
              className="transition-colors duration-150"
            />
          )}
        </g>
        <g>
          {pins.map((p) => {
            const isSelected = selectedKab === p.kab;
            return (
              <circle
                key={`${p.kab}-${p.p}`}
                cx={p.cx.toFixed(1)}
                cy={p.cy.toFixed(1)}
                r={p.r.toFixed(2)}
                fill="#c8371e"
                fillOpacity={isSelected ? 1 : 0.82}
                stroke={isSelected ? '#1a1817' : '#ffffff'}
                strokeWidth={isSelected ? 2 : 1.4}
                vectorEffect="non-scaling-stroke"
                style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.22))' }}
                className="cursor-pointer transition-all duration-150 hover:fill-opacity-100"
                onPointerMove={(e) => handlePinHover(e, p)}
                onPointerLeave={() => setTip(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (movedRef.current < 5) {
                    onSelectKab(selectedKab === p.kab ? '' : p.kab);
                  }
                }}
              />
            );
          })}
        </g>
      </svg>

      {/* Floating Map Controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-1.5 z-10">
        <button
          type="button"
          onClick={() => zoom(0.6)}
          aria-label="Perbesar"
          className="w-9 h-9 rounded-lg border border-black/10 bg-white/95 backdrop-blur-xs shadow-sm flex items-center justify-center text-stone-800 hover:bg-white hover:-translate-y-0.5 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoom(1.6)}
          aria-label="Perkecil"
          className="w-9 h-9 rounded-lg border border-black/10 bg-white/95 backdrop-blur-xs shadow-sm flex items-center justify-center text-stone-800 hover:bg-white hover:-translate-y-0.5 transition cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setVb({ x: 0, y: 0, w: 1000, h: 372 })}
          aria-label="Tampilkan seluruh Indonesia"
          className="w-9 h-9 rounded-lg border border-black/10 bg-white/95 backdrop-blur-xs shadow-sm flex items-center justify-center text-stone-800 hover:bg-white hover:-translate-y-0.5 transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Tooltip */}
      {tip && (
        <div
          className="absolute pointer-events-none bg-stone-900 text-stone-100 px-3 py-2 rounded-md text-xs leading-relaxed max-w-[250px] shadow-lg z-20"
          style={{ left: tip.x, top: tip.y }}
        >
          <div className="font-bold">
            {tip.kab}, {tip.prov}
          </div>
          <div>{fmt(tip.n)} perusahaan</div>
          <div className="mt-1 opacity-80 space-y-0.5">
            {tip.topCats.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 px-3.5 py-2.5 border-t border-stone-200 bg-white mt-auto">
        <span>Lingkaran = jumlah perusahaan per kabupaten/kota (klik untuk menyaring)</span>
        {pins.length > 0 && (
          <span className="font-medium text-stone-700">
            Titik terbesar: {pins[0].kab} ({fmt(pins[0].n)} perusahaan)
          </span>
        )}
      </div>
    </div>
  );
}
