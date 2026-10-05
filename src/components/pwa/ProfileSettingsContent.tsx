import { useState, type FormEvent } from "react";
import { ChevronLeft, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateString } from "@/lib/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ProfileSettingsContent({ onBack }: { onBack: () => void }) {
  const { user, demoMode, updateProfile } = useAuth();
  const { tr } = usePortalI18n();
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await updateProfile({
        name: String(form.get("name") ?? ""),
        birthDate: String(form.get("birthDate") ?? ""),
      });
      toast.success(tr("Profile updated"));
      onBack();
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : "Could not update your profile"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        disabled={saving}
        className="inline-flex min-h-11 w-fit items-center gap-1 text-sm text-slate-600 hover:text-slate-900 disabled:opacity-60"
      >
        <ChevronLeft className="h-4 w-4" /> {tr("Settings")}
      </button>
      <DialogHeader>
        <DialogTitle className="font-serif text-2xl font-normal">{tr("Profile")}</DialogTitle>
        <DialogDescription>{tr("Update your name and birth date.")}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="mt-3 grid gap-4">
        <fieldset disabled={saving || demoMode} className="min-w-0 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="profile-name">{tr("Full name")}</Label>
            <Input
              id="profile-name"
              name="name"
              autoComplete="name"
              required
              maxLength={200}
              defaultValue={user?.name}
              className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-birth-date">{tr("Birth date")}</Label>
            <Input
              id="profile-birth-date"
              name="birthDate"
              type="date"
              autoComplete="bday"
              min="0001-01-01"
              max={localDateString()}
              defaultValue={user?.birthDate ?? ""}
              aria-describedby="profile-birth-date-help"
              className="h-11 min-w-0 rounded-xl border-slate-200 bg-white shadow-none"
            />
            <p id="profile-birth-date-help" className="text-xs text-slate-600">
              {tr("Optional. Leave blank to remove your birth date.")}
            </p>
          </div>
        </fieldset>
        <Button disabled={saving || demoMode} className="mt-1 h-11 rounded-xl bg-[#173c5a]">
          <UserRound className="mr-1 h-4 w-4" />
          {tr(demoMode ? "Unavailable in preview" : saving ? "Saving…" : "Save profile")}
        </Button>
      </form>
    </>
  );
}
