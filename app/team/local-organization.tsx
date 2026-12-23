"use client";

import Link from "next/link";
import { ClerkProvider, OrganizationProfile } from "@clerk/react";

export default function LocalOrganization({ publishableKey, manageOrganization, children }: { publishableKey: string; manageOrganization: boolean; children: React.ReactNode }) {
  return <ClerkProvider publishableKey={publishableKey}>
    <main className="management-page">
      <div className="management-content">
        <Link className="management-back" href="/">Back to workspace</Link>
        {manageOrganization ? <OrganizationProfile routing="hash" /> :
          <p>This Clerk organization is protected from local membership changes. Choose a separate development organization to test invitations and Clerk role changes.</p>}
        {children}
      </div>
    </main>
  </ClerkProvider>;
}
