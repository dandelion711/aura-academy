create index announcements_author_id_idx
on public.announcements(author_id);

create index announcements_class_subject_id_idx
on public.announcements(class_subject_id);

create index assignments_created_by_idx
on public.assignments(created_by);

create index attendance_marked_by_idx
on public.attendance(marked_by);

create index certificates_class_id_idx
on public.certificates(class_id);

create index class_subjects_subject_id_idx
on public.class_subjects(subject_id);

create index cohort_teacher_payment_rates_updated_by_idx
on public.cohort_teacher_payment_rates(updated_by);

create index exam_results_class_id_idx
on public.exam_results(class_id);

create index lesson_homework_updated_by_idx
on public.lesson_homework(updated_by);

create index lesson_teachers_teaching_assignment_id_idx
on public.lesson_teachers(teaching_assignment_id);

create index lessons_teaching_assignment_id_idx
on public.lessons(teaching_assignment_id);

create index monthly_classwork_updated_by_idx
on public.monthly_classwork(updated_by);

create index subject_performance_updated_by_idx
on public.subject_performance(updated_by);

create index subject_schedule_slots_subject_class_idx
on public.subject_schedule_slots(class_subject_id, class_id);

create index subject_schedule_slots_assignment_subject_idx
on public.subject_schedule_slots(teaching_assignment_id, class_subject_id);
