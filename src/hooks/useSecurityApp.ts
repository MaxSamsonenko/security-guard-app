import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { authApi, eventsApi, getApiErrorMessage, isUnauthorizedError, usersApi } from "../api/client";
import { WS_BASE_URL } from "../config";
import { formatRoleLabel, translate, type AppLanguage, type Translate } from "../i18n";
import {
  clearAuthSession,
  loadAppLanguage,
  loadAuthSession,
  loadUserPin,
  saveAppLanguage,
  saveAuthSession,
  saveUserPin,
} from "../storage/appStorage";
import type {
  CreateAccountResult,
  EventRecord,
  GuestImportInput,
  NewAccountInput,
  NewEventInput,
  NewGuestInput,
  StoredAuthSession,
  UpdateAccountInput,
  UserRecord,
} from "../types";

const FALLBACK_SYNC_INTERVAL_MS = 45000;
const REALTIME_RECONNECT_DELAY_MS = 3000;
const PIN_REGEX = /^\d{4}$/;

type RealtimeMessage =
  | {
      type: "connected";
      at: string;
      userId: string | null;
      role: "ADMIN" | "GUARD" | null;
    }
  | {
      type: "collections.invalidated";
      at: string;
      collections: Array<"events" | "users">;
      reason: string;
      entityId: string | null;
      eventId: string | null;
      guestId: string | null;
      userId: string | null;
    };

export const useSecurityApp = () => {
  const [language, setLanguageState] = useState<AppLanguage>("en");
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserRecord | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [notice, setNoticeText] = useState<string>(translate("en", "useCredentialsHint"));
  const [noticeVersion, setNoticeVersion] = useState(0);
  const [hasPin, setHasPin] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [requiresPinSetup, setRequiresPinSetup] = useState(false);

  const syncInFlightRef = useRef(false);
  const realtimeSocketRef = useRef<WebSocket | null>(null);
  const realtimeReconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appStateRef = useRef(AppState.currentState);

  const t: Translate = (key, params) => translate(language, key, params);

  const showNotice = (message: string) => {
    setNoticeText(message);
    setNoticeVersion((current) => current + 1);
  };

  const dismissNotice = () => {
    setNoticeText("");
  };

  const setLanguage = async (nextLanguage: AppLanguage) => {
    setLanguageState(nextLanguage);
    await saveAppLanguage(nextLanguage);
    showNotice(translate(nextLanguage, "languageUpdated"));
  };

  const persistSession = async (nextSession: StoredAuthSession | null) => {
    if (!nextSession) {
      await clearAuthSession();
      return;
    }

    await saveAuthSession(nextSession);
  };

  const resetPinState = () => {
    setHasPin(false);
    setIsLocked(false);
    setRequiresPinSetup(false);
  };

  const syncPinStateForUser = async (
    user: UserRecord,
    options: { lockIfPinExists: boolean }
  ) => {
    const storedPin = await loadUserPin(user.id);
    const pinExists = Boolean(storedPin);

    setHasPin(pinExists);
    setRequiresPinSetup(!pinExists);
    setIsLocked(options.lockIfPinExists && pinExists);
  };

  const clearSessionState = async () => {
    if (realtimeReconnectTimeoutRef.current) {
      clearTimeout(realtimeReconnectTimeoutRef.current);
      realtimeReconnectTimeoutRef.current = null;
    }

    if (realtimeSocketRef.current) {
      realtimeSocketRef.current.close();
      realtimeSocketRef.current = null;
    }

    setToken(null);
    setCurrentUser(null);
    setUsers([]);
    setEvents([]);
    resetPinState();
    await persistSession(null);
  };

  const fetchCollections = async (sessionToken: string, user: UserRecord) => {
    const [eventsResult, usersResult] = await Promise.all([
      eventsApi.list(sessionToken),
      user.role === "ADMIN"
        ? usersApi.list(sessionToken)
        : Promise.resolve({ users: [] as UserRecord[] }),
    ]);

    return {
      events: eventsResult.events,
      users: usersResult.users,
    };
  };

  const applyCollections = (nextCollections: {
    events: EventRecord[];
    users: UserRecord[];
  }) => {
    setEvents(nextCollections.events);
    setUsers(nextCollections.users);
  };

  const handleAuthedError = async (
    error: unknown,
    fallbackMessage: string,
    options?: { silent?: boolean }
  ) => {
    if (isUnauthorizedError(error)) {
      await clearSessionState();
      showNotice(t("sessionExpired"));
      return;
    }

    if (!options?.silent) {
      showNotice(getApiErrorMessage(error) || fallbackMessage);
    }
  };

  const syncSessionData = async (
    sessionToken: string,
    options?: { silent?: boolean }
  ): Promise<UserRecord | null> => {
    if (syncInFlightRef.current) {
      return currentUser;
    }

    syncInFlightRef.current = true;

    try {
      const meResult = await authApi.me(sessionToken);
      const collections = await fetchCollections(sessionToken, meResult.user);
      setCurrentUser(meResult.user);
      applyCollections(collections);
      await persistSession({
        token: sessionToken,
        currentUser: meResult.user,
      });
      return meResult.user;
    } catch (error) {
      await handleAuthedError(error, t("liveSyncFailed"), options);
      return null;
    } finally {
      syncInFlightRef.current = false;
    }
  };

  const hydrateFromToken = async (session: StoredAuthSession) => {
    setToken(session.token);
    const user = await syncSessionData(session.token, { silent: true });

    if (user) {
      await syncPinStateForUser(user, { lockIfPinExists: true });
      return true;
    }

    return false;
  };

  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const [storedSession, storedLanguage] = await Promise.all([
          loadAuthSession(),
          loadAppLanguage(),
        ]);

        if (!cancelled) {
          setLanguageState(storedLanguage);
        }

        if (!storedSession) {
          return;
        }

        const hydrated = await hydrateFromToken(storedSession);

        if (!cancelled && !hydrated) {
          showNotice(translate(storedLanguage, "savedLoginExpired"));
        }
      } catch {
        if (!cancelled) {
          showNotice(t("savedLoginRestoreFailed"));
        }
      } finally {
        if (!cancelled) {
          setIsReady(true);
        }
      }
    };

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!notice) {
      return undefined;
    }

    const timeoutId = setTimeout(() => setNoticeText(""), 2000);
    return () => clearTimeout(timeoutId);
  }, [notice, noticeVersion]);

  useEffect(() => {
    if (!currentUser || !hasPin || requiresPinSetup) {
      return undefined;
    }

    const subscription = AppState.addEventListener("change", (nextState) => {
      const wasActive = appStateRef.current === "active";
      appStateRef.current = nextState;

      if (wasActive && nextState !== "active") {
        setIsLocked(true);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [currentUser, hasPin, requiresPinSetup]);

  useEffect(() => {
    if (!token || !currentUser) {
      return undefined;
    }

    let disposed = false;

    const clearReconnectTimeout = () => {
      if (realtimeReconnectTimeoutRef.current) {
        clearTimeout(realtimeReconnectTimeoutRef.current);
        realtimeReconnectTimeoutRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || realtimeReconnectTimeoutRef.current || AppState.currentState !== "active") {
        return;
      }

      realtimeReconnectTimeoutRef.current = setTimeout(() => {
        realtimeReconnectTimeoutRef.current = null;
        connectRealtime();
      }, REALTIME_RECONNECT_DELAY_MS);
    };

    const handleRealtimeMessage = (payload: RealtimeMessage) => {
      if (payload.type === "collections.invalidated") {
        void syncSessionData(token, { silent: true });
      }
    };

    const connectRealtime = () => {
      if (disposed || !token || AppState.currentState !== "active") {
        return;
      }

      const existingSocket = realtimeSocketRef.current;
      if (
        existingSocket &&
        (existingSocket.readyState === WebSocket.OPEN ||
          existingSocket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      clearReconnectTimeout();

      const wsUrl = `${WS_BASE_URL}/ws?token=${encodeURIComponent(token)}`;
      const socket = new WebSocket(wsUrl);
      realtimeSocketRef.current = socket;

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as RealtimeMessage;
          handleRealtimeMessage(payload);
        } catch {
          // Ignore malformed realtime payloads and rely on the fallback sync.
        }
      };

      socket.onerror = () => {
        if (realtimeSocketRef.current === socket) {
          realtimeSocketRef.current = null;
        }
      };

      socket.onclose = () => {
        if (realtimeSocketRef.current === socket) {
          realtimeSocketRef.current = null;
        }
        scheduleReconnect();
      };
    };

    void syncSessionData(token, { silent: true });
    connectRealtime();

    const appStateSubscription = AppState.addEventListener("change", (nextState) => {
      appStateRef.current = nextState;

      if (nextState === "active") {
        void syncSessionData(token, { silent: true });
        connectRealtime();
        return;
      }

      if (realtimeSocketRef.current) {
        realtimeSocketRef.current.close();
        realtimeSocketRef.current = null;
      }
      clearReconnectTimeout();
    });

    const fallbackSyncIntervalId = setInterval(() => {
      if (AppState.currentState === "active") {
        void syncSessionData(token, { silent: true });
      }
    }, FALLBACK_SYNC_INTERVAL_MS);

    return () => {
      disposed = true;
      appStateSubscription.remove();
      clearReconnectTimeout();
      clearInterval(fallbackSyncIntervalId);

      if (realtimeSocketRef.current) {
        realtimeSocketRef.current.close();
        realtimeSocketRef.current = null;
      }
    };
  }, [token, currentUser]);

  const logout = async () => {
    await clearSessionState();
    showNotice(t("signedOut"));
  };

  const login = async (username: string, password: string) => {
    try {
      const result = await authApi.login(username, password);
      setToken(result.token);
      setCurrentUser(result.user);
      const collections = await fetchCollections(result.token, result.user);
      applyCollections(collections);
      await persistSession({
        token: result.token,
        currentUser: result.user,
      });
      await syncPinStateForUser(result.user, { lockIfPinExists: false });
      showNotice(t("welcomeUser", { name: result.user.fullName }));
      return true;
    } catch (error) {
      showNotice(getApiErrorMessage(error));
      return false;
    }
  };

  const savePin = async (pin: string) => {
    if (!currentUser) {
      showNotice(t("signInAgainToSavePin"));
      return false;
    }

    if (!PIN_REGEX.test(pin)) {
      showNotice(t("appPinInvalid"));
      return false;
    }

    await saveUserPin(currentUser.id, pin);
    setHasPin(true);
    setRequiresPinSetup(false);
    setIsLocked(false);
    showNotice(t("appPinSaved"));
    return true;
  };

  const changePin = async (currentPin: string, nextPin: string) => {
    if (!currentUser) {
      showNotice(t("signInAgainToChangePin"));
      return false;
    }

    if (!PIN_REGEX.test(nextPin)) {
      showNotice(t("newPinInvalid"));
      return false;
    }

    const storedPin = await loadUserPin(currentUser.id);

    if (storedPin && storedPin !== currentPin) {
      showNotice(t("currentPinIncorrect"));
      return false;
    }

    await saveUserPin(currentUser.id, nextPin);
    setHasPin(true);
    setRequiresPinSetup(false);
    showNotice(t("appPinUpdated"));
    return true;
  };

  const unlockWithPin = async (pin: string) => {
    if (!currentUser) {
      showNotice(t("signInAgainToUnlock"));
      return false;
    }

    const storedPin = await loadUserPin(currentUser.id);

    if (!storedPin) {
      setHasPin(false);
      setRequiresPinSetup(true);
      setIsLocked(false);
      showNotice(t("setPinFirst"));
      return false;
    }

    if (storedPin !== pin) {
      showNotice(t("incorrectPin"));
      return false;
    }

    setIsLocked(false);
    return true;
  };

  const createAccount = async (input: NewAccountInput): Promise<CreateAccountResult | null> => {
    if (!token) {
      showNotice(t("createAccountsSigninRequired"));
      return null;
    }

    try {
      const result = await usersApi.create(token, input);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice(
        t("createAccountSuccess", {
          role: formatRoleLabel(language, input.role),
          name: result.user.fullName,
        })
      );
      return result;
    } catch (error) {
      await handleAuthedError(error, "Account creation failed.");
      return null;
    }
  };

  const setAccountActive = async (userId: string, isActive: boolean) => {
    if (!token) {
      showNotice(t("manageAccountsSigninRequired"));
      return false;
    }

    try {
      const result = await usersApi.setActive(token, userId, isActive);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice(
        t("accountStatusUpdated", {
          name: result.user.fullName,
          status: isActive ? t("enable").toLowerCase() : t("disable").toLowerCase(),
        })
      );
      return true;
    } catch (error) {
      await handleAuthedError(error, "Account status update failed.");
      return false;
    }
  };

  const updateAccount = async (userId: string, input: UpdateAccountInput) => {
    if (!token) {
      showNotice(t("manageAccountsSigninRequired"));
      return null;
    }

    try {
      const result = await usersApi.update(token, userId, input);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice(t("accountUpdated", { name: result.user.fullName }));
      return result.user;
    } catch (error) {
      await handleAuthedError(error, "Account update failed.");
      return null;
    }
  };

  const deleteAccount = async (userId: string) => {
    if (!token) {
      showNotice(t("manageAccountsSigninRequired"));
      return false;
    }

    try {
      await usersApi.delete(token, userId);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice(t("accountDeleted"));
      return true;
    } catch (error) {
      await handleAuthedError(error, "Account deletion failed.");
      return false;
    }
  };

  const createEvent = async (input: NewEventInput) => {
    if (!token || !currentUser) {
      showNotice(t("createEventSigninRequired"));
      return null;
    }

    const name = input.name.trim();
    const date = input.date.trim();
    const time = input.time.trim();

    if (!name || !date || !time) {
      showNotice(t("createEventInvalid"));
      return null;
    }

    const startsAt = new Date(`${date}T${time}:00`);

    if (Number.isNaN(startsAt.getTime())) {
      showNotice(t("createEventInvalid"));
      return null;
    }

    try {
      const result = await eventsApi.create(token, {
        name,
        startsAt: startsAt.toISOString(),
      });
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(t("eventCreated", { name: result.event.name }));
      return result.event.id;
    } catch (error) {
      await handleAuthedError(error, "Event creation failed.");
      return null;
    }
  };

  const updateEvent = async (eventId: string, input: NewEventInput) => {
    if (!token) {
      showNotice(t("updateEventSigninRequired"));
      return false;
    }

    const name = input.name.trim();
    const date = input.date.trim();
    const time = input.time.trim();

    if (!name || !date || !time) {
      showNotice(t("updateEventInvalid"));
      return false;
    }

    const startsAt = new Date(`${date}T${time}:00`);

    if (Number.isNaN(startsAt.getTime())) {
      showNotice(t("updateEventInvalid"));
      return false;
    }

    try {
      const result = await eventsApi.update(token, eventId, {
        name,
        startsAt: startsAt.toISOString(),
      });
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(t("eventUpdated", { name: result.event.name }));
      return true;
    } catch (error) {
      await handleAuthedError(error, "Event update failed.");
      return false;
    }
  };

  const deleteEvent = async (eventId: string) => {
    if (!token) {
      showNotice(t("deleteEventSigninRequired"));
      return false;
    }

    try {
      await eventsApi.delete(token, eventId);
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(t("eventDeleted"));
      return true;
    } catch (error) {
      await handleAuthedError(error, "Event deletion failed.");
      return false;
    }
  };

  const addGuest = async (eventId: string, input: NewGuestInput) => {
    if (!token) {
      showNotice(t("addGuestsSigninRequired"));
      return false;
    }

    try {
      await eventsApi.addGuest(token, eventId, input);
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(t("guestAdded", { name: `${input.firstName.trim()} ${input.lastName.trim()}`.trim() }));
      return true;
    } catch (error) {
      await handleAuthedError(error, "Guest creation failed.");
      return false;
    }
  };

  const importGuests = async (eventId: string, guests: GuestImportInput[]) => {
    if (!token) {
      showNotice(t("importGuestsSigninRequired"));
      return 0;
    }

    try {
      const result = await eventsApi.importGuests(token, eventId, guests);
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(
        t("guestsImported", {
          count: result.importedCount,
          suffix: result.importedCount === 1 ? "" : language === "uk" ? "" : "s",
        })
      );
      return result.importedCount;
    } catch (error) {
      await handleAuthedError(error, "Guest import failed.");
      return 0;
    }
  };

  const toggleArrival = async (eventId: string, guestId: string) => {
    if (!token) {
      showNotice(t("checkInSigninRequired"));
      return;
    }

    const guest = events
      .find((event) => event.id === eventId)
      ?.guests.find((item) => item.id === guestId);

    if (!guest) {
      showNotice(t("guestNotFound"));
      return;
    }

    try {
      await eventsApi.setArrival(token, eventId, guestId, guest.status !== "ARRIVED");
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
    } catch (error) {
      await handleAuthedError(error, "Arrival update failed.");
    }
  };

  return {
    currentUser,
    users,
    events,
    isReady,
    notice,
    language,
    hasPin,
    isLocked,
    requiresPinSetup,
    t,
    setLanguage,
    dismissNotice,
    unlockWithPin,
    savePin,
    changePin,
    createAccount,
    updateAccount,
    setAccountActive,
    deleteAccount,
    createEvent,
    updateEvent,
    deleteEvent,
    addGuest,
    importGuests,
    login,
    logout,
    toggleArrival,
  };
};


