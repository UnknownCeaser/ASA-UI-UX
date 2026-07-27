import { useEffect } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { useStore } from "@/state/store";
import { cn } from "@/lib/cn";

const TIMEOUT_MS = 6000;

export function ToastViewport() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);

  useEffect(() => {
    const timers = toasts.map((t) =>
      window.setTimeout(() => dismiss(t.id), TIMEOUT_MS)
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [toasts, dismiss]);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "surface rounded-md px-3 py-2.5 text-xs flex items-start gap-2 shadow-lift animate-slideUp",
            t.kind === "error" && "border-red-500/30 bg-red-500/5",
            t.kind === "success" && "border-emerald-500/30 bg-emerald-500/5"
          )}
        >
          <Icon kind={t.kind} />
          <span className="flex-1 leading-relaxed text-bone-50 break-words">{t.text}</span>
          <button
            onClick={() => dismiss(t.id)}
            className="text-bone-80 hover:text-bone-50"
            title="Dismiss"
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}

function Icon({ kind }: { kind: "info" | "error" | "success" }) {
  if (kind === "error") return <AlertTriangle size={14} className="text-red-300 shrink-0 mt-0.5" />;
  if (kind === "success") return <CheckCircle2 size={14} className="text-emerald-300 shrink-0 mt-0.5" />;
  return <Info size={14} className="text-bone-70 shrink-0 mt-0.5" />;
}
