import type { MeDto, ProjectDto } from "@minipaas/contracts";
import { Eye } from "lucide-react";
import { canChangeProject, notOwnerNotice } from "@/lib/format/access";

/** Shown to an admin looking at someone else's project or app. */
export function NotOwnerNotice({ project, me }: { project: ProjectDto; me: MeDto | null }) {
  if (canChangeProject(project, me)) return null;
  return (
    <p className="notice" role="note">
      <Eye size={16} aria-hidden="true" />
      <span>{notOwnerNotice(project.owner.name)}</span>
    </p>
  );
}
