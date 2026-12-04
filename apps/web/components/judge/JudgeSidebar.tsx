import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    IconGavel,
    IconLayoutDashboard,
    IconLogout,
    IconMenu2,
    IconSettings,
    IconTrophy,
    IconX,
} from '@tabler/icons-react';
import { useAuth } from '../../AuthContext';
import {
    Sidebar,
    SidebarFooter,
    SidebarHeader,
    SidebarItem,
    SidebarNav,
    SidebarSection,
    SidebarToggle,
    useSidebar,
} from '../ui/sidebar';

/** STUDLYF paper / ink / green values for the sidebar's tokens. */
const THEME = {
    '--background': '#FFFDF8',
    '--foreground': '#121212',
    '--border': 'rgba(18, 18, 18, 0.12)',
    '--muted-foreground': '#6B665D',
    '--card': '#FFFDF8',
    '--primitive-surface-selected': 'rgba(31, 138, 76, 0.13)',
    '--primitive-surface-hover': 'rgba(18, 18, 18, 0.05)',
    '--primitive-ring': 'rgba(31, 138, 76, 0.55)',
} as React.CSSProperties;

const NAV = [
    { icon: IconLayoutDashboard, label: 'Dashboard', path: '/judge-portal' },
    { icon: IconGavel, label: 'Assignments', path: '/judge-portal/assignments' },
    { icon: IconTrophy, label: 'Leaderboards', path: '/judge-portal/leaderboards' },
    { icon: IconSettings, label: 'Settings', path: '/judge-portal/settings' },
];

function Brand() {
    const { collapsed } = useSidebar();
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[#121212]">
                <IconGavel className="size-[16px] text-[#2FD47A]" stroke={2} />
            </div>
            {!collapsed && (
                <div className="min-w-0 leading-none">
                    <p className="truncate text-[13.5px] font-extrabold tracking-tight">Judge Portal</p>
                    <p className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#1F8A4C]">STUDLYF</p>
                </div>
            )}
        </div>
    );
}

function UserFooter({ name, email }: { name: string; email?: string }) {
    const { collapsed } = useSidebar();
    return (
        <>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#DCEFE2] text-[12px] font-bold text-[#166B3A]">
                {(name.charAt(0) || 'J').toUpperCase()}
            </span>
            {!collapsed && (
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold leading-tight">{name}</div>
                    {email && <div className="truncate text-[11px] leading-tight text-[var(--muted-foreground)]">{email}</div>}
                </div>
            )}
        </>
    );
}

const JudgeSidebar: React.FC = () => {
    const { logout, user } = useAuth() as any;
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => { setMobileOpen(false); }, [pathname]);

    const name = String(user?.full_name || user?.name || 'Judge');
    const isActive = (path: string) => (path === '/judge-portal' ? pathname === path || pathname === `${path}/` : pathname.startsWith(path));
    const signOut = () => { logout(); navigate('/login'); };

    const body = (
        <>
            <SidebarNav>
                <SidebarSection label="Judging">
                    {NAV.map(({ icon: Icon, label, path }) => (
                        <SidebarItem
                            key={path}
                            icon={<Icon className="size-[18px]" stroke={1.75} />}
                            active={isActive(path)}
                            onClick={() => navigate(path)}
                        >
                            {label}
                        </SidebarItem>
                    ))}
                </SidebarSection>
            </SidebarNav>
            <SidebarSection className="pb-2">
                <SidebarItem
                    icon={<IconLogout className="size-[18px]" stroke={1.75} />}
                    onClick={signOut}
                    className="hover:!text-[#B83222] hover:!bg-[rgba(209,59,41,0.08)]"
                >
                    Sign out
                </SidebarItem>
            </SidebarSection>
            <SidebarFooter>
                <UserFooter name={name} email={user?.email} />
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
                <Sidebar variant="default" width={264} aria-label="Judge navigation" style={THEME}>
                    <SidebarHeader>
                        <Brand />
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

            {/* Desktop: collapsible rail */}
            <div className="hidden md:flex h-screen">
                <Sidebar variant="collapsible" width={248} collapsedWidth={68} aria-label="Judge navigation" style={THEME}>
                    <SidebarHeader>
                        <Brand />
                        <SidebarToggle className="ml-auto" />
                    </SidebarHeader>
                    {body}
                </Sidebar>
            </div>
        </>
    );
};

export default JudgeSidebar;
