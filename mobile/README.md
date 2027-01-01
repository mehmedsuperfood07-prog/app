# Mehmed Orders: the Android app

For salesmen, riders and business assistants. The office keeps using the website. Built with
React Native (Expo SDK 58).

## How it fits with the website

- **Same database, same logins, same server.** Orders, clients and deliveries go through the
  website's own routes (`../app/api/salesman`, `../app/api/mobile`), so both follow the same rules.
- **Shared files:** `../lib/{format,discount,search,constants}.ts` are used as they are
  (`@shared/…`). They must not import anything.
- Attendance and prospects call the ERP's database functions directly, as the website does.

## Two apps

| | Test | Live |
|---|---|---|
| Name on the phone | Mehmed TEST | Mehmed Orders |
| Package | `pk.mehmedsuperfood.order.test` | `pk.mehmedsuperfood.order` |
| Database | the ERP's dev database, fake data | the one staff use |
| Server | mehmed-order-test.mehmed-erp.workers.dev | order.mehmedsuperfood.pk |

They can sit on one phone side by side. The live app has the October app's package and signing
key, so it installs over it. **Before installing it on a salesman's phone, open the old app with
internet and see that no order is waiting to be sent:** the old app's saved work stays behind in
the phone's Chrome.

## With no internet

What a person makes is saved on the phone first (SQLite) and sent by itself: orders, attendance,
prospect visits. An order carries its own id, so one sent twice is stored once. No answer from the
server leaves it waiting; a refusal shows the server's words, with "Send again" and "Remove". Lists
show the phone's last copy. A rider's steps need the internet, as on the website.

## Location

Read only when the person marks attendance, takes an order, hands goods over or records a visit.
Android says when a place comes from a fake-location app: attendance is refused, and the office
sees the try on the ERP's Field check-ins page.

## How it looks

The rules are in `src/ui/theme.ts`; screens use its names, never a colour code or a loose number.

- **One main thing per screen:** one title and one solid green button. What is needed less often is folded away (a discount on an order line, a contact person) or behind "more" and the filter.
- **Colour:** neutrals, and one accent (Mehmed's green) for the main button, what is chosen or under way, and key figures. Red only for late money and things that went wrong.
- **Spacing:** 8, 16, 24, 32, 48. **Text:** four styles (title, headline, body, caption) in two weights. **Icons:** Lucide, 24 with a 1.5 line, set once in `_layout.tsx`. Nothing to tap is under 48.
- **Glass** (`src/ui/glass.tsx`) is only for what floats: the menu bar, search, filters, sheets, messages, and the strip behind the main button. It blurs on Android 12 and newer; older phones get a nearly solid surface. Android has no real bending of light at the edge, so a thin lit rim stands in for it. Text on it reads at 4.5:1 or better, except green, which goes on a tint or a surface.

## Working on it

```
npm install
npm run check                    # types
node scripts/web-preview.mjs     # in a browser on http://localhost:8090, test database only
```

The preview needs the website running on port 3100 (`node scripts/dev-test.mjs` one folder up).
The camera, GPS and SQLite of a real phone are tried on the virtual phone (below) and by hand.

## Building the file to install

GitHub builds it (`../.github/workflows/android.yml`), because this needs Linux:

- **Test:** every push to `erp-link` that touches the app. The file is on the run's page, under
  Artifacts (`mehmed-test`). It is then tried on a virtual phone
  (`scripts/try-on-phone.mjs`), with pictures under `phone-screens`. That phone has a computer's
  processor, so it gets a copy of its own; the file for staff leaves that part out to stay small.
- **Live:** by hand, target `live`, once the workflow is on `main`. It gives an `.apk` to install
  and an `.aab` for the Play Store.

Secrets, per GitHub environment (`test`, `live`):

| Secret | For |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the database |
| `TEST_APP_LOGIN`, `TEST_APP_PASSWORD` (test only) | the virtual phone's sign-in; without them only the start is tried |
| `GOOGLE_SERVICES_JSON` (optional) | alerts; without it the app has none |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (live only) | the company's signing key |

Losing the signing key means no update can ever be installed over the app. It never goes into this
repository.

## Alerts

Firebase sends them. The website's server needs `FIREBASE_SERVICE_ACCOUNT` (the service account's
JSON), the app needs `GOOGLE_SERVICES_JSON`, and the database needs
`supabase/migrations/20261121000000_app_devices.sql`. Without these everything else works.

## Telling phones about a new version

On the website's host (Vercel): `ANDROID_APP_LATEST` and `ANDROID_APP_MINIMUM` (build numbers)
and `ANDROID_APP_URL` (where to get it). Below the latest, the app offers the update; below the
minimum, it asks for it. Work already saved on the phone is still sent.
