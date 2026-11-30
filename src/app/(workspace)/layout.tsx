import type { ReactNode } from "react";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { WorkspaceShell } from "@/app/(workspace)/workspace-shell";
import { RouteLoading } from "@/components/ui/route-loading";
import { hasSession } from "@/lib/auth/session";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<RouteLoading label="Loading your workspace…" />}>
      <AuthenticatedWorkspace>{children}</AuthenticatedWorkspace>
    </Suspense>
  );
}

async function AuthenticatedWorkspace({ children }: { children: ReactNode }) {
  if (!(await hasSession())) redirect("/login");

  return <WorkspaceShell>{children}</WorkspaceShell>;
}
