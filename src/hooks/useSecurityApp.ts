import { useEffect, useState } from "react";

import { authApi, eventsApi, getApiErrorMessage, isUnauthorizedError, usersApi } from "../api/client";
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from "../storage/appStorage";
import type {
  CreateAccountResult,
  GuestImportInput,
  NewAccountInput,
  NewEventInput,
  NewGuestInput,
  EventRecord,
  UserRecord,
  StoredAuthSession,
  UpdateAccountInput,
} from "../types";

export const useSecurityApp = () => {
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserRecord | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [notice, setNoticeText] = useState(
    "Use admin / admin123 or guard / guard123 once the backend is running."
  );
  const [noticeVersion, setNoticeVersion] = useState(0);

  const showNotice = (message: string) => {
    setNoticeText(message);
    setNoticeVersion((current) => current + 1);
  };

  const dismissNotice = () => {
    setNoticeText("");
  };

  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const storedSession = await loadAuthSession();

        if (!storedSession) {
          return;
        }

        const hydrated = await hydrateFromToken(storedSession);

        if (!cancelled && !hydrated) {
          showNotice("Saved login expired or backend is unavailable. Please sign in again.");
        }
      } catch {
        if (!cancelled) {
          showNotice("Saved login could not be restored. Please sign in again.");
        }
      } finally {
        if (!cancelled) {
          setIsReady(true);
        }
      }
    };

    hydrate();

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

  const persistSession = async (nextSession: StoredAuthSession | null) => {
    if (!nextSession) {
      await clearAuthSession();
      return;
    }

    await saveAuthSession(nextSession);
  };

  const clearSessionState = async () => {
    setToken(null);
    setCurrentUser(null);
    setUsers([]);
    setEvents([]);
    await persistSession(null);
  };

  const loadCollections = async (sessionToken: string, user: UserRecord) => {
    const [eventsResult, usersResult] = await Promise.all([
      eventsApi.list(sessionToken),
      user.role === "ADMIN"
        ? usersApi.list(sessionToken)
        : Promise.resolve({ users: [] as UserRecord[] }),
    ]);

    setEvents(eventsResult.events);
    setUsers(usersResult.users);
  };

  const hydrateFromToken = async (session: StoredAuthSession) => {
    try {
      const meResult = await authApi.me(session.token);

      setToken(session.token);
      setCurrentUser(meResult.user);
      await loadCollections(session.token, meResult.user);
      await persistSession({
        token: session.token,
        currentUser: meResult.user,
      });
      return true;
    } catch {
      await clearSessionState();
      return false;
    }
  };

  const logout = async () => {
    await clearSessionState();
    showNotice("Signed out.");
  };

  const handleAuthedError = async (error: unknown, fallbackMessage: string) => {
    if (isUnauthorizedError(error)) {
      await clearSessionState();
      showNotice("Your session expired. Please sign in again.");
      return;
    }

    showNotice(getApiErrorMessage(error) || fallbackMessage);
  };

  const login = async (username: string, password: string) => {
    try {
      const result = await authApi.login(username, password);
      setToken(result.token);
      setCurrentUser(result.user);
      await loadCollections(result.token, result.user);
      await persistSession({
        token: result.token,
        currentUser: result.user,
      });
      showNotice(`Welcome, ${result.user.fullName}.`);
      return true;
    } catch (error) {
      showNotice(getApiErrorMessage(error));
      return false;
    }
  };

  const createAccount = async (input: NewAccountInput): Promise<CreateAccountResult | null> => {
    if (!token) {
      showNotice("You need to be signed in to create accounts.");
      return null;
    }

    try {
      const result = await usersApi.create(token, input);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice(`Created ${input.role.toLocaleLowerCase()} account for ${result.user.fullName}.`);
      return result;
    } catch (error) {
      await handleAuthedError(error, "Account creation failed.");
      return null;
    }
  };

  const setAccountActive = async (userId: string, isActive: boolean) => {
    if (!token) {
      showNotice("You need to be signed in to manage accounts.");
      return false;
    }

    try {
      const result = await usersApi.setActive(token, userId, isActive);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice(
        `${result.user.fullName} was ${isActive ? "enabled" : "disabled"}.`
      );
      return true;
    } catch (error) {
      await handleAuthedError(error, "Account status update failed.");
      return false;
    }
  };

  const updateAccount = async (userId: string, input: UpdateAccountInput) => {
    if (!token) {
      showNotice("You need to be signed in to manage accounts.");
      return null;
    }

    try {
      const result = await usersApi.update(token, userId, input);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice(`Updated account for ${result.user.fullName}.`);
      return result.user;
    } catch (error) {
      await handleAuthedError(error, "Account update failed.");
      return null;
    }
  };

  const deleteAccount = async (userId: string) => {
    if (!token) {
      showNotice("You need to be signed in to manage accounts.");
      return false;
    }

    try {
      await usersApi.delete(token, userId);
      const usersResult = await usersApi.list(token);
      setUsers(usersResult.users);
      showNotice("Account deleted.");
      return true;
    } catch (error) {
      await handleAuthedError(error, "Account deletion failed.");
      return false;
    }
  };

  const createEvent = async (input: NewEventInput) => {
    if (!token || !currentUser) {
      showNotice("You need to be logged in to create an event.");
      return null;
    }

    const name = input.name.trim();
    const date = input.date.trim();
    const time = input.time.trim();

    if (!name || !date || !time) {
      showNotice("Event creation needs a valid name, date, and time.");
      return null;
    }

    const startsAt = new Date(`${date}T${time}:00`);

    if (Number.isNaN(startsAt.getTime())) {
      showNotice("Event creation needs a valid name, date, and time.");
      return null;
    }

    try {
      const result = await eventsApi.create(token, {
        name,
        startsAt: startsAt.toISOString(),
      });
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(`Event "${result.event.name}" created.`);
      return result.event.id;
    } catch (error) {
      await handleAuthedError(error, "Event creation failed.");
      return null;
    }
  };

  const updateEvent = async (eventId: string, input: NewEventInput) => {
    if (!token) {
      showNotice("You need to be logged in to update an event.");
      return false;
    }

    const name = input.name.trim();
    const date = input.date.trim();
    const time = input.time.trim();

    if (!name || !date || !time) {
      showNotice("Event updates need a valid name, date, and time.");
      return false;
    }

    const startsAt = new Date(`${date}T${time}:00`);

    if (Number.isNaN(startsAt.getTime())) {
      showNotice("Event updates need a valid name, date, and time.");
      return false;
    }

    try {
      const result = await eventsApi.update(token, eventId, {
        name,
        startsAt: startsAt.toISOString(),
      });
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(`Updated event "${result.event.name}".`);
      return true;
    } catch (error) {
      await handleAuthedError(error, "Event update failed.");
      return false;
    }
  };

  const deleteEvent = async (eventId: string) => {
    if (!token) {
      showNotice("You need to be logged in to delete an event.");
      return false;
    }

    try {
      await eventsApi.delete(token, eventId);
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice("Event deleted.");
      return true;
    } catch (error) {
      await handleAuthedError(error, "Event deletion failed.");
      return false;
    }
  };

  const addGuest = async (eventId: string, input: NewGuestInput) => {
    if (!token) {
      showNotice("You need to be signed in to add guests.");
      return false;
    }

    try {
      await eventsApi.addGuest(token, eventId, input);
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(`Added ${input.firstName.trim()} ${input.lastName.trim()} to the event.`);
      return true;
    } catch (error) {
      await handleAuthedError(error, "Guest creation failed.");
      return false;
    }
  };

  const importGuests = async (eventId: string, guests: GuestImportInput[]) => {
    if (!token) {
      showNotice("You need to be signed in to import guests.");
      return 0;
    }

    try {
      const result = await eventsApi.importGuests(token, eventId, guests);
      const eventsResult = await eventsApi.list(token);
      setEvents(eventsResult.events);
      showNotice(`Imported ${result.importedCount} guest${result.importedCount === 1 ? "" : "s"}.`);
      return result.importedCount;
    } catch (error) {
      await handleAuthedError(error, "Guest import failed.");
      return 0;
    }
  };

  const toggleArrival = async (eventId: string, guestId: string) => {
    if (!token) {
      showNotice("You need to be signed in to check guests in.");
      return;
    }

    const guest = events
      .find((event) => event.id === eventId)
      ?.guests.find((item) => item.id === guestId);

    if (!guest) {
      showNotice("Guest could not be found.");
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
    dismissNotice,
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

