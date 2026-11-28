"use client";

import { useRouter } from "next/navigation";
import { deleteApplication } from "@/lib/api/applications";
import { ConfirmDelete } from "../ui/confirm-delete";
import { useToast } from "../ui/toast";

export function DeleteApplication({
  applicationId,
  projectId,
  slug,
  blockedReason,
}: {
  applicationId: string;
  projectId: string;
  slug: string;
  blockedReason?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  return (
    <ConfirmDelete
      noun="application"
      slug={slug}
      consequence="Deleting removes the app's deployment, service, route, and deploy history."
      blockedReason={blockedReason}
      onConfirm={async (confirm) => {
        await deleteApplication(applicationId, confirm);
        toast.ok("Deletion requested", slug);
        router.push(`/projects/${projectId}`);
        router.refresh();
      }}
    />
  );
}
