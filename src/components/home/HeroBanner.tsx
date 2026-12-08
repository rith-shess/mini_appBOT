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
      className="relative overflow-hidden rounded-3xl border border-slate-200/90 text-navy-900 p-5 sm:p-7 shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_12px_32px_-12px_rgba(15,23,42,0.12)]"
      style={{
        background:
          'radial-gradient(ellipse 75% 65% at 50% 42%, #ffffff 0%, #f1f5f9 48%, #dde3ec 100%)',
      }}
    >
      {/* Clean studio center light & cool frosted satin edge sheen */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(135deg, rgba(203,213,225,0.28) 0%, rgba(255,255,255,0.65) 50%, rgba(186,198,214,0.32) 100%)',
        }}
      />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-56 rounded-full bg-white/80 blur-3xl pointer-events-none" />

      <div className="relative z-10">
        {/* Top pill badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-slate-300/70 text-brand-700 text-xs font-semibold mb-3 shadow-xs backdrop-blur-sm">
          <Sparkles className="w-3.5 h-3.5 text-brand-600" />
          <span>{t.home.promoBadge}</span>
        </div>

        {/* Headline */}
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-navy-900 leading-tight">
          {t.home.promoTitle}
        </h1>

        {/* Subtitle */}
        <p className="mt-2 text-xs sm:text-sm text-slate-600 max-w-md leading-relaxed font-normal">
          {t.home.promoSubtitle}
        </p>

        {/* CTAs */}
        <div className="mt-4 flex items-center gap-2.5 flex-wrap">
          <button
            onClick={onExplore}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all shadow-md active:scale-95 focus:outline-none"
          >
            <span>{t.home.exploreCatalog}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={onContact}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/80 hover:bg-white text-navy-900 border border-slate-300/80 text-xs font-semibold shadow-xs backdrop-blur-sm transition-colors focus:outline-none"
          >
            <Headset className="w-3.5 h-3.5 text-brand-600" />
            <span>{t.contact.hotline}</span>
          </button>
        </div>

        {/* Trust Badges */}
        <div className="mt-5 pt-4 border-t border-slate-300/60 grid grid-cols-3 gap-2 text-center sm:text-left">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-white/85 border border-slate-200/80 text-brand-600 shadow-xs">
              <Shield className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-navy-900 leading-none">
                {t.home.reasons.warranty}
              </div>
              <div className="text-[9px] text-slate-500 hidden sm:block mt-0.5">
                {t.home.reasons.warrantyDesc}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-white/85 border border-slate-200/80 text-brand-600 shadow-xs">
              <Truck className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-navy-900 leading-none">
                {t.home.reasons.delivery}
              </div>
              <div className="text-[9px] text-slate-500 hidden sm:block mt-0.5">
                {t.home.reasons.deliveryDesc}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-white/85 border border-slate-200/80 text-brand-600 shadow-xs">
              <Headset className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-navy-900 leading-none">
                {t.home.reasons.support}
              </div>
              <div className="text-[9px] text-slate-500 hidden sm:block mt-0.5">
                {t.home.reasons.supportDesc}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
