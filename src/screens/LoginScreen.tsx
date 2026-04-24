import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from "react-native";

import { FormField, PrimaryButton } from "../components/common";
import type { Translate } from "../i18n";
import { styles } from "../styles";

const keyboardBehavior = Platform.OS === "ios" ? "padding" : "height";

export function LoginScreen({
  form,
  onChange,
  onLogin,
  t,
}: {
  form: { username: string; password: string };
  onChange: (value: { username: string; password: string }) => void;
  onLogin: () => void;
  t: Translate;
}) {
  return (
    <KeyboardAvoidingView behavior={keyboardBehavior} style={styles.flexFill}>
      <ScrollView
        contentContainerStyle={styles.screen}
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

        <View style={[styles.card, styles.shadow]}>
          <Text style={styles.sectionTitle}>{t("loginTitle")}</Text>
          <FormField label={t("username")}>
            <TextInput
              autoCapitalize="none"
              onChangeText={(username) => onChange({ ...form, username })}
              style={styles.input}
              value={form.username}
            />
          </FormField>
          <FormField label={t("password")}>
            <TextInput
              onChangeText={(password) => onChange({ ...form, password })}
              secureTextEntry
              style={styles.input}
              value={form.password}
            />
          </FormField>
          <PrimaryButton label={t("signIn")} onPress={onLogin} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
