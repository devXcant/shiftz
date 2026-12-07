'use client';

import { useMemo } from 'react';
import { useSession } from '@/components/session-provider';
import { ApplicantsSection, AttendanceSection, AssistantSection, InvitationsSection, MyShiftsSection, PeopleSection, RotaSection, SettingsSection, SitesSection, TimesheetsSection } from '@/components/workspace-sections';
import { EmptyState, PageHeader } from '@/components/workspace-ui';

export function WorkspaceSection({ section }: { section: string }) {
  const { activeOrg } = useSession();
  const content = useMemo(() => {
    switch (section) {
      case 'my-shifts': return <MyShiftsSection />;
      case 'rota': return <RotaSection />;
      case 'people': return <PeopleSection />;
      case 'sites': return <SitesSection />;
      case 'applicants': return <ApplicantsSection />;
      case 'invitations': return <InvitationsSection />;
      case 'attendance': return <AttendanceSection />;
      case 'timesheets': return <TimesheetsSection />;
      case 'assistant': return <AssistantSection />;
      case 'settings': return <SettingsSection />;
      default: return <div className="panel"><PageHeader title="This area isn’t available" description={`No workspace page is configured for “${section}”.`} /><EmptyState title="Choose an available section" description="Use the workspace navigation to move to your people, sites, rota or attendance." /></div>;
    }
  }, [section]);
  return <div data-organisation={activeOrg?.organisationId}>{content}</div>;
}
