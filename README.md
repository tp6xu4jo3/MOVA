# MOVA · Move freely. Carry less.

React + Vite responsive PSS simulation · 信義區共享輪足機器狗。所有設備、價格、道路與控制均為模擬，不代表真實服務。

## Local development
```sh
npm install
npm run dev
npm test
npm run build
```
Without Supabase settings the website explicitly runs in local demo mode. All simulation state is localStorage; no real database writes.

## Supabase (Free)
1. Create/select a Free Supabase project. In SQL Editor, apply `supabase/migrations/202611300001_mova.sql` exactly once to a fresh project; verify tables/RPC permissions before use.
2. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or legacy anon key). **Never put service_role or a secret key in a VITE variable or repo.**
3. In Authentication → URL Configuration, set Site URL and allowed redirect URL to the actual deployed origin. Username/password sign up and sign in use a synthetic internal address at accounts.mova.example. Disable Confirm email in Authentication → Sign In / Providers → Email; allow signups and do not enable CAPTCHA or MFA requirements. No real email is collected or sent and email-based recovery is unavailable. Keep RLS and password hashing. Usernames are 3–32 ASCII letters, digits or underscores, case-insensitive.
4. Run the app and test signup, reservation, start, swap, and return. Test with two separate users; one must not rent the same reserved robot or see another user's history.

### Data boundaries
- Supabase Auth: users and sessions.
- mova_stations: 6 station capacities and labels.
- mova_robots: 17 robots, station, status, last committed battery and timestamp.
- mova_rentals: ownership, active/reserved/completed state, load, pickup/return, committed distance and fee.
- mova_events: audit of reserve/start/cancel/swap/finish only.
- RLS enabled on all tables, direct table privileges revoked for anon/authenticated. Security-definer RPCs have empty search_path and explicitly scoped privileges; history is auth.uid()-scoped.
- Reservation expires after 5 minutes; transaction lock prevents duplicate allocations. Server computes fees from timestamps. Client telemetry is simulated, not trusted physical measurements.
- No realtime subscriptions, polling loop, Edge Functions or storage usage. Inventory snapshot uses 60-second in-memory cache on exploration, manual refresh, and transaction response. History loads only on demand or after finish, max 20 latest records. Movement, battery drain, position, route calculation, timer and rendering stay browser-local. Charging availability is derived from elapsed time on snapshot, committed on transaction.
- Shared-mode test controls cannot reset global inventory. Local demo retains full battery and inventory controls.
- Cross-device active rental recovers server state; unsaved local movement is not synchronized across devices. No background jobs.

## Deployment (Vercel)
Import tp6xu4jo3/MOVA into Vercel, select Vite, default root, build npm run build, output dist. Allow Vercel GitHub App access to MOVA if the repository is missing. Add the two public environment variables to project settings, then redeploy. The project should show READY before sharing.
 
## Image assets
Extract the previously supplied MOVA-assets.zip and upload its four WebP images into **public/assets/** (not the repository root assets folder). Vite copies these into dist/assets at build time. No Supabase Storage.
- public/assets/product.webp
- public/assets/side.webp
- public/assets/shopping.webp
- public/assets/hiking.webp
Missing assets display a labeled SVG placeholder.

## Demo flow
Select location and load (max 15 kg), recommend or choose station, reserve, simulate unlock, use WASD/arrows or touch joystick. Release stops movement. Roads are connected segments with diagonal paths and hiking trails. Distance, terrain and load consume local battery. Low energy routes to a reachable swap station with available charged robot and return slot. Arrival enables swap or return. Swapping preserves rental start time; return creates a receipt.
 
## Technical note
React renders the responsive shell and account menu; the existing map/joystick and rental state engine remains an isolated DOM-based module for continuity. No live GPS, AI API, robot, payment or true travel permissions. Core logic test uses DOM stubs; real browser/mobile and Supabase end-to-end tests are separate.

## Homepage and fare
The root URL is the public homepage; `/?app=1` enters the simulator. The interactive homepage demo is browser-only, follows a fixed tutorial path, and creates no rental or database request. New reservations use NT$45 start fee + NT$8 per started minute (10 min = NT$125). The fare is stored with the rental so existing bookings/history retain their original rate. Apply `supabase/migrations/202611300002_fare.sql` to an existing database once, after the initial migration. No real payments.
