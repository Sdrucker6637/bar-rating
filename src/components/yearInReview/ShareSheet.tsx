"use client";

import { useEffect, useState } from "react";
import type { Retrospective } from "@/lib/yearInReview";
import { renderShareCard, shareFileName, shareTitle, type ShareKind } from "./shareCards";

/** Renders a share card to PNG, previews it, and hands it to the native
 *  share sheet (phones) or downloads it (desktop / unsupported browsers). */
export default function ShareSheet({
  retro,
  kind,
  onClose,
}: {
  retro: Retrospective;
  kind: ShareKind;
  onClose: () => void;
}) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    setBlob(null);
    setUrl(null);
    setError(false);
    renderShareCard(retro, kind)
      .then((b) => {
        if (!alive) return;
        if (!b) return setError(true);
        made = URL.createObjectURL(b);
        setBlob(b);
        setUrl(made);
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [retro, kind]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const name = shareFileName(retro, kind);
  const file = blob ? new File([blob], name, { type: "image/png" }) : null;
  const canNativeShare =
    !!file &&
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] });

  const download = () => {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStatus("Saved.");
  };

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: shareTitle(retro, kind) });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") download();
    }
  };

  return (
    <div
      data-no-nav
      className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[rgba(8,6,5,0.88)] p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Share image"
      onClick={onClose}
    >
      <div className="flex max-h-[72%] w-full max-w-[360px] items-center justify-center" onClick={(e) => e.stopPropagation()}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={shareTitle(retro, kind)} className="max-h-full max-w-full rounded-[6px] shadow-[0_24px_60px_rgba(0,0,0,0.6)]" />
        ) : (
          <div className="yir-cond text-[1rem] font-semibold uppercase tracking-[0.14em] text-[#B7AB95]">
            {error ? "Couldn't draw that one. Sorry." : "Developing the photo…"}
          </div>
        )}
      </div>
      <div className="flex w-full max-w-[360px] gap-2.5" onClick={(e) => e.stopPropagation()}>
        {canNativeShare && (
          <button type="button" onClick={share} className="yir-cond flex-1 rounded-[3px] bg-[#F0C75A] px-4 py-3 text-[1.05rem] font-bold uppercase tracking-[0.1em] text-[#1c140a]">
            Share
          </button>
        )}
        <button
          type="button"
          onClick={download}
          disabled={!url}
          className={`yir-cond flex-1 rounded-[3px] px-4 py-3 text-[1.05rem] font-bold uppercase tracking-[0.1em] disabled:opacity-40 ${
            canNativeShare ? "border border-[#3A2F28] text-[#F1E8D6]" : "bg-[#F0C75A] text-[#1c140a]"
          }`}
        >
          Download
        </button>
        <button type="button" onClick={onClose} className="yir-cond rounded-[3px] border border-[#3A2F28] px-4 py-3 text-[1.05rem] font-bold uppercase tracking-[0.1em] text-[#F1E8D6]">
          Close
        </button>
      </div>
      {status && <div className="yir-cond text-[0.9rem] font-semibold uppercase tracking-[0.12em] text-[#B7AB95]">{status}</div>}
    </div>
  );
}
