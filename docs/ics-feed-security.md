# ICS Feed Channel Security (v394 + v396 + v400)

## Threat Model

The ICS feed URL contains a private per-tree access token as a query param
(`calendar.ics?token=...`). This token is equivalent to a credential: anyone who
holds the URL can read every family reminder (birthday, wedding, and haul, the
annual death commemoration of members). Leakage vectors that this document closes:

1. Referer leak: the feed URL is opened or rendered (for example a link preview) and then
   the browser sends the full URL as a Referer header while loading third-party
   resources from that page.
2. The URL is copied to a public place (chat, document) without the owner's awareness.

Reference: CWE-598 (Use of GET Request Method With Sensitive Query Strings).

## Layered Mitigation

| Layer | Mechanism | Status |
|---|---|---|
| Unguessable token | 256-bit CSPRNG per tree (invitation token pattern ADR 0004) | v394 |
| Anti-enumeration | Wrong/empty/null token is answered 404 (not 401) so a valid token is not confirmed | v394 |
| Manual rotation and revoke | POST calendar-token/rotate demotes the old token to prev (7 day grace); DELETE calendar-token kills both tokens at once | v394, grace v400 |
| Automatic 90 day rotation | Trees with an active token older than 90 days are rotated silently by the hourly scheduler; the old URL stays alive during the 7 day grace then dies on its own | v400 |
| Referrer-Policy header | no-referrer on all ICS route responses including 401/403/404 | v396 |
| Document meta referrer | no-referrer in index.html, a second layer for SPA navigation/resources | v396 |

Defence in depth: no single layer is relied on alone. The token
keeps working even if one layer fails.

## Manual Rotation Guide (tree owner)

1. Open the Dashboard, calendar subscription panel (calendar icon on the tree card
   for owner and editor).
2. Click Rotate: the old token dies immediately, the new URL is shown in full once.
3. Copy the new URL and update it in the calendar application (Google Calendar From
   URL, Apple Calendar, Outlook subscribe from web).
4. Repeat at any time if the URL has ever spread to an unwanted party. Revoke kills the feed without generating a new token.

Known limitations: Google Calendar From URL is designed for public calendars
(limit of 400 calendars per account); this feed is safe to use because the URL is
inguessable, but periodic rotation is still recommended as hygiene.

## Automatic 90 Day Rotation with 7 Day Grace (v400)

Since v400 feed URLs have a maximum age. Every tree with an active token
older than 90 days is rotated automatically by a scheduler that runs
hourly on the server (digest scheduler pattern v387). Age is counted from the last
rotation; trees that have never been rotated use the tree creation date.
Idempotent pass: called repeatedly in the same hour it produces the
same decision, without double rotation.

The rotation mechanism is the same as manual rotate: the old token moves to the
prev column, the new token replaces it, and the rotation moment is recorded. The old URL
is still answered during the 7 day grace since rotation so calendar subscribers
have time to pick up the new URL, then it dies on its own without intervention. Manual
revoke kills the active token and the prev token at once, so the feed truly
dies when requested. No notification to the owner on rotation (non-goal v400).

## Non-goals

No calendar OAuth, no dedicated webcal://, no email/WA notification
on automatic rotation.
