'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button, Tip } from '@/components/ui';

const KEY = 'pp_theme';

/** Switch the whole site between light and dark, and remember the choice in this browser. */
export function setTheme(dark) {
  const el = document.documentElement;
  // Colours change at once: without this every element would fade on its own transition and the page would smear.
  el.classList.add('theme-switching');
  el.classList.toggle('dark', dark);
  try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch { /* storage blocked */ }
  window.setTimeout(() => el.classList.remove('theme-switching'), 80);
}

/** `dark` follows the <html> class, so every toggle on the page (and other tabs) stays in step. */
export function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setDark(el.classList.contains('dark'));
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    const onStorage = (e) => { if (e.key === KEY && e.newValue) el.classList.toggle('dark', e.newValue === 'dark'); };
    window.addEventListener('storage', onStorage);
    return () => { mo.disconnect(); window.removeEventListener('storage', onStorage); };
  }, []);
  return { dark, toggle: () => setTheme(!dark) };
}

export function ThemeToggle({ className, side = 'bottom' }) {
  const { dark, toggle } = useTheme();
  return (
    <Tip content={dark ? 'Light mode' : 'Dark mode'} side={side}>
      <Button variant="ghost" size="icon" className={className} onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
        {dark ? <Sun /> : <Moon />}
      </Button>
    </Tip>
  );
}
