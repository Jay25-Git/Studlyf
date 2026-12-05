/**
 * Dynamic calendar status management for opportunities and operations
 * Replaces hardcoded statuses with dynamic ones based on actual data
 */

export interface CalendarStatus {
  id: string;
  label: string;
  color: string;
  icon: string;
  description: string;
}

export const CALENDAR_STATUSES: CalendarStatus[] = [
  {
    id: 'registration_open',
    label: 'Registration Open',
    color: '#1F8A4C',
    icon: 'calendar-plus',
    description: 'Applications are being accepted'
  },
  {
    id: 'registration_deadline',
    label: 'Registration Deadline',
    color: '#E0AE14',
    icon: 'calendar-x',
    description: 'Last day to register'
  },
  {
    id: 'under_review',
    label: 'Under Review',
    color: '#E0AE14',
    icon: 'clock',
    description: 'Applications are being reviewed'
  },
  {
    id: 'accepted',
    label: 'Accepted',
    color: '#1F8A4C',
    icon: 'check-circle',
    description: 'Application accepted'
  },
  {
    id: 'rejected',
    label: 'Rejected',
    color: '#D13B29',
    icon: 'x-circle',
    description: 'Application rejected'
  },
  {
    id: 'interview_scheduled',
    label: 'Interview Scheduled',
    color: '#1F8A4C',
    icon: 'video',
    description: 'Interview scheduled'
  },
  {
    id: 'offer_extended',
    label: 'Offer Extended',
    color: '#1F8A4C',
    icon: 'calendar-plus',
    description: 'Offer deadline extended'
  },
  {
    id: 'onboarding',
    label: 'Onboarding',
    color: '#1F8A4C',
    icon: 'users',
    description: 'New member onboarding'
  },
  {
    id: 'project_submission',
    label: 'Project Submission',
    color: '#1F8A4C',
    icon: 'upload',
    description: 'Project submitted for review'
  },
  {
    id: 'evaluation_in_progress',
    label: 'Evaluation In Progress',
    color: '#E0AE14',
    icon: 'search',
    description: 'Project is being evaluated'
  },
  {
    id: 'shortlisted',
    label: 'Shortlisted',
    color: '#1F8A4C',
    icon: 'star',
    description: 'Project shortlisted for next round'
  },
  {
    id: 'approved',
    label: 'Approved',
    color: '#1F8A4C',
    icon: 'check-circle-2',
    description: 'Project approved for funding/next stage'
  },
  {
    id: 'funding_released',
    label: 'Funding Released',
    color: '#1F8A4C',
    icon: 'dollar-sign',
    description: 'Funding has been released'
  },
  {
    id: 'completed',
    label: 'Completed',
    color: '#6B665D',
    icon: 'check-square',
    description: 'Project successfully completed'
  }
];

export const getStatusById = (statusId: string): CalendarStatus => {
  return CALENDAR_STATUSES.find(status => status.id === statusId) || CALENDAR_STATUSES[0];
};

export const getStatusColor = (statusId: string): string => {
  const status = getStatusById(statusId);
  return status?.color || '#6B665D';
};

export const getStatusIcon = (statusId: string): string => {
  const status = getStatusById(statusId);
  return status?.icon || 'calendar';
};

export const getStatusLabel = (statusId: string): string => {
  const status = getStatusById(statusId);
  return status?.label || 'Unknown';
};
