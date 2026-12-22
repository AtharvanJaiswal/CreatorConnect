import type { ApplicationStatus, AssignmentStatus } from '@creatorconnect/contracts';

export const ASSIGNMENT_CATEGORIES = [
  { id: 'ALL', label: 'All' },
  { id: 'Fashion', label: 'Fashion' },
  { id: 'Reels Editing', label: 'Reels Editing' },
  { id: 'Tech', label: 'Tech' },
  { id: 'Production', label: 'Production' },
] as const;

export const BUDGET_FILTER_TIERS = [
  { id: 'all', label: 'Any Budget' },
  { id: 'under10k', label: '< ₹10k', max: 10000 },
  { id: '10k-25k', label: '₹10k–₹25k', min: 10000, max: 25000 },
  { id: '25k+', label: '₹25k+', min: 25000 },
] as const;

export const LOCATION_FILTER_OPTIONS = [
  { id: '', label: 'All India' },
  { id: 'Mumbai', label: 'Mumbai' },
  { id: 'Delhi', label: 'Delhi' },
  { id: 'Bengaluru', label: 'Bengaluru' },
  { id: 'Remote', label: 'Remote' },
] as const;

export const WIZARD_STEPS = [
  { step: 1, title: '1. Role & Skills' },
  { step: 2, title: '2. Scope & City' },
  { step: 3, title: '3. Budget & Dates' },
  { step: 4, title: '4. Attachments' },
  { step: 5, title: '5. Publish' },
] as const;

export interface ApplicationStatusMeta {
  label: string;
  pillBgClass: string;
  pillTextClass: string;
  leftBorderColor: string;
}

export const APPLICATION_STATUS_META: Record<ApplicationStatus, ApplicationStatusMeta> = {
  SUBMITTED: {
    label: 'Under Review',
    pillBgClass: 'bg-[#FFF5DD]',
    pillTextClass: 'text-[#C98A16]',
    leftBorderColor: '#FFD64A',
  },
  UNDER_REVIEW: {
    label: 'Under Review',
    pillBgClass: 'bg-[#FFF5DD]',
    pillTextClass: 'text-[#C98A16]',
    leftBorderColor: '#FFD64A',
  },
  SHORTLISTED: {
    label: 'Shortlisted ⭐',
    pillBgClass: 'bg-[#EBF5FF] border border-[#C2E0FF]',
    pillTextClass: 'text-[#0F5298]',
    leftBorderColor: '#0F5298',
  },
  ACCEPTED: {
    label: 'Active Contract',
    pillBgClass: 'bg-[#E7F6EE]',
    pillTextClass: 'text-[#2E9E6B]',
    leftBorderColor: '#2E9E6B',
  },
  REJECTED: {
    label: 'Declined',
    pillBgClass: 'bg-[#FDECEB]',
    pillTextClass: 'text-[#D8483C]',
    leftBorderColor: '#D8483C',
  },
  WITHDRAWN: {
    label: 'Withdrawn',
    pillBgClass: 'bg-[#F2ECE1]',
    pillTextClass: 'text-[#6F675E]',
    leftBorderColor: '#A39A8F',
  },
};

export const BRIEF_STATUS_META: Record<AssignmentStatus, { label: string; pillClass: string }> = {
  PUBLISHED: { label: 'Accepting Pitches', pillClass: 'bg-[#E7F6EE] text-[#2E9E6B]' },
  DRAFT: { label: 'Draft', pillClass: 'bg-[#F2ECE1] text-[#6F675E]' },
  IN_PROGRESS: { label: 'In Engagement', pillClass: 'bg-[#FFF5DD] text-[#C98A16]' },
  COMPLETED: { label: 'Completed', pillClass: 'bg-[#E7F6EE] text-[#2E9E6B]' },
  CLOSED: { label: 'Closed', pillClass: 'bg-[#F2ECE1] text-[#6F675E]' },
};
