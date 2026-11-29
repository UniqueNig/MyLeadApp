import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { WorkspaceShell } from "@/app/(workspace)/workspace-shell";
import { hasSession } from "@/lib/auth/session";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  if (!(await hasSession())) redirect("/login");

  return <WorkspaceShell>{children}</WorkspaceShell>;
}
