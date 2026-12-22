# Tagore House Hub — Build 2

A student-community website for Tagore House. It is **not** an official school website and is not affiliated with or endorsed by Kendriya Vidyalaya Sangathan or Kendriya Vidyalaya Sunjuwan.

## Included in this build

- Public home page and independent-project notice
- Eight leadership positions (including Girls/Boys House Publisher)
- Assembly duties and preparation notes
- Competitions and events
- Announcements
- Public leaderboard with tied ranks
- House-idea submission form with admin moderation
- Admin sign-in and dashboard
- Add student profiles, leadership details, duties, events and announcements
- Delete records and approve/delete proposals
- Supabase database schema with row-level security policies

## What is still needed before it is live

This ZIP contains the website code and database setup. It cannot create accounts in your name or publish itself without access to your GitHub, Supabase and hosting accounts. You will need to create those accounts and enter the project settings. Do not send passwords, secret keys or private tokens in chat.

## Step 1 — Create the database

1. Create a project at https://supabase.com.
2. Open **SQL Editor → New query**.
3. Paste all of `schema.sql` and run it.
4. In **Project Settings → API**, copy the Project URL and the publishable/anon key.
5. Open `app.js` and fill these two values:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
6. The browser key is designed for public use with RLS. Never use the `service_role` or secret key in `app.js`, GitHub or any browser file.

## Step 2 — Create the first admin

1. In Supabase, open **Authentication → Users** and create the administrator account.
2. Copy that user's UUID.
3. In SQL Editor, run the following after replacing the placeholder:
   `insert into public.admin_users(user_id) values ('YOUR-USER-UUID');`
4. Keep admin creation restricted. Do not enable public admin registration.
5. Test signing in and confirm that a non-admin account cannot open the admin dashboard.

## Step 3 — Publish the website

1. Create a GitHub repository named `tagore-house-hub`.
2. Upload `index.html`, `styles.css`, `app.js`, `schema.sql` and `SETUP.md` to the repository root.
3. Create a free site on Netlify and import that GitHub repository.
4. Set the publish directory to `.` (repository root); no build command is needed.
5. After deployment, test the public pages, admin login, adding records, deleting records and proposal moderation.

## Scoring used by the leaderboard

- Participation: 2 points each
- Competition win: 10 points each
- Extra achievement points: assigned by the administrator
- Ranking: highest total first; equal totals share a rank

These values are editable in `app.js` if the house decides on a different transparent scoring policy.

## Privacy and responsible use

- Start with dummy/test records.
- Before publishing real student names, photos, class details, duties or achievement records, get the appropriate permission and consent.
- Do not collect or display phone numbers, home addresses, passwords, personal email addresses or private school records.
- The leaderboard is opt-in through the `display_public` checkbox. Only approved public profiles are shown.
- The public proposal form is not a private messaging service. Students should not submit sensitive personal details.
- Review public submissions before treating them as official house announcements.
- The project owner should keep backups and review access regularly.

## Current limitations

This is a deployable first full-stack foundation, not a finished commercial-grade platform. It does not yet include student accounts, password reset UI, image uploads/storage, profile editing UI, event participant registration, automated calendar sync, audit logs, email notifications, anti-spam/rate limiting or automated backups. Add and test these before expanding to a large audience. Free hosting/database plans have quotas and may change; no permanent free tier or 1,000-user performance guarantee is implied.
