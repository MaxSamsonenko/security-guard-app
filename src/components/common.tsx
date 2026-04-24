import type { ReactNode } from "react";
import createIconSet from "@expo/vector-icons/createIconSet";
import { Alert, Pressable, Text, View } from "react-native";

import type { Translate } from "../i18n";
import { styles } from "../styles";
import { theme } from "../theme";
import { formatCheckInTime } from "../utils/format";
import type { GuestRecord, Role } from "../types";

const materialCommunityGlyphMap = require("../icons/materialCommunityGlyphMap.json");
const MaterialCommunityIcons = createIconSet(
  materialCommunityGlyphMap,
  "material-community",
  require("../../assets/fonts/MaterialCommunityIcons.ttf")
);

export function Notice({
  text,
  onDismiss,
  t,
}: {
  text: string;
  onDismiss: () => void;
  t: Translate;
}) {
  if (!text) {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={styles.noticeOverlay}>
      <View style={[styles.notice, styles.shadow]}>
        <View style={styles.noticeBodyWrap}>
          <Text style={styles.noticeText}>{text}</Text>
        </View>
        <Pressable onPress={onDismiss} style={styles.noticeButton}>
          <Text style={styles.noticeButtonText}>{t("ok")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function FormField({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.primaryButton}>
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function AppIcon({
  color = theme.primary,
  name,
  size = 20,
}: {
  color?: string;
  name: string;
  size?: number;
}) {
  return <MaterialCommunityIcons color={color} name={name as never} size={size} />;
}

export function TopBar({
  name,
  onLogout,
  onOpenSettings,
  t,
}: {
  name: string;
  role: Role;
  onLogout: () => void;
  onOpenSettings?: () => void;
  t: Translate;
}) {
  const confirmLogout = () => {
    Alert.alert(t("logoutConfirmTitle"), t("logoutConfirmBody"), [
      {
        style: "cancel",
        text: t("cancel"),
      },
      {
        style: "destructive",
        text: t("logout"),
        onPress: onLogout,
      },
    ]);
  };

  return (
    <View style={[styles.topBar, styles.shadow]}>
      <View style={styles.flexFill}>
        <Text style={styles.topBarName}>{name}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {onOpenSettings ? (
          <Pressable
            accessibilityLabel={t("settings")}
            onPress={onOpenSettings}
            style={[styles.secondaryButton, styles.iconButton]}
          >
            <AppIcon color={theme.primary} name="cog-outline" size={20} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel={t("logout")}
          onPress={confirmLogout}
          style={[styles.secondaryButton, styles.iconButton]}
        >
          <AppIcon color={theme.primary} name="logout" size={20} />
        </Pressable>
      </View>
    </View>
  );
}

export function RoleSelector({
  onChange,
  value,
}: {
  onChange: (value: Role) => void;
  value: Role;
}) {
  return (
    <View style={styles.roleSelector}>
      {(["ADMIN", "GUARD"] as Role[]).map((role) => (
        <Pressable
          key={role}
          onPress={() => onChange(role)}
          style={[styles.roleOption, value === role && styles.roleOptionActive]}
        >
          <Text
            style={[
              styles.roleOptionText,
              value === role && styles.roleOptionTextActive,
            ]}
          >
            {role}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <View
      style={[
        styles.roleBadge,
        role === "ADMIN" ? styles.roleBadgeAdmin : styles.roleBadgeGuard,
      ]}
    >
      <Text
        style={[
          styles.roleBadgeText,
          role === "ADMIN" ? styles.roleBadgeTextAdmin : styles.roleBadgeTextGuard,
        ]}
      >
        {role}
      </Text>
    </View>
  );
}

export function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.miniStat}>
      <Text style={styles.miniStatValue}>{value}</Text>
      <Text style={styles.miniStatLabel}>{label}</Text>
    </View>
  );
}

export function GuestRow({
  eventId,
  guest,
  onToggleArrival,
}: {
  eventId: string;
  guest: GuestRecord;
  onToggleArrival: (eventId: string, guestId: string) => Promise<void>;
}) {
  const arrived = guest.status === "ARRIVED";

  return (
    <View style={styles.rowCard}>
      <View style={styles.flexFill}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowTitle}>{guest.fullName}</Text>
          <View style={styles.uidBadge}>
            <Text style={styles.uidBadgeText}>{guest.uid}</Text>
          </View>
          <View style={[styles.statusPill, arrived ? styles.arrivedPill : styles.pendingPill]}>
            <Text
              style={[
                styles.statusPillText,
                arrived ? styles.arrivedPillText : styles.pendingPillText,
              ]}
            >
              {arrived ? "ARRIVED" : "PENDING"}
            </Text>
          </View>
        </View>
        <Text style={styles.rowSubtle}>
          {[guest.department, guest.roleTitle, guest.mobileNumber]
            .filter((value): value is string => Boolean(value))
            .join(" • ") || "No extra details provided"}
        </Text>
        <Text style={styles.rowMeta}>{formatCheckInTime(guest.checkedInAt)}</Text>
      </View>
      <Pressable
        onPress={() => {
          void onToggleArrival(eventId, guest.id);
        }}
        style={[styles.secondaryButton, arrived && styles.secondaryButtonDanger]}
      >
        <Text
          style={[
            styles.secondaryButtonText,
            arrived && styles.secondaryButtonDangerText,
          ]}
        >
          {arrived ? "Undo" : "Mark arrived"}
        </Text>
      </Pressable>
    </View>
  );
}
