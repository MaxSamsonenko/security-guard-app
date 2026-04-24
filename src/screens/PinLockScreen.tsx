import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { FormField, PrimaryButton } from "../components/common";
import type { Translate } from "../i18n";
import { styles } from "../styles";

const PIN_REGEX = /^\d{4}$/;
const keyboardBehavior = Platform.OS === "ios" ? "padding" : "height";
const pinCardStyle = {
  alignSelf: "center" as const,
  maxWidth: 460,
  width: "100%" as const,
};
const pinCopyStyle = {
  color: "#5A6A60",
  fontSize: 14,
  lineHeight: 21,
};
const pinInputStyle = {
  fontSize: 26,
  fontWeight: "800" as const,
  letterSpacing: 10,
  textAlign: "center" as const,
};

export function PinLockScreen({
  name,
  onLogout,
  onUnlock,
  t,
}: {
  name: string;
  onLogout: () => void;
  onUnlock: (pin: string) => Promise<boolean>;
  t: Translate;
}) {
  const [pin, setPin] = useState("");
  const [localError, setLocalError] = useState("");

  const handleUnlock = async () => {
    if (!PIN_REGEX.test(pin)) {
      setLocalError(t("pinErrorUnlockRequired"));
      return;
    }

    setLocalError("");
    const unlocked = await onUnlock(pin);

    if (unlocked) {
      setPin("");
    }
  };

  return (
    <KeyboardAvoidingView behavior={keyboardBehavior} style={styles.flexFill}>
      <ScrollView
        contentContainerStyle={styles.centeredScreen}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.startupLogoWrap}>
          <Image
            accessibilityLabel="Security Guard App logo"
            resizeMode="contain"
            source={require("../../assets/icon.png")}
            style={styles.startupLogo}
          />
        </View>

        <View style={[styles.card, styles.shadow, pinCardStyle]}>
          <Text style={styles.sectionTitle}>{t("pinLockTitle")}</Text>
          <Text style={pinCopyStyle}>{t("pinLockBody", { name })}</Text>

          <FormField label={t("pinField")}>
            <TextInput
              keyboardType="number-pad"
              maxLength={4}
              onChangeText={setPin}
              secureTextEntry
              style={[styles.input, pinInputStyle]}
              value={pin}
            />
          </FormField>

          {localError ? <Text style={styles.formNoticeText}>{localError}</Text> : null}

          <PrimaryButton
            label={t("pinUnlock")}
            onPress={() => {
              void handleUnlock();
            }}
          />
          <Pressable onPress={onLogout} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>{t("signOutInstead")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
