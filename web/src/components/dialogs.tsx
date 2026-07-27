import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";

/**
 * Small in-app dialogs replacing native window.confirm / window.prompt — same Radix + surface
 * language as the PromptModal, so destructive confirms and tiny text prompts feel like ASA.
 */

const OVERLAY = "fixed inset-0 bg-ink-0/70 backdrop-blur-sm z-50 data-[state=open]:animate-slideUp";
const CARD =
  "fixed top-[30%] left-1/2 -translate-x-1/2 w-[380px] max-w-[calc(100vw-32px)] surface rounded-xl shadow-lift z-50 p-4 data-[state=open]:animate-slideUp";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Delete",
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={OVERLAY} />
        <Dialog.Content className={CARD} onClick={(e) => e.stopPropagation()}>
          <Dialog.Title className="text-sm font-medium text-bone-50">{title}</Dialog.Title>
          {description && (
            <Dialog.Description className="text-xs text-bone-70 mt-1.5 leading-relaxed">
              {description}
            </Dialog.Description>
          )}
          <div className="flex justify-end gap-2 mt-4">
            <Dialog.Close asChild>
              <button type="button" className="btn-ghost text-xs">
                Cancel
              </button>
            </Dialog.Close>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="text-xs font-medium px-3 py-1.5 rounded-md bg-red-500/85 text-white hover:bg-red-500 transition-colors disabled:opacity-50"
            >
              {busy ? "Working…" : confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function InputDialog({
  open,
  onOpenChange,
  title,
  placeholder,
  submitLabel = "Create",
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  placeholder?: string;
  submitLabel?: string;
  onSubmit: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setValue("");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  function submit() {
    const v = value.trim();
    if (!v) return;
    onSubmit(v);
    onOpenChange(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={OVERLAY} />
        <Dialog.Content className={CARD} onClick={(e) => e.stopPropagation()}>
          <Dialog.Title className="text-sm font-medium text-bone-50">{title}</Dialog.Title>
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={placeholder}
            className="mt-3 w-full bg-ink-1 border border-bone-95 rounded-md px-2.5 py-1.5 text-sm text-bone-50 placeholder-bone-80 focus:outline-none focus:border-accent"
          />
          <div className="flex justify-end gap-2 mt-4">
            <Dialog.Close asChild>
              <button type="button" className="btn-ghost text-xs">
                Cancel
              </button>
            </Dialog.Close>
            <button type="button" disabled={!value.trim()} onClick={submit} className="btn-accent text-xs disabled:opacity-50">
              {submitLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
