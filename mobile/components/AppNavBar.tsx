import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
  Modal,
  Pressable,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { AppTheme } from "@/constants/theme";

const t = AppTheme.dark;

type NavItem = { route: string; label: string; icon: keyof typeof Ionicons.glyphMap };

const MAIN_LINKS: NavItem[] = [
  { route: "/", label: "Home", icon: "home-outline" },
  { route: "/cart", label: "Cart", icon: "bag-handle-outline" },
  { route: "/lookbook", label: "Lookbook", icon: "images-outline" },
  { route: "/pro", label: "Pro", icon: "sparkles-outline" },
];

const MENU_LINKS: NavItem[] = [
  { route: "/settings", label: "Settings", icon: "settings-outline" },
  { route: "/help", label: "Help", icon: "help-circle-outline" },
  { route: "/contact-us", label: "Contact", icon: "mail-outline" },
  { route: "/profile", label: "Profile", icon: "person-outline" },
  { route: "/body-id", label: "Body ID", icon: "body-outline" },
  { route: "/tutorial", label: "Tutorial", icon: "school-outline" },
  { route: "/faq", label: "FAQ", icon: "chatbubble-ellipses-outline" },
  { route: "/privacy", label: "Privacy", icon: "shield-outline" },
  { route: "/terms", label: "Terms", icon: "document-text-outline" },
];

function NavLink({
  item,
  isActive,
  onPress,
  compact,
}: {
  item: NavItem;
  isActive: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.navLink, isActive && styles.navLinkActive]}
      accessibilityLabel={item.label}
      accessibilityRole="button"
    >
      <Ionicons
        name={item.icon as any}
        size={compact ? 18 : 20}
        color={isActive ? t.primary : t.textMuted}
      />
      {!compact && <Text style={[styles.navLinkText, isActive && styles.navLinkTextActive]}>{item.label}</Text>}
    </TouchableOpacity>
  );
}

export default function AppNavBar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [menuOpen, setMenuOpen] = useState(false);
  const isDesktop = width >= 768;

  const raw = String(pathname ?? "");
  const current = !raw || raw === "/" || raw === "index" ? "/" : raw.startsWith("/") ? raw : `/${raw}`;

  const go = (route: string) => {
    const r = route === "Home" ? "/" : route.startsWith("/") ? route : `/${route}`;
    setMenuOpen(false);
    router.push(r as any);
  };

  return (
    <View style={styles.bar}>
      <TouchableOpacity
        onPress={() => go("/")}
        style={styles.logoWrap}
        accessibilityLabel="Aestha home"
      >
        <Text style={styles.logo}>A E S T H A</Text>
      </TouchableOpacity>

      {isDesktop ? (
        <View style={styles.desktopNav}>
          {MAIN_LINKS.map((item) => {
            const routePath = item.route;
            const isActive = current === routePath;
            return (
              <NavLink
                key={item.route}
                item={item}
                isActive={!!isActive}
                onPress={() => go(item.route)}
              />
            );
          })}
          <TouchableOpacity
            onPress={() => setMenuOpen(true)}
            style={styles.menuTrigger}
            accessibilityLabel="Open menu"
          >
            <Ionicons name="menu-outline" size={22} color={t.textMuted} />
            <Text style={styles.menuTriggerText}>More</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.mobileRow}>
          <TouchableOpacity onPress={() => go("/cart")} style={styles.iconBtn}>
            <Ionicons name="bag-handle-outline" size={22} color={t.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMenuOpen(true)} style={styles.iconBtn} accessibilityLabel="Open menu">
            <Ionicons name="menu-outline" size={24} color={t.text} />
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity
        onPress={() => go(user ? "/profile" : "/login")}
        style={styles.profileBtn}
        accessibilityLabel={user ? "Profile" : "Log in"}
      >
        <Ionicons
          name={user ? "person-circle" : "person-circle-outline"}
          size={26}
          color={user ? t.primary : t.text}
        />
      </TouchableOpacity>

      <Modal visible={menuOpen} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Menu</Text>
              <TouchableOpacity onPress={() => setMenuOpen(false)} hitSlop={12}>
                <Ionicons name="close" size={24} color={t.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {MAIN_LINKS.filter((l) => l.route !== "/").map((item) => (
                <TouchableOpacity
                  key={item.route}
                  style={styles.menuRow}
                  onPress={() => {
                    go(item.route);
                  }}
                >
                  <Ionicons name={item.icon as any} size={20} color={t.textMuted} />
                  <Text style={styles.menuRowText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
              <View style={styles.menuDivider} />
              {MENU_LINKS.map((item) => (
                <TouchableOpacity
                  key={item.route}
                  style={styles.menuRow}
                  onPress={() => go(item.route)}
                >
                  <Ionicons name={item.icon as any} size={20} color={t.textMuted} />
                  <Text style={styles.menuRowText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "web" ? 12 : 48,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: t.borderSoft,
    backgroundColor: t.bg,
  },
  logoWrap: {
    marginRight: 8,
  },
  logo: {
    color: t.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 4,
  },
  desktopNav: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  navLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: AppTheme.radius.sm,
  },
  navLinkActive: {
    backgroundColor: "rgba(169, 144, 255, 0.15)",
  },
  navLinkText: {
    color: t.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  navLinkTextActive: {
    color: t.primary,
  },
  menuTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  menuTriggerText: {
    color: t.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  mobileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    padding: 8,
  },
  profileBtn: {
    padding: 4,
    marginLeft: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: t.surface,
    borderTopLeftRadius: AppTheme.radius.lg,
    borderTopRightRadius: AppTheme.radius.lg,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: t.borderSoft,
  },
  modalTitle: {
    color: t.text,
    fontSize: 18,
    fontWeight: "700",
  },
  modalScroll: {
    padding: 16,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
  },
  menuRowText: {
    color: t.text,
    fontSize: 15,
  },
  menuDivider: {
    height: 1,
    backgroundColor: t.borderSoft,
    marginVertical: 8,
  },
});
