import AsyncStorage from "@react-native-async-storage/async-storage";

import type { StoredAuthSession } from "../types";

const STORAGE_KEY = "security-guard-app/auth-v1";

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
