import AsyncStorage from "@react-native-async-storage/async-storage";

import type { StoredAuthSession } from "../types";
import type { AppLanguage } from "../i18n";

const STORAGE_KEY = "security-guard-app/auth-v1";
const PIN_STORAGE_KEY = "security-guard-app/pins-v1";
const LANGUAGE_STORAGE_KEY = "security-guard-app/language-v1";

type StoredPinDirectory = Record<
  string,
  {
    pin: string;
    updatedAt: string;
  }
>;

const loadPinDirectory = async (): Promise<StoredPinDirectory> => {
  const raw = await AsyncStorage.getItem(PIN_STORAGE_KEY);

  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw) as StoredPinDirectory;
  } catch {
    return {};
  }
};

const savePinDirectory = async (pins: StoredPinDirectory) => {
  await AsyncStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(pins));
};

export const loadAuthSession = async (): Promise<StoredAuthSession | null> => {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return null;
  }

  return JSON.parse(raw) as StoredAuthSession;
};

export const saveAuthSession = async (session: StoredAuthSession) => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
};

export const clearAuthSession = async () => {
  await AsyncStorage.removeItem(STORAGE_KEY);
};

export const loadUserPin = async (userId: string) => {
  const pins = await loadPinDirectory();
  return pins[userId]?.pin ?? null;
};

export const saveUserPin = async (userId: string, pin: string) => {
  const pins = await loadPinDirectory();
  pins[userId] = {
    pin,
    updatedAt: new Date().toISOString(),
  };
  await savePinDirectory(pins);
};

export const loadAppLanguage = async (): Promise<AppLanguage> => {
  const raw = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
  return raw === "uk" ? "uk" : "en";
};

export const saveAppLanguage = async (language: AppLanguage) => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, language);
};
