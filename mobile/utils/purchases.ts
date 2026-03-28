import { Platform } from "react-native";
import { REVENUECAT_API_KEY } from "@/src/config";

export type PurchasesPackage = {
  identifier: string;
  packageType: string;
  product: { priceString: string; title: string };
};

export type CustomerInfo = {
  entitlements: { active: Record<string, unknown> };
};

let purchasesLoaded = false;
let PurchasesModule: typeof import("react-native-purchases") | null = null;

function loadPurchases(): typeof import("react-native-purchases") | null {
  if (purchasesLoaded) return PurchasesModule;
  purchasesLoaded = true;
  if (Platform.OS === "web" || !REVENUECAT_API_KEY) return null;
  try {
    PurchasesModule = require("react-native-purchases").default;
    return PurchasesModule;
  } catch {
    PurchasesModule = null;
    return null;
  }
}

export function isPurchasesAvailable(): boolean {
  return loadPurchases() !== null;
}

export async function configurePurchases(userId: string | null): Promise<boolean> {
  const Purchases = loadPurchases();
  if (!Purchases) return false;
  try {
    await Purchases.configure({ apiKey: REVENUECAT_API_KEY });
    if (userId) {
      await Purchases.logIn(userId);
    }
    return true;
  } catch {
    return false;
  }
}

export async function getCustomerInfo(): Promise<CustomerInfo | null> {
  const Purchases = loadPurchases();
  if (!Purchases) return null;
  try {
    const info = await Purchases.getCustomerInfo();
    return info as unknown as CustomerInfo;
  } catch {
    return null;
  }
}

let cachedPackages: { display: PurchasesPackage[]; raw: any[] } = { display: [], raw: [] };

export async function getOfferings(): Promise<{ packages: PurchasesPackage[] } | null> {
  const Purchases = loadPurchases();
  if (!Purchases) return null;
  try {
    const offerings = await Purchases.getOfferings();
    const current = offerings.current;
    if (!current?.availablePackages?.length) return { packages: [] };
    const raw = current.availablePackages as any[];
    const display = raw.map((pkg: any) => ({
      identifier: pkg.identifier,
      packageType: pkg.packageType,
      product: {
        priceString: pkg.product?.priceString ?? "",
        title: pkg.product?.title ?? "",
      },
    }));
    cachedPackages = { display, raw };
    return { packages: display };
  } catch {
    return null;
  }
}

export async function purchasePackage(pkg: PurchasesPackage): Promise<boolean> {
  const Purchases = loadPurchases();
  if (!Purchases) return false;
  try {
    const idx = cachedPackages.display.findIndex((x) => x.identifier === pkg.identifier);
    const rawPkg = idx >= 0 ? cachedPackages.raw[idx] : null;
    if (!rawPkg) {
      const off = await getOfferings();
      const i = off?.packages?.findIndex((x) => x.identifier === pkg.identifier) ?? -1;
      if (i >= 0 && cachedPackages.raw[i]) {
        const { customerInfo } = await Purchases.purchasePackage(cachedPackages.raw[i]);
        return (customerInfo as unknown as CustomerInfo).entitlements?.active?.pro != null ||
          (customerInfo as unknown as CustomerInfo).entitlements?.active?.default != null;
      }
      return false;
    }
    const { customerInfo } = await Purchases.purchasePackage(rawPkg);
    return (customerInfo as unknown as CustomerInfo).entitlements?.active?.pro != null ||
      (customerInfo as unknown as CustomerInfo).entitlements?.active?.default != null;
  } catch {
    return false;
  }
}

export async function restorePurchases(): Promise<CustomerInfo | null> {
  const Purchases = loadPurchases();
  if (!Purchases) return null;
  try {
    const info = await Purchases.restorePurchases();
    return info as unknown as CustomerInfo;
  } catch {
    return null;
  }
}

export function hasProEntitlement(info: CustomerInfo | null): boolean {
  if (!info?.entitlements?.active) return false;
  return "pro" in info.entitlements.active || "default" in info.entitlements.active;
}
