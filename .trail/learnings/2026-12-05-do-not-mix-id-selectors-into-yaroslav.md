---
title: "Do not mix ID selectors into body:has(:is(...)) token rules"
author: Yaroslav
date: 2026-12-05
branch: main
id: l-e71d0e75
scope: repo
status: active
src: agent
touches:
  - src/components/pwa/InstallInvitation.tsx
  - src/components/pwa/NotificationInvitation.tsx
  - src/styles.css
---

In src/styles.css, grouping #certificate-content inside body:has(:is(.learning-workspace, #certificate-content, ...)) raised the entire selector's specificity to (1,0,1), which beat the later dark-mode body:has(.student-workspace) token override (0,1,1) and left PWA popups (.pwa-install-invite, .pwa-notification-invite) stuck on light-mode CSS variables (--background, --primary, --muted-foreground). Keep #certificate-content in its own body:has(#certificate-content) selector so class-based workspace selectors stay at (0,1,1) and dark-mode overrides apply cleanly.
