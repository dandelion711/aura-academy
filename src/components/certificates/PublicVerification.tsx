import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Search, ArrowLeft, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { verifyCertificate, requestPapers } from "@/lib/certificates/api";
import { labels, components, type Certificate } from "@/lib/certificates/domain";
import { CertificateDocument } from "./CertificateDocument";

export function VerificationSearch() {
  const { tr } = usePortalI18n();

  const [serial, setSerial] = useState("");
  return (
    <form
      action="/certificates"
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (serial.trim())
          window.location.assign(`/verify/${encodeURIComponent(serial.trim().toUpperCase())}`);
      }}
    >
      <label className="sr-only" htmlFor="certificate-search">
        {tr("Certificate serial number")}
      </label>
      <Input
        id="certificate-search"
        placeholder={tr("AB-ZHO-12345")}
        value={serial}
        onChange={(e) => setSerial(e.target.value)}
        maxLength={36}
        required
        className="min-w-44 flex-1 bg-white font-mono"
      />
      <Button type="submit">
        <Search size={16} /> {tr("Verify certificate")}
      </Button>
    </form>
  );
}
export function PublicVerification({ token }: { token: string }) {
  const { tr } = usePortalI18n();

  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [receipt, setReceipt] = useState("");
  const [sending, setSending] = useState(false);
  const [requestError, setRequestError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setCertificate(null);
    setReceipt("");
    verifyCertificate(token)
      .then((c) => {
        if (active) setCertificate(c);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, retry]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSending(true);
    setRequestError("");
    const f = new FormData(e.currentTarget);
    try {
      setReceipt(
        await requestPapers({
          lookup: token,
          requester_name: String(f.get("name")),
          organization: String(f.get("organization")),
          email: String(f.get("email")),
          purpose: String(f.get("purpose")),
          papers: f.getAll("papers").map(String),
        }),
      );
    } catch (e) {
      setRequestError(e instanceof Error ? e.message : tr("Could not send request."));
    } finally {
      setSending(false);
    }
  }
  return (
    <main className="certificate-public min-h-screen bg-[#f4f6f8] px-4 py-8 text-slate-800 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="print:hidden">
          <Link
            to="/certificates"
            className="mb-7 inline-flex items-center gap-2 text-sm text-slate-600"
          >
            <ArrowLeft size={16} /> {tr("Certificate portal")}
          </Link>
          <div className="mb-4 flex justify-end">
            <LanguageSwitcher />
          </div>
          <VerificationSearch />
        </div>
        {loading ? (
          <p role="status">{tr("Checking the academy register…")}</p>
        ) : error ? (
          <div role="alert" className="rounded-xl bg-red-50 p-5 text-red-800">
            <div>
              <PortalErrorMessage error={error} fallback="Verification is unavailable:" />
            </div>
            <Button
              className="mt-4"
              variant="outline"
              onClick={() => setRetry((value) => value + 1)}
            >
              {tr("Retry")}
            </Button>
          </div>
        ) : !certificate ? (
          <section className="rounded-2xl bg-white p-8">
            <h1 className="font-serif text-3xl">{tr("Certificate not found")}</h1>
            <p className="mt-3 text-slate-500">
              {tr(
                "Check the serial number or contact the academy. This link does not identify a published certificate.",
              )}
            </p>
          </section>
        ) : (
          <>
            <CertificateDocument certificate={certificate} />
            {!certificate.revoked_at &&
              components.some(
                (k) => certificate.details?.[k === "final" ? "exam_score" : `${k}_score`] != null,
              ) && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 print:hidden">
                  <div className="flex items-center gap-3">
                    <FileCheck2 className="text-sky-700" />
                    <h2 className="font-serif text-2xl">
                      {tr("Request original examination papers")}
                    </h2>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-500">
                    {tr(
                      "For employers and organizations. The academy reviews each request and contacts you at the email provided before sharing any papers.",
                    )}
                  </p>
                  {receipt ? (
                    <div
                      role="status"
                      className="mt-5 rounded-xl bg-emerald-50 p-5 text-emerald-900"
                    >
                      <strong>{tr("Request received")}</strong>
                      <p className="mt-2 text-sm">
                        {tr("Keep this reference:")} {receipt}
                        {tr(". The academy will review your request.")}
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
                      <label className="text-sm">
                        {tr("Your name")}
                        <Input
                          name="name"
                          required
                          minLength={2}
                          maxLength={120}
                          className="mt-2"
                          autoComplete="name"
                        />
                      </label>
                      <label className="text-sm">
                        {tr("Organization")}
                        <Input
                          name="organization"
                          required
                          minLength={2}
                          maxLength={200}
                          className="mt-2"
                          autoComplete="organization"
                        />
                      </label>
                      <label className="text-sm sm:col-span-2">
                        {tr("Work email")}
                        <Input
                          name="email"
                          type="email"
                          required
                          maxLength={254}
                          className="mt-2"
                          autoComplete="email"
                        />
                      </label>
                      <fieldset className="sm:col-span-2">
                        <legend className="mb-3 text-sm">{tr("Requested records")}</legend>
                        <div className="flex flex-wrap gap-5">
                          {components
                            .filter(
                              (k) =>
                                certificate.details?.[
                                  k === "final" ? "exam_score" : `${k}_score`
                                ] != null,
                            )
                            .map((k) => (
                              <label key={k} className="flex items-center gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  name="papers"
                                  value={k}
                                  defaultChecked={
                                    k !== "performance" ||
                                    (certificate.details?.midterm_score == null &&
                                      certificate.details?.exam_score == null)
                                  }
                                />
                                {tr(labels[k])}
                              </label>
                            ))}
                        </div>
                      </fieldset>
                      <label className="text-sm sm:col-span-2">
                        {tr("Purpose of request")}
                        <textarea
                          name="purpose"
                          required
                          minLength={10}
                          maxLength={2000}
                          className="mt-2 block min-h-24 w-full rounded-lg border border-slate-200 p-3"
                          placeholder={tr(
                            "Explain the verification you need and your relationship to the certificate holder.",
                          )}
                        />
                      </label>
                      <label className="flex items-start gap-2 text-xs text-slate-500 sm:col-span-2">
                        <input type="checkbox" required className="mt-0.5" />
                        {tr(
                          "I confirm I am authorized to request these records and agree that the academy may contact me about this request.",
                        )}
                      </label>
                      {requestError && (
                        <p role="alert" className="text-sm text-red-700 sm:col-span-2">
                          {tr(requestError)}
                        </p>
                      )}
                      <Button type="submit" disabled={sending} className="w-fit">
                        {sending ? tr("Submitting…") : tr("Submit request")}
                      </Button>
                    </form>
                  )}
                </section>
              )}
          </>
        )}
      </div>
    </main>
  );
}
