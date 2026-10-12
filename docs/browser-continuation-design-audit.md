# Design review: Aura browser continuation and sign-in link recovery

## Summary

**Overall rating: Critical issues.** The flow has a clear job: move a student from an embedded app browser to a browser where their sign-in can persist, while explaining expired or used links and preserving a path into the portal. The Aura wordmark, Fraunces headings, navy actions, and quiet instruction cards provide a coherent visual identity. The new instruction-first hierarchy works at normal text size, but enlarged-text clipping and missing accessible recovery announcements require fixes before the flow is considered accessible.

Reviewed on 12 October 2026 using the local Apple design skill. This is a React web interface; Apple's accessibility, layout, writing, feedback, and craft principles apply. Native UIKit/AppKit conventions are not treated as web requirements.

**This is an audit. Application code was not changed.**

## Critical

### C1 — [Critical] Enlarged text is clipped by the shared card and action layouts

**What:** At a 320px viewport with the root font enlarged from 16px to 32px, the content column shrinks to **142px** because the horizontal `rem` gutters grow alongside the text. Headings, instructions, and button labels extend beyond the card's **x=40–280px** clipping boundary. In the regular-browser used-link screen, a heading text fragment reaches **x=543.95px**. The Russian portal action text spans **x=-77.23–349.23px**, although its button is only **142px** wide. The page still reports a 320px document width because overflow is clipped, so a no-horizontal-scroll assertion misses the lost content.

Reproduced in Russian WhatsApp iOS valid/expired guides and regular-browser expired/used screens. Both components share the underlying layout, so the fix must cover every variant rather than just these strings.

**Why:** [accessibility.md › Vision](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/accessibility.md): “Support larger text sizes.” [layout.md › Adaptability](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/layout.md): “Be prepared for text-size changes.”

**Fix:** Keep compact horizontal gutters bounded by viewport width, for example with `clamp(12px, 4vw, 24px)`, rather than allowing every gutter to double with text enlargement. Give the copy, native-opening, portal, and secondary sign-in actions `h-auto` with their current minimum heights. Put labels in `min-w-0` spans and allow long words to wrap with `overflow-wrap: anywhere`. Apply resilient wrapping to the task headings and instruction headings too. Check text bounds and visible content, not just `document.scrollWidth`.

**Code:** [shared card and form panel](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/StudentLinkPage.tsx:276), [portal action](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/StudentLinkPage.tsx:447), [guide actions](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:131).

**Evidence:** [WhatsApp expired, enlarged text](/tmp/aura-browser-design-audit/whatsapp-ios-ru-expired-text200.png), [regular-browser expired, enlarged text](/tmp/aura-browser-design-audit/browser-ru-expired-text200.png).

### C2 — [Critical] In-app status changes and clipboard failures have no accessible notification path

**What:** The ordinary sign-in status has `aria-live="polite"`, but the branch containing the in-app guide has no live region and doesn't move focus to its new heading. After inspection and fallback navigation, focus remains on `BODY`. An expired/used result can therefore replace the checking view without a targeted accessible status announcement.

When copying fails, an input appears below the button, but the failure is not an alert/status message and focus stays on **Copy sign-in link**. In the 390px Instagram expired case, the fallback input starts at **y=861px**, below the 844px viewport. Keyboard users can reach it with the next Tab, but nothing tells a screen-reader user that copying failed or a new recovery control appeared. Successful copying already has a `role="status"` announcement; failure should be equally discoverable.

**Why:** [voiceover.md › Navigation](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/voiceover.md): “Inform VoiceOver when visible content or layout changes occur.” [feedback.md › Best practices](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/feedback.md): “Make sure all feedback is accessible.”

**Fix:** Keep a small, stable polite live region mounted across checking and guide states; announce the status and next action without reading the entire instruction card. On a deliberate page transition, give the task heading `tabIndex={-1}` and manage focus once. On clipboard rejection, announce “Could not copy. Select and copy the link below,” then focus/select the read-only input and scroll it into view. Avoid announcing the same message twice through both a full-card live region and focus changes.

**Code:** [in-app state wrapper](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/StudentLinkPage.tsx:340), [clipboard failure](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:77), [fallback input](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:169).

**Evidence:** [clipboard-denied screen](/tmp/aura-browser-design-audit/instagram-ios-en-expired-clipboard-clipboard-denied.png), [ARIA and focus measurements](/tmp/aura-browser-design-audit/results.json).

This finding is based on DOM semantics and recorded focus, not a recorded physical-device VoiceOver session. Verify the repaired flow with VoiceOver and TalkBack.

## Improvements

### M1 — [Medium] Valid-link fallback headings and sign-in actions don't describe the task precisely

**What:** After an automatic handoff is blocked, the largest heading is **Welcome to Aura**, while the immediate task is opening the browser. The final **Continue here** button signs in and consumes the one-time link, but its label doesn't say so. This affects every valid-link app guide and both languages.

**Why:** [buttons.md › Content](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/buttons.md): “Ensure that each button clearly communicates its purpose.” [writing.md › Best practices](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/writing.md): “Be action oriented.”

**Fix:** Use **Open in your browser** as the valid-guide task heading, retaining the personalized greeting above it. Rename the secondary action **Sign in here**, or **Sign in as {name} here** when a name is available. Preserve the explicit expired/used headings and the requested instruction-first order.

**Code:** [guide heading](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:95), [secondary sign-in action](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:184).

### M2 — [Medium] Account-switch disclosure is less complete in the app guide

**What:** A regular-browser valid link explicitly says **You're signed in as Maya Chen** before naming the destination action. The same existing session in the Telegram guide only changes the button to **Switch account and continue here**. The destination name is in the greeting, but the current account name is absent. Students sharing a device get different information depending on the browser context.

**Why:** [writing.md › Best practices](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/writing.md): “Give clear guidance and use consistent language throughout processes with multiple steps.” The need to identify both accounts is an audit judgment grounded in that principle.

**Fix:** Pass the current account name into the guide and show the same inline disclosure used by the regular sign-in view. Label the action **Switch to {destinationName} and sign in here**. Keep switching deliberate; don't add another confirmation modal.

**Code:** [switch flag passed to the guide](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/StudentLinkPage.tsx:359), [switching label](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:195).

**Evidence:** [signed-in Telegram guide](/tmp/aura-browser-design-audit/telegram-ios-en-valid-signed.png), [signed-in regular browser](/tmp/aura-browser-design-audit/browser-en-valid-signed.png).

### M3 — [Medium] WhatsApp iOS instructions combine alternatives into a numbered sequence

**What:** Step 1 asks the student to look for a Safari icon, a browser menu, or Share options. Step 2 says **Choose Safari or Open in browser**. These are alternative paths, but a numbered list suggests two actions to complete in order. The unknown-iOS hint also assumes a Safari toolbar button exists, although detection only establishes an embedded-browser heuristic.

**Why:** [writing.md › Getting started](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/writing.md): “Be clear.” Specific third-party control availability is a confidence limit, not an Apple convention.

**Fix:** Give each path an explicit condition: “If you see the Safari icon, tap it.” Then “Otherwise, open the browser menu or Share options and choose Open in browser.” Use a compact conditional block rather than pretending the alternatives form a sequence. For unknown iOS apps, offer both toolbar and menu possibilities before the copy alternative. Confirm the precise labels on actual WhatsApp/Telegram/Instagram versions.

**Code:** [WhatsApp and unknown-iOS instruction selection](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/lib/in-app-browser.ts:89).

**Evidence:** [WhatsApp iOS guide](/tmp/aura-browser-design-audit/whatsapp-ios-en-valid.png).

### M4 — [Medium] A blocked native-opening retry gives no feedback

**What:** On expired/used links with a native scheme, **Continue to browser** can retry the same launch that already failed. With native navigation silently blocked, the intercepted launch counter increased from **1 to 2**, but the visible text was unchanged after 1.4 seconds. A thrown launch is also swallowed. Students can't distinguish a pending attempt from a blocked one.

**Why:** [feedback.md › Best practices](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/feedback.md): “Show people when a command can’t be carried out and help them understand why.”

**Fix:** If the page stays visible after an attempt, display a short inline status directing the student to the app controls already shown above and to copying below. Announce it accessibly. Name the actual iOS target **Open Safari** rather than implying an unspecified/default browser; the current scheme explicitly opens Safari. Maintain the automatic first attempt required by the existing product behavior.

**Code:** [native click handler](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:60), [action label](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/auth/InAppBrowserGuide.tsx:139).

**Evidence:** `instagram-ios-en-expired-motion.nativeFeedback` in [measurements](/tmp/aura-browser-design-audit/results.json).

## Craft notes

### M5 — [Medium] Recovery instructions are less readable and less prominent than introductory content

Instruction text and copy instructions are **14px**, while the introductory paragraph is **16px** and the decorative browser icon is **64×64px**. In the English Telegram used-link screen, the native action starts at **y=617px** and the copy action at **y=793px**. Longer Russian and WhatsApp content pushes the choices farther down. Scrolling is supported, so this is a hierarchy/readability improvement rather than a normal-size accessibility failure.

[typography.md › Ensuring legibility](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/typography.md): “Use font sizes that most people can read easily.” [layout.md › Visual hierarchy](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/layout.md): “Order content by relative importance.” Native point-size defaults are guidance here, not a claimed CSS-pixel compliance threshold.

Use **16px/24px** for the app-opening steps. Reduce or remove the large duplicate browser icon; a **40×40px** status icon with a **16px** bottom gap keeps the identity while freeing vertical space. Retain the Aura wordmark, restrained Fraunces display heading, navy action, and soft instruction card. The panel already contains a useful browser/menu symbol, so a second large one isn't essential.

### L1 — [Low] Dark appearance remains a fixed light design

The dark-color-scheme sample has the same pale surface and navy palette as the light sample. It remains legible. Adaptive appearance is a polish opportunity for this web page, not a reason to impose native-only styling or Liquid Glass.

[color.md › Best practices](/Users/aroslavdolzenkov/Downloads/aura-university-sol/.agents/skills/apple-design/references/hig/color.md) recommends considering light, dark, and increased-contrast contexts. If dark appearance is added, use shared semantic tokens for the page, card, instructions, text, borders, and focus ring; validate actual computed contrast in both themes.

## What works

- **The requested order is correct:** every inspected app guide shows direct app-opening instructions before the **Or copy the link** section. Copying has a secondary outline style; a native action, where offered, has the navy primary style.
- **Expired and used links are distinguished clearly.** Their app guides don't offer an invalid sign-in action. Regular browsers show the corresponding status and a **Continue to portal** link, with a password-sign-in alternative.
- **Normal-size action targets are comfortable:** the language control and secondary action measure **44px** high; the main copy/native/portal actions measure **48px** high. The sampled actionable controls meet the 44px web analogue of Apple's touch-target guidance.
- **Contrast is strong:** white on `#173c5a` is **11.47:1**; the copy action's `#173c5a` on `#f3f6fa` is **10.58:1**; instruction text `#314158` on `#f8fafc` is **9.90:1**. Body text `#45556c` on white is **7.58:1**; that last pair is a reference calculation because the actual card has partial transparency.
- **Keyboard navigation works in the sampled signed-in flows.** Tab reaches the logo link, language control, sign-in/copy/portal actions, and the password link in reading order. Controls have visible browser outlines or a blue focus ring; the ring `#2575a0` against `#f3f6fa` is **4.69:1**.
- **Successful copying is announced** with `role="status"`, and the denied-clipboard input has a useful accessible name and selects its content when focused.
- **Reduced motion is respected in code.** Entrances are scoped through `useGSAP` and gated by `prefers-reduced-motion`; reduced-motion screenshots render the same information without relying on animation.
- **English and Russian use the same information hierarchy.** Both remain readable at normal size, and long student names wrap in the greeting.

## Coverage and platform notes

### Variant coverage

| Instance | States and locales | Result |
| --- | --- | --- |
| Unknown iOS embedded browser, iOS 16 | Valid, expired, used; English/Russian | Instruction-first order passes; shared C1/C2; unconditional toolbar hint in M3 |
| Instagram iOS | Valid, expired, used; English/Russian | Menu-first order passes; shared C1/C2; blocked-retry feedback in M4 |
| Telegram iOS | Valid, expired, used; English/Russian | Named menu steps pass; shared C1/C2; signed-in disclosure in M2 |
| Telegram Android | Valid, expired, used; English/Russian | Named menu steps pass; shared C1/C2 |
| WhatsApp iOS | Valid, expired, used; English/Russian | Order passes; enlarged-text C1 reproduced; conditional-step clarity in M3 |
| WhatsApp Android | Valid, expired, used; English/Russian | Named menu steps pass; shared C1/C2 |
| Unknown Android WebView | Valid, expired, used; English/Russian | Generic menu steps pass; shared C1/C2 |
| Ordinary desktop browser at mobile width | Valid, expired, used; English/Russian | Status/portal hierarchy passes; C1 reproduced under enlarged text |
| Ordinary Safari iOS and Chrome Android | Valid, expired, used; English/Russian | Normal sign-in/portal prompts pass; optional Browser help also inspected |
| Desktop at 1440×650 | Valid, expired, used, revoked, invalid, unavailable, network error | Correct distinct status/retry/password options; brand panel is coherent |
| Existing signed-in account | Telegram valid; regular-browser valid/expired | Keyboard order passes; M2 disclosure mismatch |
| Clipboard denial | Narrow Telegram; Instagram expired; enlarged Russian WhatsApp valid/expired | Selectable recovery input works; C2 feedback/focus gap |
| Appearance and motion | Dark preference; reduced motion; enabled motion with delayed inspection | Information remains available; L1 light-only appearance; motion is optional |

**80 rendered scenarios** were inspected, with additional targeted repeats to measure clipping and blocked-native feedback. User agents and native launch outcomes were simulated in Chromium. Widths were **320px, 390px, and 1440px**, with mobile height **844px** and desktop height **650px**. Text enlargement used a **32px root font**, a 200% text-size stress approximation; it is not a physical iOS Dynamic Type or Safari Page Zoom measurement. All link responses and existing accounts were synthetic, and **zero redemption requests** occurred.

The audit combines rendered screenshots, computed styles, text-range bounds, accessibility snapshots, keyboard/focus observations, and source review. It does not establish physical-device Safari/Android handoff behavior, actual third-party menu placement, VoiceOver/TalkBack speech output, Switch Control behavior, or every app version's user-agent identity. Those checks should follow the fixes, using current Telegram, WhatsApp, and Instagram on iOS and Android. Ordinary Safari and Chrome must retain their normal browser paths when app signals are absent.

### Suggested fix order

1. Repair text reflow and flexible-height actions across both components (C1).
2. Add stable accessible status and clipboard-failure recovery notifications (C2).
3. Clarify sign-in labels and account-switch disclosure (M1/M2).
4. Make conditional app instructions and blocked-native feedback explicit (M3/M4).
5. Improve instruction text size and remove duplicate decoration (M5); consider adaptive appearance later (L1).

[Raw audit measurements](/tmp/aura-browser-design-audit/results.json) · [Local audit harness](/tmp/aura-browser-design-audit/audit.mjs)
