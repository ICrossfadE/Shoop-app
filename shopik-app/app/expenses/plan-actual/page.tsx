import { loadWorkspaceApp } from "@/lib/load-workspace-app";

export const dynamic = "force-dynamic";

// Direct visits use the same authenticated bootstrap as the expenses overview.
export default async function PlanActualPage({ searchParams }: {
  searchParams: Promise<{ tag?: string | string[] }>;
}) {
  return loadWorkspaceApp("plan-actual", await searchParams);
}
