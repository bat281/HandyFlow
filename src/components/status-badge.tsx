import { Badge } from "@/components/ui/badge";
import { t } from "@/lib/i18n";
import { STATUS_LABELS, type DisplayStatus } from "@/lib/documents/config";
import type { DocumentKind, InterventionStatus } from "@/lib/types";

export function InterventionStatusBadge({ status }: { status: InterventionStatus }) {
  return status === "completed" ? (
    <Badge variant="success">{t.status.intervention.completed}</Badge>
  ) : (
    <Badge variant="warning">{t.status.intervention.draft}</Badge>
  );
}

const DOC_VARIANT: Record<DisplayStatus, "secondary" | "info" | "success" | "warning" | "danger" | "outline"> = {
  draft: "secondary",
  sent: "info",
  approved: "success",
  paid: "success",
  rejected: "outline",
  cancelled: "outline",
  expired: "warning",
  overdue: "danger",
};

export function DocumentStatusBadge({ kind, status }: { kind: DocumentKind; status: DisplayStatus }) {
  return <Badge variant={DOC_VARIANT[status]}>{STATUS_LABELS[kind][status] ?? status}</Badge>;
}
