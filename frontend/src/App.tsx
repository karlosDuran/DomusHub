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
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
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
              <ModulePlaceholderPage
                title="Tablero Kanban Familiar"
                phase="Fase 2"
                description="Organiza y comprueba las tareas de la casa con cortes automáticos y rotación justa."
                highlights={[
                  'Pestañas móviles Por hacer / En progreso / Hecho y 3 columnas en tablet/escritorio',
                  'Evidencia fotográfica obligatoria u opcional y delegación sin romper rotaciones',
                  'Historial de ciclos semanales y gráfica de cumplimiento por persona'
                ]}
              />
            </ProtectedShell>
          }
        />
        <Route
          path="/inventario"
          element={
            <ProtectedShell>
              <ModulePlaceholderPage
                title="Inventario y Lista de Compras"
                phase="Fase 3"
                description="Controla refri, alacena y bodega con código de barras y lista offline para el súper."
                highlights={[
                  'Escáner instantáneo de código de barras con cámara trasera y linterna',
                  'Semáforo de caducidad y disparo automático a Lista de Compras al bajar el stock',
                  'Modo offline (IndexedDB) para tachar artículos sin señal en el pasillo'
                ]}
              />
            </ProtectedShell>
          }
        />
        <Route
          path="/gastos"
          element={
            <ProtectedShell>
              <ModulePlaceholderPage
                title="Escáner de Recibos y Gastos"
                phase="Fase 4"
                description="Fotografía tickets con tu RTX 3060 local (gemma-4-12b) para sumar inventario y medir gastos."
                highlights={[
                  'Compra con inventario (Súper) y gasto directo con vista previa editable',
                  'Aprendizaje de alias de tickets y multiplicadores de paquetes (1 × 12)',
                  'Gráficas por mes, tienda y persona + exportación a CSV'
                ]}
              />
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
