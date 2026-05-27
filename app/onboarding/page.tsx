'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { initDB, getAppMeta, getDimensions, updateAppMeta } from '@/lib/db';
import { isOnboardingComplete } from '@/lib/logic';
import type { Dimension } from '@/lib/types';

export default function OnboardingPage() {
  const router = useRouter();
  const [dimensions, setDimensions] = useState<Dimension[]>([]);
  const [sliders, setSliders] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function init() {
      await initDB();
      const [meta, dims] = await Promise.all([getAppMeta(), getDimensions()]);
      if (isOnboardingComplete(meta.baseline, dims.map((d) => d.id))) {
        router.replace('/');
        return;
      }
      const initial: Record<string, number> = {};
      for (const dim of dims) initial[dim.id] = 5;
      setDimensions(dims);
      setSliders(initial);
      setLoading(false);
    }
    init();
  }, [router]);

  async function handleBegin() {
    setSubmitting(true);
    await updateAppMeta({ baseline: sliders });
    router.replace('/');
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500 text-sm tracking-widest uppercase">Loading…</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-lg">

        {/* Header */}
        <div className="text-center mb-10">
          <p className="text-amber-500 text-xs tracking-[0.3em] uppercase font-semibold mb-3">
            Life RPG
          </p>
          <h1 className="text-3xl font-bold text-white mb-3">
            Every legend starts somewhere.
          </h1>
          <p className="text-gray-400 text-base leading-relaxed">
            Answer honestly — your journey begins now.
          </p>
        </div>

        {/* Sliders */}
        <div className="space-y-8 mb-10">
          {dimensions.map((dim) => (
            <SliderRow
              key={dim.id}
              dimension={dim}
              value={sliders[dim.id] ?? 5}
              onChange={(v) => setSliders((prev) => ({ ...prev, [dim.id]: v }))}
            />
          ))}
        </div>

        {/* CTA */}
        <button
          onClick={handleBegin}
          disabled={submitting}
          className="w-full py-4 bg-amber-500 hover:bg-amber-400 disabled:bg-amber-700 disabled:cursor-not-allowed text-gray-950 font-bold text-base rounded-lg transition-colors tracking-wide"
        >
          {submitting ? 'Beginning…' : 'Begin Your Journey'}
        </button>
      </div>
    </main>
  );
}

function SliderRow({
  dimension,
  value,
  onChange,
}: {
  dimension: Dimension;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-amber-400 font-semibold text-sm tracking-widest uppercase">
          {dimension.name}
        </h2>
        <span className="text-3xl font-bold text-white tabular-nums">{value}</span>
      </div>
      <p className="text-gray-400 text-sm mb-3">
        Honestly, where is your {dimension.name} life right now?
      </p>
      <input
        type="range"
        min="1"
        max="10"
        step="1"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 rounded-full appearance-none cursor-pointer accent-amber-400 bg-gray-800"
      />
      <div className="flex justify-between text-xs text-gray-600 mt-1 select-none">
        <span>1 — Struggling</span>
        <span>10 — Thriving</span>
      </div>
    </div>
  );
}
