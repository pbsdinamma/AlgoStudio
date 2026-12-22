'use client';

import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { usePreferencesStore } from '@/stores/preferences';

export function ThemeToggle() {
  const theme = usePreferencesStore((state) => state.theme);
  const toggleTheme = usePreferencesStore((state) => state.toggleTheme);

  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <Button
      variant="icon"
      size="sm"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      data-testid="theme-toggle"
    >
      {theme === 'dark' ? (
        <Moon className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
      ) : (
        <Sun className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
      )}
    </Button>
  );
}
