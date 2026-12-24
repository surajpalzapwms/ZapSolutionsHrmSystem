# White label — what the mobile app should know (27 Oct 2026)

Nothing breaks for an app that ignores this; these make it complete:

- **Login** `POST /api/auth/login` accepts `company: "<link name>"`. Send it
  when the user typed a **Staff ID** (Staff IDs are unique per company only).
  Without it, a Staff ID that exists in two companies returns
  `400 STAFF_ID_AMBIGUOUS` → ask for the e-mail or the company.
- Login and `/api/auth/me` return `company: { _id, name, slug, country,
  currencyCode, timeZone, weeklyOffDays, logoUrl, primaryColor, sidebarColor,
  rtl, enabledTabs }`. Use `weeklyOffDays` (0 = Sunday) instead of assuming
  Sunday, and `timeZone` for "today".
- `GET /api/settings` with the login token returns **that user's company**
  branding / currency. `logoUrl` is now an https URL (cache it).
- New error codes: `403 COMPANY_INACTIVE` (log out, show the message),
  `403 TAB_DISABLED` (hide that feature), `403 COMPANY_MISSING`.
- Super admin on the app: with several companies, send `X-Company-Id`
  (from `GET /api/company`) on every request, otherwise data routes answer
  `400 COMPANY_REQUIRED`. With one company nothing changes.
- Staff document labels (`label` in `/api/documents/*`) follow the company's
  country: Aadhaar / PAN in India, Iqama / Passport in Saudi Arabia, QID /
  Passport in Qatar. Show the label from the API.

# New endpoints for the mobile app

All need the normal `Authorization: Bearer <token>` header.

## Salary Slip tab (only PAID months)
GET /api/hrm/payroll/salary-slips
-> { data: [{ _id, period, periodLabel, netSalary, paidOn, paymentMethod, downloadUrl }] }
Download: GET {downloadUrl}  (PDF, = /api/hrm/payroll/:id/payslip-export)

## Letters (Joining, Offer, Confirmation, Termination, Leaving, Experience)
GET /api/hrm/letters
-> { data: [{ type, title, available, date, reason }] }
   type = offer | joining | confirmation | termination | leaving | experience
   Show the tile disabled with `reason` when available = false.
Download: GET /api/hrm/letters/:type/download   (PDF)
Admin only: add ?staffId=<id> to either call for another staff member.

Rules:
- offer, joining: when the joining date is set
- confirmation: once the confirmation date has passed
- leaving, experience: when status = Relieved with a relieving date
- termination: Relieved WITHOUT an approved resignation

## Upcoming birthdays (same card layout as Upcoming holidays)
GET /api/staff/birthdays/upcoming?days=60
-> { data: [{ _id, staffName, projectName, date: "YYYY-MM-DD", daysUntil, isToday }] }
Only name/team/day are returned — no birth year.

## Security fix
GET /api/hrm/payroll/:id now returns 403 to a staff member opening someone
else's payroll record (admins unchanged).

---

# Saudi Arabia documents, expiry alerts and super admin password reset (4 Nov 2026)

All need the normal `Authorization: Bearer <token>` header. Saudi documents only
work for companies whose country is Saudi Arabia (`company.country === "SA"`);
for other companies the endpoints answer `404`.

## Documents: Iqama, Healthcare, Driving License, Passport, Visa
`type` is one of `iqama | healthcare | driving_license | passport | visa`.
Each document has a number (optional), `startDate`, `endDate` ("YYYY-MM-DD") and
a photo or PDF of the **front side and / or back side** (at least one).

| Who | Call |
|---|---|
| Staff (own) | `GET /api/documents/saudi/me` — list with status |
| Staff (own) | `POST /api/documents/saudi/me` — **add only**. Answers `403` when the document is already uploaded: only an admin can change or delete it. |
| Admin / super admin | `GET /api/documents/saudi/staff/:staffId` |
| Admin / super admin | `POST /api/documents/saudi/staff/:staffId` — add **or edit** (send only the fields that change; files you leave out are kept) |
| Admin / super admin | `DELETE /api/documents/saudi/staff/:staffId/:type` |

POST body (JSON):
```json
{ "type": "passport", "number": "A1234567",
  "startDate": "2021-03-01", "endDate": "2031-02-28",
  "front": { "data": "<base64 or data: URI>", "mimeType": "image/jpeg", "fileName": "front.jpg" },
  "back":  { "data": "...", "mimeType": "image/jpeg" },
  "removeFront": false, "removeBack": false }
```
Every document in the list has `status`: `valid | expiring | expired`, `daysLeft`,
`hasFront`, `hasBack` and signed links `frontUrl` / `backUrl` (valid 2 hours —
reload the list for fresh links). Max 8 MB per file (JPG, PNG, PDF).

## Admin notifications (15 days before the end date)
`GET /api/documents/saudi/alerts` (admin / super admin) →
```json
{ "data": { "enabled": true, "threshold": 15, "count": 2, "expired": 1, "expiring": 1,
  "items": [ { "staffId": "...", "staffName": "Ahmed Ali", "type": "passport",
    "label": "Passport", "endDate": "2026-11-12", "daysLeft": 8, "status": "expiring",
    "message": "Ahmed Ali's Passport will expire on 12 Nov 2026 (in 8 days)." } ] } }
```
Show `count` as the bell badge and `items[].message` as the notifications. The list is
worked out live: an item disappears as soon as the admin edits the end date.

## Super admin forgot password
1. `POST /api/auth/super-admin/forgot-password` `{ "email": "<super admin login e-mail>" }`
   — a 6-digit code is e-mailed to the recovery e-mail (default `zapsolutionz@gmail.com`).
   Always answers 200 (does not reveal if the account exists); `sentTo` is the masked address.
2. `POST /api/auth/super-admin/reset-password` `{ "email", "code", "newPassword" }`
   — code valid 10 minutes, 5 tries, one use.
3. Logged-in super admin: `GET / PUT /api/auth/recovery-email`
   (`PUT` body `{ currentPassword, recoveryEmail }`) changes where the code is sent.
4. Change password (any role): `PUT /api/auth/change-password` `{ currentPassword, newPassword }` (already existed).

**Server setup needed for the e-mail:** add to the backend `.env`
```
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=zapsolutionz@gmail.com
EMAIL_PASS=<Gmail "App password">
SUPER_ADMIN_RECOVERY_EMAIL=zapsolutionz@gmail.com   # optional, this is the default
```
then run `npm install` (new package: nodemailer). Without EMAIL_USER / EMAIL_PASS the
code is only printed in the server console (development) and production answers
"E-mail is not set up on the server".
