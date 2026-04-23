import { ActivityIndicator, ScrollView, Text, View } from "react-native";

import { styles } from "../styles";
import { theme } from "../theme";

export function LoadingScreen() {
  return (
    <ScrollView contentContainerStyle={styles.centeredScreen}>
      <View style={[styles.card, styles.shadow, styles.loadingWrap]}>
        <ActivityIndicator color={theme.primary} size="large" />
        <Text style={styles.sectionTitle}>Loading security workspace</Text>
        <Text style={styles.sectionBody}>
          Restoring saved accounts, events, and guest check-in data.
        </Text>
      </View>
    </ScrollView>
  );
}
