/** Scoring choices are fixed at cohort creation. Older cohorts enable every feature. */
export const learningFeatureKeys = ["classwork", "homework", "attendance", "exams"] as const;
export type LearningFeature = (typeof learningFeatureKeys)[number];
export type LearningFeatures = Record<LearningFeature, boolean>;
export const learningFeatureLabels: Record<LearningFeature, string> = {
  classwork: "Classwork scores",
  homework: "Homework scores",
  attendance: "Attendance scores",
  exams: "Exams",
};
export const defaultLearningFeatures: Readonly<LearningFeatures> = Object.freeze({
  classwork: true,
  homework: true,
  attendance: true,
  exams: true,
});
export function learningFeatures(value?: LearningFeatures | null): LearningFeatures {
  return { ...defaultLearningFeatures, ...value };
}
export function validLearningFeatures(value: unknown): value is LearningFeatures {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === learningFeatureKeys.length &&
    learningFeatureKeys.every((key) => typeof (value as LearningFeatures)[key] === "boolean")
  );
}
export function hasPerformanceScores(value?: LearningFeatures | null) {
  const features = learningFeatures(value);
  return features.classwork || features.homework || features.attendance;
}
