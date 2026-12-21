import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { loadScript, useConfig } from "@/lib/config";
import type { PublicUser } from "../../shared/types";

interface GoogleId {
  accounts: {
    id: {
      initialize: (o: { client_id: string; callback: (r: { credential: string }) => void }) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
    };
  };
}

/** Renders Google's official sign-in button when a client ID is configured; otherwise nothing. */
export function GoogleButton({
  role,
  onSuccess,
  onError,
  text = "continue_with",
}: {
  role?: "PLAYER" | "OWNER";
  onSuccess: (user: PublicUser) => void;
  onError: (message: string) => void;
  text?: "signin_with" | "signup_with" | "continue_with";
}) {
  const { data: config } = useConfig();
  const { googleLogin } = useAuth();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const cb = useRef({ role, onSuccess, onError, googleLogin });
  cb.current = { role, onSuccess, onError, googleLogin };

  const clientId = config?.googleClientId;
  useEffect(() => {
    if (!clientId || !ref.current) return;
    let cancelled = false;
    loadScript("https://accounts.google.com/gsi/client")
      .then(() => {
        const google = (window as unknown as { google?: GoogleId }).google;
        if (cancelled || !google || !ref.current) return;
        google.accounts.id.initialize({
          client_id: clientId,
          callback: async ({ credential }) => {
            try {
              cb.current.onSuccess(await cb.current.googleLogin(credential, cb.current.role));
            } catch (err) {
              cb.current.onError(errorMessage(err));
            }
          },
        });
        google.accounts.id.renderButton(ref.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text,
          width: ref.current.offsetWidth || 320,
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [clientId, text]);

  if (!clientId || failed) return null;
  return (
    <>
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
      </div>
      <div ref={ref} className="flex min-h-11 w-full justify-center" />
    </>
  );
}
