import React, { createContext, useContext, useMemo, useState } from "react";

export type CartItem = {
  id: string;
  title: string;
  price: string;
  image: string;
  createdAt: number;
};

type CartContextValue = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "createdAt">) => void;
  removeItem: (id: string) => void;
  clear: () => void;
  replaceItems: (items: CartItem[]) => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  const addItem = (item: Omit<CartItem, "createdAt">) => {
    setItems((prev) => [{ ...item, createdAt: Date.now() }, ...prev].slice(0, 30));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
  };

  const clear = () => {
    setItems([]);
  };

  const replaceItems = (next: CartItem[]) => {
    setItems(Array.isArray(next) ? next.slice(0, 30) : []);
  };

  const value = useMemo(
    () => ({
      items,
      addItem,
      removeItem,
      clear,
      replaceItems,
    }),
    [items]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider.");
  }
  return context;
}
