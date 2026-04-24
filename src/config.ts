import { Platform } from "react-native";

const fallbackApiBaseUrl =
  Platform.OS === "android" ? "http://10.0.2.2:4000" : "http://127.0.0.1:4000";

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || fallbackApiBaseUrl;

export const WS_BASE_URL = API_BASE_URL.replace(/^http/i, "ws");