import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Moon, Shield, Sun } from 'lucide-react';
import { api, ApiError, Profile } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PinPad } from '../components/PinPad';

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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col px-5 py-6 safe-top safe-bottom">
      {/* Top bar */}
      <div className="w-full max-w-md mx-auto flex items-center justify-between mb-6">
        {selected ? (
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setError(null);
            }}
            className="min-h-[44px] px-3 -ml-2 rounded-xl flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Cambiar persona</span>
          </button>
        ) : (
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow">
              CH
            </div>
            <span className="font-bold text-lg tracking-tight">CasaHub</span>
          </div>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Cambiar modo oscuro o claro"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
        >
          {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      {/* Main body */}
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-md mx-auto">
        {!selected ? (
          <div className="w-full space-y-6">
            <div className="text-center space-y-1">
              <h1 className="text-2xl font-bold tracking-tight">¿Quién eres?</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Toca tu perfil para ingresar con tu PIN de 4 dígitos
              </p>
            </div>

            {loadingProfiles ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="h-32 rounded-3xl bg-slate-200/70 dark:bg-slate-900 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelected(p);
                      setError(null);
                      setResetSignal((n) => n + 1);
                    }}
                    className="group p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-blue-400 dark:hover:border-blue-500 active:scale-[0.97] transition flex flex-col items-center justify-center gap-2.5 min-h-[128px]"
                  >
                    <div
                      className="w-16 h-16 rounded-full flex items-center justify-center text-white text-xl font-bold shadow-md group-hover:scale-105 transition"
                      style={{ backgroundColor: p.avatarColor }}
                    >
                      {p.avatarInitials}
                    </div>
                    <div className="text-center">
                      <div className="font-semibold text-sm leading-tight line-clamp-1">
                        {p.name}
                      </div>
                      {p.role === 'ADMIN' && (
                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                          <Shield className="w-2.5 h-2.5" /> Admin
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {error && (
              <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-sm text-center">
                {error}
              </div>
            )}
          </div>
        ) : (
          <div className="w-full space-y-6">
            <div className="flex flex-col items-center gap-3">
              <div
                className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-bold shadow-lg"
                style={{ backgroundColor: selected.avatarColor }}
              >
                {selected.avatarInitials}
              </div>
              <div className="text-center">
                <h1 className="text-xl font-bold">{selected.name}</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Ingresa tu PIN de 4 dígitos
                </p>
              </div>
            </div>

            <PinPad
              onComplete={handlePinComplete}
              disabled={submitting}
              error={error}
              resetSignal={resetSignal}
            />
          </div>
        )}
      </div>
    </div>
  );
}
