import React, { useState } from 'react';
import { ShoppingCart, Check, Star, ShieldCheck } from 'lucide-react';
import { Product } from '../../types';
import { formatUSD } from '../../utils/formatters';
import { useTranslation } from '../../hooks/useTranslation';
import { useCart } from '../../hooks/useCart';
import { useTelegram } from '../../hooks/useTelegram';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect }) => {
  const { language, t } = useTranslation();
  const { addToCart } = useCart();
  const { triggerHaptic } = useTelegram();
  const [justAdded, setJustAdded] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  const productName = product.name[language] || product.name.en;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    addToCart(product, 1);
    triggerHaptic('medium');
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <div
      onClick={() => onSelect(product)}
      style={{
        background: 'linear-gradient(155deg, #f4f7fb 0%, #e5eaf1 52%, #d3dbe5 100%)',
      }}
      className="group rounded-3xl border border-slate-400/70 p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_10px_-2px_rgba(15,23,42,0.08)] hover:shadow-card hover:border-slate-500 transition-all duration-200 overflow-hidden flex flex-col cursor-pointer active:scale-[0.985]"
    >
      {/* Framed Rounded Product Image */}
      <div className="relative aspect-[4/3] w-full rounded-2xl bg-white overflow-hidden border border-slate-300/60">
        {/* Placeholder skeleton before load */}
        {!imageLoaded && !imageError && (
          <div className="absolute inset-0 bg-slate-200 animate-pulse"></div>
        )}

        <img
          src={
            imageError
              ? `https://placehold.co/600x450/0f172a/ffffff?text=${encodeURIComponent(product.sku)}`
              : product.imageUrl
          }
          alt={productName}
          loading="lazy"
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageError(true)}
          className={`w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-300 ${
            imageLoaded || imageError ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Top-left Pill Badges (like reference) */}
        <div className="absolute top-2 left-2 flex flex-col gap-1 items-start">
          {product.isFeatured && (
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100/95 backdrop-blur-xs text-navy-900 text-[10px] font-bold tracking-wider uppercase shadow-xs border border-slate-300/70">
              Featured
            </span>
          )}
          {product.isLatest && (
            <span className="px-2.5 py-0.5 rounded-full bg-brand-600/95 text-white text-[10px] font-bold tracking-wider uppercase shadow-xs">
              New
            </span>
          )}
        </div>

        {/* Bottom-right Dark Pill Badge (like reference) */}
        <div className="absolute bottom-2 right-2">
          {product.isAvailable ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-navy-900/75 backdrop-blur-xs text-white text-[10px] font-semibold shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              {t.common.inStock}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-900/80 backdrop-blur-xs text-white text-[10px] font-semibold shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-red-300"></span>
              {t.common.outOfStock}
            </span>
          )}
        </div>
      </div>

      {/* Product Content Details */}
      <div className="px-1 pt-2.5 pb-1 flex-1 flex flex-col justify-between">
        <div>
          {/* Product Name */}
          <h3 className="text-sm font-bold text-navy-900 leading-snug line-clamp-2 group-hover:text-brand-700 transition-colors">
            {productName}
          </h3>

          {/* SKU, Warranty & Rating */}
          <div className="flex items-center justify-between text-[11px] text-slate-600 mt-1 gap-1">
            <span className="font-mono font-medium truncate">{product.sku}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {product.warrantyPeriod && (
                <span className="flex items-center gap-0.5 text-brand-700 text-[10px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  {product.warrantyPeriod}
                </span>
              )}
              {product.rating && (
                <span className="flex items-center gap-0.5 text-amber-600 font-semibold text-[10px]">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  {product.rating.toFixed(1)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Price & Action Button */}
        <div className="mt-2.5 pt-2 border-t border-slate-300/75 flex items-center justify-between gap-1.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5 truncate">
              <span className="text-base font-extrabold text-navy-900 tracking-tight">
                {formatUSD(product.price)}
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="text-[11px] text-slate-500 line-through">
                  {formatUSD(product.originalPrice)}
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-500 block font-medium truncate">USD Cash / KHQR</span>
          </div>

          {/* Compact Cart Button */}
          <button
            onClick={handleQuickAdd}
            disabled={!product.isAvailable}
            className={`w-7.5 h-7.5 rounded-lg flex items-center justify-center transition-all focus:outline-none active:scale-90 shrink-0 ${
              justAdded
                ? 'bg-emerald-600 text-white'
                : !product.isAvailable
                ? 'bg-slate-200/80 text-slate-400 border border-slate-300 cursor-not-allowed'
                : 'bg-white/90 hover:bg-brand-600 text-brand-600 hover:text-white border border-slate-300 hover:border-brand-600 shadow-xs'
            }`}
            title={t.common.addToCart}
          >
            {justAdded ? (
              <Check className="w-3.5 h-3.5 stroke-[2.5] animate-in zoom-in-75" />
            ) : (
              <ShoppingCart className="w-3.5 h-3.5 stroke-[2]" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
