import { useState, useEffect, useCallback, createContext, useContext, ReactNode, useMemo } from 'react';
import { CartItem, Product } from '../types';

interface CartVariant {
  color?: string;
  size?: string;
}

interface CartContextType {
  items: CartItem[];
  addToCart: (product: Product, quantity?: number, variant?: CartVariant) => void;
  updateQuantity: (productId: string, quantity: number, variant?: CartVariant) => void;
  removeFromCart: (productId: string, variant?: CartVariant) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
}

const CartContext = createContext<CartContextType | null>(null);

const CART_STORAGE_KEY = 'info_pos_cart_items';

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.warn('Failed to save cart to localStorage:', e);
    }
  }, [items]);

  const sameLine = (item: CartItem, productId: string, variant?: CartVariant) => {
    if (item.product.id !== productId) return false;
    if (!variant) return true;
    return (item.selectedColor || '') === (variant.color || '') && (item.selectedSize || '') === (variant.size || '');
  };

  const addToCart = useCallback((product: Product, quantity = 1, variant?: CartVariant) => {
    const color = variant?.color || product.colors?.[0];
    const size = variant?.size || product.sizes?.[0];
    setItems((prev) => {
      const existingIndex = prev.findIndex(
        (item) =>
          item.product.id === product.id &&
          (item.selectedColor || '') === (color || '') &&
          (item.selectedSize || '') === (size || '')
      );
      if (existingIndex > -1) {
        const next = [...prev];
        const newQty = next[existingIndex].quantity + quantity;
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: newQty > 99 ? 99 : newQty,
        };
        return next;
      }
      return [
        ...prev,
        {
          product,
          quantity,
          ...(color ? { selectedColor: color } : {}),
          ...(size ? { selectedSize: size } : {}),
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number, variant?: CartVariant) => {
    setItems((prev) => {
      if (quantity <= 0) {
        return prev.filter((item) => !sameLine(item, productId, variant));
      }
      return prev.map((item) =>
        sameLine(item, productId, variant)
          ? { ...item, quantity: Math.min(99, Math.max(1, quantity)) }
          : item
      );
    });
  }, []);

  const removeFromCart = useCallback((productId: string, variant?: CartVariant) => {
    setItems((prev) => prev.filter((item) => !sameLine(item, productId, variant)));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalItems = useMemo(() => {
    return items.reduce((sum, item) => sum + item.quantity, 0);
  }, [items]);

  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  }, [items]);

  // Free delivery nationwide promotion
  const deliveryFee = 0;

  const totalAmount = useMemo(() => {
    return subtotal + deliveryFee;
  }, [subtotal, deliveryFee]);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        totalItems,
        subtotal,
        deliveryFee,
        totalAmount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
