// Client bundle probe for the framework-neutral Clerk React components.
// This is not imported by the Groundwork app.
import { ClerkProvider, SignIn, SignUp } from "@clerk/react";

export function ClerkScreens({ publishableKey, screen }: { publishableKey: string; screen: "login" | "signup" }) {
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/login" signUpUrl="/signup">
    {screen === "login" ? <SignIn routing="path" path="/login" /> : <SignUp routing="path" path="/signup" />}
  </ClerkProvider>;
}
