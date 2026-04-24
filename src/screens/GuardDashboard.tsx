import { useEffect, useState } from "react";
import * as MailComposer from "expo-mail-composer";
import { Directory, File, Paths } from "expo-file-system";
import * as XLSX from "xlsx";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { AppIcon, MiniStat, PrimaryButton, TopBar } from "../components/common";
import { styles } from "../styles";
import { theme } from "../theme";
import type { EventRecord, GuestRecord, NewGuestInput, UserRecord } from "../types";
import { countArrivals, formatCheckInTime, formatEventDate } from "../utils/format";

type ExportFormat = "XLSX" | "CSV";

const keyboardBehavior = Platform.OS === "ios" ? "padding" : "height";


export function GuardDashboard({
  currentUser,
  events,
  notice,
  onAddGuest,
  onLogout,
  onOpenSettings,
  onToggleArrival,
}: {
  currentUser: UserRecord;
  events: EventRecord[];
  notice: string;
  onAddGuest: (eventId: string, input: NewGuestInput) => Promise<boolean>;
  onLogout: () => Promise<void>;
  onOpenSettings: () => void;
  onToggleArrival: (eventId: string, guestId: string) => Promise<void>;
}) {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    events[0]?.id ?? null
  );
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [manualGuest, setManualGuest] = useState<NewGuestInput>({
    firstName: "",
    lastName: "",
    department: "",
    roleTitle: "",
    mobileNumber: "",
  });
  const [isAddGuestModalOpen, setIsAddGuestModalOpen] = useState(false);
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
    setSelectedGuestId(null);
  }, [selectedEventId]);

  const selectedEvent =
    events.find((event) => event.id === selectedEventId) ?? events[0] ?? null;
  const selectedGuest =
    selectedEvent?.guests.find((guest) => guest.id === selectedGuestId) ?? null;
  const filteredGuests = selectedEvent
    ? selectedEvent.guests
        .filter((guest) => matchesGuestSearch(guest, search))
        .sort(compareGuestsForList)
    : [];

  const resetManualGuest = () => {
    setManualGuest({
      firstName: "",
      lastName: "",
      department: "",
      roleTitle: "",
      mobileNumber: "",
    });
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
      return;
    }

    const isMailAvailable = await MailComposer.isAvailableAsync();

    if (!isMailAvailable) {
      return;
    }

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
      />

      <View style={[styles.card, styles.shadow]}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.flexFill}>
            <Text style={styles.sectionTitle}>Events</Text>
          </View>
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
                <MiniStat label="Guests" value={String(event.guests.length)} />
              </Pressable>
            ))
          ) : (
            <Text style={styles.emptyState}>No events are available yet.</Text>
          )}
        </View>
      </View>

      {selectedEvent ? (
        <View style={[styles.card, styles.shadow]}>
          <View style={styles.eventDetailHeader}>
            <View style={styles.flexFill}>
              <Text style={styles.sectionTitle}>{selectedEvent.name}</Text>
              <Text style={styles.sectionBody}>{formatEventDate(selectedEvent.startsAt)}</Text>
            </View>
          </View>

          <View style={styles.eventStatsRow}>
            <View style={styles.eventStatCard}>
              <Text style={styles.eventStatLabel}>Guests</Text>
              <Text style={styles.eventStatValue}>{selectedEvent.guests.length}</Text>
            </View>
            <View style={styles.eventStatCard}>
              <Text style={styles.eventStatLabel}>Arrived</Text>
              <Text style={styles.eventStatValue}>{countArrivals(selectedEvent)}</Text>
            </View>
          </View>

          <View style={styles.actionBar}>
            <Pressable onPress={openExportGuestListModal} style={styles.primaryActionButton}>
              <AppIcon color="#FFFFFF" name="email-outline" size={18} />
              <Text style={styles.primaryActionButtonText}>Export list</Text>
            </Pressable>
            <Pressable
              onPress={() => setIsAddGuestModalOpen(true)}
              style={styles.primaryActionButton}
            >
              <AppIcon color="#FFFFFF" name="account-plus-outline" size={18} />
              <Text style={styles.primaryActionButtonText}>Add guest</Text>
            </Pressable>
          </View>

          <TextInput
            autoCapitalize="none"
            onChangeText={setSearch}
            placeholder="Search guests by name, UID, department, role, or number"
            style={styles.input}
            value={search}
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
                        {arrived ? "ARRIVED" : "PENDING"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            ) : selectedEvent.guests.length ? (
              <Text style={styles.emptyState}>No guests match your search.</Text>
            ) : (
              <Text style={styles.emptyState}>No guests have been added to this event yet.</Text>
            )}
          </View>
        </View>
      ) : null}

      <Modal
        animationType="slide"
        onRequestClose={closeExportGuestListModal}
        transparent
        visible={isExportGuestListModalOpen && Boolean(selectedEvent)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.shadow]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Export guest list</Text>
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
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Recipient email (optional)</Text>
                  <TextInput
                    autoCapitalize="none"
                    keyboardType="email-address"
                    onChangeText={setExportRecipientEmail}
                    placeholder="security.team@example.com"
                    style={styles.input}
                    value={exportRecipientEmail}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>File format</Text>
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
                </View>
                <Text style={styles.helperText}>
                  If you leave the email field empty, your mail app will open so you can choose the recipient there.
                </Text>
                <PrimaryButton
                  label="Create and email export"
                  onPress={() => {
                    void handleExportGuestList();
                  }}
                />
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
              <Text style={styles.modalTitle}>Add guest</Text>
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
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>First name</Text>
                  <TextInput
                    onChangeText={(firstName) => setManualGuest({ ...manualGuest, firstName })}
                    placeholder="Iryna"
                    style={styles.input}
                    value={manualGuest.firstName}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Last name</Text>
                  <TextInput
                    onChangeText={(lastName) => setManualGuest({ ...manualGuest, lastName })}
                    placeholder="Shevchenko"
                    style={styles.input}
                    value={manualGuest.lastName}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Department (optional)</Text>
                  <TextInput
                    onChangeText={(department) => setManualGuest({ ...manualGuest, department })}
                    placeholder="Operations"
                    style={styles.input}
                    value={manualGuest.department}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Role (optional)</Text>
                  <TextInput
                    onChangeText={(roleTitle) => setManualGuest({ ...manualGuest, roleTitle })}
                    placeholder="Project manager"
                    style={styles.input}
                    value={manualGuest.roleTitle}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Mobile number (optional)</Text>
                  <TextInput
                    keyboardType="phone-pad"
                    onChangeText={(mobileNumber) =>
                      setManualGuest({ ...manualGuest, mobileNumber })
                    }
                    placeholder="+380 ..."
                    style={styles.input}
                    value={manualGuest.mobileNumber}
                  />
                </View>
                <Text style={styles.helperText}>
                  A unique guest UID will be created automatically after the guest is saved.
                </Text>
                <PrimaryButton
                  label="Add guest"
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
              <Text style={styles.modalTitle}>Guest details</Text>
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
                    <Text style={styles.accountAvatarText}>
                      {getInitials(selectedGuest.fullName).toLowerCase()}
                    </Text>
                  </View>
                  <View style={styles.accountHeroBody}>
                    <Text style={styles.accountHeroName}>{selectedGuest.fullName}</Text>
                    <Text style={styles.accountHeroMeta}>{selectedGuest.uid}</Text>
                    <View style={styles.accountHeroBadges}>
                      <View
                        style={[
                          styles.statusPill,
                          selectedGuest.status === "ARRIVED"
                            ? styles.arrivedPill
                            : styles.pendingPill,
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
                          {selectedGuest.status === "ARRIVED" ? "ARRIVED" : "PENDING"}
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
                    {selectedGuest.status === "ARRIVED" ? "Mark as not arrived" : "Mark as arrived"}
                  </Text>
                </Pressable>
              </ScrollView>
            ) : null}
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








