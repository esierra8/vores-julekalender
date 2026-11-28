# Vores Julekalender

A private two-person advent calendar for a long-distance couple: one lives in Des Moines (America/Chicago), the other in Copenhagen (Europe/Copenhagen). There are two mirrored calendars, and each person writes the doors the other one opens.

- Door 0 is Sunday 29 Nov (1st Advent). Doors 1-24 are 1-24 Dec.
- Doors 0, 6, 13 and 20 are Advent Sunday gift doors. Door 24 (Juleaften) is the finale.
- Doors unlock at midnight in the *recipient's* time zone.
- The UI is Danish with English notes.

It is a static site (plain HTML + CSS + ES modules, no build step, no npm dependencies) for GitHub Pages. All data lives in Supabase and is reached only through passphrase-gated `jul_*` RPCs.

## File layout

```
index.html              the calendar (opening doors, replies)
write.html              "Skriv til ..." - write the doors your partner will open
.nojekyll               tells GitHub Pages not to run Jekyll
assets/css/app.css      the stylesheet for both pages (light "Dag" + dark "Aften" via prefers-color-scheme)
assets/js/config.js     Supabase URL / publishable key / bucket
assets/js/api.js        fetch wrapper for the RPCs, error texts, photo upload
assets/js/auth.js       sign-in / first-time claim overlay
assets/js/util.js       DOM helper h(), Danish date labels, toast, server clock
assets/js/format.js     Intl helpers, pronouns, English glosses, toast, test banner (both pages)
assets/js/motifs.js     inline-SVG builders: kalenderlys, adventskrans
assets/js/header.js     the two clocks and the distance line
assets/js/letter.js     the <dialog> sheet and the letter view (also used for "Se som hende")
assets/js/photo.js      resize (max 1600px, JPEG 0.82) and upload a photo
assets/js/calendar.js   calendar page logic
assets/js/write.js      write page logic (list, editor, drafts)
supabase/               migrations, seed data and DB docs
docs/                   technical review
```

## Running locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Use relative paths only: the site is served from `/vores-julekalender/` on GitHub Pages.

## Deploying to GitHub Pages

1. Push to GitHub.
2. Settings -> Pages -> Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. The site appears at `https://<user>.github.io/vores-julekalender/`.

On every deploy, bump the `?v=N` query string on the CSS and JS references in `index.html` and `write.html`, **and** on the imports of the modules that change often (`format.js`, `motifs.js`, `header.js`, `letter.js`, `auth.js`; e.g. `from './format.js?v=2'`; keep the number identical everywhere, or the browser loads two copies). `api.js`, `util.js`, `photo.js` and `config.js` are imported without a version.

## Database, test clock and reset

See [`supabase/README.md`](supabase/README.md) for the schema, RPCs, the per-session test clock and the reset SQL.

## Content privacy rule

The surprise is the whole point. When debugging, **never** select `note`, `gift_hint`, `date_idea`, `task`, `memory_caption` or `photo_path` for recipient `'him'` (or look at them through the Supabase dashboard, logs or exports). Test only as "her" (he wrote her content, so nothing is spoiled for him), and use the test clock (`jul.sessions.fake_now`), which is read-only and never marks a door as opened.
