"use client";

import { useRouter } from "next/navigation";
import { deleteProject } from "@/lib/api/projects";
import { ConfirmDelete } from "../ui/confirm-delete";
import { useToast } from "../ui/toast";

interface Props {
  projectId: string;
  slug: string;
  namespace: string;
  appCount: number;
}

export function DeleteProject({ projectId, slug, namespace, appCount }: Props) {
  const router = useRouter();
  const toast = useToast();
  return (
    <ConfirmDelete
      noun="project"
      slug={slug}
      consequence={`Deleting removes the ${namespace} namespace permanently.`}
      blockedReason={
        appCount > 0
          ? `Delete this project's ${appCount === 1 ? "app" : `${appCount} apps`} first.`
          : undefined
      }
      onConfirm={async (confirm) => {
        await deleteProject(projectId, confirm);
        toast.ok("Deletion requested", slug);
        router.push("/");
        router.refresh();
      }}
    />
  );
}
