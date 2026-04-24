import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from "react-native";

import { FormField, PrimaryButton } from "../components/common";
import { styles } from "../styles";

const keyboardBehavior = Platform.OS === "ios" ? "padding" : "height";

export function LoginScreen({
  form,
  onChange,
  onLogin,
}: {
  form: { username: string; password: string };
  onChange: (value: { username: string; password: string }) => void;
  onLogin: () => void;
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
          <Text style={styles.sectionTitle}>Login</Text>
          <FormField label="Username">
            <TextInput
              autoCapitalize="none"
              onChangeText={(username) => onChange({ ...form, username })}
              style={styles.input}
              value={form.username}
            />
          </FormField>
          <FormField label="Password">
            <TextInput
              onChangeText={(password) => onChange({ ...form, password })}
              secureTextEntry
              style={styles.input}
              value={form.password}
            />
          </FormField>
          <PrimaryButton label="Sign in" onPress={onLogin} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
