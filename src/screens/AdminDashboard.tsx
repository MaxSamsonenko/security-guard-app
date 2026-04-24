import { useEffect, useState } from "react";
import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as MailComposer from "expo-mail-composer";
import * as XLSX from "xlsx";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  AppIcon,
  FormField,
  MiniStat,
  PrimaryButton,
  RoleBadge,
  RoleSelector,
  TopBar,
} from "../components/common";
import { styles } from "../styles";
import { theme } from "../theme";
import type {
  CreateAccountResult,
  EventRecord,
  GuestImportInput,
  GuestRecord,
  NewAccountInput,
  NewEventInput,
  NewGuestInput,
  UpdateAccountInput,
  UserRecord,
} from "../types";
import { countArrivals, formatCheckInTime, formatEventDate } from "../utils/format";
import type { Translate } from "../i18n";

type AdminTab = "ACCOUNTS" | "EVENTS";
type EventPickerMode = "date" | "time" | null;
type ExportFormat = "XLSX" | "CSV";

const keyboardBehavior = Platform.OS === "ios" ? "padding" : "height";


type EventDraft = {
  name: string;
  startsAt: Date;
};

const createEmptyEventDraft = (): EventDraft => ({
  name: "",
  startsAt: new Date(),
});

export function AdminDashboard({
  currentUser,
  events,  users,
  onAddGuest,
  onCreateAccount,
  onDeleteAccount,
  onCreateEvent,
  onDeleteEvent,
  onImportGuests,
  onLogout,
  onOpenSettings,
  onSetAccountActive,
  onToggleArrival,
  onUpdateAccount,
  onUpdateEvent,
  t,
}: {
  currentUser: UserRecord;
  events: EventRecord[];
  notice: string;
  users: UserRecord[];
  onAddGuest: (eventId: string, input: NewGuestInput) => Promise<boolean>;
  onCreateAccount: (input: NewAccountInput) => Promise<CreateAccountResult | null>;
  onDeleteAccount: (userId: string) => Promise<boolean>;
  onCreateEvent: (input: NewEventInput) => Promise<string | null>;
  onDeleteEvent: (eventId: string) => Promise<boolean>;
  onImportGuests: (eventId: string, guests: GuestImportInput[]) => Promise<number>;
  onLogout: () => Promise<void>;
  onOpenSettings: () => void;
  onSetAccountActive: (userId: string, isActive: boolean) => Promise<boolean>;
  onToggleArrival: (eventId: string, guestId: string) => Promise<void>;
  onUpdateAccount: (userId: string, input: UpdateAccountInput) => Promise<UserRecord | null>;
  onUpdateEvent: (eventId: string, input: NewEventInput) => Promise<boolean>;
  t: Translate;
}) {
  const [accountForm, setAccountForm] = useState<NewAccountInput>({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    role: "GUARD",
  });
  const [editAccountForm, setEditAccountForm] = useState<NewAccountInput>({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    role: "GUARD",
  });
  const [editPassword, setEditPassword] = useState("");
  const [editPasswordConfirm, setEditPasswordConfirm] = useState("");
  const [editAccountNotice, setEditAccountNotice] = useState("");
  const [isCreateAccountModalOpen, setIsCreateAccountModalOpen] = useState(false);
  const [isEditAccountModalOpen, setIsEditAccountModalOpen] = useState(false);
  const [isDeleteConfirmModalOpen, setIsDeleteConfirmModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [recentAccountResult, setRecentAccountResult] = useState<CreateAccountResult | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>("ACCOUNTS");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(events[0]?.id ?? null);
  const [eventDraft, setEventDraft] = useState<EventDraft>(createEmptyEventDraft);
  const [eventPickerMode, setEventPickerMode] = useState<EventPickerMode>(null);
  const [isCreateEventModalOpen, setIsCreateEventModalOpen] = useState(false);
  const [isEditEventModalOpen, setIsEditEventModalOpen] = useState(false);
  const [isDeleteEventModalOpen, setIsDeleteEventModalOpen] = useState(false);
  const [isEventSettingsModalOpen, setIsEventSettingsModalOpen] = useState(false);
  const [manualGuest, setManualGuest] = useState<NewGuestInput>({
    firstName: "",
    lastName: "",
    department: "",
    roleTitle: "",
    mobileNumber: "",
  });
  const [isAddGuestModalOpen, setIsAddGuestModalOpen] = useState(false);
  const [guestSearchQuery, setGuestSearchQuery] = useState("");
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>(null);
  const [isExportGuestListModalOpen, setIsExportGuestListModalOpen] = useState(false);
  const [exportRecipientEmail, setExportRecipientEmail] = useState("");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("XLSX");

  useEffect(() => {
    if (!events.length) {
      setSelectedEventId(null);
      return;
    }

    if (!selectedEventId || !events.some((event) => event.id === selectedEventId)) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  useEffect(() => {
    if (!selectedEventId) {
      setSelectedGuestId(null);
    }
  }, [selectedEventId]);

  const selectedEvent =
    events.find((event) => event.id === selectedEventId) ?? events[0] ?? null;
  const selectedGuest =
    selectedEvent?.guests.find((guest) => guest.id === selectedGuestId) ?? null;
  const filteredGuests = selectedEvent
    ? selectedEvent.guests
        .filter((guest) => matchesGuestSearch(guest, guestSearchQuery))
        .sort(compareGuestsForList)
    : [];
  const selectedUser = users.find((user) => user.id === selectedUserId) ?? null;
  const isSelectedCurrentUser = selectedUser?.id === currentUser.id;

  const normalizeAccountInput = (input: NewAccountInput): NewAccountInput => ({
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    phone: input.phone.trim(),
    email: input.email.trim(),
    role: input.role,
  });

  const closeSelectedUserModal = () => {
    setSelectedUserId(null);
    setRecentAccountResult(null);
    setIsDeleteConfirmModalOpen(false);
    setIsEditAccountModalOpen(false);
    setEditPassword("");
    setEditPasswordConfirm("");
    setEditAccountNotice("");
  };

  const closeEditAccountModal = () => {
    setIsEditAccountModalOpen(false);
    setEditPassword("");
    setEditPasswordConfirm("");
    setEditAccountNotice("");
  };

  const openEditAccountModal = (user: UserRecord) => {
    setEditAccountForm({
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone ?? "",
      email: user.email ?? "",
      role: user.role,
    });
    setEditPassword("");
    setEditPasswordConfirm("");
    setEditAccountNotice("");
    setIsEditAccountModalOpen(true);
  };

  const openCreateEventModal = () => {
    setEventDraft(createEmptyEventDraft());
    setEventPickerMode(null);
    setIsCreateEventModalOpen(true);
  };

  const openEditEventModal = (event: EventRecord) => {
    setEventDraft({
      name: event.name,
      startsAt: new Date(event.startsAt),
    });
    setEventPickerMode(null);
    setIsEditEventModalOpen(true);
  };

  const closeEventModals = () => {
    setIsCreateEventModalOpen(false);
    setIsEditEventModalOpen(false);
    setIsDeleteEventModalOpen(false);
    setEventPickerMode(null);
  };

  const handleEventPickerChange = (event: DateTimePickerEvent, value?: Date) => {
    if (event.type === "dismissed" || !value) {
      setEventPickerMode(null);
      return;
    }

    setEventDraft((current) => {
      const next = new Date(current.startsAt);

      if (eventPickerMode === "date") {
        next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
      }

      if (eventPickerMode === "time") {
        next.setHours(value.getHours(), value.getMinutes(), 0, 0);
      }

      return {
        ...current,
        startsAt: next,
      };
    });
    setEventPickerMode(null);
  };

  const resetManualGuest = () => {
    setManualGuest({
      firstName: "",
      lastName: "",
      department: "",
      roleTitle: "",
      mobileNumber: "",
    });
  };

  const handleImportGuestList = async () => {
    if (!selectedEvent) {
      Alert.alert("No event selected", "Choose an event before importing a guest list.");
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: [
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "application/vnd.ms-excel",
          "text/csv",
        ],
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      const file = new File(asset.uri);
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];

      if (!firstSheetName) {
        Alert.alert("Import failed", "The selected file does not contain a worksheet.");
        return;
      }

      const worksheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
        defval: "",
      });
      const guests = rows
        .map((row) => mapSpreadsheetRowToGuest(row))
        .filter((guest): guest is GuestImportInput => guest !== null);

      if (!guests.length) {
        Alert.alert(
          "Import failed",
          "No valid guest rows were found. Include first and last name columns or a full name column."
        );
        return;
      }

      await onImportGuests(selectedEvent.id, guests);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The file could not be read.";
      Alert.alert("Import failed", message);
    }
  };

  const openExportGuestListModal = () => {
    setExportRecipientEmail("");
    setExportFormat("XLSX");
    setIsExportGuestListModalOpen(true);
  };

  const closeExportGuestListModal = () => {
    setIsExportGuestListModalOpen(false);
  };

  const handleExportGuestList = async () => {
    if (!selectedEvent) {
      Alert.alert("No event selected", "Choose an event before exporting a guest list.");
      return;
    }

    const isMailAvailable = await MailComposer.isAvailableAsync();

    if (!isMailAvailable) {
      Alert.alert(
        "Email unavailable",
        "This device cannot open a mail composer right now. Try again on a device with an email app configured."
      );
      return;
    }

    try {
      const attachmentUri = createGuestExportFile(selectedEvent, exportFormat);
      await MailComposer.composeAsync({
        attachments: [attachmentUri],
        body: [
          `Attached is the guest list export for ${selectedEvent.name}.`,
          `Scheduled: ${formatEventDate(selectedEvent.startsAt)}.`,
        ].join("\n"),
        recipients: exportRecipientEmail.trim() ? [exportRecipientEmail.trim()] : [],
        subject: `${selectedEvent.name} guest list`,
      });
      closeExportGuestListModal();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The guest list could not be exported.";
      Alert.alert("Export failed", message);
    }
  };

  const handleCreateEvent = async () => {
    const eventId = await onCreateEvent(toEventInput(eventDraft));

    if (eventId) {
      setSelectedEventId(eventId);
      closeEventModals();
    }
  };

  const handleUpdateEvent = async () => {
    if (!selectedEvent) {
      return;
    }

    const updated = await onUpdateEvent(selectedEvent.id, toEventInput(eventDraft));

    if (updated) {
      closeEventModals();
    }
  };

  return (
    <KeyboardAvoidingView behavior={keyboardBehavior} style={styles.flexFill}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <TopBar
        name={currentUser.fullName}
        onLogout={() => {
          void onLogout();
        }}
        onOpenSettings={onOpenSettings}
        role={currentUser.role}
        t={t}
      />

      <View style={[styles.tabBar, styles.shadow]}>
        {([
          {
            key: "ACCOUNTS" as const,
            label: t("accounts"),
          },
          {
            key: "EVENTS" as const,
            label: t("events"),
          },
        ] satisfies Array<{ key: AdminTab; label: string }>).map((tab) => (
          <Pressable
            key={tab.key}
            onPress={() => setActiveTab(tab.key)}
            style={[styles.tabButton, activeTab === tab.key && styles.tabButtonActive]}
          >
            <Text
              style={[
                styles.tabButtonText,
                activeTab === tab.key && styles.tabButtonTextActive,
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {activeTab === "ACCOUNTS" ? (
        <View style={[styles.card, styles.shadow]}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.flexFill}>
              <Text style={styles.sectionTitle}>{t("accounts")}</Text>
            </View>
            <Pressable
              onPress={() => setIsCreateAccountModalOpen(true)}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t("createAccount")}</Text>
            </Pressable>
          </View>

          <View style={styles.compactList}>
            {users.map((user) => (
              <Pressable
                key={user.id}
                onPress={() => setSelectedUserId(user.id)}
                style={[
                  styles.compactAccountRow,
                  !user.isActive && styles.compactAccountRowDisabled,
                ]}
              >
                <View style={styles.flexFill}>
                  <Text style={styles.rowTitle}>{user.fullName}</Text>
                </View>
                <RoleBadge role={user.role} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <>
          <View style={[styles.card, styles.shadow]}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.flexFill}>
                <Text style={styles.sectionTitle}>{t("events")}</Text>
              </View>
              <Pressable onPress={openCreateEventModal} style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>{t("createEvent")}</Text>
              </Pressable>
            </View>

            <View style={styles.compactList}>
              {events.length ? (
                events.map((event) => (
                  <Pressable
                    key={event.id}
                    onPress={() => setSelectedEventId(event.id)}
                    style={[
                      styles.eventListRow,
                      selectedEvent?.id === event.id && styles.eventListRowActive,
                    ]}
                  >
                    <View style={styles.flexFill}>
                      <Text style={styles.rowTitle}>{event.name}</Text>
                      <Text style={styles.rowSubtle}>{formatEventDate(event.startsAt)}</Text>
                    </View>
                    <MiniStat label={t("guests")} value={String(event.guests.length)} />
                  </Pressable>
                ))
              ) : (
                <Text style={styles.emptyState}>{t("noEventsYet")}</Text>
              )}
            </View>
          </View>

          {selectedEvent ? (
            <View style={[styles.card, styles.shadow]}>
              <View style={styles.eventDetailHeader}>
                <View style={styles.flexFill}>
                  <Text style={styles.sectionTitle}>{selectedEvent.name}</Text>
                  <Text style={styles.sectionBody}>
                    {formatEventDate(selectedEvent.startsAt)}
                  </Text>
                </View>

                <View style={styles.eventDetailActions}>
                  <Pressable
                    accessibilityLabel="Event settings"
                    onPress={() => setIsEventSettingsModalOpen(true)}
                    style={[styles.secondaryButton, styles.iconActionButton]}
                  >
                    <AppIcon color={theme.primary} name="cog-outline" size={20} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.eventStatsRow}>
                <View style={styles.eventStatCard}>
                  <Text style={styles.eventStatLabel}>{t("guests")}</Text>
                  <Text style={styles.eventStatValue}>{selectedEvent.guests.length}</Text>
                </View>
                <View style={styles.eventStatCard}>
                  <Text style={styles.eventStatLabel}>{t("arrived")}</Text>
                  <Text style={styles.eventStatValue}>{countArrivals(selectedEvent)}</Text>
                </View>
              </View>


              <TextInput
                autoCapitalize="none"
                onChangeText={setGuestSearchQuery}
                placeholder={t("searchGuestsPlaceholder")}
                style={styles.input}
                value={guestSearchQuery}
              />

              <View style={styles.compactGuestList}>
                {filteredGuests.length ? (
                  filteredGuests.map((guest) => {
                    const arrived = guest.status === "ARRIVED";

                    return (
                      <Pressable
                        key={guest.id}
                        onPress={() => setSelectedGuestId(guest.id)}
                        style={styles.compactGuestItem}
                      >
                        <View style={styles.flexFill}>
                          <Text style={styles.rowTitle}>{guest.fullName}</Text>
                          <Text style={styles.compactGuestMeta}>{guest.uid}</Text>
                        </View>
                        <View style={[styles.statusPill, arrived ? styles.arrivedPill : styles.pendingPill]}>
                          <Text
                            style={[
                              styles.statusPillText,
                              arrived ? styles.arrivedPillText : styles.pendingPillText,
                            ]}
                          >
                            {arrived ? t("statusArrived") : t("statusPending")}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })
                ) : selectedEvent.guests.length ? (
                  <Text style={styles.emptyState}>{t("noGuestsMatch")}</Text>
                ) : (
                  <Text style={styles.emptyState}>
                    No guests have been added to this event yet.
                  </Text>
                )}
              </View>
            </View>
          ) : null}
        </>
      )}

      <Modal
        animationType="slide"
        onRequestClose={() => setIsCreateAccountModalOpen(false)}
        transparent
        visible={isCreateAccountModalOpen}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("createAccount")}</Text>
              <Pressable
                accessibilityLabel="Close create account"
                onPress={() => setIsCreateAccountModalOpen(false)}
                style={[styles.secondaryButton, styles.iconButton]}
              >
                <AppIcon color={theme.primary} name="close" size={20} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <FormField label={t("firstName")}>
                <TextInput
                  onChangeText={(firstName) => setAccountForm({ ...accountForm, firstName })}
                  placeholder="Julia"
                  style={styles.input}
                  value={accountForm.firstName}
                />
              </FormField>
              <FormField label={t("lastName")}>
                <TextInput
                  onChangeText={(lastName) => setAccountForm({ ...accountForm, lastName })}
                  placeholder="Smith"
                  style={styles.input}
                  value={accountForm.lastName}
                />
              </FormField>
              <FormField label="Phone number (optional)">
                <TextInput
                  keyboardType="phone-pad"
                  onChangeText={(phone) => setAccountForm({ ...accountForm, phone })}
                  placeholder="+380 ..."
                  style={styles.input}
                  value={accountForm.phone}
                />
              </FormField>
              <FormField label="Email (optional)">
                <TextInput
                  autoCapitalize="none"
                  keyboardType="email-address"
                  onChangeText={(email) => setAccountForm({ ...accountForm, email })}
                  placeholder="j.smith@example.com"
                  style={styles.input}
                  value={accountForm.email}
                />
              </FormField>
              <FormField label="Role">
                <RoleSelector
                  onChange={(role) => setAccountForm({ ...accountForm, role })}
                  value={accountForm.role}
                />
              </FormField>
              <PrimaryButton
                label="Confirm creation"
                onPress={async () => {
                  const normalized = normalizeAccountInput(accountForm);
                  const result = await onCreateAccount(normalized);

                  if (result) {
                    setRecentAccountResult(result);
                    setSelectedUserId(result.user.id);
                    setAccountForm({
                      firstName: "",
                      lastName: "",
                      phone: "",
                      email: "",
                      role: "GUARD",
                    });
                    setIsCreateAccountModalOpen(false);
                  }
                }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={closeSelectedUserModal}
        transparent
        visible={Boolean(selectedUser)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedUser ? selectedUser.fullName : "Account details"}
              </Text>
              <View style={styles.modalHeaderActions}>
                {selectedUser ? (
                  <Pressable
                    accessibilityLabel="Edit account"
                    onPress={() => openEditAccountModal(selectedUser)}
                    style={[styles.secondaryButton, styles.iconButton]}
                  >
                    <AppIcon color={theme.primary} name="pencil-outline" size={20} />
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityLabel="Close account details"
                  onPress={closeSelectedUserModal}
                  style={[styles.secondaryButton, styles.iconButton]}
                >
                  <AppIcon color={theme.primary} name="close" size={20} />
                </Pressable>
              </View>
            </View>

            {selectedUser ? (
              <ScrollView contentContainerStyle={styles.modalBody}>
                {recentAccountResult?.user.id === selectedUser.id ? (
                  <View style={styles.infoBanner}>
                    <Text style={styles.infoBannerTitle}>Temporary credentials</Text>
                    <Text style={styles.infoBannerText}>Username</Text>
                    <Text style={styles.infoBannerMono}>@{recentAccountResult.user.username}</Text>
                    <Text style={styles.infoBannerText}>Temporary password</Text>
                    <Text style={styles.infoBannerMono}>
                      {recentAccountResult.temporaryPassword}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.accountHero}>
                  <View style={styles.accountAvatar}>
                    <Text style={styles.accountAvatarText}>
                      {getInitials(selectedUser.fullName)}
                    </Text>
                  </View>
                  <View style={styles.accountHeroBody}>
                    <View>
                      <Text style={styles.accountHeroName}>{selectedUser.fullName}</Text>
                      <Text style={styles.accountHeroMeta}>@{selectedUser.username}</Text>
                    </View>
                    <View style={styles.accountHeroBadges}>
                      <RoleBadge role={selectedUser.role} />
                      <View
                        style={[
                          styles.stateBadge,
                          selectedUser.isActive
                            ? styles.stateBadgeActive
                            : styles.stateBadgeDisabled,
                        ]}
                      >
                        <Text
                          style={[
                            styles.stateBadgeText,
                            selectedUser.isActive
                              ? styles.stateBadgeTextActive
                              : styles.stateBadgeTextDisabled,
                          ]}
                        >
                          {selectedUser.isActive ? "ACTIVE" : "DISABLED"}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View style={styles.accountSection}>
                  <Text style={styles.accountSectionTitle}>Identity</Text>
                  <View style={styles.accountGrid}>
                    <DetailRow label="First name" value={selectedUser.firstName} />
                    <DetailRow label="Last name" value={selectedUser.lastName} />
                    <DetailRow label="Role" value={selectedUser.role} />
                    <DetailRow
                      label="Created"
                      value={
                        selectedUser.createdAt
                          ? formatEventDate(selectedUser.createdAt)
                          : "Unknown"
                      }
                    />
                  </View>
                </View>

                <View style={styles.accountSection}>
                  <Text style={styles.accountSectionTitle}>Contact</Text>
                  <View style={styles.accountGrid}>
                    <DetailRow label="Phone" value={selectedUser.phone || "Not provided"} wide />
                    <DetailRow label="Email" value={selectedUser.email || "Not provided"} wide />
                  </View>
                </View>

                <View style={styles.modalActions}>
                  <Pressable
                    accessibilityLabel={selectedUser.isActive ? "Disable account" : "Enable account"}
                    disabled={isSelectedCurrentUser}
                    onPress={async () => {
                      const ok = await onSetAccountActive(selectedUser.id, !selectedUser.isActive);

                      if (ok) {
                        setRecentAccountResult(null);
                      }
                    }}
                    style={[
                      styles.neutralButton,
                      styles.iconActionButton,
                      isSelectedCurrentUser && styles.actionButtonDisabled,
                    ]}
                  >
                    <AppIcon
                      color={theme.ink}
                      name={selectedUser.isActive ? "pause-circle-outline" : "check-circle-outline"}
                      size={22}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Delete account"
                    disabled={isSelectedCurrentUser}
                    onPress={() => setIsDeleteConfirmModalOpen(true)}
                    style={[
                      styles.destructiveButton,
                      styles.iconActionButton,
                      isSelectedCurrentUser && styles.actionButtonDisabled,
                    ]}
                  >
                    <AppIcon color={theme.danger} name="trash-can-outline" size={22} />
                  </Pressable>
                </View>
                {isSelectedCurrentUser ? (
                  <Text style={styles.helperText}>
                    Your own admin account can be edited, but it cannot be disabled or deleted.
                  </Text>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={closeEditAccountModal}
        transparent
        visible={isEditAccountModalOpen && Boolean(selectedUser)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit account</Text>
              <Pressable
                accessibilityLabel="Close edit account"
                onPress={closeEditAccountModal}
                style={[styles.secondaryButton, styles.iconButton]}
              >
                <AppIcon color={theme.primary} name="close" size={20} />
              </Pressable>
            </View>

            {selectedUser ? (
              <ScrollView contentContainerStyle={styles.modalBody}>
                <FormField label={t("firstName")}>
                  <TextInput
                    onChangeText={(firstName) => {
                      setEditAccountNotice("");
                      setEditAccountForm({ ...editAccountForm, firstName });
                    }}
                    placeholder="Julia"
                    style={styles.input}
                    value={editAccountForm.firstName}
                  />
                </FormField>
                <FormField label={t("lastName")}>
                  <TextInput
                    onChangeText={(lastName) => {
                      setEditAccountNotice("");
                      setEditAccountForm({ ...editAccountForm, lastName });
                    }}
                    placeholder="Smith"
                    style={styles.input}
                    value={editAccountForm.lastName}
                  />
                </FormField>
                <FormField label="Phone number (optional)">
                  <TextInput
                    keyboardType="phone-pad"
                    onChangeText={(phone) => {
                      setEditAccountNotice("");
                      setEditAccountForm({ ...editAccountForm, phone });
                    }}
                    placeholder="+380 ..."
                    style={styles.input}
                    value={editAccountForm.phone}
                  />
                </FormField>
                <FormField label="Email (optional)">
                  <TextInput
                    autoCapitalize="none"
                    keyboardType="email-address"
                    onChangeText={(email) => {
                      setEditAccountNotice("");
                      setEditAccountForm({ ...editAccountForm, email });
                    }}
                    placeholder="j.smith@example.com"
                    style={styles.input}
                    value={editAccountForm.email}
                  />
                </FormField>
                <FormField label="Role">
                  <RoleSelector
                    onChange={(role) => {
                      setEditAccountNotice("");
                      setEditAccountForm({ ...editAccountForm, role });
                    }}
                    value={editAccountForm.role}
                  />
                </FormField>
                <View style={styles.accountSection}>
                  <Text style={styles.accountSectionTitle}>Change Password</Text>
                  <FormField label="New password (optional)">
                    <TextInput
                      autoCapitalize="none"
                      onChangeText={(password) => {
                        setEditAccountNotice("");
                        setEditPassword(password);
                      }}
                      placeholder="Leave blank to keep current password"
                      secureTextEntry
                      style={styles.input}
                      value={editPassword}
                    />
                  </FormField>
                  <FormField label="Confirm new password">
                    <TextInput
                      autoCapitalize="none"
                      onChangeText={(password) => {
                        setEditAccountNotice("");
                        setEditPasswordConfirm(password);
                      }}
                      placeholder="Repeat the new password"
                      secureTextEntry
                      style={styles.input}
                      value={editPasswordConfirm}
                    />
                  </FormField>
                  <Text style={styles.helperText}>
                    Leave both password fields empty if you only want to update profile details.
                  </Text>
                </View>
                {isSelectedCurrentUser ? (
                  <Text style={styles.helperText}>
                    You can update your own details here, but your current admin role is locked.
                  </Text>
                ) : null}
                {editAccountNotice ? (
                  <Text style={styles.formNoticeText}>{editAccountNotice}</Text>
                ) : null}
                <PrimaryButton
                  label="Save changes"
                  onPress={async () => {
                    if (!selectedUser) {
                      return;
                    }

                    const trimmedPassword = editPassword.trim();
                    const trimmedPasswordConfirm = editPasswordConfirm.trim();

                    if (trimmedPassword || trimmedPasswordConfirm) {
                      if (trimmedPassword.length < 6) {
                        setEditAccountNotice("New password must be at least 6 characters long.");
                        return;
                      }

                      if (trimmedPassword !== trimmedPasswordConfirm) {
                        setEditAccountNotice("New password fields must match.");
                        return;
                      }
                    }

                    const normalized = normalizeAccountInput(editAccountForm);
                    const input: UpdateAccountInput = isSelectedCurrentUser
                      ? { ...normalized, password: trimmedPassword, role: selectedUser.role }
                      : { ...normalized, password: trimmedPassword };
                    const result = await onUpdateAccount(selectedUser.id, input);

                    if (result) {
                      closeEditAccountModal();
                      setRecentAccountResult(null);
                      return;
                    }

                    setEditAccountNotice("Account changes could not be saved.");
                  }}
                />
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => setIsDeleteConfirmModalOpen(false)}
        transparent
        visible={isDeleteConfirmModalOpen && Boolean(selectedUser)}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={[styles.confirmModalCard, styles.shadow]}>
            <Text style={styles.confirmModalTitle}>Delete this account?</Text>
            <Text style={styles.confirmModalBody}>
              Are you sure you want to delete this account? This action cannot be undone.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setIsDeleteConfirmModalOpen(false)}
                style={styles.neutralButton}
              >
                <Text style={styles.neutralButtonText}>{t("cancel")}</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Confirm delete account"
                onPress={async () => {
                  if (!selectedUser) {
                    return;
                  }

                  const ok = await onDeleteAccount(selectedUser.id);

                  if (ok) {
                    setIsDeleteConfirmModalOpen(false);
                    closeSelectedUserModal();
                  }
                }}
                style={styles.destructiveButton}
              >
                <Text style={styles.destructiveButtonText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={closeEventModals}
        transparent
        visible={isCreateEventModalOpen || isEditEventModalOpen}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isEditEventModalOpen ? t("editEvent") : t("createEventTitle")}
              </Text>
              <Pressable
                accessibilityLabel="Close event modal"
                onPress={closeEventModals}
                style={[styles.secondaryButton, styles.iconButton]}
              >
                <AppIcon color={theme.primary} name="close" size={20} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <FormField label="Event name">
                <TextInput
                  onChangeText={(name) => setEventDraft((current) => ({ ...current, name }))}
                  placeholder="Security partner summit"
                  style={styles.input}
                  value={eventDraft.name}
                />
              </FormField>
              <FormField label="Date">
                <Pressable
                  onPress={() => setEventPickerMode("date")}
                  style={styles.selectorButton}
                >
                  <Text style={styles.selectorButtonText}>
                    {formatDateForField(eventDraft.startsAt)}
                  </Text>
                  <AppIcon color={theme.primary} name="calendar-month-outline" size={18} />
                </Pressable>
              </FormField>
              <FormField label="Time">
                <Pressable
                  onPress={() => setEventPickerMode("time")}
                  style={styles.selectorButton}
                >
                  <Text style={styles.selectorButtonText}>
                    {formatTimeForField(eventDraft.startsAt)}
                  </Text>
                  <AppIcon color={theme.primary} name="clock-outline" size={18} />
                </Pressable>
              </FormField>

              {eventPickerMode ? (
                <DateTimePicker
                  mode={eventPickerMode}
                  onChange={handleEventPickerChange}
                  value={eventDraft.startsAt}
                />
              ) : null}

              <PrimaryButton
                label={isEditEventModalOpen ? "Save changes" : "Confirm creation"}
                onPress={() => {
                  void (isEditEventModalOpen ? handleUpdateEvent() : handleCreateEvent());
                }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => setIsEventSettingsModalOpen(false)}
        transparent
        visible={isEventSettingsModalOpen && Boolean(selectedEvent)}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={[styles.settingsModalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Event settings</Text>
              <Pressable
                accessibilityLabel="Close event settings"
                onPress={() => setIsEventSettingsModalOpen(false)}
                style={[styles.secondaryButton, styles.iconButton]}
              >
                <AppIcon color={theme.primary} name="close" size={20} />
              </Pressable>
            </View>

            <View style={styles.settingsOptionList}>
              <Pressable
                onPress={async () => {
                  setIsEventSettingsModalOpen(false);
                  await handleImportGuestList();
                }}
                style={styles.settingsOptionButton}
              >
                <AppIcon color={theme.primary} name="file-import-outline" size={18} />
                <Text style={styles.settingsOptionText}>{t("importList")}</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setIsEventSettingsModalOpen(false);
                  if (selectedEvent) {
                    openEditEventModal(selectedEvent);
                  }
                }}
                style={styles.settingsOptionButton}
              >
                <AppIcon color={theme.primary} name="pencil-outline" size={18} />
                <Text style={styles.settingsOptionText}>{t("editList")}</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setIsEventSettingsModalOpen(false);
                  openExportGuestListModal();
                }}
                style={styles.settingsOptionButton}
              >
                <AppIcon color={theme.primary} name="email-outline" size={18} />
                <Text style={styles.settingsOptionText}>{t("exportList")}</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setIsEventSettingsModalOpen(false);
                  setIsAddGuestModalOpen(true);
                }}
                style={styles.settingsOptionButton}
              >
                <AppIcon color={theme.primary} name="account-plus-outline" size={18} />
                <Text style={styles.settingsOptionText}>{t("addGuest")}</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setIsEventSettingsModalOpen(false);
                  setIsDeleteEventModalOpen(true);
                }}
                style={styles.settingsDangerButton}
              >
                <AppIcon color={theme.danger} name="trash-can-outline" size={18} />
                <Text style={styles.settingsDangerText}>{t("deleteList")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        animationType="slide"
        onRequestClose={closeExportGuestListModal}
        transparent
        visible={isExportGuestListModalOpen && Boolean(selectedEvent)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("exportGuestListTitle")}</Text>
              <Pressable
                accessibilityLabel="Close export guest list"
                onPress={closeExportGuestListModal}
                style={[styles.secondaryButton, styles.iconButton]}
              >
                <AppIcon color={theme.primary} name="close" size={20} />
              </Pressable>
            </View>

            {selectedEvent ? (
              <ScrollView contentContainerStyle={styles.modalBody}>
                <Text style={styles.helperText}>
                  Create a guest list file for {selectedEvent.name} and open it in a new email draft.
                </Text>
                <FormField label={t("exportRecipientOptional")}>
                  <TextInput
                    autoCapitalize="none"
                    keyboardType="email-address"
                    onChangeText={setExportRecipientEmail}
                    placeholder="security.team@example.com"
                    style={styles.input}
                    value={exportRecipientEmail}
                  />
                </FormField>
                <FormField label={t("fileFormat")}>
                  <View style={styles.chipWrap}>
                    {(["XLSX", "CSV"] as ExportFormat[]).map((value) => (
                      <Pressable
                        key={value}
                        onPress={() => setExportFormat(value)}
                        style={[styles.chip, exportFormat === value && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            exportFormat === value && styles.chipTextActive,
                          ]}
                        >
                          {value}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </FormField>
                <Text style={styles.helperText}>
                  If you leave the email field empty, your mail app will open so you can choose the recipient there.
                </Text>
                <PrimaryButton label={t("createAndEmailExport")} onPress={() => {
                  void handleExportGuestList();
                }} />
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
      <Modal
        animationType="slide"
        onRequestClose={() => setIsAddGuestModalOpen(false)}
        transparent
        visible={isAddGuestModalOpen && Boolean(selectedEvent)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("addGuestTitle")}</Text>
              <Pressable
                accessibilityLabel="Close add guest"
                onPress={() => setIsAddGuestModalOpen(false)}
                style={[styles.secondaryButton, styles.iconButton]}
              >
                <AppIcon color={theme.primary} name="close" size={20} />
              </Pressable>
            </View>

            {selectedEvent ? (
              <ScrollView contentContainerStyle={styles.modalBody}>
                <FormField label={t("firstName")}>
                  <TextInput
                    onChangeText={(firstName) => setManualGuest({ ...manualGuest, firstName })}
                    placeholder="Iryna"
                    style={styles.input}
                    value={manualGuest.firstName}
                  />
                </FormField>
                <FormField label={t("lastName")}>
                  <TextInput
                    onChangeText={(lastName) => setManualGuest({ ...manualGuest, lastName })}
                    placeholder="Shevchenko"
                    style={styles.input}
                    value={manualGuest.lastName}
                  />
                </FormField>
                <FormField label={t("departmentOptional")}>
                  <TextInput
                    onChangeText={(department) => setManualGuest({ ...manualGuest, department })}
                    placeholder="Operations"
                    style={styles.input}
                    value={manualGuest.department}
                  />
                </FormField>
                <FormField label={t("roleOptional")}>
                  <TextInput
                    onChangeText={(roleTitle) => setManualGuest({ ...manualGuest, roleTitle })}
                    placeholder="Project manager"
                    style={styles.input}
                    value={manualGuest.roleTitle}
                  />
                </FormField>
                <FormField label={t("mobileOptional")}>
                  <TextInput
                    keyboardType="phone-pad"
                    onChangeText={(mobileNumber) =>
                      setManualGuest({ ...manualGuest, mobileNumber })
                    }
                    placeholder="+380 ..."
                    style={styles.input}
                    value={manualGuest.mobileNumber}
                  />
                </FormField>
                <Text style={styles.helperText}>
                  {t("guestUidHelp")}
                </Text>
                <PrimaryButton
                  label={t("addGuestConfirm")}
                  onPress={async () => {
                    const added = await onAddGuest(selectedEvent.id, {
                      firstName: manualGuest.firstName.trim(),
                      lastName: manualGuest.lastName.trim(),
                      department: manualGuest.department.trim(),
                      roleTitle: manualGuest.roleTitle.trim(),
                      mobileNumber: manualGuest.mobileNumber.trim(),
                    });

                    if (added) {
                      resetManualGuest();
                      setIsAddGuestModalOpen(false);
                    }
                  }}
                />
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={() => setSelectedGuestId(null)}
        transparent
        visible={Boolean(selectedEvent && selectedGuest)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("guestDetails")}</Text>
              <Pressable
                accessibilityLabel="Close guest details"
                onPress={() => setSelectedGuestId(null)}
                style={[styles.secondaryButton, styles.iconButton]}
              >
                <AppIcon color={theme.primary} name="close" size={20} />
              </Pressable>
            </View>

            {selectedEvent && selectedGuest ? (
              <ScrollView contentContainerStyle={styles.modalBody}>
                <View style={styles.accountHero}>
                  <View style={styles.accountAvatar}>
                    <Text style={styles.accountAvatarText}>{getInitials(selectedGuest.fullName).toLowerCase()}</Text>
                  </View>
                  <View style={styles.accountHeroBody}>
                    <Text style={styles.accountHeroName}>{selectedGuest.fullName}</Text>
                    <Text style={styles.accountHeroMeta}>{selectedGuest.uid}</Text>
                    <View style={styles.accountHeroBadges}>
                      <View
                        style={[
                          styles.statusPill,
                          selectedGuest.status === "ARRIVED" ? styles.arrivedPill : styles.pendingPill,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            selectedGuest.status === "ARRIVED"
                              ? styles.arrivedPillText
                              : styles.pendingPillText,
                          ]}
                        >
                          {selectedGuest.status === "ARRIVED" ? t("statusArrived") : t("statusPending")}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View style={styles.detailList}>
                  <DetailRow label="Department" value={selectedGuest.department || "Not provided"} wide />
                  <DetailRow label="Role" value={selectedGuest.roleTitle || "Not provided"} wide />
                  <DetailRow label="Mobile number" value={selectedGuest.mobileNumber || "Not provided"} wide />
                  <DetailRow label="Check-in" value={formatCheckInTime(selectedGuest.checkedInAt)} wide />
                </View>

                <Pressable
                  onPress={async () => {
                    await onToggleArrival(selectedEvent.id, selectedGuest.id);
                    setSelectedGuestId(null);
                  }}
                  style={
                    selectedGuest.status === "ARRIVED"
                      ? [styles.secondaryButton, styles.secondaryButtonDanger, styles.guestModalActionButton]
                      : [styles.primaryButton, styles.guestModalActionButton]
                  }
                >
                  <Text
                    style={
                      selectedGuest.status === "ARRIVED"
                        ? [styles.secondaryButtonText, styles.secondaryButtonDangerText]
                        : styles.primaryButtonText
                    }
                  >
                    {selectedGuest.status === "ARRIVED" ? t("markNotArrived") : t("markAsArrived")}
                  </Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
      <Modal
        animationType="fade"
        onRequestClose={() => setIsDeleteEventModalOpen(false)}
        transparent
        visible={isDeleteEventModalOpen && Boolean(selectedEvent)}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={[styles.confirmModalCard, styles.shadow]}>
            <Text style={styles.confirmModalTitle}>{t("deleteEventQuestion")}</Text>
            <Text style={styles.confirmModalBody}>
              {t("deleteEventBody")}
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setIsDeleteEventModalOpen(false)}
                style={styles.neutralButton}
              >
                <Text style={styles.neutralButtonText}>{t("cancel")}</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (!selectedEvent) {
                    return;
                  }

                  const deleted = await onDeleteEvent(selectedEvent.id);

                  if (deleted) {
                    setIsDeleteEventModalOpen(false);
                    closeEventModals();
                  }
                }}
                style={styles.destructiveButton}
              >
                <Text style={styles.destructiveButtonText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

function compareGuestsForList(left: GuestRecord, right: GuestRecord) {
  if (left.status !== right.status) {
    return left.status === "ARRIVED" ? 1 : -1;
  }

  return left.fullName.localeCompare(right.fullName);
}

function createGuestExportFile(event: EventRecord, format: ExportFormat) {
  const exportDirectory = new Directory(Paths.document, "guest-exports");
  exportDirectory.create({ idempotent: true, intermediates: true });

  const exportFile = new File(
    exportDirectory,
    `${slugifyFilePart(event.name)}-${Date.now()}.${format.toLocaleLowerCase()}`
  );
  exportFile.create({ intermediates: true, overwrite: true });

  const rows = buildGuestExportRows(event);

  if (format === "CSV") {
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    exportFile.write(csv);
    return exportFile.uri;
  }

  const workbook = XLSX.utils.book_new();
  const summarySheet = XLSX.utils.aoa_to_sheet([
    ["Event", event.name],
    ["Scheduled", formatEventDate(event.startsAt)],
    ["Exported", new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date())],
    ["Guest count", rows.length],
  ]);
  const guestsSheet = XLSX.utils.json_to_sheet(rows);
  guestsSheet["!cols"] = [
    { wch: 10 },
    { wch: 26 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");
  XLSX.utils.book_append_sheet(workbook, guestsSheet, "Guests");

  const base64Workbook = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "base64",
  });
  exportFile.write(base64Workbook, { encoding: "base64" });
  return exportFile.uri;
}

function buildGuestExportRows(event: EventRecord) {
  return [...event.guests].sort(compareGuestsForList).map((guest, index) => ({
    "Guest #": index + 1,
    UID: guest.uid,
    "Full name": guest.fullName,
    "First name": guest.firstName,
    "Last name": guest.lastName,
    Department: guest.department || "",
    Role: guest.roleTitle || "",
    "Mobile number": guest.mobileNumber || "",
    Status: guest.status,
    "Check-in time": guest.checkedInAt ? formatCheckInTime(guest.checkedInAt) : "Not arrived",
    Event: event.name,
    Scheduled: formatEventDate(event.startsAt),
  }));
}

function slugifyFilePart(value: string) {
  const normalized = value
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "guest-list";
}

function matchesGuestSearch(guest: GuestRecord, query: string) {
  const normalized = query.trim().toLocaleLowerCase();

  if (!normalized) {
    return true;
  }

  return [
    guest.fullName,
    guest.uid,
    guest.department,
    guest.roleTitle,
    guest.mobileNumber ?? "",
    guest.status,
  ].some((value) => value.toLocaleLowerCase().includes(normalized));
}

function DetailRow({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <View
      style={[
        styles.detailRow,
        styles.accountGridItem,
        wide && styles.accountGridItemWide,
      ]}
    >
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function getInitials(fullName: string) {
  const parts = fullName
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  return (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
}

function formatDateForField(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
  }).format(date);
}

function formatTimeForField(date: Date) {
  return new Intl.DateTimeFormat("en", {
    timeStyle: "short",
  }).format(date);
}

function toEventInput(draft: EventDraft): NewEventInput {
  return {
    name: draft.name.trim(),
    date: formatDateInputValue(draft.startsAt),
    time: formatTimeInputValue(draft.startsAt),
  };
}

function formatDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTimeInputValue(date: Date) {
  const hours = `${date.getHours()}`.padStart(2, "0");
  const minutes = `${date.getMinutes()}`.padStart(2, "0");
  return `${hours}:${minutes}`;
}

function mapSpreadsheetRowToGuest(row: Record<string, unknown>): GuestImportInput | null {
  const normalized = Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      normalizeHeader(key),
      typeof value === "string" ? value.trim() : String(value ?? "").trim(),
    ])
  );

  const firstName =
    getSpreadsheetValue(normalized, ["first name", "firstname", "first_name"]) || "";
  const lastName =
    getSpreadsheetValue(normalized, ["last name", "lastname", "last_name", "surname"]) || "";
  const fullName =
    getSpreadsheetValue(normalized, ["full name", "fullname", "guest name", "name"]) || "";

  let resolvedFirstName = firstName;
  let resolvedLastName = lastName;

  if ((!resolvedFirstName || !resolvedLastName) && fullName) {
    const parts = fullName.split(/\s+/).filter(Boolean);
    resolvedFirstName = resolvedFirstName || parts[0] || "";
    resolvedLastName = resolvedLastName || parts.slice(1).join(" ");
  }

  if (!resolvedFirstName || !resolvedLastName) {
    return null;
  }

  return {
    firstName: resolvedFirstName,
    lastName: resolvedLastName,
    department:
      getSpreadsheetValue(normalized, ["department", "dept", "division", "team"]) || "",
    roleTitle:
      getSpreadsheetValue(normalized, ["role", "title", "position", "job title"]) || "",
    mobileNumber:
      getSpreadsheetValue(normalized, [
        "mobile",
        "mobile number",
        "mob number",
        "phone",
        "phone number",
        "number",
      ]) || "",
  };
}

function normalizeHeader(value: string) {
  return value
    .toLocaleLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getSpreadsheetValue(
  normalized: Record<string, string>,
  aliases: string[]
) {
  for (const alias of aliases) {
    if (normalized[alias]) {
      return normalized[alias];
    }
  }

  return "";
}































