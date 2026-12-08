import React from 'react';
import { ArrowRight, Shield, Truck, Headset, Sparkles } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface HeroBannerProps {
  onExplore: () => void;
  onContact: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ onExplore, onContact }) => {
  const { t } = useTranslation();

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-slate-400/50 text-white p-5 sm:p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_14px_34px_-10px_rgba(0,0,0,0.5)]"
      style={{
        background:
          'linear-gradient(135deg, #161b24 0%, #4b5565 18%, #778394 40%, #98a4b5 52%, #687486 72%, #394250 88%, #151a22 100%)',
      }}
    >
      {/* Brushed metallic silver specular sheen */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(115deg, transparent 15%, rgba(255,255,255,0.12) 42%, rgba(241,245,249,0.26) 50%, rgba(255,255,255,0.1) 56%, transparent 82%)',
        }}
      />
      <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-slate-200/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-20 -left-16 w-48 h-48 rounded-full bg-black/35 blur-2xl pointer-events-none" />

      <div className="relative z-10">
        {/* Top pill badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-slate-300/30 text-slate-100 text-xs font-semibold mb-3 shadow-xs backdrop-blur-sm">
          <Sparkles className="w-3.5 h-3.5 text-sky-300" />
          <span>{t.home.promoBadge}</span>
        </div>

        {/* Headline */}
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight drop-shadow-xs">
          {t.home.promoTitle}
        </h1>

        {/* Subtitle */}
        <p className="mt-2 text-xs sm:text-sm text-slate-200 max-w-md leading-relaxed font-normal">
          {t.home.promoSubtitle}
        </p>

        {/* CTAs */}
        <div className="mt-4 flex items-center gap-2.5 flex-wrap">
          <button
            onClick={onExplore}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold transition-all shadow-lg shadow-brand-500/25 active:scale-95 focus:outline-none"
          >
            <span>{t.home.exploreCatalog}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={onContact}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white border border-slate-300/30 text-xs font-semibold backdrop-blur-sm transition-colors focus:outline-none"
          >
            <Headset className="w-3.5 h-3.5 text-slate-200" />
            <span>{t.contact.hotline}</span>
          </button>
        </div>

        {/* Trust Badges */}
        <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-3 gap-2 text-center sm:text-left">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-white/10 border border-white/15 text-slate-100">
              <Shield className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-white leading-none">
                {t.home.reasons.warranty}
              </div>
              <div className="text-[9px] text-slate-300 hidden sm:block mt-0.5">
                {t.home.reasons.warrantyDesc}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-white/10 border border-white/15 text-slate-100">
              <Truck className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-white leading-none">
                {t.home.reasons.delivery}
              </div>
              <div className="text-[9px] text-slate-300 hidden sm:block mt-0.5">
                {t.home.reasons.deliveryDesc}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-white/10 border border-white/15 text-slate-100">
              <Headset className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-white leading-none">
                {t.home.reasons.support}
              </div>
              <div className="text-[9px] text-slate-300 hidden sm:block mt-0.5">
                {t.home.reasons.supportDesc}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
