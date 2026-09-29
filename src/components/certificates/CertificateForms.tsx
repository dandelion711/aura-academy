import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  components,
  labels,
  defaultWeights,
  emptyAssessment,
  finalScore,
  validWeights,
  safeUrl,
  type Workspace,
  type Assessment,
  type Weights,
} from "@/lib/certificates/domain";
import {
  createTemplate,
  issueCertificate,
  listCertificateTaughtLanguages,
  saveAssessment,
  saveWeights,
  searchCertificateLanguages,
  searchOfficialCertificateLanguages,
  setCertificateTaughtLanguage,
  type LanguageSuggestion,
} from "@/lib/certificates/api";
import { useAuth } from "@/context/AuthProvider";

export const selectClass =
  "mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm";
const fieldClass = "space-y-2 text-sm text-slate-700";
const gradeableCourses = (data: Workspace) =>
  data.courses.filter((course) => course.status !== "draft");
export function MutationForm({
  children,
  submit,
  label = "Save",
  onDone,
}: {
  children: React.ReactNode;
  submit: (form: FormData) => Promise<unknown>;
  label?: string;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await submit(new FormData(e.currentTarget));
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={run} className="space-y-5">
      {children}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : label}
      </Button>
    </form>
  );
}
export function AssessmentForm({ data, onDone }: { data: Workspace; onDone: () => void }) {
  const courses = gradeableCourses(data);
  const [course, setCourse] = useState(courses[0]?.id ?? "");
  const [student, setStudent] = useState("");
  const people = data.enrollments.filter((e) => e.class_id === course);
  const selected = student || people[0]?.student_id || "";
  const a =
    data.assessments.find((a) => a.class_id === course && a.student_id === selected) ??
    emptyAssessment(course, selected);
  return (
    <div className="space-y-5">
      <label className="block text-sm">
        Course
        <select
          className={selectClass}
          value={course}
          onChange={(e) => {
            setCourse(e.target.value);
            setStudent("");
          }}
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Student
        <select
          className={selectClass}
          value={selected}
          onChange={(e) => setStudent(e.target.value)}
        >
          {people.map((e) => (
            <option key={e.student_id} value={e.student_id}>
              {data.people.find((p) => p.id === e.student_id)?.full_name ?? e.student_id}
            </option>
          ))}
        </select>
      </label>
      {selected && course ? (
        <AssessmentFields
          key={`${course}:${selected}`}
          assessment={a}
          weights={data.grading.find((w) => w.class_id === course) ?? defaultWeights}
          onDone={onDone}
        />
      ) : (
        <p className="text-sm text-slate-500">
          No published course with enrolled students is available.
        </p>
      )}
    </div>
  );
}
function AssessmentFields({
  assessment,
  weights,
  onDone,
}: {
  assessment: Assessment;
  weights: Weights;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(assessment);
  return (
    <MutationForm
      onDone={onDone}
      submit={async () => {
        for (const k of components)
          if (draft[`${k}_url`] && !safeUrl(draft[`${k}_url`]))
            throw new Error("Assessment links must use HTTPS without embedded credentials.");
        await saveAssessment(draft);
      }}
      label="Save assessment"
    >
      <p className="text-sm leading-6 text-slate-500">
        Scores are out of 100. Leave ungraded components blank. Link each component to its original
        record with an access-controlled HTTPS link when it is available. Links are optional.
      </p>
      {components.map((k) => (
        <fieldset key={k} className="rounded-xl border border-slate-200 p-4">
          <legend className="px-2 text-sm font-medium">
            {labels[k]} · {weights[`${k}_weight`]}%
          </legend>
          <div className="grid gap-3 sm:grid-cols-[100px_1fr]">
            <label className={fieldClass}>
              Score
              <Input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={draft[`${k}_score`] ?? ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    [`${k}_score`]: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </label>
            <label className={fieldClass}>
              Original record link (optional)
              <Input
                type="url"
                placeholder="https://…"
                value={draft[`${k}_url`]}
                onChange={(e) => setDraft({ ...draft, [`${k}_url`]: e.target.value })}
              />
            </label>
          </div>
        </fieldset>
      ))}
      <label className="block text-sm">
        Teacher feedback
        <textarea
          className="mt-2 min-h-24 w-full rounded-lg border p-3"
          value={draft.feedback}
          maxLength={4000}
          onChange={(e) => setDraft({ ...draft, feedback: e.target.value })}
        />
      </label>
      <p className="rounded-xl bg-sky-50 p-4 text-sm text-sky-900">
        Weighted final score:{" "}
        <strong>{finalScore(draft, weights) ?? "Awaiting all three scores"}</strong>
      </p>
    </MutationForm>
  );
}
export function WeightsForm({ data, onDone }: { data: Workspace; onDone: () => void }) {
  const courses = gradeableCourses(data);
  const [course, setCourse] = useState(courses[0]?.id ?? "");
  return (
    <div className="space-y-5">
      <label className="block text-sm">
        Course
        <select value={course} onChange={(e) => setCourse(e.target.value)} className={selectClass}>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {course ? (
        <WeightFields
          key={course}
          course={course}
          weights={data.grading.find((g) => g.class_id === course) ?? defaultWeights}
          onDone={onDone}
        />
      ) : (
        <p className="text-sm text-slate-500">No published course is available.</p>
      )}
    </div>
  );
}
function WeightFields({
  course,
  weights,
  onDone,
}: {
  course: string;
  weights: Weights;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(weights);
  return (
    <MutationForm
      onDone={onDone}
      submit={async () => {
        if (!course) throw new Error("Select a course.");
        if (!validWeights(draft)) throw new Error("Weights must add up to 100%.");
        await saveWeights(course, {
          midterm_weight: Number(draft.midterm_weight),
          final_weight: Number(draft.final_weight),
          performance_weight: Number(draft.performance_weight),
        });
      }}
      label="Save course weights"
    >
      <p className="text-sm leading-6 text-slate-500">
        Applies to every student in this course. Issued certificates retain their original scores
        and weights.
      </p>
      {components.map((k) => (
        <label key={k} className="block text-sm">
          {labels[k]} (%)
          <Input
            className="mt-2"
            type="number"
            min={0}
            max={100}
            step="1"
            required
            value={draft[`${k}_weight`]}
            onChange={(e) => setDraft({ ...draft, [`${k}_weight`]: Number(e.target.value) })}
          />
        </label>
      ))}
      <p className={`text-sm ${validWeights(draft) ? "text-emerald-700" : "text-red-700"}`}>
        Total: {components.reduce((s, k) => s + Number(draft[`${k}_weight`]), 0)} / 100%
      </p>
    </MutationForm>
  );
}
const certificateFields = [
  ["student_name", "Student’s full legal name"],
  ["awarding_organization", "Awarding organization"],
  ["qualification", "Course level / award"],
  ["course_name", "Course title (English)"],
  ["starts_on", "Study start date"],
  ["ends_on", "Study completion date"],
  ["hours", "Total study hours"],
  ["issue_date", "Issue date"],
  ["issuer_position", "Your position / title"],
  ["issuer_email", "Your public contact email"],
  ["issuer_phone", "Your public contact phone (optional)"],
] as const;
export function IssueForm({ data, onDone }: { data: Workspace; onDone: () => void }) {
  const { user } = useAuth();
  const courses = gradeableCourses(data);
  const [course, setCourse] = useState(courses[0]?.id ?? "");
  const [student, setStudent] = useState("");
  const [templateId, setTemplateId] = useState(data.templates[0]?.id ?? "");
  const [issueId] = useState(() => crypto.randomUUID());
  const enrollments = data.enrollments.filter((e) => e.class_id === course),
    selected = student || enrollments[0]?.student_id || "";
  const c = data.courses.find((c) => c.id === course),
    template = data.templates.find((t) => t.id === templateId);
  const a = data.assessments.find((a) => a.class_id === course && a.student_id === selected),
    weights = data.grading.find((g) => g.class_id === course) ?? defaultWeights;
  const ready = a && components.every((k) => a[`${k}_score`] !== null);
  const defaults: Record<string, string> = {
    student_name: data.people.find((p) => p.id === selected)?.full_name ?? "",
    awarding_organization: "Aura Academy",
    qualification: c?.level ?? "",
    course_name: c?.name ?? "",
    starts_on: c?.starts_on ?? "",
    ends_on: c?.ends_on ?? "",
    issue_date: new Date().toISOString().slice(0, 10),
    issuer_email: user?.email ?? "",
    issuer_position: user?.role === "admin" ? "Administrator" : "Teacher",
  };
  return (
    <MutationForm
      label="Issue English certificate"
      onDone={onDone}
      submit={async (f) => {
        if (!ready) throw new Error("Save all three scores before issuing.");
        if (!course || !selected) throw new Error("Select a published course and student.");
        if (!f.get("language_code"))
          throw new Error("Choose the course language from the official code suggestions.");
        const details: Record<string, string> = {};
        for (const [key] of certificateFields) details[key] = String(f.get(key) ?? "").trim();
        for (const key of template?.required_fields ?? [])
          details[key] = String(f.get(`custom:${key}`) ?? "").trim();
        await issueCertificate({
          id: issueId,
          student_id: selected,
          class_id: course,
          template_id: templateId,
          language_code: String(f.get("language_code")).toUpperCase(),
          details,
        });
      }}
    >
      <div className="rounded-xl bg-sky-50 p-4 text-sm leading-6 text-sky-900">
        Enter certificate text in English and use the academy's approved public name. Your name,
        grades, serial number and verification QR code are added automatically. This course
        certificate does not claim government accreditation. Issued documents cannot be edited.
      </div>
      <label className="block text-sm">
        Template
        <select
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
          className={selectClass}
        >
          {data.templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {template && (
        <div className="border-l-2 border-sky-200 pl-4 text-sm">
          <strong>{template.title}</strong>
          <p className="mt-2 text-slate-500">{template.statement}</p>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          Course
          <select
            value={course}
            onChange={(e) => {
              setCourse(e.target.value);
              setStudent("");
            }}
            className={selectClass}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Student
          <select
            value={selected}
            onChange={(e) => setStudent(e.target.value)}
            className={selectClass}
          >
            {enrollments.map((e) => (
              <option key={e.student_id} value={e.student_id}>
                {data.people.find((p) => p.id === e.student_id)?.full_name ?? e.student_id}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p
        className={`rounded-lg p-3 text-sm ${ready ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}
      >
        {ready
          ? `Final score: ${finalScore(a, weights)} / 100 · Midterm ${weights.midterm_weight}% / Final ${weights.final_weight}% / Performance ${weights.performance_weight}%`
          : "Complete all three scores in Assessments first. Original record links are optional."}
      </p>
      <div key={`${course}:${selected}`} className="grid gap-4 sm:grid-cols-2">
        {certificateFields.map(([key, label]) => (
          <label key={key} className={fieldClass}>
            {label}
            <Input
              name={key}
              type={
                key.endsWith("_on") || key === "issue_date"
                  ? "date"
                  : key === "hours"
                    ? "number"
                    : key === "issuer_email"
                      ? "email"
                      : "text"
              }
              required={key !== "issuer_phone"}
              min={key === "hours" ? 0.01 : undefined}
              max={key === "hours" ? 100000 : undefined}
              step={key === "hours" ? "0.01" : undefined}
              maxLength={2000}
              defaultValue={defaults[key] ?? ""}
            />
          </label>
        ))}
        <LanguageCodeField key={course} />
      </div>
      {(template?.required_fields ?? []).map((key) => (
        <label key={key} className="block text-sm">
          {key}
          <Input name={`custom:${key}`} required maxLength={2000} className="mt-2" />
        </label>
      ))}
      <p className="text-sm text-slate-500">
        Issuer: <strong>{user?.name}</strong>. The document and the issuer contacts above will be
        visible to anyone with its serial number or QR link.
      </p>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" required className="mt-1" />I have checked the details, confirm the
        student earned this award, and confirm all certificate text is in English.
      </label>
    </MutationForm>
  );
}
function LanguageCodeField({
  search = searchCertificateLanguages,
  label = "Course language · ISO 639 Set 3",
  hint = "Choose an academy-offered language. Chinese is ZHO.",
}: {
  search?: (query: string) => Promise<LanguageSuggestion[]>;
  label?: string;
  hint?: string;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<LanguageSuggestion | null>(null);
  const [suggestions, setSuggestions] = useState<LanguageSuggestion[]>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (selected || query.trim().length < 2) return;
    let current = true;
    const timer = window.setTimeout(() => {
      search(query)
        .then((matches) => {
          if (!current) return;
          setSuggestions(matches);
          setActive(0);
          setOpen(true);
          setError("");
        })
        .catch((caught) => {
          if (current)
            setError(caught instanceof Error ? caught.message : "Language search failed.");
        });
    }, 180);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query, selected, search]);

  const choose = (item: LanguageSuggestion) => {
    setSelected(item);
    setQuery(`${item.name} (${item.code})`);
    setOpen(false);
    setError("");
  };

  return (
    <div className="relative text-sm sm:col-span-2">
      <label htmlFor={`${listId}-input`} className="block">
        {label}
      </label>
      <Input
        id={`${listId}-input`}
        role="combobox"
        aria-autocomplete="list"
        aria-controls={`${listId}-options`}
        aria-expanded={open && suggestions.length > 0}
        aria-activedescendant={
          open && suggestions.length ? `${listId}-option-${active}` : undefined
        }
        className="mt-2"
        value={query}
        placeholder="Search English, Chinese, ENG, ZHO…"
        autoComplete="off"
        onChange={(event) => {
          setQuery(event.target.value);
          setSelected(null);
          setSuggestions([]);
          setOpen(false);
        }}
        onFocus={() => {
          if (!selected && suggestions.length) setOpen(true);
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 100)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (open && suggestions.length) {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((value) => (value + 1) % suggestions.length);
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((value) => (value + suggestions.length - 1) % suggestions.length);
            }
            if (event.key === "Enter") {
              event.preventDefault();
              choose(suggestions[active]);
            }
          }
        }}
      />
      <input type="hidden" name="language_code" value={selected?.code ?? ""} />
      {open && suggestions.length > 0 && (
        <div
          id={`${listId}-options`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
        >
          {suggestions.map((item, index) => (
            <button
              key={item.code}
              id={`${listId}-option-${index}`}
              type="button"
              role="option"
              aria-selected={active === index}
              className={`flex w-full justify-between rounded-lg px-3 py-2 text-left text-sm ${active === index ? "bg-sky-50 text-sky-900" : "hover:bg-slate-50"}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
            >
              <span>{item.name}</span>
              <span className="font-mono font-semibold">{item.code}</span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">{hint}</p>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
export function CourseLanguageManager() {
  const [languages, setLanguages] = useState<LanguageSuggestion[]>([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    listCertificateTaughtLanguages()
      .then((rows) => {
        if (current) setLanguages(rows);
      })
      .catch((caught) => {
        if (current)
          setError(caught instanceof Error ? caught.message : "Could not load course languages.");
      });
    return () => {
      current = false;
    };
  }, [revision]);
  async function update(code: string, enabled: boolean) {
    setBusy(code);
    setError("");
    try {
      await setCertificateTaughtLanguage(code, enabled);
      setRevision((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update course language.");
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="font-serif text-2xl">Course languages</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        Only these languages can be selected for new certificates. Add a language when the academy
        offers a course in it; the code is checked against ISO 639-3. Existing certificates keep
        their original code.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {languages.map((language) => (
          <div
            key={language.code}
            className="flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-sm text-sky-900"
          >
            <span>
              {language.name} · {language.code}
            </span>
            <button
              type="button"
              className="rounded-full px-1 font-bold hover:bg-sky-100"
              disabled={Boolean(busy)}
              aria-label={`Remove ${language.name}`}
              onClick={() => update(language.code, false)}
            >
              ×
            </button>
          </div>
        ))}
        {!languages.length && (
          <span className="text-sm text-slate-500">No languages are enabled for issuance.</span>
        )}
      </div>
      <form
        className="mt-5 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const code = String(new FormData(event.currentTarget).get("language_code") ?? "");
          if (!code) {
            setError("Choose an official language suggestion first.");
            return;
          }
          void update(code, true);
        }}
      >
        <LanguageCodeField
          key={revision}
          search={searchOfficialCertificateLanguages}
          label="Add an offered language"
          hint="Search the official code list, then add only a language the academy teaches."
        />
        <Button type="submit" disabled={Boolean(busy)}>
          Add course language
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
export function TemplateForm({ onDone }: { onDone: () => void }) {
  return (
    <MutationForm
      label="Create template"
      onDone={onDone}
      submit={async (f) => {
        const fields = String(f.get("fields"))
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        if (new Set(fields).size !== fields.length || fields.length > 20)
          throw new Error("Use up to 20 unique additional fields.");
        const reserved = [
          ...certificateFields.map(([k]) => k),
          "course_name",
          "awarding_organization",
          "issue_date",
          "institution",
          "institution_address",
          "issue_place",
          "template_name",
          "statement",
          "final_score",
          "midterm_score",
          "exam_score",
          "performance_score",
          "midterm_weight",
          "final_weight",
          "performance_weight",
        ];
        if (fields.some((k) => reserved.includes(k as (typeof reserved)[number])))
          throw new Error(
            "Additional fields must have distinct names from standard certificate fields.",
          );
        await createTemplate({
          name: String(f.get("name")).trim(),
          title: String(f.get("title")).trim(),
          statement: String(f.get("statement")).trim(),
          required_fields: fields,
        });
      }}
    >
      <p className="text-sm leading-6 text-slate-500">
        Create English templates for diplomas, proficiency awards and other credentials. All
        templates include the student, course, dates, hours, grade breakdown, issuer and
        verification QR code.
      </p>
      <label className="block text-sm">
        Template name
        <Input
          name="name"
          required
          maxLength={120}
          className="mt-2"
          placeholder="Language proficiency"
        />
      </label>
      <label className="block text-sm">
        Document title
        <Input
          name="title"
          required
          maxLength={160}
          className="mt-2"
          placeholder="Certificate of Proficiency"
        />
      </label>
      <label className="block text-sm">
        Award statement
        <textarea
          name="statement"
          required
          maxLength={2000}
          className="mt-2 min-h-28 w-full rounded-lg border p-3"
        />
      </label>
      <label className="block text-sm">
        Additional required fields (one per line)
        <textarea
          name="fields"
          maxLength={2000}
          className="mt-2 min-h-24 w-full rounded-lg border p-3"
          placeholder={"Accreditation body\nQualification framework"}
        />
      </label>
      <label className="flex gap-3 text-sm">
        <input type="checkbox" required />
        All template text is in English.
      </label>
    </MutationForm>
  );
}
