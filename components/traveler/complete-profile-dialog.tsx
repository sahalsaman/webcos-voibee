"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sessionFetch } from "@/lib/portal-api-client";

type Status = { needsProfile: boolean; name: string; email: string; phone: string };

const call = async (operation: string, args: unknown[] = []) => {
  const response = await sessionFetch("/api/storefront", { method: "POST", body: JSON.stringify({ operation, args }) });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.message || "Something went wrong. Please try again.");
  return payload.data;
};

/**
 * Travellers whose account was created by phone sign-up or by a guest checkout
 * (no name / real email yet) are asked for them once after signing in. Shown on
 * every page until saved; "Later" hides it for this browser session only.
 */
export function CompleteProfileDialog() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const checked = useRef(false);
  const isTraveler = status === "authenticated" && session?.user?.role === "tenant_traveler";

  useEffect(() => {
    if (!isTraveler || checked.current) return;
    checked.current = true;
    try { if (sessionStorage.getItem("voibee-profile-later") === "1") return; } catch { /* storage unavailable */ }
    call("getTravelerProfileStatus")
      .then((data: Status) => { if (!data?.needsProfile) return; setName(data.name); setEmail(data.email); setPhone(data.phone); setOpen(true); })
      .catch(() => undefined);
  }, [isTraveler]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await call("updateTravelerProfile", [{ name, email }]);
      setOpen(false);
      toast.success("Profile saved");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  function later() {
    try { sessionStorage.setItem("voibee-profile-later", "1"); } catch { /* storage unavailable */ }
    setOpen(false);
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="complete-profile-title">
      <form onSubmit={save} className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary"><UserRound className="size-6" /></span>
          <div>
            <h2 id="complete-profile-title" className="text-lg font-extrabold">Complete your profile</h2>
            <p className="text-sm text-muted-foreground">{phone ? `Signed in with ${phone}. ` : ""}Tell us your name and email for tickets and updates.</p>
          </div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="profile-name">Full name</Label><Input id="profile-name" required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="As on your ID" /></div>
        <div className="space-y-1.5"><Label htmlFor="profile-email">Email</Label><Input id="profile-email" type="email" required maxLength={120} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></div>
        {error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="h-11 flex-1" onClick={later}>Later</Button>
          <Button type="submit" className="h-11 flex-[2]" disabled={saving}>{saving ? <Loader2 className="size-4 animate-spin" /> : null}Save</Button>
        </div>
      </form>
    </div>
  );
}
