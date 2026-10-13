import { usePortalI18n } from "@/i18n/PortalI18n";
import {
  learningFeatures,
  learningFeatureKeys,
  learningFeatureLabels,
  type LearningFeatures,
} from "@/lib/course-platform/learning-features";

export function LearningFeaturesSummary({ value }: { value?: LearningFeatures }) {
  const { tr } = usePortalI18n();
  const features = learningFeatures(value);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold">{tr("Scores and exams")}</h3>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {learningFeatureKeys.map((key) => (
          <div key={key} className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
            <dt>{tr(learningFeatureLabels[key])}</dt>
            <dd className="font-medium">{tr(features[key] ? "Enabled" : "Disabled")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
