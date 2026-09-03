# Aura University

Aura University is a TanStack Start application with public marketing pages and a role-based learning center for students, teachers, and administrators.

## Run locally

```bash
npm install
npm run dev -- --port 8080
```

Open [http://localhost:8080](http://localhost:8080). Without Supabase environment variables the app automatically uses preview data. The login screen contains working preview credentials for all three roles.

## Connect a fresh Supabase project

1. Create or select a new Supabase project.
2. Link this folder and apply the checked-in migration:

   ```bash
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   npx supabase functions deploy manage-user
   ```

3. Copy `.env.example` to `.env.local` and add the new project's URL and publishable key. Never put a secret/service-role key in a `VITE_` variable.
4. In Authentication settings, disable public sign-ups. Accounts are provisioned by teachers and administrators through the protected `manage-user` Edge Function.
5. Create the first user in Authentication, then promote it once in the SQL Editor:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where email = 'YOUR_ADMIN_EMAIL';

   update public.profiles
   set role = 'admin', status = 'active'
   where email = 'YOUR_ADMIN_EMAIL';
   ```

6. Sign in as that administrator and create teacher accounts from the Teachers area. Teachers can then create classes and student accounts.

## Security model

- Students can read their own attendance, billing, performance, submissions, exams, and certificates.
- Teachers can manage only classes assigned to them and students enrolled in those classes.
- Administrators can manage all school data and teacher accounts.
- Role checks live in the database and Edge Function. Browser-editable user metadata is never used for authorization.
- Every public table has RLS enabled and explicit Data API grants.
- Supabase secret keys are used only inside the Edge Function.

## Checks

```bash
npm run lint
npm run build
npx supabase test db
```

The database test requires Docker and a running local Supabase stack.
