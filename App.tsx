import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { Notice } from "./src/components/common";
import { useSecurityApp } from "./src/hooks/useSecurityApp";
import { AdminDashboard } from "./src/screens/AdminDashboard";
import { GuardDashboard } from "./src/screens/GuardDashboard";
import { LoadingScreen } from "./src/screens/LoadingScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { styles } from "./src/styles";

export default function App() {
  const {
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
  } = useSecurityApp();
  const [loginForm, setLoginForm] = useState({
    username: "",
    password: "",
  });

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
        ) : currentUser.role === "ADMIN" ? (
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
            onSetAccountActive={setAccountActive}
            onToggleArrival={toggleArrival}
            onUpdateAccount={updateAccount}
            onUpdateEvent={updateEvent}
          />
        ) : (
          <GuardDashboard
            currentUser={currentUser}
            events={events}
            notice={notice}
            onAddGuest={addGuest}
            onLogout={logout}
            onToggleArrival={toggleArrival}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

