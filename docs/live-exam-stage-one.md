# Exam experience — stage one, 30 October 2026

Implemented locally, with no external service wiring. Runtime checks are intentionally left to the owner.

## Experience

Staff have an Exams workflow in the portal navigation. Schedule 60, 75 or 90 minutes, choose paper/computer format and 720p/1080p at 20/30 FPS. Cohort members are selected initially; staff can remove them or select additional students from the directory already available to their portal. No additional directory API has been added. A roster needs 1–10 students; schedule conflicts reject more than three overlapping sessions. Room opening also limits simultaneous local rooms to three.

Each exam opens a spectator workspace with named, expandable video placeholders and complete locally collected event history, search, error filtering and JSON export. Admins see locally stored exams; teachers see exams belonging to their available cohorts. Scheduled exams can be edited/cancelled and open rooms can be ended with confirmation. The three-room check is local, not atomic across browsers.

Students see exams on their overview, including explicit invitations outside their current cohort. Preparation progresses through camera permission, desk framing and exam notices. The camera runs locally with microphone disabled; actual delivered camera dimensions/FPS appear beneath the preview. Permission failure, camera interruptions, page backgrounding and network transitions generate local events. Closing/unmounting the setup or finishing the sequence stops camera tracks, including streams returned by a late permission response. Staff student previews cannot activate camera setup or mutate student events.

The focal object is a sculpted phone with an illuminated side button, inspired by Apple's Action Button settings, with numbered progress and one task per step. Controls retain native keyboard operation and the existing dialog focus handling. English and Russian copy is included. Other locales currently fall back to English for this new feature.

## Boundaries for step two

Local storage is an adapter and demonstration state, not access control. Preview and live-portal namespaces are separate; browser tabs sharing a namespace see local changes. Other devices do not receive schedules or logs yet. No video is broadcast, and the interface explicitly says so. No provider SDK, database migration, remote mutation, payment or deployment has been added.

Room opening currently begins its local duration at the time it is opened. Open rooms expire on the next local refresh (every 30 seconds while mounted). Records are pruned 30 days after their end, or scheduled end if never opened, when storage is next accessed. Server enforcement and deletion while clients are absent belong in step two.

The log contains local events captured by this feature, not remote system telemetry. Step two must provide centralized system/device diagnostics, real arrivals, automatic transport reconnect, authoritative timestamps, staff membership validation, cross-cohort invitation authorization, and shared 30-day retention. Never infer a healthy video from a placeholder or socket status.

Requirements now override the October 3 brief: Europe/Russia initially; ten exams/month, up to three concurrently; 60–90 minutes; zero running-cost target; 720p/1080p and 20/30 FPS; same-cohort teachers may spectate; editable cohort roster; free student entry during an open session. Managed video free-tier feasibility at that usage and quality remains unresolved. No paid service is provisioned or assumed.

## Files

- `src/lib/exams/local-store.ts`: typed local session/event adapter and subscriptions.
- `src/components/exams/ExamScheduler.tsx`: scheduling and roster editing.
- `src/components/exams/ExamWorkspace.tsx`: staff workspace, history, log, student overview entry.
- `src/components/exams/StudentExamSetup.tsx`: camera lifecycle and guided setup.
- `src/components/exams/shared.tsx` and `exams.css`: localized copy helpers and isolated visual treatment.
- Existing staff/student portals contain entry-point integration only.

## Owner review route

Open a teacher/admin portal, choose Exams, schedule an exam for a cohort including the preview student, and save. Open its workspace, edit its roster, open/end the room, and inspect/export history. On the same browser/origin, use the student account to open the exam from Overview and walk through camera permission, positioning and notices. Different browsers/devices require step-two shared storage. Try camera denial/recovery, closing the modal while permission is pending, an offline/online transition and read-only staff student preview.

No build, typecheck, lint, automated tests, browser screenshots or real-device verification were run for this implementation at the owner's request.
