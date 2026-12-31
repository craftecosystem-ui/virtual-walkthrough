<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme-kit/assets/divider-dark.svg">
  <img src="readme-kit/assets/divider-light.svg" width="100%" alt="">
</picture>

# <img src="readme-kit/assets/icons/server.svg" width="32" align="top" alt="">&nbsp; Backend and admin

The museum runs as a pure static experience from the bundled `src/museum/config`, and the same Next.js app
also hosts a backend: editable content per exhibition, a media library, makers, visitor accounts
(favourites, guestbook, comments), visitor prints, anonymous analytics, client error reports and the admin.
Every endpoint is in [API.md](API.md).

| Section | What it covers |
|---|---|
| [Two modes](#two-modes) | SQLite and disk locally, Postgres and S3 in production |
| [Where things live](#where-things-live) | the server code map |
| [The admin](#the-admin) | pages, roles and the curator workflow |
| [Roles and the access list](#roles-and-the-access-list) | who may do what, and how it is decided |
| [Google sign-in](#google-sign-in) | setting up the OAuth client |
| [Content, history and conflicts](#content-history-and-conflicts) | versions, revisions, trash, stale saves |
| [Exhibitions, makers and analytics](#exhibitions-makers-and-analytics) | multi-exhibition, maker profiles, heatmaps, retention |
| [Print it yourself and the Visitors' Wall](#print-it-yourself-and-the-visitors-wall) | the studio and moderation |
| [Sutradhar, the common office](#sutradhar-the-common-office) | what curators set for every museum in one place |
| [Three museums, one database](#three-museums-one-database) | site scoping with the museums of clay and stone |
| [Deploy](#deploy) | Vercel, GitHub Actions, provisioned resources |
| [Security](#security) | the controls in one table |

## Two modes

| | Local (default) | Production |
|---|---|---|
| Database | SQLite through Node's built-in `node:sqlite` → `.data/museum.sqlite` (`DB_PATH`) | Supabase Postgres 17 through `DATABASE_URL`, TLS verified |
| Media | disk → `.data/media/<folder>/…` (`MEDIA_DIR`), served at `/media/…` with Range and ETag | S3 (`S3_BUCKET`, `AWS_REGION`, `S3_PUBLIC_BASE_URL`, `S3_ENDPOINT`, `S3_PREFIX`) with presigned direct uploads |
| Hosting | `npm run dev`, or `npm run build && npm start` | Vercel, pages and Route Handlers as Node functions in `bom1` |

`DATABASE_URL` switches the database and `S3_BUCKET` switches storage, independently. Every variable is in
`.env.example`. On the first API request the server creates the database, seeds it from the bundled config
and creates the admin account.

Production credentials can sit in `.env.local` as `REMOTE_DATABASE_URL`, `REMOTE_S3_BUCKET`,
`REMOTE_ADMIN_PASSWORD` and so on; they are ignored unless `USE_REMOTE=1`, so `npm run dev` keeps using SQLite
and local disk.

> [!CAUTION]
> Never run `vercel env pull .env.local`: it overwrites the file with plain `DATABASE_URL` and points local
> development at the production database.

```bash
npm run db:migrate                     # apply supabase/migrations to DATABASE_URL (or create SQLite), seed if empty, re-sync staff roles
USE_REMOTE=1 npm run db:migrate        # the same against the REMOTE_* settings
npm run db:migrate -- --schema-only    # migrations only, as CI runs it
npm run prints:purge-rejected          # dry run: lists the stored images of rejected prints (add `-- --apply` to remove them)
USE_REMOTE=1 npm run db:tls-check      # read-only: the server certificate verifies (infra/setup-supabase.md §3)
```

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart TB
  R["Request<br/>app/api/**/route.ts"] --> W["route() wrapper<br/>src/server/http.ts"]
  W --> O{"Same origin<br/>on a write?"}
  O -->|no| X["403"]
  O -->|yes| A{"Role enough?"}
  A -->|no| Y["401 or 403"]
  A -->|yes| H["Handler<br/>src/server/handlers"]
  H --> D[("Db<br/>Postgres or SQLite")]
  H --> S[("Storage<br/>S3 or disk")]
  H --> L["Activity log<br/>same transaction"]
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  classDef gold fill:#FAEECD,stroke:#CD9200,color:#1E1B2E
  class H accent
  class D,S gold
```

## Where things live

| Path | What |
|---|---|
| `app/api/**/route.ts` | thin Route Handlers, one per endpoint |
| `app/media/[...path]` | local media with Range and ETag; redirects to S3 in S3 mode |
| `app/admin/`, `src/admin/` | the admin page and its client app |
| `src/server/db/` | the `Db` interface, `PostgresDb` (`pg`), `SqliteDb` (`node:sqlite`) and the migrations runner |
| `src/server/storage.ts` | `LocalDiskStorage` and `S3Storage` with presigned PUT |
| `src/server/auth.ts` | scrypt passwords, DB-backed sessions, roles, access-list resolution |
| `src/server/contentStore.ts` | content rows, version, revisions, seeding from the bundled content |
| `src/server/site.ts` | the site every query is scoped to, `metaKey()`, `runAsSite()` for tests |
| `src/server/audit.ts` | the activity log |
| `src/server/sutradhar.ts`, `src/museum/sutradhar` | what is read from Sutradhar's tables, and the list of what may be set |
| `src/server/handlers/` | content, exhibitions, artisans, auth, favourites, comments, prints, media, deep zoom, analytics, curator analytics, errors, users, live, overview |
| `supabase/migrations/` | the Postgres schema, mirrored for SQLite in `src/server/db/sqlite.ts` |

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
erDiagram
  EXHIBITIONS ||--o{ CONTENT_ITEMS : holds
  CONTENT_ITEMS ||--o{ CONTENT_REVISIONS : "keeps history"
  ARTISANS ||--o{ CONTENT_ITEMS : "made by"
  USERS ||--o{ SESSIONS : "signs in"
  USERS ||--o{ FAVORITES : saves
  USERS ||--o{ COMMENTS : writes
  EXHIBITIONS ||--o{ ANALYTICS_HEAT : "aggregates"
  CLIENT_ERROR_GROUPS ||--o{ CLIENT_ERRORS : groups
  EXHIBITIONS {
    text id
    text slug
    text site
    text status
  }
  CONTENT_ITEMS {
    text exhibition_id
    text collection
    text id
    jsonb json
    text updated_by
  }
  USERS {
    text id
    text email
    text role
  }
  ANALYTICS_HEAT {
    text exhibition_id
    text day
    text zone
    int cx
    int cz
  }
```

Other tables: `meta`, `media`, `visitor_prints`, `analytics_events`, `analytics_batches`, `access_list`,
`audit_log` and `_museum_migrations`. Per-site tables carry a `site` column.

## The admin

`/admin` follows the field repository design system in light and dark, with a dashboard, a command palette,
keyboard shortcuts per page and an exhibition switcher that scopes every content page.

| Group | Page | From role | What it does |
|---|---|---|---|
| Overview | Home | curator | counts, the exhibition's state and the latest activity |
| | Checklist | curator | what each item still lacks (material, media, alt text, translations, maker, placement), with a CSV for the workshop |
| | Activity | curator | the activity log, filtered to what the role may read |
| Content | Content | curator | typed editors per collection, history with restore, trash, conflict checks |
| | Exhibitions | curator | create, duplicate, publish and set the default (admin); the visual tour editor (curator) |
| | Makers | curator | maker profiles and where they are used |
| Media | Media library | curator | paged, searchable media with usage checks before delete |
| | Capture tools | curator | deep zoom tiling and 3D scan import, in the browser |
| Visitors | Visitor prints | curator | approve, reject and bulk triage with the keyboard |
| | Comments | admin | hide, unhide, delete and bulk moderation |
| Insights | Analytics | admin | heatmap, tour funnel, attention ranking, CSV, retention |
| | Errors | admin | grouped client errors, resolve and reopen |
| Settings | Users (Users & access for master) | admin | manual roles; the access list for master admins |

Curators also get placement and tour tools inside the museum itself (staff mode).

## Roles and the access list

| Role | Can |
|---|---|
| visitor | favourites, guestbook and comments |
| curator | create, edit and delete content, makers, exhibition and welcome text, the tour; upload and delete media; moderate prints |
| admin | + reset content to the bundled defaults, moderate comments, analytics, errors, the user list and manual roles |
| master | + the access list; every verified account whose email is in `MASTER_ADMIN_EMAILS` (fallback `MASTER_ADMIN_EMAIL`, then `ADMIN_EMAIL`) |

Every admin Route Handler enforces the minimum role server-side (`requireCurator()`, `requireAdmin()`,
`requireMaster()` in `src/server/http.ts`; 401 signed out, 403 too low). The admin UI only hides what a role
cannot use.

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart TD
  S([Sign-in or list change]) --> M{"Email in<br/>MASTER_ADMIN_EMAILS?"}
  M -->|yes| MA["master"]
  M -->|no| V{"Verified address?<br/>Google or env admin"}
  V -->|yes| AL["max of access-list role<br/>and manual role"]
  V -->|no| MR["visitor, until it is proved"]
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  class AL accent
```

The access list (master only) holds emails (`person@example.org`) or whole domains (`@example.org`) with the
role they grant, curator or admin. The effective role is recomputed on every sign-in, whenever the list changes
and at start-up. Master addresses are mirrored into the list as read-only `master` rows on every start and
`db:migrate`; removing an address from the env var removes its row and rights. Master admins get their rights by signing in
with Google; the address in `ADMIN_EMAIL` also has a password login.

Roles, from the access list or given by hand, apply only to verified addresses, because password sign-up does not prove email ownership.
Staff sign in with Google once; afterwards password sign-in keeps the role too. Linking Google to an unverified
password account with the same email clears that password and revokes its sessions.

Admin credentials come from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Without them, in development only,
`admin@museum.local` / `admin12345` is created with a warning. When both are set, the account is created on first
start and its password is re-synchronised on every cold start. In production no default admin is ever created.

## Google sign-in

*Sign in with Google* (Google Identity Services) appears on `/admin` and in the museum's sign-in dialog when
`GOOGLE_CLIENT_ID` is set (`GET /api/auth/providers`). The browser posts the ID token to `POST /api/auth/google`;
the server verifies it against Google's JWKS with `jose` (signature, issuer, audience, expiry, `email_verified`),
finds or creates the user, sets the session cookie and applies the access list.

1. Google Cloud Console → *APIs & Services* → *OAuth consent screen*: app name, support email, audience
   *External* (or *Internal* for a Workspace org); scopes `openid`, `email`, `profile`.
2. *Credentials* → *Create credentials* → *OAuth client ID* → **Web application**.
3. *Authorised JavaScript origins*: `http://localhost:3000` and every production origin, such as
   `https://hand-block-museum.vercel.app`. No redirect URIs (popup flow).
4. Put the client id in `GOOGLE_CLIENT_ID` (`.env.local` and Vercel). Origins take a few minutes to apply.

## Content, history and conflicts

The museum loads `/api/content` at start-up and falls back to bundled content when the API is unreachable.
Every save bumps `MuseumContent.version`. **Reset to bundled defaults** re-seeds an exhibition from
`src/museum/config`; what it replaces stays in the trash.

Every save, delete and restore is kept as a revision (the last 100 per item), and every admin change writes one
line to the activity log. An editor sends the stamp it loaded as `X-Expected-Updated-At`, so a save that would
overwrite a colleague's newer change is refused:

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
sequenceDiagram
  autonumber
  participant A as Curator A
  participant B as Curator B
  participant API
  A->>API: GET stamps
  B->>API: GET stamps
  B->>API: PUT item, expected = t1
  API-->>B: saved, updatedAt = t2
  A->>API: PUT item, expected = t1
  API-->>A: 409 conflict, current item, t2, B
  Note over A,API: A sees both versions and chooses
```

On Postgres the check and the write are one step under a transaction lock on the item, so two simultaneous
saves are served one after the other.

## Exhibitions, makers and analytics

| Feature | How |
|---|---|
| Multi-exhibition | one building, several exhibitions (`exhibitions`, `content_items.exhibition_id`). The default opens at `/gallery`, others at `/gallery/<slug>`. Each has its own artworks, exhibits, panels, films, objects, reveal-wall and welcome text, tour override and accent colour. The entry screen lists exhibitions when more than one is published. |
| Meet the maker | profiles in `artisans`; artworks and exhibits link one with `artisanId`. The info panel shows a maker card with *Visit the maker*, *Commission* and *Buy (fair trade)* for the links that exist; `/makers/<id>` is the accessible page. Stand-in profiles stay hidden from visitors until *Hidden from visitors* is cleared. |
| Curator analytics | the tracker samples the visitor's position every 2 s and tour arrivals. Positions are aggregated on arrival into `analytics_heat` (0.5 m cells per exhibition, day and zone) and never stored raw. Floor-plan heatmap, zone filter, date range, tour funnel, attention ranking, CSV export. |
| Batches once | each batch carries an id made in the browser and is resent unchanged after a failure; the server stores each id once per session (`analytics_batches`), so a lost reply never double-counts. |
| Retention | analytics older than the retention setting (default 180 days, per site) are deleted at most once a day, batch ids after 31 days; also `POST /api/admin/analytics/cleanup`, or `GET` or `POST` with `Authorization: Bearer $CRON_SECRET` from a scheduled job. |
| Error monitoring | browser errors, unhandled rejections, contained React errors and WebGL context loss are sampled, scrubbed and sent to `POST /api/errors`, then grouped on the **Errors** page; set `NEXT_PUBLIC_SENTRY_DSN` to also forward them to Sentry without an SDK. |

## Print it yourself and the Visitors' Wall

| Piece | How |
|---|---|
| Studio | the printing table in front of the Craft Workshop's west wall (`print-studio`) shows the visitor's cloth live; selecting it opens a full-screen studio: blocks from the motif library, a border block with corners, outline, filler or both faces, named dyes, ground cloths, colourways, grid and half-drop guides, hold-to-press pressure, ink that runs dry, undo and redo, PNG download. Designs are deterministic op lists kept in `localStorage`; the museum canvas pauses while the studio is open. |
| Visitors' Wall | `visitors-wall` shows the 24 latest approved prints as box-framed textiles from one atlas texture. *Hang it on the Visitors' Wall* posts to `POST /api/prints`. Offline or `?static`, the studio still downloads and the wall shows empty frames. |
| Maker screens | `VIDEOS` entries with `kind: 'portrait'` render a vertical screen on a stand with spatial audio. |
| Artisan captures | `splat` objects load a Gaussian-splat `.splat` file; without one, a seated figure with the card *The printer's place* is shown. |

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
stateDiagram-v2
  [*] --> Pending: visitor hangs a print
  Pending --> Approved: approve
  Pending --> Rejected: reject
  Approved --> Rejected: reject
  Approved --> Pending: back to review
  Approved --> [*]: delete
  Pending --> [*]: delete
  Rejected --> [*]: delete
```

Rejecting a print removes its image from storage at once, so a rejected print can only be deleted: approving it or moving it back to review answers 409.

Prints are rate-limited per session and per IP, at most six may wait per session, and new prints are refused
while 400 wait for review.

## Sutradhar, the common office

Sutradhar is a program of its own, for the curators of all the museums, at `sutradhar-museums.vercel.app`. Each museum forwards
`/sutradhar` to it, so staff reach it from the site they work on: from the admin's header and from the account's menu. The admin
(`/admin`) stays as it is.

| Part | How |
|---|---|
| What can be set | light, sky and time of day, walking, picture quality, sound, rooms, works, walks, the home page and the words of each language; for the museum, an exhibition, a room or a work where that makes sense, and for a picture what stays in sight where it is cut. The one list is `src/museum/sutradhar/settings.ts` |
| With nothing set | nothing is different: the museum is as it was made |
| Drafts | `?preview=<token>` shows them to whoever holds a link that Sutradhar has signed |
| Its window | `?review` lets Sutradhar show the museum beside its forms. Only `/gallery` may be framed, and only by the address named when the site is built |

| Variable | Effect |
|---|---|
| `SUTRADHAR_URL` | read when the site is built: forwards `/sutradhar` and shows the links to staff |
| `NEXT_PUBLIC_SUTRADHAR_ORIGIN` | read when the site is built: the address that may frame `/gallery` |
| `SUTRADHAR_VALUES=1` | reads what has been set, from `sd_values` in the shared database |
| `SUTRADHAR_PREVIEW_SECRET` | checks the signature of the links to drafts; the same as in Sutradhar |

## Three museums, one database

This app (hand block printing), [`virtual-walkthrough-clay`](https://github.com/craftecosystem-ui/virtual-walkthrough-clay) (the clay
pavilion) and [`virtual-walkthrough-stone`](https://github.com/craftecosystem-ui/virtual-walkthrough-stone) (stone) are three
Vercel projects that share one Supabase database and one S3 bucket. `src/site.ts` decides which museum a build is (`SITE.id`: `hand-block`
here, `clay` and `stone` there). The table is about this app and the clay pavilion, which began as one code base; the museum of
stone keeps its files under `stone/`, has its own `LIVE_TOKEN_SECRET`, and adds two migrations for its Bazaar.

| Concern | Rule |
|---|---|
| Site scoping | exhibitions, makers, media, visitor prints, comments, favourites, analytics events and heatmap, client errors, content revisions and the activity log carry `site` (`supabase/migrations/20261101000000_sites.sql`); every query filters by it, and every by-id admin route answers 404 for another site's rows. Content items are scoped through their exhibition. Rows from before sites belong to `hand-block`. |
| Shared on purpose | users, sessions and the access list, so staff keep one login and one role; analytics batch markers and the migration ledger. |
| Meta keys | prefixed by `metaKey()`: none for hand-block, `clay:` for the clay app; the content `version` is shared. |
| Seeding | each app creates its own default exhibition (`SITE.defaultExhibitionId`) on first start and seeds only into it; it never seeds, resets or deletes another site's exhibitions. Slugs and maker ids are unique across both; a clash is a clear 409. |
| Identical env vars | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `MASTER_ADMIN_EMAILS`, `LIVE_TOKEN_SECRET`, `S3_PREFIX`, `DATABASE_URL`, `S3_BUCKET`, `S3_PUBLIC_BASE_URL`. |
| Different env vars | `NEXT_PUBLIC_LIVE_ROOM`: leave it unset and each app uses its own `SITE.liveRoom`. |
| Migrations | byte-identical in both repos, SQLite mirror too. The runner records each file's sha256, refuses to start on a changed file, warns when the database has a migration this build lacks, and serialises on a Postgres advisory lock. Every migration is additive, with constant defaults, and never changes a constraint an `ON CONFLICT` names. |

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
sequenceDiagram
  autonumber
  participant R as Both repos
  participant HB as Hand block deploy
  participant DB as Shared Postgres
  participant CL as Clay deploy
  R->>R: Merge the identical migration
  HB->>DB: Apply it, record sha256
  HB->>DB: First request records sites_aware:hand-block
  CL->>DB: Migration already applied, nothing new
  CL->>DB: Starts once sites_aware:hand-block exists
  Note over HB,CL: Old hand-block code keeps working and writes site = hand-block
```

The S3 CORS rule allows the clay origins for direct uploads (`infra/s3-cors.json`). Details:
[infra/deploy-vercel.md](../infra/deploy-vercel.md) → *The second app*.

## Deploy

| Path | How |
|---|---|
| Vercel | set the env vars from `infra/deploy-vercel.md`. Uploads go browser → S3 with presigned URLs. |
| GitHub Actions | `deploy.yml` on every push to `main`: typecheck, lint and unit tests, a look whether the opening screen rests and opens at the first click, `npm run db:migrate -- --schema-only` with the `DATABASE_URL` secret, a prebuilt production deploy, then a smoke test that `/api/health` reports `"db":"postgres"` and `/` and `/gallery` answer 200. Pull requests get a preview deploy (on the same database). Pushes that change only Markdown or `docs/` do not deploy. Secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `DATABASE_URL`. |
| Large files | the pictures of the works, the models and the films lie in the museums' store as well and are asked for there first: [The large files](#the-large-files). Send them before a release that changes one; without them the run stops and the live site stays as it is. |
| Repository link | deployments come from Actions as prebuilt CLI uploads, so the Vercel project shows no connected repository; to connect one without a second build see [infra/deploy-vercel.md](../infra/deploy-vercel.md) → *The repository link* |
| One Node process | `npm run build && npm start` with `DATABASE_URL` (or SQLite on a persistent disk) and optionally `S3_BUCKET`, behind HTTPS (the session cookie is `Secure` in production; `COOKIE_SECURE=0` only for plain-HTTP tests). Set `TRUST_PROXY=1` when your own proxy appends the client address to `X-Forwarded-For`; unset, every client shares one rate-limit bucket (ten wrong logins a minute from anyone lock out all sign-ins). |

| Resource | Value |
|---|---|
| Supabase project | one, in ap-south-1, shared by all the museums |
| S3 bucket | one, in ap-south-1, named in `S3_BUCKET`, shared; public-read objects, CORS for uploads, an IAM user with least privilege |
| Vercel project | `hand-block-museum`, functions in `bom1`, production at `https://hand-block-museum.vercel.app` |

Setup guides (they create cloud resources; read them first): `infra/setup-supabase.md`, `infra/setup-s3.sh` with
`infra/s3-cors.json`, `infra/deploy-vercel.md`.

### The large files

The site's own host brings a visitor in India 12 to 23 Mbit/s of a line of 70 to 76, the CDN in front of the bucket 66 to 77. So the pictures in
`public/artworks`, the models in `public/models/opt` and `public/models/team` and the films in `public/videos` are sent to the bucket too, 283 files
and 187 MB, and the museum asks there first (`src/museum/utils/store.ts`). They stay in the deployment: a visitor whom the store refuses, or to whom it
sends nothing, gets the same file from the site, and so does the rest of the visit for 5 minutes. On a slow line silence is no proof of that:
after 3 seconds without a byte of any file or film the page asks for a single byte, and only if that does not come within 8 seconds either is
the store away. A download that is on its way is never begun again elsewhere meanwhile. On a slow line (under
8 Mbit/s, by how the page's own code came) eight files are asked for at a time, and until the museum is there up to 24, since a page that stands still while its rooms are set up hands on no place; on a quick one all at once. A file the store lacks, one that breaks off, or one that is stuck (a minute without a byte from the store at all, or three without one of its own) comes from the site alone; three that break off in
a row count as a store that is away. `scripts/look/line.sh` tries it with the real page on a line of 3 Mbit/s.
Code, fonts, icons, sounds and the pictures of the home page always come from the site.

Whenever one of these files has changed, **before** the push to `main`, from a machine with `S3_BUCKET`, `S3_PUBLIC_BASE_URL` and the AWS keys:

```bash
node scripts/deploy/files.mjs dry
node scripts/deploy/files.mjs send
```

`dry` sends nothing and says what would be sent; read it first. `send` copies into `hand-block/assets/<release>/`, a folder named by a hash of all the
files, fetches every one again as a browser would, compares its fingerprint, and closes the release only if all are the same. If it breaks off, run it again.
`check` compares once more at any time and needs no key. The folder is this museum's own, whatever `S3_PREFIX` says (that one is shared with the clay
pavilion); the script can only add, and refuses everything else.

`npm run build` asks the store for every file (there, right length, type, readable from another address). For production it stops if one is wrong. A preview,
a build without `S3_PUBLIC_BASE_URL` and `FILES=inside` take everything from the site. An older deployment keeps its own folder, so nothing is ever deleted there.
The service worker keeps one copy of a file, whichever address was asked.

## Security

| Area | Control |
|---|---|
| Passwords | scrypt, N=16384, r=8, p=1, 16-byte salt |
| Sessions | 32-byte random tokens, only the SHA-256 stored; 30-day `HttpOnly; SameSite=Lax` cookie, `Secure` in production |
| Rate limits | login 10 a minute per IP, comments 5 a minute per user, Google sign-in 20 a minute per IP; the address is Vercel's `x-vercel-forwarded-for`, or the last hop of `X-Forwarded-For` when `TRUST_PROXY=1`, and otherwise one shared bucket |
| CSRF | state-changing calls with a foreign `Origin` are refused, on top of SameSite |
| Uploads | allow-list (jpg, png, webp, glb, gltf, mp4, webm, mp3, ogg, wav, m4a), 500 MB, random names, `nosniff`; no HTML or SVG; admin media addresses are checked before rendering |
| Database | the server certificate is verified against the Supabase root the app carries; a URL whose TLS parameters would override that is refused; RLS on with no policies, so the public anon key reads nothing |
| Roles | enforced server-side on every admin route; access-list elevation needs a verified email |
| Google | ID tokens verified locally against Google's rotating JWKS, `aud` pinned to `GOOGLE_CLIENT_ID` |
| Analytics | a random session id from Web Crypto only; no IPs, user agents or accounts |
| Deployments | leave `ADMIN_EMAIL` and `ADMIN_PASSWORD` unset on the live museums: the owner has an account of their own, and a password set there would replace theirs at every cold start; never commit `.env*` |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme-kit/assets/footer-dark.svg">
  <img src="readme-kit/assets/footer-light.svg" width="100%" alt="Made for the people who make things by hand. AI CoE, IIT Kharagpur, Hand Block Printing.">
</picture>
