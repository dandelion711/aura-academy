
## Global Online University — Foundation Draft

A warm minimalist site (off-white background, deep navy, soft blue accent, generous whitespace, large headlines) for an online language university launching with English and expanding from there.

### Pages

**Home (`/`)**
- Top nav: logo "Global Online University" + links (Courses, How It Works, About, Apply) + Student Login
- Hero: "Study Anytime, Anywhere" with subhead about flexible courses and expert faculty, two CTAs (Get Started → Apply, Browse Courses → Courses), warm photography
- Our Programs strip: Undergraduate Track · Master's Intensive · Certificate Courses (using language-learning framing)
- Languages preview: English (Available), Russian/Chinese/Spanish/German/Romanian (Coming Soon) with subtle flag/letter marks
- Why Choose Us: Multi-Teacher Method · Live Cameras-On Classes · Global Classmates (subtle community mention)
- How It Works summary (3 steps) linking to full page
- FAQ accordion (see below)
- Footer: Student Login · Apply Now · contact

**Courses / Languages (`/courses`)**
- Intro on the course model (2–4 month intensives, multi-teacher)
- English course card: full details, levels, schedule placeholder, Apply CTA
- Coming soon grid for the other 5 languages with "Notify me" placeholder
- Note about native-language grammar tracks for mixed cohorts

**How It Works (`/how-it-works`)**
- The Multi-Teacher Method: why several teachers per cohort, each focused on speaking, grammar, listening, reading
- Course Structure: 2–4 months intensive, ~50% grammar in students' native language, rest in target language
- Live & Real: cameras-on policy, why it matters, exceptions
- International Cohorts: classmates from different countries, friendships across borders
- No Corporate Nonsense: the philosophy section (common-sense scheduling, no busywork)
- Comparison callout vs traditional schools/apps (improvement: small cohort sizes, named teachers, real accountability)

**About + Apply (`/about`)**
- Mission & philosophy
- Faculty intro (placeholder cards for now)
- Apply form: name, email, country, native language, target language (English only enabled), level self-assessment, message — submits to a placeholder handler

### FAQ (on Home)
Draft questions with placeholder answers the user can fill later:
1. How long is a course and how many hours per week?
2. Why multiple teachers instead of one?
3. Why must cameras stay on during lessons?
4. How are students grouped — by level, country, or native language?
5. What happens if I miss a class?
6. What equipment and internet speed do I need?
7. Do I get a certificate at the end?
8. How much does a course cost and what's the refund policy?
9. When will other languages (Russian, Chinese, Spanish, German, Romanian) be available?
10. How is this different from Duolingo, Preply, or a traditional language school?

### Design system
- Off-white background (`oklch(0.98 0.005 80)`), deep navy text/primary, soft blue accent for links/CTAs, warm grey for secondary
- Headings: serif (e.g. Fraunces or Instrument Serif via Google Fonts) for editorial feel; body in Inter
- Cards with subtle borders, no heavy shadows; lots of whitespace; thin divider lines like the reference
- Iconography: lucide-react in muted navy
- One warm hero photo (Unsplash) of a student learning

### Routing & SEO
- Separate TanStack route file per page with its own `head()` (title, description, og tags)
- Shared `<SiteHeader />` and `<SiteFooter />` components used across all routes
- Mobile-first responsive, hamburger menu under md

### Out of scope for this draft
Real authentication, real form submission backend, payments, course catalog CMS, dashboard — all marked as "coming next" so the foundation is clean to build on.
