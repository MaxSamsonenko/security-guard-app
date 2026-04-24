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
}: {
  name: string;
  onSubmit: (pin: string) => Promise<boolean>;
}) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [localError, setLocalError] = useState("");

  const handleSubmit = async () => {
    if (!PIN_REGEX.test(pin)) {
      setLocalError("Enter exactly 4 digits.");
      return;
    }

    if (pin !== confirmPin) {
      setLocalError("The PIN confirmation does not match.");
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
          <Text style={styles.sectionTitle}>Create app PIN</Text>
          <Text style={pinCopyStyle}>
            {name}, set a 4-digit PIN for this device. The app will ask for it when you come back after switching apps or reopening it.
          </Text>

          <FormField label="4-digit PIN">
            <TextInput
              keyboardType="number-pad"
              maxLength={4}
              onChangeText={setPin}
              secureTextEntry
              style={[styles.input, pinInputStyle]}
              value={pin}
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
            label="Save PIN"
            onPress={() => {
              void handleSubmit();
            }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
