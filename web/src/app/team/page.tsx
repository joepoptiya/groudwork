import { redirect } from "next/navigation";

// Old address. The home page adds the workspace, after signing in if needed.
export default function OldTeamPage() {
  redirect("/?view=team");
}
