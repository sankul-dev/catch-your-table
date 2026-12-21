import { useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2, Upload } from "lucide-react";
import { photoSchema } from "../../../shared/schemas";
import { Alert, Field, Spinner } from "@/components/ui";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useConfig } from "@/lib/config";
import { type OwnerVenue, useVenueMutation } from "@/lib/owner";
import { formValues, useZodForm } from "@/lib/useZodForm";

const MAX_PHOTOS = 12;
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

async function uploadImage(file: File): Promise<string> {
  let res: Response;
  try {
    res = await fetch("/api/owner/uploads", { method: "POST", credentials: "same-origin", headers: { "Content-Type": file.type }, body: file });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the server. Check your internet connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as { url?: string; error?: { code: string; message: string } } | null;
  if (!res.ok || !data?.url) throw new ApiError(res.status, data?.error?.code ?? "UPLOAD_FAILED", data?.error?.message ?? "Upload failed. Try again.");
  return data.url;
}

export function PhotosEditor({ venue }: { venue: OwnerVenue }) {
  const mutate = useVenueMutation(venue.id);
  const config = useConfig();
  const fileRef = useRef<HTMLInputElement>(null);
  const { fieldErrors: e, formError, submitting, submit } = useZodForm(photoSchema);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const full = venue.photos.length >= MAX_PHOTOS;

  async function run(label: string, fn: () => Promise<unknown>) {
    setError(null);
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, MAX_PHOTOS - venue.photos.length);
    for (const f of list) {
      if (!TYPES.includes(f.type)) return setError(`${f.name} isn't a JPG, PNG or WebP image.`);
      if (f.size > MAX_BYTES) return setError(`${f.name} is larger than 4 MB.`);
    }
    await run("upload", async () => {
      for (const f of list) {
        const url = await uploadImage(f);
        await mutate(() => api.post<{ venue: OwnerVenue }>(`/owner/venues/${venue.id}/photos`, { url, alt: venue.name }));
      }
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  function move(index: number, by: -1 | 1) {
    const ids = venue.photos.map((p) => p.id);
    const j = index + by;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j]!, ids[index]!];
    void run("order", () => mutate(() => api.put<{ venue: OwnerVenue }>(`/owner/venues/${venue.id}/photos/order`, { ids })));
  }

  async function addByUrl(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const v = formValues(form);
    await submit({ url: v.url, alt: v.alt, credit: v.credit || undefined }, async (data) => {
      await mutate(() => api.post<{ venue: OwnerVenue }>(`/owner/venues/${venue.id}/photos`, data));
      form.reset();
    });
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Add up to {MAX_PHOTOS} photos. The first photo is the cover players see in search. Only use photos you took or have the right to use.
      </p>
      {error && <Alert>{error}</Alert>}

      {venue.photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {venue.photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="relative aspect-[4/3] bg-slate-100">
                <img src={p.url} alt={p.alt} className="h-full w-full object-cover" loading="lazy" />
                {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-xs font-bold text-slate-800">Cover</span>}
              </div>
              <div className="flex items-center justify-between px-2 py-1.5">
                <div className="flex">
                  <button type="button" className="btn-ghost p-2" aria-label="Move earlier" disabled={i === 0 || busy !== null} onClick={() => move(i, -1)}>
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button type="button" className="btn-ghost p-2" aria-label="Move later" disabled={i === venue.photos.length - 1 || busy !== null} onClick={() => move(i, 1)}>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-ghost p-2 text-red-600"
                  aria-label="Delete photo"
                  disabled={busy !== null}
                  onClick={() => run(`del-${p.id}`, () => mutate(() => api.del<{ venue: OwnerVenue }>(`/owner/photos/${p.id}`)))}
                >
                  {busy === `del-${p.id}` ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <Alert kind="info">You've added the maximum of {MAX_PHOTOS} photos. Delete one to add another.</Alert>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {config.data?.uploadsEnabled && (
            <div className="card flex flex-col items-center justify-center gap-3 border-dashed p-6 text-center">
              <Upload className="h-6 w-6 text-brand-700" aria-hidden="true" />
              <p className="text-sm text-slate-600">JPG, PNG or WebP, up to 4 MB each.</p>
              <input ref={fileRef} type="file" accept={TYPES.join(",")} multiple className="sr-only" id="photo-upload" onChange={(ev) => void onFiles(ev.target.files)} />
              <label htmlFor="photo-upload" className="btn-primary cursor-pointer">
                {busy === "upload" ? <Spinner className="h-4 w-4" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />} Upload photos
              </label>
            </div>
          )}
          <form onSubmit={addByUrl} noValidate className="card space-y-3 p-5">
            <h3 className="font-bold text-slate-900">Add a photo by link</h3>
            {formError && <Alert>{formError}</Alert>}
            <Field label="Image URL" name="url" type="url" placeholder="https://…" error={e.url} />
            <Field label="Short description" name="alt" maxLength={150} placeholder="Floodlit turf at night" error={e.alt} hint="Helps people using screen readers." />
            <Field label="Photo credit (optional)" name="credit" maxLength={150} error={e.credit} />
            <button type="submit" className="btn-secondary" disabled={submitting}>
              {submitting && <Spinner className="h-4 w-4" />} Add photo
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
