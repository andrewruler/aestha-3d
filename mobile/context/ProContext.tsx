import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { BACKEND_URL } from "@/src/config";
import { useAuth } from "@/context/AuthContext";
import {
  configurePurchases,
  getCustomerInfo,
  getOfferings,
  hasProEntitlement,
  purchasePackage,
  restorePurchases as rcRestore,
  type PurchasesPackage,
} from "@/utils/purchases";

type ProContextValue = {
  isPro: boolean;
  isLoading: boolean;
  error: string | null;
  offerings: PurchasesPackage[] | null;
  purchasePackage: (pkg: PurchasesPackage) => Promise<boolean>;
  restorePurchases: () => Promise<void>;
  checkSubscription: () => Promise<void>;
};

const ProContext = React.createContext<ProContextValue | undefined>(undefined);

export function ProProvider({ children }: { children: React.ReactNode }) {
  const { user, accessToken } = useAuth();
  const [isPro, setIsPro] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offerings, setOfferings] = useState<PurchasesPackage[] | null>(null);

  const checkSubscription = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      if (Platform.OS !== "web" && user?.id) {
        const info = await getCustomerInfo();
        if (info !== undefined && info !== null) {
          const rcPro = hasProEntitlement(info);
          if (rcPro) {
            setIsPro(true);
            setIsLoading(false);
            return;
          }
        }
        const off = await getOfferings();
        if (off) setOfferings(off.packages);
      }
      if (user && accessToken && BACKEND_URL) {
        const response = await fetch(`${BACKEND_URL}/me/subscription`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
        });
        const raw = await response.text();
        const data = raw ? JSON.parse(raw) : {};
        if (response.ok && data?.active === true) {
          setIsPro(true);
          setIsLoading(false);
          return;
        }
      }
      setIsPro(false);
    } catch {
      setError("Could not load subscription status.");
      setIsPro(false);
    } finally {
      setIsLoading(false);
    }
  }, [user, accessToken]);

  const restorePurchases = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const info = await rcRestore();
      if (info && hasProEntitlement(info)) {
        setIsPro(true);
        setIsLoading(false);
        return;
      }
      await checkSubscription();
    } catch {
      await checkSubscription();
    } finally {
      setIsLoading(false);
    }
  }, [checkSubscription]);

  const purchasePackageAsync = useCallback(
    async (pkg: PurchasesPackage): Promise<boolean> => {
      setError(null);
      setIsLoading(true);
      try {
        const success = await purchasePackage(pkg);
        if (success) {
          setIsPro(true);
          return true;
        }
        await checkSubscription();
        return false;
      } catch (e) {
        setError(String(e));
        await checkSubscription();
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [checkSubscription]
  );

  useEffect(() => {
    if (user?.id && Platform.OS !== "web") {
      configurePurchases(user.id).then(() => checkSubscription());
    } else {
      checkSubscription();
    }
  }, [user?.id, checkSubscription]);

  const value = useMemo(
    () => ({
      isPro,
      isLoading,
      error,
      offerings,
      purchasePackage: purchasePackageAsync,
      restorePurchases,
      checkSubscription,
    }),
    [isPro, isLoading, error, offerings, purchasePackageAsync, restorePurchases, checkSubscription]
  );

  return <ProContext.Provider value={value}>{children}</ProContext.Provider>;
}

export function usePro() {
  const context = useContext(ProContext);
  if (!context) {
    throw new Error("usePro must be used within ProProvider.");
  }
  return context;
}