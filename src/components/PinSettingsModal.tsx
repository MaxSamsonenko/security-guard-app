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

export function PinSettingsModal({
  visible,
  hasPin,
  onClose,
  onSave,
}: {
  visible: boolean;
  hasPin: boolean;
  onClose: () => void;
  onSave: (currentPin: string, nextPin: string) => Promise<boolean>;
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
  }, [visible, hasPin]);

  const handleSave = async () => {
    if (hasPin && !PIN_REGEX.test(currentPin)) {
      setLocalError("Enter your current 4-digit PIN.");
      return;
    }

    if (!PIN_REGEX.test(nextPin)) {
      setLocalError("Your new PIN must be exactly 4 digits.");
      return;
    }

    if (nextPin !== confirmPin) {
      setLocalError("The PIN confirmation does not match.");
      return;
    }

    setLocalError("");
    const saved = await onSave(currentPin, nextPin);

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
            <Text style={styles.modalTitle}>{hasPin ? "Change app PIN" : "Set app PIN"}</Text>
            <Pressable
              accessibilityLabel="Close app PIN settings"
              onPress={onClose}
              style={[styles.secondaryButton, styles.iconButton]}
            >
              <AppIcon name="close" size={20} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.modalBody}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.helperText}>
              This PIN is only stored on this device and is asked when the app is reopened or returned to from another app.
            </Text>

            {hasPin ? (
              <FormField label="Current PIN">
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

            <FormField label={hasPin ? "New PIN" : "4-digit PIN"}>
              <TextInput
                keyboardType="number-pad"
                maxLength={4}
                onChangeText={setNextPin}
                secureTextEntry
                style={[styles.input, pinInputStyle]}
                value={nextPin}
              />
            </FormField>

            <FormField label="Confirm PIN">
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
              label={hasPin ? "Save new PIN" : "Save PIN"}
              onPress={() => {
                void handleSave();
              }}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
