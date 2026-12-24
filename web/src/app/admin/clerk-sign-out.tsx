"use client";

import { ClerkProvider, SignOutButton } from "@clerk/react";

export default function ClerkAdminSignOut({ publishableKey }: { publishableKey: string }) {
  return <ClerkProvider publishableKey={publishableKey}>
    <SignOutButton redirectUrl="/">
      <button type="button" className="management-back management-signout">Sign out</button>
    </SignOutButton>
  </ClerkProvider>;
}
