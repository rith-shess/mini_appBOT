import React from 'react';
import {
  ArrowRight,
  Shield,
  Truck,
  Headset,
  Sparkles,
  Monitor,
  Receipt,
  Layers,
  Printer,
  Laptop,
  Tablet,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { ScannerGunIcon } from '../common/ScannerGunIcon';

interface HeroBannerProps {
  onExplore: () => void;
  onContact: () => void;
}

const HARDWARE_ICONS = [
  { label: 'POS', Icon: Monitor },
  { label: 'Scanner', Icon: ScannerGunIcon },
  { label: 'Receipt', Icon: Receipt },
  { label: 'Cash Drawer', Icon: Layers },
  { label: 'Printer', Icon: Printer },
  { label: 'PC', Icon: Laptop },
  { label: 'Tablet', Icon: Tablet },
];

export const HeroBanner: React.FC<HeroBannerProps> = ({ onExplore, onContact }) => {
  const { t } = useTranslation();

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-amber-300/60 text-white p-5 sm:p-7 shadow-[inset_0_1px_0_rgba(255,250,210,0.55),0_14px_34px_-10px_rgba(133,77,14,0.45)]"
      style={{
        background:
          'linear-gradient(95deg, #eab308 0%, #ca8a04 25%, #8f5706 50%, #ca8a04 75%, #eab308 100%)',
      }}
    >
      {/* Brushed metallic gold specular sheen */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(115deg, transparent 15%, rgba(255,251,220,0.16) 42%, rgba(254,240,138,0.28) 50%, rgba(255,251,220,0.12) 56%, transparent 82%)',
        }}
      />
      <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-yellow-200/25 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-20 -left-16 w-48 h-48 rounded-full bg-amber-950/35 blur-2xl pointer-events-none" />

      <div className="relative z-10">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          {/* Left: Badge, Headline, Subtitle, CTAs */}
          <div className="flex-1 min-w-0">
            {/* Top pill badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/20 border border-amber-200/40 text-amber-50 text-xs font-semibold mb-3 shadow-xs backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5 text-yellow-200" />
              <span>{t.home.promoBadge}</span>
            </div>

            {/* Headline */}
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight drop-shadow-sm">
              {t.home.promoTitle}
            </h1>

            {/* Subtitle */}
            <p className="mt-2 text-xs sm:text-sm text-amber-50/95 max-w-md leading-relaxed font-normal drop-shadow-xs">
              {t.home.promoSubtitle}
            </p>

            {/* CTAs */}
            <div className="mt-4 flex items-center gap-2.5 flex-wrap">
              <button
                onClick={onExplore}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all shadow-lg shadow-black/20 active:scale-95 focus:outline-none"
              >
                <span>{t.home.exploreCatalog}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onContact}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black/20 hover:bg-black/30 text-white border border-amber-200/40 text-xs font-semibold backdrop-blur-sm transition-colors focus:outline-none"
              >
                <Headset className="w-3.5 h-3.5 text-amber-100" />
                <span>{t.contact.hotline}</span>
              </button>
            </div>
          </div>

          {/* Right: Hardware Icons Showcase */}
          <div className="grid grid-cols-4 sm:grid-cols-7 md:grid-cols-4 gap-2 md:w-[272px] shrink-0">
            {HARDWARE_ICONS.map(({ label, Icon }) => (
              <div
                key={label}
                className="flex flex-col items-center justify-center gap-1 p-2 rounded-2xl bg-black/20 border border-amber-200/35 backdrop-blur-sm shadow-xs"
              >
                <Icon className="w-5 h-5 text-white" />
                <span className="text-[9px] font-bold text-amber-50 text-center leading-tight">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Trust Badges */}
        <div className="mt-5 pt-4 border-t border-amber-200/25 grid grid-cols-3 gap-2 text-center sm:text-left">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-black/20 border border-amber-200/25 text-amber-50">
              <Shield className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-white leading-none">
                {t.home.reasons.warranty}
              </div>
              <div className="text-[9px] text-amber-100/90 hidden sm:block mt-0.5">
                {t.home.reasons.warrantyDesc}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-black/20 border border-amber-200/25 text-amber-50">
              <Truck className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-white leading-none">
                {t.home.reasons.delivery}
              </div>
              <div className="text-[9px] text-amber-100/90 hidden sm:block mt-0.5">
                {t.home.reasons.deliveryDesc}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1 sm:gap-2">
            <div className="p-1.5 rounded-lg bg-black/20 border border-amber-200/25 text-amber-50">
              <Headset className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-white leading-none">
                {t.home.reasons.support}
              </div>
              <div className="text-[9px] text-amber-100/90 hidden sm:block mt-0.5">
                {t.home.reasons.supportDesc}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
