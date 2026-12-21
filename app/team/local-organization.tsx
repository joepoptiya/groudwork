"use client";

import { ClerkProvider, OrganizationProfile } from "@clerk/react";

export default function LocalOrganization({ publishableKey, manageOrganization, children }: { publishableKey: string; manageOrganization: boolean; children: React.ReactNode }) {
  return <ClerkProvider publishableKey={publishableKey}>
    <main className="management-page">
      <div className="management-content">
        <a className="management-back" href="/">Back to workspace</a>
        {manageOrganization ? <OrganizationProfile routing="hash" /> :
          <p>This Clerk organization is shared with Epic 0. Choose a separate development organization to test invitations and Clerk role changes.</p>}
        {children}
      </div>
    </main>
  </ClerkProvider>;
}
