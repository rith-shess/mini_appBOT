import React from 'react';
import { ClipboardList, RotateCcw, ShoppingBag, Package, Calendar } from 'lucide-react';
import { Order, Product } from '../types';
import { useTranslation } from '../hooks/useTranslation';
import { useCart } from '../hooks/useCart';
import { useTelegram } from '../hooks/useTelegram';
import { formatUSD } from '../utils/formatters';

interface OrderHistoryPageProps {
  orders: Order[];
  products: Product[];
  onBrowseProducts: () => void;
  onGoToCart: () => void;
}

export const OrderHistoryPage: React.FC<OrderHistoryPageProps> = ({
  orders,
  products,
  onBrowseProducts,
  onGoToCart,
}) => {
  const { t, language } = useTranslation();
  const { addToCart } = useCart();
  const { triggerHaptic } = useTelegram();

  const handleReorder = (order: Order) => {
    triggerHaptic('medium');
    for (const item of order.items || []) {
      const latest = products.find((p) => p.id === item.product.id) || item.product;
      addToCart(latest, item.quantity || 1, { color: item.selectedColor, size: item.selectedSize });
    }
    onGoToCart();
  };

  if (orders.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 pb-20">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-4">
          <ClipboardList className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-extrabold text-navy-900">{t.orderHistory.emptyTitle}</h2>
        <p className="text-xs sm:text-sm text-slate-500 max-w-xs mt-1.5 leading-relaxed">
          {t.orderHistory.emptySubtitle}
        </p>
        <button
          onClick={() => {
            triggerHaptic('light');
            onBrowseProducts();
          }}
          className="mt-5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-95 flex items-center gap-2"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>{t.orderHistory.browseProducts}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28 max-w-3xl mx-auto">
      <div>
        <h1 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight">
          {t.orderHistory.title}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{t.orderHistory.subtitle}</p>
      </div>

      <div className="space-y-3">
        {orders.map((order) => {
          const itemCount = (order.items || []).reduce((sum, i) => sum + (i.quantity || 1), 0);
          const dateLabel = order.createdAt
            ? new Date(order.createdAt).toLocaleDateString(undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : '';

          return (
            <div
              key={order.id || order.orderNumber}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3"
            >
              {/* Header row */}
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-navy-900 font-mono">
                    #{order.orderNumber}
                  </div>
                  {dateLabel && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
                      <Calendar className="w-3 h-3" />
                      <span>{dateLabel}</span>
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-sm sm:text-base font-black text-brand-600">
                    {formatUSD(Number(order.totalAmount || 0))}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {itemCount} {t.orderHistory.itemsLabel}
                  </div>
                </div>
              </div>

              {/* Items preview */}
              <div className="space-y-2">
                {(order.items || []).map((item, idx) => {
                  const name = item.product?.name?.[language] || item.product?.name?.en || 'Item';
                  const img = item.product?.imageUrl;
                  return (
                    <div key={`${item.product?.id || idx}-${idx}`} className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200/70 overflow-hidden shrink-0 flex items-center justify-center">
                        {img ? (
                          <img src={img} alt={name} className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-navy-900 truncate">{name}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.quantity} × {formatUSD(Number(item.product?.price || 0))}
                          {(item.selectedColor || item.selectedSize) && (
                            <span className="ml-1.5 text-slate-400">
                              ({[item.selectedColor, item.selectedSize ? `Size: ${item.selectedSize}` : ''].filter(Boolean).join(', ')})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer / Reorder */}
              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                <div className="text-[11px] text-slate-500 truncate max-w-[65%]">
                  {order.deliveryMethod || ''}
                </div>
                <button
                  onClick={() => handleReorder(order)}
                  className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.orderHistory.reorder}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
