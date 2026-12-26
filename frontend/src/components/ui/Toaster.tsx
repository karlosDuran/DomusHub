import { Toaster as SonnerToaster } from 'sonner';
import { useTheme } from '../../context/ThemeContext';

export function Toaster() {
  const { theme } = useTheme();

  return (
    <SonnerToaster
      theme={theme}
      position="bottom-center"
      closeButton={false}
      toastOptions={{
        style: {
          background: 'var(--bg-elevated)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '14px',
          fontFamily: 'var(--font-sans)',
          fontSize: '14px'
        }
      }}
      offset={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
    />
  );
}
