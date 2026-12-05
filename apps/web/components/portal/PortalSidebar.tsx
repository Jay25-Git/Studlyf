/**
 * Shared sidebar for the STUDLYF portals (judge, admin): brand header with collapse toggle,
 * labelled sections with a sliding green active pill, and a profile card that opens a menu
 * with the dark mode switch and Sign out. On desktop it rests as an icon rail and opens
 * over the page while the pointer (or keyboard focus) is on it; the pin keeps it open.
 * Drawer on phones.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { IconLogout, IconMenu2, IconMoon, IconPin, IconPinnedOff, IconSelector, IconX } from '@tabler/icons-react';
import { useAuth } from '../../AuthContext';
import { usePortalTheme, type PortalTheme } from './portalTheme';
import {
    Sidebar,
    SidebarFooter,
    SidebarHeader,
    SidebarItem,
    SidebarNav,
    SidebarSection,
    useSidebar,
} from '../ui/sidebar';

type TablerIcon = React.ComponentType<{ className?: string; stroke?: number }>;

export type PortalNavItem = {
    icon: TablerIcon;
    label: string;
    path: string;
    /** Only this exact path counts as active (use for index pages). */
    exact?: boolean;
    badge?: React.ReactNode;
};

export type PortalNavSection = { label?: string; items: PortalNavItem[] };

export interface PortalSidebarProps {
    /** Portal name in the header, e.g. "Judge Portal". */
    title: string;
    /** Icon in the ink logo tile. */
    icon: TablerIcon;
    sections: PortalNavSection[];
    /** Accessible name for the navigation landmark. */
    label: string;
}

/** STUDLYF paper / ink / green values for the sidebar's tokens, per mode. */
export const THEMES: Record<PortalTheme, React.CSSProperties> = {
    light: {
        '--background': '#FFFDF8',
        '--foreground': '#121212',
        '--border': 'rgba(18, 18, 18, 0.12)',
        '--muted-foreground': '#6B665D',
        '--card': '#FFFDF8',
        '--primitive-surface-selected': 'rgba(31, 138, 76, 0.13)',
        '--primitive-surface-hover': 'rgba(18, 18, 18, 0.05)',
        '--primitive-ring': 'rgba(31, 138, 76, 0.55)',
    } as React.CSSProperties,
    dark: {
        '--background': '#121212',
        '--foreground': '#F4F1EA',
        '--border': 'rgba(255, 255, 255, 0.1)',
        '--muted-foreground': '#A9A296',
        '--card': '#161616',
        '--primitive-surface-selected': 'rgba(47, 212, 122, 0.14)',
        '--primitive-surface-hover': 'rgba(255, 255, 255, 0.06)',
        '--primitive-ring': 'rgba(47, 212, 122, 0.55)',
    } as React.CSSProperties,
};

const RAIL = 68;
const OPEN = 248;
const PIN_KEY = 'studlyf_portal_sidebar_pinned';

function usePinned(key: string): [boolean, (v: boolean) => void] {
    const [pinned, setPinnedState] = useState(() => {
        try { return localStorage.getItem(key) === '1'; } catch { return false; }
    });
    const setPinned = (v: boolean) => {
        setPinnedState(v);
        try { localStorage.setItem(key, v ? '1' : '0'); } catch { /* private mode */ }
    };
    return [pinned, setPinned];
}

function PinButton({ pinned, onToggle }: { pinned: boolean; onToggle: () => void }) {
    const { collapsed } = useSidebar();
    if (collapsed) return null;
    const Icon = pinned ? IconPinnedOff : IconPin;
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-pressed={pinned}
            aria-label={pinned ? 'Unpin sidebar' : 'Keep sidebar open'}
            title={pinned ? 'Unpin sidebar' : 'Keep sidebar open'}
            className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-[10px] text-[var(--muted-foreground)] outline-none transition-colors hover:bg-[var(--primitive-surface-hover)] hover:text-[var(--foreground)] focus-visible:ring-2 focus-visible:ring-[var(--primitive-ring)]"
        >
            <Icon className="size-4" stroke={1.75} />
        </button>
    );
}

export interface HoverRailProps {
    /** Accessible name for the navigation landmark. */
    label: string;
    /** Sidebar colour tokens (one of THEMES). */
    theme: React.CSSProperties;
    /** Header content; read useSidebar().collapsed to switch between rail and open forms. */
    brand: React.ReactNode;
    /** localStorage key for the pin, so each area remembers its own choice. */
    pinKey?: string;
    /** Extra classes for the positioned panel, e.g. a top offset under a fixed site bar. */
    panelClassName?: string;
    children: React.ReactNode;
}

/**
 * Desktop icon rail that opens on hover or keyboard focus. Unpinned, it opens over the
 * page so the content never jumps; pinned, it takes its full width.
 */
export function HoverRail({ label, theme, brand, pinKey = PIN_KEY, panelClassName = '', children }: HoverRailProps) {
    const [pinned, setPinned] = usePinned(pinKey);
    const [hovered, setHovered] = useState(false);
    const reduceMotion = useReducedMotion();
    const expanded = pinned || hovered;

    return (
        <div
            className="relative hidden md:block h-full shrink-0"
            style={{
                width: pinned ? OPEN : RAIL,
                transition: reduceMotion ? 'none' : 'width 240ms cubic-bezier(0.23,1,0.32,1)',
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={(e) => { if (e.target.matches(':focus-visible')) setHovered(true); }}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovered(false); }}
        >
            <div
                className={`absolute inset-y-0 left-0 z-40 ${panelClassName}`}
                style={{
                    boxShadow: expanded && !pinned ? '12px 0 32px -16px rgba(18,18,18,0.35)' : 'none',
                    transition: reduceMotion ? 'none' : 'box-shadow 240ms ease',
                }}
            >
                <Sidebar
                    variant="collapsible"
                    collapsed={!expanded}
                    width={OPEN}
                    collapsedWidth={RAIL}
                    aria-label={label}
                    style={theme}
                >
                    <SidebarHeader>
                        {brand}
                        <PinButton pinned={pinned} onToggle={() => setPinned(!pinned)} />
                    </SidebarHeader>
                    {children}
                </Sidebar>
            </div>
        </div>
    );
}

function Brand({ title, icon: Icon }: { title: string; icon: TablerIcon }) {
    const { collapsed } = useSidebar();
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[#121212]">
                <Icon className="size-[16px] text-[#2FD47A]" stroke={2} />
            </div>
            {!collapsed && (
                <div className="min-w-0 leading-none">
                    <p className="truncate text-[13.5px] font-extrabold tracking-tight">{title}</p>
                    <p className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#1F8A4C]">STUDLYF</p>
                </div>
            )}
        </div>
    );
}

function UserFooter({ name, email, onSignOut }: { name: string; email?: string; onSignOut: () => void }) {
    const { collapsed } = useSidebar();
    const [theme, setTheme] = usePortalTheme();
    const dark = theme === 'dark';
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
    const btn = useRef<HTMLButtonElement>(null);
    const menu = useRef<HTMLDivElement>(null);

    const toggle = () => {
        const r = btn.current?.getBoundingClientRect();
        if (r) setPos({ left: r.left, bottom: window.innerHeight - r.top + 8 });
        setOpen((o) => !o);
    };

    // close on outside click, Escape, scroll or resize
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node;
            if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
        const close = () => setOpen(false);
        document.addEventListener('pointerdown', onDown);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('pointerdown', onDown);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', close);
        };
    }, [open]);

    useEffect(() => { if (collapsed) setOpen(false); }, [collapsed]);

    return (
        <>
            <button
                ref={btn}
                type="button"
                onClick={toggle}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Account menu for ${name}`}
                className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] p-1.5 text-left outline-none transition-colors hover:bg-[#121212]/[0.05] focus-visible:ring-2 focus-visible:ring-[#1F8A4C]/50 ${open ? 'bg-[#121212]/[0.05]' : ''} ${collapsed ? 'justify-center' : '-mx-1.5'}`}
            >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#DCEFE2] text-[12px] font-bold text-[#166B3A]">
                    {(name.charAt(0) || '?').toUpperCase()}
                </span>
                {!collapsed && (
                    <>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-semibold leading-tight">{name}</span>
                            {email && <span className="block truncate text-[11px] leading-tight text-[var(--muted-foreground)]">{email}</span>}
                        </span>
                        <IconSelector className="size-4 shrink-0 text-[var(--muted-foreground)]" stroke={1.75} />
                    </>
                )}
            </button>

            {open && pos && (
                <div
                    ref={menu}
                    role="menu"
                    aria-label="Account"
                    style={{ position: 'fixed', left: pos.left, bottom: pos.bottom }}
                    className="z-[60] w-[220px] rounded-xl border border-[#121212]/[0.12] bg-[#FFFDF8] p-1.5 shadow-[0_12px_32px_-12px_rgba(18,18,18,0.35)]"
                >
                    <div className="px-2.5 pb-2 pt-1.5">
                        <p className="truncate text-[12.5px] font-semibold text-[#121212]">{name}</p>
                        {email && <p className="truncate text-[11px] text-[#6B665D]">{email}</p>}
                    </div>
                    <div className="my-1 h-px bg-[#121212]/[0.08]" />
                    <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={dark}
                        onClick={() => setTheme(dark ? 'light' : 'dark')}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#121212] outline-none transition-colors hover:bg-[#121212]/[0.05] focus-visible:bg-[#121212]/[0.05]"
                    >
                        <IconMoon className="size-[17px]" stroke={1.75} />
                        <span className="flex-1 text-left">Dark mode</span>
                        <span aria-hidden="true" className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${dark ? 'bg-[#1F8A4C]' : 'bg-[#DDD6C8]'}`}>
                            <span className={`absolute top-[2px] size-[14px] rounded-full bg-[#ffffff] shadow transition-[left] duration-200 ${dark ? 'left-[16px]' : 'left-[2px]'}`} />
                        </span>
                    </button>
                    <div className="my-1 h-px bg-[#121212]/[0.08]" />
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setOpen(false); onSignOut(); }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#121212] outline-none transition-colors hover:bg-[rgba(209,59,41,0.08)] hover:text-[#B83222] focus-visible:bg-[rgba(209,59,41,0.08)] focus-visible:text-[#B83222]"
                    >
                        <IconLogout className="size-[17px]" stroke={1.75} />
                        Sign out
                    </button>
                </div>
            )}
        </>
    );
}

export function PortalSidebar({ title, icon, sections, label }: PortalSidebarProps) {
    const { logout, user } = useAuth() as any;
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [theme] = usePortalTheme();

    useEffect(() => { setMobileOpen(false); }, [pathname]);

    const name = String(user?.full_name || user?.name || user?.email || 'Account');
    const isActive = (item: PortalNavItem) =>
        item.exact ? pathname === item.path || pathname === `${item.path}/` : pathname === item.path || pathname.startsWith(`${item.path}/`);
    const signOut = async () => { await logout(); navigate('/login'); };

    const body = (
        <>
            <SidebarNav className="no-scrollbar">
                {sections.map((section, i) => (
                    <SidebarSection key={section.label || i} label={section.label}>
                        {section.items.map((item) => (
                            <SidebarItem
                                key={item.path}
                                icon={<item.icon className="size-[18px]" stroke={1.75} />}
                                active={isActive(item)}
                                badge={item.badge}
                                onClick={() => navigate(item.path)}
                            >
                                {item.label}
                            </SidebarItem>
                        ))}
                    </SidebarSection>
                ))}
            </SidebarNav>
            <SidebarFooter>
                <UserFooter name={name} email={user?.email} onSignOut={signOut} />
            </SidebarFooter>
        </>
    );

    return (
        <>
            {/* Mobile: menu button and drawer */}
            <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="md:hidden fixed top-4 left-4 z-50 rounded-xl border border-[#121212]/[0.12] bg-[#FFFDF8] p-2.5 text-[#121212] shadow-lg"
            >
                <IconMenu2 className="size-5" stroke={1.75} />
            </button>
            {mobileOpen && (
                <div className="md:hidden fixed inset-0 z-50 bg-black/50" onClick={() => setMobileOpen(false)} />
            )}
            <div
                className={`md:hidden fixed inset-y-0 left-0 z-50 transition-transform duration-300 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
            >
                <Sidebar variant="default" width={264} aria-label={label} style={THEMES[theme]}>
                    <SidebarHeader>
                        <Brand title={title} icon={icon} />
                        <button
                            type="button"
                            onClick={() => setMobileOpen(false)}
                            aria-label="Close menu"
                            className="ml-auto flex size-7 items-center justify-center rounded-[10px] text-[var(--muted-foreground)] hover:bg-[#121212]/[0.06] hover:text-[#121212]"
                        >
                            <IconX className="size-4" stroke={2} />
                        </button>
                    </SidebarHeader>
                    {body}
                </Sidebar>
            </div>

            {/* Desktop: icon rail that opens on hover */}
            <div className="hidden md:block h-screen shrink-0">
                <HoverRail label={label} theme={THEMES[theme]} brand={<Brand title={title} icon={icon} />}>
                    {body}
                </HoverRail>
            </div>
        </>
    );
}

export default PortalSidebar;
