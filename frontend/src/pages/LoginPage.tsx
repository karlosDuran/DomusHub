import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { api, ApiError, Profile } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PinPad } from '../components/PinPad';
import { Avatar } from '../components/ui/Avatar';

const WAVE_DELAYS = [0, 0.032, 0.058, 0.08, 0.098, 0.112, 0.124, 0.134];

export function LoginPage() {
  const { user, login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    let active = true;
    api
      .getProfiles()
      .then((list) => {
        if (active) setProfiles(list);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los perfiles.');
        }
      })
      .finally(() => {
        if (active) setLoadingProfiles(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePinComplete = async (pin: string) => {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      await login(selected.id, pin);
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Error al iniciar sesión.';
      setError(msg);
      setResetSignal((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] text-ink flex flex-col px-5 sm:px-8 py-5 safe-top safe-bottom">
      {/* Top Bar */}
      <div className="w-full max-w-2xl mx-auto flex items-center justify-between">
        {selected ? (
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setError(null);
            }}
            className="pressable min-h-[44px] px-3 -ml-2 rounded-xl flex items-center gap-2 text-[14px] font-semibold text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Perfiles</span>
          </button>
        ) : (
          <div className="flex items-center gap-2.5 min-h-[44px]">
            <img src="/favicon.svg" alt="" className="w-8 h-8 rounded-lg" />
            <span className="font-bold text-[17px] tracking-[-0.02em]">CasaHub</span>
          </div>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Cambiar modo nocturno o diurno"
          className="pressable w-10 h-10 rounded-xl flex items-center justify-center text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>
      </div>

      {/* Centered Stage */}
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-2xl mx-auto py-8">
        <LayoutGroup>
          <AnimatePresence mode="popLayout" initial={false}>
            {!selected ? (
              <motion.div
                key="profiles-view"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                className="w-full space-y-8"
              >
                <div className="text-center space-y-2">
                  <div className="w-24 mx-auto grid grid-cols-4 gap-1 h-[3px] mb-4">
                    <span className="rounded-full bg-sig-cobalt" />
                    <span className="rounded-full bg-sig-green" />
                    <span className="rounded-full bg-sig-amber" />
                    <span className="rounded-full bg-sig-scarlet" />
                  </div>
                  <h1 className="text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] text-ink leading-tight">
                    ¿Quién entra hoy?
                  </h1>
                  <p className="text-[15px] text-ink-muted">
                    Selecciona tu perfil para abrir CasaHub.
                  </p>
                </div>

                {loadingProfiles ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <div key={n} className="h-[142px] rounded-2xl bg-subtle/60 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {profiles.map((p, idx) => (
                      <motion.button
                        key={p.id}
                        type="button"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: WAVE_DELAYS[Math.min(idx, WAVE_DELAYS.length - 1)],
                          duration: 0.26,
                          ease: [0.23, 1, 0.32, 1]
                        }}
                        onClick={() => {
                          setSelected(p);
                          setError(null);
                          setResetSignal((n) => n + 1);
                        }}
                        className="surface-card-interactive p-4 rounded-2xl flex flex-col items-center justify-center gap-3 min-h-[142px] cursor-pointer"
                      >
                        <Avatar
                          initials={p.avatarInitials}
                          color={p.avatarColor}
                          size="lg"
                          layoutId={`login-avatar-${p.id}`}
                          showDot
                        />
                        <div className="text-center min-w-0 w-full">
                          <div className="font-semibold text-[15px] text-ink leading-tight truncate">
                            {p.name}
                          </div>
                          {p.role === 'ADMIN' && (
                            <div className="text-[11px] font-semibold text-sig-cobalt mt-0.5">
                              Admin
                            </div>
                          )}
                        </div>
                      </motion.button>
                    ))}
                  </div>
                )}

                {error && (
                  <div className="p-3.5 rounded-xl bg-danger-soft text-danger text-[14px] font-medium text-center">
                    {error}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="pin-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                className="w-full max-w-sm"
              >
                <div className="surface-card rounded-[24px] p-6 sm:p-8 space-y-6">
                  <div className="flex flex-col items-center gap-3">
                    <Avatar
                      initials={selected.avatarInitials}
                      color={selected.avatarColor}
                      size="xl"
                      layoutId={`login-avatar-${selected.id}`}
                      showDot
                    />
                    <h1 className="text-[22px] font-bold tracking-[-0.025em] text-ink">
                      {selected.name}
                    </h1>
                  </div>

                  <PinPad
                    onComplete={handlePinComplete}
                    disabled={submitting}
                    error={error}
                    resetSignal={resetSignal}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      </div>
    </div>
  );
}
