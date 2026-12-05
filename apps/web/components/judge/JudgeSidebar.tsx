import React from 'react';
import { IconGavel, IconLayoutDashboard, IconSettings, IconTrophy } from '@tabler/icons-react';
import { PortalSidebar, type PortalNavSection } from '../portal/PortalSidebar';

const SECTIONS: PortalNavSection[] = [
    {
        label: 'Judging',
        items: [
            { icon: IconLayoutDashboard, label: 'Dashboard', path: '/judge-portal', exact: true },
            { icon: IconGavel, label: 'Assignments', path: '/judge-portal/assignments' },
            { icon: IconTrophy, label: 'Leaderboards', path: '/judge-portal/leaderboards' },
            { icon: IconSettings, label: 'Settings', path: '/judge-portal/settings' },
        ],
    },
];

const JudgeSidebar: React.FC = () => (
    <PortalSidebar title="Judge Portal" icon={IconGavel} sections={SECTIONS} label="Judge navigation" />
);

export default JudgeSidebar;
