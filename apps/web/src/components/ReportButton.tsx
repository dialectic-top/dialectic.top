import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";

type ReportButtonProps = {
  targetType: "topic" | "argument";
  targetId: number;
  /** 深色区块（synthesis）内使用浅色描边 */
  dark?: boolean;
};

export function ReportButton({
  targetType,
  targetId,
  dark,
}: ReportButtonProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [done, setDone] = useState<"created" | "duplicate" | null>(null);

  const mutation = trpc.report.create.useMutation({
    onSuccess: res => setDone(res.created ? "created" : "duplicate"),
  });

  const reset = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setReason("");
      setDetail("");
      setDone(null);
      mutation.reset();
    }
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger
        className={`text-[11px] font-medium uppercase tracking-[0.14em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal ${
          dark
            ? "text-paper/40 hover:text-paper/80"
            : "text-ink-3 hover:text-seal"
        }`}
      >
        {t("report.action")}
      </DialogTrigger>
      <DialogContent className="rounded-none border-line bg-paper">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">
            {t("report.title")}
          </DialogTitle>
          <DialogDescription className="text-[12px] text-ink-3">
            {targetType === "topic" ? `#${targetId}` : `No.${targetId}`}
          </DialogDescription>
        </DialogHeader>

        {done ? (
          <p className="border border-dashed border-line px-4 py-6 text-center text-[13px] text-ink-2">
            {t(done === "created" ? "report.success" : "report.duplicate")}
          </p>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={e => {
              e.preventDefault();
              mutation.mutate({
                targetType,
                targetId,
                reason: reason.trim(),
                detail: detail.trim() || undefined,
              });
            }}
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-ink-2">
                {t("report.reason")}
              </span>
              <Input
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder={t("report.reasonPlaceholder")}
                maxLength={100}
                className="rounded-none border-line bg-paper text-[13.5px] focus-visible:ring-seal"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-ink-2">
                {t("report.detail")}
              </span>
              <Textarea
                value={detail}
                onChange={e => setDetail(e.target.value)}
                rows={3}
                maxLength={2000}
                className="rounded-none border-line bg-paper text-[13.5px] focus-visible:ring-seal"
              />
            </label>
            {mutation.error && (
              <p className="text-[12px] text-seal">{mutation.error.message}</p>
            )}
            <div className="mt-1 flex justify-end">
              <button
                type="submit"
                disabled={mutation.isPending || reason.trim().length < 2}
                className="bg-seal px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal-deep disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t("report.submit")}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
