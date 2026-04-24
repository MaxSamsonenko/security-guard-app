import { ActivityIndicator, ScrollView, Text, View } from "react-native";

import type { Translate } from "../i18n";
import { styles } from "../styles";
import { theme } from "../theme";

export function LoadingScreen({ t }: { t: Translate }) {
  return (
    <ScrollView contentContainerStyle={styles.centeredScreen}>
      <View style={[styles.card, styles.shadow, styles.loadingWrap]}>
        <ActivityIndicator color={theme.primary} size="large" />
        <Text style={styles.sectionTitle}>{t("loadingTitle")}</Text>
        <Text style={styles.sectionBody}>{t("loadingBody")}</Text>
      </View>
    </ScrollView>
  );
}
