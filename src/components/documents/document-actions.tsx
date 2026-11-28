"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, FileText, Loader2, Receipt, RotateCcw, Send, ThumbsDown, ThumbsUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { convertQuoteToInvoice, createFromIntervention, deleteDocument, setDocumentStatus } from "@/lib/documents/actions";
import { DOC, type DisplayStatus } from "@/lib/documents/config";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/confirm-delete";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { ActionState, DocumentKind, InvoiceStatus, QuoteStatus } from "@/lib/types";

type Variant = "brand" | "outline";

function useRun() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<ActionState>, success?: string, after?: () => void) =>
    start(async () => {
      const res = await fn();
      after?.();
      if (res.message && !res.ok) toast.error(res.message);
      else {
        if (success) toast.success(success);
        if (res.redirectTo) router.push(res.redirectTo);
        else router.refresh();
      }
    });
  return { pending, run };
}

function ActionButton({
  icon: Icon, label, variant = "outline", onClick, pending,
}: { icon: typeof Send; label: string; variant?: Variant; onClick: () => void; pending: boolean }) {
  return (
    <Button variant={variant} disabled={pending} onClick={onClick}>
      {pending ? <Loader2 className="animate-spin" /> : <Icon />} {label}
    </Button>
  );
}

function ConfirmButton({
  icon: Icon, label, title, description, confirmLabel, variant = "outline", onConfirm,
}: { icon: typeof Send; label: string; title: string; description: string; confirmLabel: string; variant?: Variant; onConfirm: (done: () => void) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant={variant}><Icon /> {label}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
          <Button
            variant="brand"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              onConfirm(() => {
                setBusy(false);
                setOpen(false);
              });
            }}
          >
            {busy && <Loader2 className="animate-spin" />} {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Status buttons shown in the document page header. */
export function DocumentStatusActions({ kind, id, status }: { kind: DocumentKind; id: string; status: DisplayStatus }) {
  const { pending, run } = useRun();
  const set = (s: QuoteStatus | InvoiceStatus, msg: string) => run(() => setDocumentStatus(kind, id, s), msg);

  if (kind === "quote") {
    const convert = () => run(() => convertQuoteToInvoice(id), "Facture créée à partir du devis");
    switch (status) {
      case "draft":
        return (
          <ConfirmButton
            icon={Send} label="Émettre le devis" variant="brand" confirmLabel="Émettre"
            title="Émettre ce devis ?"
            description="Le devis reçoit son numéro définitif. Vous pourrez encore le repasser en brouillon pour le modifier."
            onConfirm={(done) => run(() => setDocumentStatus(kind, id, "sent"), "Devis émis", done)}
          />
        );
      case "sent":
      case "expired":
        return (
          <>
            <ActionButton icon={ThumbsUp} label="Accepté" pending={pending} onClick={() => set("approved", "Devis marqué comme accepté")} />
            <ActionButton icon={ThumbsDown} label="Refusé" pending={pending} onClick={() => set("rejected", "Devis marqué comme refusé")} />
            <ActionButton icon={Receipt} label="Facturer" variant="brand" pending={pending} onClick={convert} />
          </>
        );
      case "approved":
        return <ActionButton icon={Receipt} label="Créer la facture" variant="brand" pending={pending} onClick={convert} />;
      default:
        return null;
    }
  }

  switch (status) {
    case "draft":
      return (
        <ConfirmButton
          icon={Send} label="Émettre la facture" variant="brand" confirmLabel="Émettre"
          title="Émettre cette facture ?"
          description="La facture reçoit son numéro définitif et ne pourra plus être modifiée ni supprimée (seulement annulée). Vérifiez les montants avant de continuer."
          onConfirm={(done) => run(() => setDocumentStatus(kind, id, "sent"), "Facture émise", done)}
        />
      );
    case "sent":
    case "overdue":
      return <ActionButton icon={Wallet} label="Marquer comme payée" variant="brand" pending={pending} onClick={() => set("paid", "Facture marquée comme payée")} />;
    default:
      return null;
  }
}

/** Secondary actions shown in the side column. */
export function DocumentSecondaryActions({ kind, id, status }: { kind: DocumentKind; id: string; status: DisplayStatus }) {
  const { pending, run } = useRun();
  const noun = DOC[kind].noun;
  const items: React.ReactNode[] = [];

  if (kind === "quote" && status !== "draft") {
    items.push(
      <ActionButton key="draft" icon={RotateCcw} label="Repasser en brouillon" pending={pending}
        onClick={() => run(() => setDocumentStatus(kind, id, "draft"), "Devis repassé en brouillon")} />,
    );
  }
  if (kind === "invoice" && status === "paid") {
    items.push(
      <ActionButton key="unpaid" icon={RotateCcw} label="Annuler le paiement" pending={pending}
        onClick={() => run(() => setDocumentStatus(kind, id, "sent"), "Facture remise en attente de paiement")} />,
    );
  }
  if (kind === "invoice" && (status === "sent" || status === "overdue" || status === "paid")) {
    items.push(
      <ConfirmButton key="cancel" icon={Ban} label="Annuler la facture" confirmLabel="Annuler la facture"
        title="Annuler cette facture ?"
        description="La facture reste dans vos archives avec la mention « Annulée ». Son numéro n'est pas réutilisé. Créez une nouvelle facture si nécessaire."
        onConfirm={(done) => run(() => setDocumentStatus(kind, id, "cancelled"), "Facture annulée", done)} />,
    );
  }
  if (kind === "quote" || status === "draft") {
    items.push(
      <ConfirmDelete
        key="delete"
        title={`Supprimer ce ${noun} ?`}
        description={`Le ${noun} et ses lignes seront supprimés définitivement.`}
        onConfirm={() => deleteDocument(kind, id)}
      />,
    );
  }
  return items.length ? <div className="grid gap-2">{items}</div> : null;
}

/** "Créer un devis / une facture" buttons on an intervention. */
export function CreateFromInterventionButtons({ interventionId }: { interventionId: string }) {
  const { pending, run } = useRun();
  return (
    <>
      <ActionButton icon={FileText} label="Créer un devis" pending={pending} onClick={() => run(() => createFromIntervention("quote", interventionId))} />
      <ActionButton icon={Receipt} label="Créer une facture" pending={pending} onClick={() => run(() => createFromIntervention("invoice", interventionId))} />
    </>
  );
}
