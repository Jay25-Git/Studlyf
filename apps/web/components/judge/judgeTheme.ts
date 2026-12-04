/** Light / dark mode for the judge portal, remembered on this device. */
import { useSyncExternalStore } from 'react';

export type JudgeTheme = 'light' | 'dark';
const KEY = 'studlyf_judge_theme';
const listeners = new Set<() => void>();

function read(): JudgeTheme {
    try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

export function setJudgeTheme(theme: JudgeTheme) {
    try { localStorage.setItem(KEY, theme); } catch { /* private mode */ }
    listeners.forEach((l) => l());
}

export function useJudgeTheme(): [JudgeTheme, (t: JudgeTheme) => void] {
    const theme = useSyncExternalStore(
        (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
        read,
        () => 'light' as JudgeTheme,
    );
    return [theme, setJudgeTheme];
}
