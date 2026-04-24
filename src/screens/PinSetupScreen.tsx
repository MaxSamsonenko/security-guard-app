import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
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

export function PinSetupScreen({
  name,
  onSubmit,
  t,
}: {
  name: string;
  onSubmit: (pin: string) => Promise<boolean>;
  t: Translate;
}) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [localError, setLocalError] = useState("");

  const handleSubmit = async () => {
    if (!PIN_REGEX.test(pin)) {
      setLocalError(t("pinErrorFourDigits"));
      return;
    }

    if (pin !== confirmPin) {
      setLocalError(t("pinErrorMismatch"));
      return;
    }

    setLocalError("");
    const saved = await onSubmit(pin);

    if (saved) {
      setPin("");
      setConfirmPin("");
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
          <Text style={styles.sectionTitle}>{t("pinSetupTitle")}</Text>
          <Text style={pinCopyStyle}>{t("pinSetupBody", { name })}</Text>

          <FormField label={t("pinFourDigits")}>
            <TextInput
              keyboardType="number-pad"
              maxLength={4}
              onChangeText={setPin}
              secureTextEntry
              style={[styles.input, pinInputStyle]}
              value={pin}
            />
          </FormField>

          <FormField label={t("pinConfirm")}>
            <TextInput
              keyboardType="number-pad"
              maxLength={4}
              onChangeText={setConfirmPin}
              secureTextEntry
              style={[styles.input, pinInputStyle]}
              value={confirmPin}
            />
          </FormField>

          {localError ? <Text style={styles.formNoticeText}>{localError}</Text> : null}

          <PrimaryButton
            label={t("pinSave")}
            onPress={() => {
              void handleSubmit();
            }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
