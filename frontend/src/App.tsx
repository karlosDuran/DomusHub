import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { ThemeProvider } from './context/ThemeContext';
import { OfflineProvider, useOffline } from './context/OfflineContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { SleepScreen } from './components/SleepScreen';
import { Toaster } from './components/ui/Toaster';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { TasksPage } from './pages/TasksPage';
import { InventoryPage } from './pages/InventoryPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { BillsPage } from './pages/BillsPage';
import { DirectoryPage } from './pages/DirectoryPage';
import { CalendarPage } from './pages/CalendarPage';
import { MealsPage } from './pages/MealsPage';
import { AgentPage } from './pages/AgentPage';
import { MorePage } from './pages/MorePage';
import { AdminPage } from './pages/AdminPage';

function ProtectedShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-[2.5px] border-ink border-t-transparent animate-spin" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <AppShell>{children}</AppShell>;
}

function AppRoutes() {
  const { isServerSleeping, dismissSleepScreen } = useOffline();

  if (isServerSleeping && !dismissSleepScreen) {
    return <SleepScreen />;
  }

  return (
    <div vaul-drawer-wrapper="" className="min-h-[100dvh]">
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedShell>
              <HomePage />
            </ProtectedShell>
          }
        />
        <Route
          path="/tareas"
          element={
            <ProtectedShell>
              <TasksPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/inventario"
          element={
            <ProtectedShell>
              <InventoryPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/gastos"
          element={
            <ProtectedShell>
              <ExpensesPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/servicios"
          element={
            <ProtectedShell>
              <BillsPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/directorio"
          element={
            <ProtectedShell>
              <DirectoryPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/calendario"
          element={
            <ProtectedShell>
              <CalendarPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/menu"
          element={
            <ProtectedShell>
              <MealsPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/agente"
          element={
            <ProtectedShell>
              <AgentPage />
            </ProtectedShell>
          }
        />
        <Route
          path="/mas"
          element={
            <ProtectedShell>
              <MorePage />
            </ProtectedShell>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedShell>
              <AdminPage />
            </ProtectedShell>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <OfflineProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
              <Toaster />
            </BrowserRouter>
          </AuthProvider>
        </OfflineProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
