import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { Notice } from "./src/components/common";
import { PinSettingsModal } from "./src/components/PinSettingsModal";
import { useSecurityApp } from "./src/hooks/useSecurityApp";
import { AdminDashboard } from "./src/screens/AdminDashboard";
import { GuardDashboard } from "./src/screens/GuardDashboard";
import { LoadingScreen } from "./src/screens/LoadingScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { PinLockScreen } from "./src/screens/PinLockScreen";
import { PinSetupScreen } from "./src/screens/PinSetupScreen";
import { styles } from "./src/styles";

export default function App() {
  const {
    currentUser,
    users,
    events,
    isReady,
    notice,
    dismissNotice,
    isLocked,
    requiresPinSetup,
    hasPin,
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
    savePin,
    changePin,
    toggleArrival,
    unlockWithPin,
  } = useSecurityApp();
  const [loginForm, setLoginForm] = useState({
    username: "",
    password: "",
  });
  const [isPinSettingsOpen, setIsPinSettingsOpen] = useState(false);

  const handleLogin = async () => {
    const loggedIn = await login(loginForm.username, loginForm.password);

    if (loggedIn) {
      setLoginForm({ username: "", password: "" });
    }
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
        <StatusBar style="dark" />
        <Notice onDismiss={dismissNotice} text={notice} />
        {!isReady ? (
          <LoadingScreen />
        ) : !currentUser ? (
          <LoginScreen
            form={loginForm}
            onChange={setLoginForm}
            onLogin={handleLogin}
          />
        ) : requiresPinSetup ? (
          <PinSetupScreen
            name={currentUser.fullName}
            onSubmit={savePin}
          />
        ) : isLocked ? (
          <PinLockScreen
            name={currentUser.fullName}
            onLogout={() => {
              void logout();
            }}
            onUnlock={unlockWithPin}
          />
        ) : currentUser.role === "ADMIN" ? (
          <>
            <AdminDashboard
              currentUser={currentUser}
              events={events}
              notice={notice}
              users={users}
              onAddGuest={addGuest}
              onCreateAccount={createAccount}
              onDeleteAccount={deleteAccount}
              onCreateEvent={createEvent}
              onDeleteEvent={deleteEvent}
              onImportGuests={importGuests}
              onLogout={logout}
              onOpenSettings={() => setIsPinSettingsOpen(true)}
              onSetAccountActive={setAccountActive}
              onToggleArrival={toggleArrival}
              onUpdateAccount={updateAccount}
              onUpdateEvent={updateEvent}
            />
            <PinSettingsModal
              hasPin={hasPin}
              onClose={() => setIsPinSettingsOpen(false)}
              onSave={changePin}
              visible={isPinSettingsOpen}
            />
          </>
        ) : (
          <>
            <GuardDashboard
              currentUser={currentUser}
              events={events}
              notice={notice}
              onAddGuest={addGuest}
              onLogout={logout}
              onOpenSettings={() => setIsPinSettingsOpen(true)}
              onToggleArrival={toggleArrival}
            />
            <PinSettingsModal
              hasPin={hasPin}
              onClose={() => setIsPinSettingsOpen(false)}
              onSave={changePin}
              visible={isPinSettingsOpen}
            />
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
