import React, { useEffect, useState } from 'react';
import {
    IconBook,
    IconBriefcase,
    IconChartBar,
    IconCircleCheck,
    IconClipboardCheck,
    IconCreditCard,
    IconFileText,
    IconHistory,
    IconLayoutDashboard,
    IconSpeakerphone,
    IconShieldCheck,
    IconSettings,
    IconStack2,
    IconTrophy,
    IconUserCheck,
    IconUsers,
    IconCrown,
} from '@tabler/icons-react';
import { API_BASE_URL, authHeaders } from '../../../apiConfig';
import { PortalSidebar, type PortalNavSection } from '../../../components/portal/PortalSidebar';

/** Admin navigation, on the shared portal sidebar (same as the judge portal). */
const Sidebar: React.FC = () => {
    const [pendingCount, setPendingCount] = useState(0);
    const [resultsPublishing, setResultsPublishing] = useState(false);

    // "Published Results" only shows while ORGANIZER_PUBLISH_RESULTS is on (the config probe answers 200)
    useEffect(() => {
        let cancelled = false;
        fetch(`${API_BASE_URL}/api/v1/organizer/results/config`)
            .then((res) => { if (!cancelled) setResultsPublishing(res.ok); })
            .catch(() => {});
        return () => { cancelled = true; };
    }, []);

    // Opportunities waiting for approval, refreshed every 30 s
    useEffect(() => {
        const fetchPending = async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/api/opportunities/admin/pending`, { headers: authHeaders() });
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data)) setPendingCount(data.length);
                }
            } catch { /* offline */ }
        };
        fetchPending();
        const interval = setInterval(fetchPending, 30000);
        return () => clearInterval(interval);
    }, []);

    const badge = pendingCount > 0 ? (
        <span className="rounded-full bg-[#D13B29] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">{pendingCount}</span>
    ) : undefined;

    const sections: PortalNavSection[] = [
        {
            label: 'Platform',
            items: [
                { icon: IconLayoutDashboard, label: 'Overview', path: '/admin/dashboard' },
                { icon: IconUsers, label: 'Students', path: '/admin/students' },
                { icon: IconBook, label: 'Courses', path: '/admin/courses' },
                { icon: IconTrophy, label: 'Course Projects', path: '/admin/course-projects' },
                { icon: IconClipboardCheck, label: 'Assessments', path: '/admin/assessments' },
                { icon: IconStack2, label: 'SDL Projects', path: '/admin/sdl-projects' },
                { icon: IconFileText, label: 'Resumes', path: '/admin/resumes' },
                { icon: IconUserCheck, label: 'Mentors', path: '/admin/mentors' },
            ],
        },
        {
            label: 'Hiring & events',
            items: [
                { icon: IconBriefcase, label: 'Opportunities', path: '/admin/opportunities', badge },
                { icon: IconShieldCheck, label: 'Organizers', path: '/admin/organizers' },
                ...(resultsPublishing ? [{ icon: IconCircleCheck, label: 'Published Results', path: '/admin/published-results' }] : []),
            ],
        },
        {
            label: 'Business',
            items: [
                { icon: IconCreditCard, label: 'Payments', path: '/admin/payments' },
                { icon: IconSpeakerphone, label: 'Advertisements', path: '/admin/ads' },
                { icon: IconChartBar, label: 'Analytics', path: '/admin/analytics' },
            ],
        },
        {
            label: 'System',
            items: [
                { icon: IconSettings, label: 'Settings', path: '/admin/settings' },
                { icon: IconHistory, label: 'Audit Logs', path: '/admin/audit-logs' },
            ],
        },
    ];

    return <PortalSidebar title="Admin" icon={IconCrown} sections={sections} label="Admin navigation" />;
};

export default Sidebar;
