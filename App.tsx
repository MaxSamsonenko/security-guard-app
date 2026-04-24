import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { AppSettingsModal } from "./src/components/AppSettingsModal";
import { Notice } from "./src/components/common";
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
    language,
    t,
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
    setLanguage,
    toggleArrival,
    unlockWithPin,
  } = useSecurityApp();
  const [loginForm, setLoginForm] = useState({
    username: "",
    password: "",
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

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
        <Notice onDismiss={dismissNotice} text={notice} t={t} />
        {!isReady ? (
          <LoadingScreen t={t} />
        ) : !currentUser ? (
          <LoginScreen
            form={loginForm}
            onChange={setLoginForm}
            onLogin={handleLogin}
            t={t}
          />
        ) : requiresPinSetup ? (
          <PinSetupScreen
            name={currentUser.fullName}
            onSubmit={savePin}
            t={t}
          />
        ) : isLocked ? (
          <PinLockScreen
            name={currentUser.fullName}
            onLogout={() => {
              void logout();
            }}
            onUnlock={unlockWithPin}
            t={t}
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
              onOpenSettings={() => setIsSettingsOpen(true)}
              onSetAccountActive={setAccountActive}
              onToggleArrival={toggleArrival}
              onUpdateAccount={updateAccount}
              onUpdateEvent={updateEvent}
              t={t}
            />
            <AppSettingsModal
              hasPin={hasPin}
              language={language}
              onChangeLanguage={(nextLanguage) => {
                void setLanguage(nextLanguage);
              }}
              onClose={() => setIsSettingsOpen(false)}
              onSavePin={changePin}
              t={t}
              visible={isSettingsOpen}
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
              onOpenSettings={() => setIsSettingsOpen(true)}
              onToggleArrival={toggleArrival}
              t={t}
            />
            <AppSettingsModal
              hasPin={hasPin}
              language={language}
              onChangeLanguage={(nextLanguage) => {
                void setLanguage(nextLanguage);
              }}
              onClose={() => setIsSettingsOpen(false)}
              onSavePin={changePin}
              t={t}
              visible={isSettingsOpen}
            />
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
