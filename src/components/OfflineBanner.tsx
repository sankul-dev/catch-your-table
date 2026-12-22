import { WifiOff } from "lucide-react";
import { useOnline } from "@/lib/offline";

export function OfflineBanner() {
  if (useOnline()) return null;
  return (
    <div role="status" className="bg-amber-accent text-brand-950">
      <p className="container-page flex items-center gap-2 py-2 text-sm font-medium">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        You're offline. Showing saved venues; live slots and booking come back when you reconnect.
      </p>
    </div>
  );
}
