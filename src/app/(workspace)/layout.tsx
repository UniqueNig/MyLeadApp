import type { ReactNode } from "react";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { WorkspaceShell } from "@/app/(workspace)/workspace-shell";
import { RouteLoading } from "@/components/ui/route-loading";
import { hasSession } from "@/lib/auth/session";
import { getSetupStatus } from "@/lib/setup/status";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<RouteLoading label="Loading your workspace…" />}>
      <AuthenticatedWorkspace>{children}</AuthenticatedWorkspace>
    </Suspense>
  );
}

async function AuthenticatedWorkspace({ children }: { children: ReactNode }) {
  if (!(await hasSession())) redirect("/login");

  let setup: { done: number; total: number } | null = null;
  try {
    const status = await getSetupStatus();
    setup = { done: status.done, total: status.total };
  } catch {
    // The badge is optional; never block the workspace on it.
  }

  return <WorkspaceShell setup={setup}>{children}</WorkspaceShell>;
}
