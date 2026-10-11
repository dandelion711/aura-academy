# Cancelled lesson billing and teacher compensation

12 October 2026.

Temnikova Ecaterina's 2 October lesson was cancelled on 4 October using the teacher's cancellation-and-replacement workflow. The stored lesson has `studentCharge: false` and `teacherPay: false`. Its EUR 5 tuition purchase moved to the 10 November replacement, retaining both session identities for history. The billing calendar incorrectly displayed the same funding status on every linked session, including the cancelled original. The original teacher earning is EUR 5 minus an EUR 5 attendance deduction, with no recorded payout.

The calendar now excludes cancelled and individually excused sessions from purchase coverage. An obligation linked only to excluded sessions cannot fall back to a misleading dated charge. Shared-wallet allocation and paid-through dates use chargeable session dates, so a replacement cannot keep the original's earlier funding priority.

Cancellation also applies a separate reversible compensation deduction when teacher pay is disabled. This covers previously delivered, committed, manually adjusted, or advanced earnings. Recorded payouts remain available for recovery; further payout is blocked once net earnings are zero. Restoring a lesson removes the automatic deduction without losing manual adjustments. Student cancellation agreements that explicitly retain teacher pay continue to work.

Verification: 366 application tests, 47 SQL integration assertions, TypeScript, formatting, production build, and deployment dry run passed. Both isolated deployed backend source variants passed 322 combined domain tests. A read-only snapshot of the live records confirmed October 2 is absent from billing coverage, the November 10 replacement is represented once at EUR 5, and original teacher net earnings and payout are zero.

Released from an isolated source snapshot excluding unrelated workspace changes. Supabase `course-platform` version 14 and `course-maintenance` version 11 contain only the cancellation/allocation patch over their previously deployed sources. Cloudflare frontend version: `d3c63dc9-22f4-404f-be1c-69fc15bb14a3`. No financial events or historical records were deleted or edited.
