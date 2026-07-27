import { useRef, useState } from "react";
import { uploadV7Image, type UploadedV7Image } from "@/api/generate";

export function ImageAttachments(props: {
  value: UploadedV7Image[];
  onChange: (next: UploadedV7Image[]) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const remaining = Math.max(0, 8 - props.value.length);
    const selected = [...files].slice(0, remaining);
    const unsupported = selected.find((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 10_000_000);
    if (unsupported) {
      props.onError("Images must be PNG, JPEG, or WebP and no larger than 10 MB.");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await Promise.all(selected.map(uploadV7Image));
      const byId = new Map([...props.value, ...uploaded].map((asset) => [asset.id, asset]));
      props.onChange([...byId.values()].slice(0, 8));
    } catch (error) {
      props.onError(error instanceof Error ? error.message : String(error));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-bone-95">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        className="sr-only"
        onChange={(event) => void addFiles(event.target.files)}
      />
      <button
        type="button"
        className="px-2 py-1 rounded border border-bone-95 text-2xs text-bone-70 hover:bg-bone-98 disabled:opacity-50"
        disabled={props.disabled || uploading || props.value.length >= 8}
        onClick={() => input.current?.click()}
      >
        {uploading ? "Sanitizing…" : "+ Images"}
      </button>
      {props.value.map((asset) => (
        <span key={asset.id} className="inline-flex items-center gap-1.5 max-w-40 rounded bg-ink-1 border border-bone-95 p-1 text-2xs text-bone-70">
          <img src={asset.src} alt="" className="w-6 h-6 rounded object-cover" />
          <span className="truncate">{asset.description}</span>
          <button
            type="button"
            aria-label={`Remove ${asset.description}`}
            className="px-1 text-bone-80 hover:text-bone-50"
            onClick={() => props.onChange(props.value.filter((candidate) => candidate.id !== asset.id))}
          >
            ×
          </button>
        </span>
      ))}
      <span className="ml-auto text-2xs text-bone-80">{props.value.length}/8</span>
    </div>
  );
}
