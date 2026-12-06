"use client";
import { useEffect, useCallback, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/experience/Icon";
export function OverviewRefresh({ at }: { at: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const refresh = useCallback(
    () => startTransition(() => router.refresh()),
    [router, startTransition],
  );
  useEffect(() => {
    if (pending) return;
    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const changed = (e: StorageEvent) => {
      if (e.key === "partsai-last-change") tick();
    };
    const interval = window.setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", tick);
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [pending, refresh]);
  return (
    <div className="refresh-strip">
      <time dateTime={at}>Updated {at.slice(11, 16)} UTC</time>
      <button
        type="button"
        className="icon-control"
        disabled={pending}
        aria-label="Refresh overview"
        onClick={refresh}
      >
        <Icon name="refresh" size={16} />
      </button>
      <span role="status" className="sr-only">
        {pending ? "Refreshing overview" : ""}
      </span>
    </div>
  );
}
