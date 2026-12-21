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
  Tag,
  Laptop,
  Tablet,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { ScannerGunIcon } from '../common/ScannerGunIcon';

interface HeroBannerProps {
  onExplore: () => void;
  onContact: () => void;
}

const BANNER_ICONS = [
  { key: 'pos', Icon: Monitor, colored: false },
  { key: 'scanner', Icon: ScannerGunIcon, colored: true },
  { key: 'receipt', Icon: Receipt, colored: false },
  { key: 'drawer', Icon: Layers, colored: false },
  { key: 'printer', Icon: Printer, colored: false },
  { key: 'label', Icon: Tag, colored: false },
  { key: 'pc', Icon: Laptop, colored: false },
  { key: 'tablet', Icon: Tablet, colored: false },
];

export const HeroBanner: React.FC<HeroBannerProps> = ({ onExplore, onContact }) => {
  const { t } = useTranslation();

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-yellow-300/60 text-white p-5 sm:p-7 shadow-[inset_0_1px_0_rgba(255,252,220,0.6),0_14px_34px_-10px_rgba(161,98,7,0.45)]"
      style={{
        background:
          'linear-gradient(125deg, #facc15 0%, #eab308 28%, #ca8a04 56%, #eab308 80%, #fde047 100%)',
      }}
    >
      {/* Brushed metallic gold diagonal sheen */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(115deg, transparent 15%, rgba(255,251,220,0.18) 42%, rgba(254,249,195,0.32) 50%, rgba(255,251,220,0.14) 56%, transparent 82%)',
        }}
      />
      <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-yellow-100/25 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-20 -left-16 w-48 h-48 rounded-full bg-amber-900/25 blur-2xl pointer-events-none" />

      <div className="relative z-10">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          {/* Left: Badge, Headline, Subtitle, CTAs */}
          <div className="flex-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-950/15 border border-amber-950/10 text-white text-xs font-semibold mb-3 shadow-xs backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5 text-yellow-100" />
              <span>{t.home.promoBadge}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight drop-shadow-sm">
              {t.home.promoTitle}
            </h1>

            <p className="mt-2 text-xs sm:text-sm text-amber-50/95 max-w-md leading-relaxed font-normal drop-shadow-xs">
              {t.home.promoSubtitle}
            </p>

            <div className="mt-4 flex items-center gap-2.5 flex-wrap">
              <button
                onClick={onExplore}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all shadow-lg shadow-black/15 active:scale-95 focus:outline-none"
              >
                <span>{t.home.exploreCatalog}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onContact}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/45 text-xs font-semibold backdrop-blur-sm transition-colors focus:outline-none"
              >
                <Headset className="w-3.5 h-3.5 text-white" />
                <span>{t.contact.hotline}</span>
              </button>
            </div>
          </div>

          {/* Right: 4x2 Hardware Icon Grid (clean tiles, no labels) */}
          <div className="grid grid-cols-4 gap-3 sm:gap-3.5 shrink-0 self-start md:self-center">
            {BANNER_ICONS.map(({ key, Icon, colored }) => (
              <div
                key={key}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-950/10 border border-amber-950/10 backdrop-blur-xs flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
              >
                <Icon className={colored ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-6 h-6 sm:w-7 sm:h-7 text-amber-950/75 stroke-[1.8]'} />
              </div>
            ))}
          </div>
        </div>

        {/* Trust Badges */}
        <div className="mt-5 pt-4 border-t border-amber-950/15 grid grid-cols-3 gap-2 text-center sm:text-left">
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
