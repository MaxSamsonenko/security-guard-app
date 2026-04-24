import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import type { AppLanguage, Translate } from "../i18n";
import { styles } from "../styles";
import { AppIcon, FormField, PrimaryButton } from "./common";

const PIN_REGEX = /^\d{4}$/;
const keyboardBehavior = Platform.OS === "ios" ? "padding" : "height";
const pinInputStyle = {
  fontSize: 26,
  fontWeight: "800" as const,
  letterSpacing: 10,
  textAlign: "center" as const,
};

export function AppSettingsModal({
  visible,
  hasPin,
  language,
  onChangeLanguage,
  onClose,
  onSavePin,
  t,
}: {
  visible: boolean;
  hasPin: boolean;
  language: AppLanguage;
  onChangeLanguage: (language: AppLanguage) => void;
  onClose: () => void;
  onSavePin: (currentPin: string, nextPin: string) => Promise<boolean>;
  t: Translate;
}) {
  const [currentPin, setCurrentPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!visible) {
      return;
    }

    setCurrentPin("");
    setNextPin("");
    setConfirmPin("");
    setLocalError("");
  }, [visible, hasPin, language]);

  const handleSave = async () => {
    if (hasPin && !PIN_REGEX.test(currentPin)) {
      setLocalError(t("pinErrorCurrentRequired"));
      return;
    }

    if (!PIN_REGEX.test(nextPin)) {
      setLocalError(t("pinErrorNewRequired"));
      return;
    }

    if (nextPin !== confirmPin) {
      setLocalError(t("pinErrorMismatch"));
      return;
    }

    setLocalError("");
    const saved = await onSavePin(currentPin, nextPin);

    if (saved) {
      onClose();
    }
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <KeyboardAvoidingView behavior={keyboardBehavior} style={styles.modalOverlay}>
        <View style={[styles.modalCard, styles.shadow]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{t("settingsTitle")}</Text>
            <Pressable
              accessibilityLabel={t("close")}
              onPress={onClose}
              style={[styles.secondaryButton, styles.iconButton]}
            >
              <AppIcon name="close" size={20} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <View style={styles.accountSection}>
              <Text style={styles.accountSectionTitle}>{t("settingsLanguage")}</Text>
              <Text style={styles.helperText}>{t("settingsLanguageHelp")}</Text>
              <View style={styles.roleSelector}>
                {([
                  { key: "en" as const, label: t("languageEnglish") },
                  { key: "uk" as const, label: t("languageUkrainian") },
                ]).map((option) => (
                  <Pressable
                    key={option.key}
                    onPress={() => onChangeLanguage(option.key)}
                    style={[
                      styles.roleOption,
                      language === option.key && styles.roleOptionActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.roleOptionText,
                        language === option.key && styles.roleOptionTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.accountSection}>
              <Text style={styles.accountSectionTitle}>{t("settingsPinTitle")}</Text>
              <Text style={styles.helperText}>{t("settingsPinHelp")}</Text>

              {hasPin ? (
                <FormField label={t("pinCurrent")}>
                  <TextInput
                    keyboardType="number-pad"
                    maxLength={4}
                    onChangeText={setCurrentPin}
                    secureTextEntry
                    style={[styles.input, pinInputStyle]}
                    value={currentPin}
                  />
                </FormField>
              ) : null}

              <FormField label={hasPin ? t("pinNew") : t("pinFourDigits")}>
                <TextInput
                  keyboardType="number-pad"
                  maxLength={4}
                  onChangeText={setNextPin}
                  secureTextEntry
                  style={[styles.input, pinInputStyle]}
                  value={nextPin}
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
                label={hasPin ? t("pinSaveNew") : t("pinSave")}
                onPress={() => {
                  void handleSave();
                }}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
