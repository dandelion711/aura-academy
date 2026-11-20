---
title: Certificate issuance is independent of unfinished teacher evaluations
author: Yaroslav
date: 2026-11-06
branch: codex/certificate-without-evaluation
touches:
  - src/components/certificates/CertificateForms.tsx
  - supabase/migrations/20261106114857_allow_certificate_without_evaluation.sql
  - supabase/tests/teacher_evaluations_test.sql
  - scripts/test-certificate-portal.mjs
---

## Decided
The owner explicitly requested certificate issuance even when a student has not submitted teacher evaluations. Remove both the IssueForm pending-evaluation warning/submit guard and the database require_evaluation_before_certificate trigger/function in a forward migration. Preserve prepare_certificate authorization, enabled-score readiness, required fields, immutable grade snapshots and existing evaluation locks on direct assessment/evidence reads. A deliberately issued certificate and its public verification page can publish saved grades before evaluation completion.

## Tried and ruled out
Removing only the frontend check leaves production inserts blocked by the database trigger. Do not waive assessment requirements or fabricate evaluation receipts/responses to enable issuance. Do not change historical migrations.

## Watch out
Cover teacher issuance with pending midterm and administrator issuance with pending final in SQL; the browser fixture should issue with both requirements enabled and no submitted evaluations. The original checkout and the active production commit may include unrelated unpublished work. Preserve that live tree when deploying, and keep the remote-main push scoped to this fix.
