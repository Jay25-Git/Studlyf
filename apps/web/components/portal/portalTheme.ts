/** Light / dark mode for the portals (judge, admin), remembered on this device. */
import { useSyncExternalStore } from 'react';

export type PortalTheme = 'light' | 'dark';
const KEY = 'studlyf_portal_theme';
const listeners = new Set<() => void>();

function read(): PortalTheme {
    try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

export function setPortalTheme(theme: PortalTheme) {
    try { localStorage.setItem(KEY, theme); } catch { /* private mode */ }
    listeners.forEach((l) => l());
}

export function usePortalTheme(): [PortalTheme, (t: PortalTheme) => void] {
    const theme = useSyncExternalStore(
        (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
        read,
        () => 'light' as PortalTheme,
    );
    return [theme, setPortalTheme];
}
