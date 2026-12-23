import { handleLocalIntegration } from "../../../../lib/data/integrations";

export const dynamic = "force-dynamic";

function handleRequest(request: Request) {
  return handleLocalIntegration(request, "rentcast");
}

export { handleRequest as GET, handleRequest as POST, handleRequest as DELETE };
