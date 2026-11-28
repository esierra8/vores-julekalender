# Vores Julekalender — UI/UX & Aesthetics Design

Written Fri Nov 27 2026. Binding technical contract: `docs/technical-review.md` (especially §3.4 RPC shapes and §3.7 client contract). This design changes nothing on the backend. Anything the UX wanted that the contract doesn't provide is listed in §11 as a requested change. **None of those requests block the MVP.**

Clickable mockup: `design/prototype.html`. Open it straight from disk; it has no network calls apart from Google Fonts. Its CSS and JS are split into labelled sections that map onto `assets/css/app.css` and `assets/js/*.js` (§12).

---

## 0. What ships when

| Priority | Screens | Deadline |
|---|---|---|
| **MUST (MVP)** | Claim, sign-in, calendar grid with all door states, door stage + open view (daily and Sunday layouts), write page (list + editor + frozen state, text only), test-clock banner, error toasts, two clocks | **Sat Nov 28, 12:00 CST** |
| Later this week (by Mon Nov 30, 17:00 CST) | Reply composer (heart / text / photo), memory photo upload on the write page, the writer seeing replies, the "new reply" dot | Mon Nov 30 |
| Later this week (by Sat Dec 5) | Adventskrans candle state, opened-together glow, distance line, kalenderlys burn-down, door-swing sparkles, evening (dark) theme | Sat Dec 5 |
| By Dec 24 | Juleaften finale view (night theme, snow, all candles) | Dec 23 |
| Before Jan 1 | "Gem vores jul" export screen | Dec 31 |

The MVP styling should already use the final tokens and markup hooks (§2, §12), so every later item is purely additive CSS/JS.

---

## 1. Design principles

1. **One main thing per screen.** On the calendar it's *today's door*. Inside a door it's *the note*. Everything else (extra, word of the day, replies) is visually quieter and sits below it.
2. **Paper, candlelight, restraint.** Cream paper, one red, one green, a little gold. Decoration comes from three hand-made motifs: the woven julehjerte, the kalenderlys and the adventskrans. Nothing else gets added.
3. **Calm motion.** Flames flicker and the ready door breathes. The only big animation is the door swinging open, because that's the moment they asked for. Everything respects `prefers-reduced-motion`.
4. **Danish first, English where it helps.** The UI is in Danish. *His* view shows small English glosses under key labels (he's learning). *Her* view has no glosses. The notes are English.
5. **No surprise leaks.** The writer never sees anything addressed to them. The UI never hints at the content of a locked door: no preview, no word count, no "has photo" icon.
6. **Honest about timing.** Because of polling (M2), "together" states say *"har åbnet"* (has opened), never "is online now".

---

## 2. Design tokens

### 2.1 Colour (light: "Dag")

| Token | Hex | Use | Contrast on `--paper` |
|---|---|---|---|
| `--paper` | `#F6EFE3` | page background | — |
| `--paper-2` | `#EFE5D3` | locked door, inset areas | — |
| `--card` | `#FCF8F1` | letter / sheets | — |
| `--ink` | `#2B2420` | body text | 14.2 : 1 |
| `--ink-2` | `#6B5E54` | secondary text, captions | 5.5 : 1 (AA) |
| `--red` | `#C8102E` | Dannebrog red: ready door, primary button, julehjerte | 5.2 : 1 (AA text) |
| `--red-deep` | `#9E0B22` | pressed / hover, red text on cards | 7.6 : 1 |
| `--pine` | `#1F4D3A` | headings accents, opened door inside, adventskrans | 9.6 : 1 |
| `--pine-2` | `#2F6B52` | secondary green | 6.2 : 1 |
| `--gold` | `#C9962B` | Sunday trim, flames, sparkles (**decorative only**) | 2.6 : 1 (never text) |
| `--gold-ink` | `#8A6414` | gold-coloured *text* (Sunday labels) | 5.0 : 1 |
| `--glow` | `#F5C66B` | candle halo, together-glow | decorative |
| `--line` | `#DCCDB6` | hairlines, dashed outlines | decorative |
| `--test` | `#B3261E` | test-clock banner | white text 6.0 : 1 |

White text on `--red` is 5.9 : 1 and on `--pine` 10.1 : 1. Both pass AA for body text.

### 2.2 Colour (dark: "Aften", *later this week*)
Applied automatically under `prefers-color-scheme: dark`, with a manual toggle in the menu. The Dec 24 finale always uses a night palette whatever the setting.

| Token | Hex |
|---|---|
| `--paper` | `#1A1513` |
| `--paper-2` | `#241D19` |
| `--card` | `#2A221D` |
| `--ink` | `#F3EADC` |
| `--ink-2` | `#BFAF9E` |
| `--red` | `#E0485A` (white text → use `--ink-on-red: #1A1513`) |
| `--pine` | `#7FB497` |
| `--gold-ink` | `#E2B355` |
| `--line` | `#4A3D34` |

### 2.3 Typography (Google Fonts, all support æ ø å)

| Role | Font | Fallback | Sizes |
|---|---|---|---|
| Display, door numbers, **the note** | **Fraunces** (variable, opsz + SOFT=50 for warmth) | Georgia, serif | h1 30/36 mobile · 40/48 desktop; door numbers 26–40; note 19/30 |
| UI, labels, buttons | **Nunito Sans** | system-ui | body 17/26, small 14/20, micro 12/16 (uppercase, +0.06em) |
| Handwritten accents (signature, distance label, photo captions) | **Caveat** | "Bradley Hand", cursive | 22–28. Never used for anything over ~12 words. |

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=Fraunces:opsz,wght,SOFT@9..144,400..700,50&family=Nunito+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
```

### 2.4 Spacing, radius, shadow
- Space scale (4 px base): `--s1 4 · --s2 8 · --s3 12 · --s4 16 · --s5 24 · --s6 32 · --s7 48 · --s8 64`
- Radius: `--r-sm 6px` (doors), `--r-md 12px` (cards), `--r-lg 20px` (sheets), `--r-pill 999px`
- Shadow: `--shadow-paper: 0 1px 0 rgba(43,36,32,.06), 0 8px 20px -10px rgba(43,36,32,.30)`, `--shadow-lift: 0 18px 40px -18px rgba(43,36,32,.45)`
- Paper texture: an inline SVG `feTurbulence` noise at 5 % opacity on `body` (≈ 400 bytes, no image request).
- Motion: `--ease-out: cubic-bezier(.2,.8,.2,1)`, `--ease-spring: cubic-bezier(.34,1.4,.64,1)`, `--t-fast 160ms`, `--t-med 320ms`, `--t-slow 700ms`.

---

## 3. Layout

### 3.1 Mobile (375 px reference, works from 320 px)

```
┌───────────────────────────────────┐
│ ♥ Vores Julekalender   [✎ Skriv] ≡│  top bar (sticky, 56px); "til hende/ham" hidden < 480px
├───────────────────────────────────┤
│ Des Moines          København     │  distance band
│ 18.42  ·~~~~~~ ♥ ~~~~~~·  01.42   │  (clocks + hand-drawn line)
│ fre 27. nov    7.172 km  lør 28.  │
├───────────────────────────────────┤
│ God aften, Sam                    │
│ ┌──────┬────────────────────────┐ │  "I dag" hero card
│ │ 🕯 lys│ 3. december           │ │  kalenderlys on the left
│ │ │││  │ Dagens låge venter ♥  │ │
│ │      │ [  Åbn låge 3  ]      │ │
│ └──────┴────────────────────────┘ │
│  [★ ][ 1][ 2][ 3][ 4]             │  5 × 5 grid, directly under the hero
│  [ 5][6*][ 7][ 8][ 9]             │  ★ = prolog (29/11), * = Advent Sunday (gold)
│  [10][11][12][13*][14]            │  ♥ = juleaften (woven heart on pine)
│  [15][16][17][18][19]             │
│  [20*][21][22][23][24♥]           │
│   ( adventskrans: ◉ ◉ ○ ○ )       │  below the grid on phones: "2 af 4 lys tændt"
└───────────────────────────────────┘
```
On phones the hero and the grid fit the first screen. In testing, putting the wreath above the grid pushed every door below the fold, so on mobile it sits underneath.

- **The grid is 5 × 5 = 25 doors exactly**, with door 0 (29/11) as the first cell. It stays in order and needs no "dense" packing tricks. Gap `--s2`. Tiles are square: (375 − 32 − 4·8) / 5 ≈ **62 px** at 375 and ≈ 51 px at 320. Both are above the 44 px tap minimum.
- The hero card shows today's state with a one-tap CTA, so nobody has to hunt in the grid.
- Door sheet and write editor open as **full-height bottom sheets** (`<dialog>`, `100dvh`, sticky action bar padded with `env(safe-area-inset-bottom)`).

### 3.2 Desktop (≥ 900 px)

```
┌──────────────────────────────────────────────────────────────┐
│ ♥ Vores Julekalender        Des Moines 18.42 ·~~♥~~· 01.42 København   [✎ Skriv] ≡ │
├───────────────────────┬──────────────────────────────────────┤
│ God aften, Sam        │  [ 0*] [ 1] [ 2] [ 3] [ 4]           │
│ ┌───────────────────┐ │  [ 5] [ 6*] [ 7] [ 8] [ 9]           │
│ │ I dag · 3. dec    │ │  [10] [11] [12] [13*][14]            │  tiles ~104px
│ │ kalenderlys  CTA  │ │  [15] [16] [17] [18] [19]            │
│ └───────────────────┘ │  [20*][21] [22] [23] [24♥]           │
│ adventskrans          │                                      │
└───────────────────────┴──────────────────────────────────────┘
          sidebar 320px              grid (max 600px)
```
Implemented with `grid-template-areas`: `"side" "doors" "krans"` on mobile, and `"side doors" "krans doors"` at ≥ 900 px. Max content width is 1040 px. Door sheets become a centred dialog (max 580 px wide). The write page becomes list (left, 360 px) plus editor (right).

---

## 4. Motifs (inline SVG, no image files)

| Motif | Where | Notes |
|---|---|---|
| **Julehjerte** (woven heart) | logo, door 24, sign-in hero, finale | A diamond with a 3 × 3 red/white weave plus two lobes, rotated 45°, on a thin string. One `<symbol id="julehjerte">` reused everywhere. |
| **Kalenderlys** | hero card | A white candle with red marks 1–24 and a flame. Its height = `(24 − today) / 24` of full via `--burn`, so it visibly burns down day by day. The flame flickers (2.4 s, randomised per load). |
| **Adventskrans** | under the hero | A wreath ellipse in pine, red berries, four cream candles labelled 29/11 · 6/12 · 13/12 · 20/12. A candle is **lit** when *you* have opened that Sunday door, and gets a **gold halo** when you both have (together). Tapping a candle opens that Sunday door. Caption: "2 af 4 lys tændt". |
| **Distance line** | header | A hand-drawn wavy dashed SVG path between two dots, with "7.172 km" in Caveat. A tiny heart drifts along the path every 8 s (static when reduced-motion). |

---

## 5. Door tile — every state

The data rules are verbatim from contract §3.7, with `today` = the door whose `unlock_date` is today in *my* tz.

| State | Condition | Visual | Tap | `aria-label` (Danish) |
|---|---|---|---|---|
| **Låst** (locked) | `!unlocked` | `--paper-2` fill, faint embossed number in `--ink-2`, small padlock glyph bottom-right. No hint of content. | Gentle 300 ms shake + toast: *"Ikke endnu! Låge 9 åbner onsdag kl. 00.00 — om 2 d 6 t."* | "Låge 9, 9. december. Låst, åbner om 2 dage." |
| **Kommer snart** (unlocked, empty) | `unlocked && !ready` | Cream fill, **dashed** `--line` outline, number plus a small ✎ "…" | Toast: *"Sam pakker stadig låge 9 ind. Kig igen lidt senere ♥"*. No `jul_open` call. | "Låge 9. Kommer snart." |
| **Klar** (ready) | `unlocked && ready && !opened_at` | **Red** fill, number in `--card`, a small gold bow in the top corner, slow 3.2 s "breathing" glow. Today's ready door also gets the "I dag" tag above it. | Opens the **door stage** (§6.4). | "Låge 9. Klar til at åbne." |
| **Åbnet** (opened) | `opened_at` | The door looks **ajar**: the front panel is hinged left and rotated `rotateY(−30deg)` (perspective 760 px) to show the pine interior, with the number still readable. A tiny ♥ shows inside if you replied. | Opens the letter directly (no swing). | "Låge 9. Åbnet." |
| **Sunday variants** | `kind=='sunday'` | All of the above plus a **gold double border**, a tiny candle glyph and the micro-label "1. s. i advent" (desktop only). | Same as above | Adds "1. søndag i advent." |
| **Sammen** (together glow) | `kind=='sunday' && opened_at && partner_opened_at` | Opened look plus a soft gold halo (`box-shadow 0 0 0 3px --glow, 0 0 24px --glow`) and ✦. The matching adventskrans candle gets its halo too. | Letter | "…Åbnet af jer begge." |
| **Prolog** (door 0) | `door_no==0` | A gold star instead of a number. From 600 px up, it also gets the micro-label "29/11 · 1. s.". On phones there's no date text, because it clipped against the Sunday frame. | Same as the matching state | "Prolog, 29. november, 1. søndag i advent. …" |
| **Juleaften** | `door_no==24` | Pine tile with the red-and-white julehjerte instead of a plain number, and a small "24" in the corner. When ready, it gets a slightly larger breathing glow. | Finale view (§6.6) | "Låge 24, juleaften." |
| **I dag** (today marker) | any state, today's door | A 2 px `--ink` focus-like ring plus the "I DAG" micro-tag above the tile | — | prefix "I dag." |

Missed days: several doors can be **Klar** at once. The hero then adds *"Du har 2 uåbnede låger"* (you have 2 unopened doors).

Polling: re-render tiles in place from each `jul_calendar` response. When a tile changes **locked → ready** while the page is visible, it plays a one-off "pop" (scale 0.92 → 1, 320 ms spring) and a faint chime-free sparkle. There's no sound.

---

## 6. Screens and states

### 6.1 Claim (first visit) — MUST
Shown when `jul_status()` reports at least one unclaimed identity *and* there's no token.

- **Hero:** julehjerte, "Vores Julekalender", and *"Første gang her?"* (First time here?)
- **Choice:** only for unclaimed identities. Two large cards, **"Jeg er i Des Moines"** / **"Jeg er i København"**. Cities are used instead of names because `jul_status` returns only ids (§11 R4). Once both are claimed, this screen never appears.
- **Step 2:** "Vælg din adgangskode" (choose your password) and "Gentag adgangskoden" (repeat password), each with a "Vis/Skjul" (show/hide) toggle.
  - Help text: *"Mindst 12 tegn. Tip: 3–4 tilfældige ord, fx »kakao sne lygte vinter«."* (At least 12 characters. Tip: 3–4 random words, e.g. "cocoa snow lantern winter".)
  - A live strength hint counts characters only: "8 / 12".
- **Button:** "Gem og gå ind" (save and enter). It stays disabled until 12+ characters are entered and both fields match.
- **Warning line:** *"Skriv den ned et sikkert sted — den kan ikke gendannes herfra."* (Write it down somewhere safe — it can't be recovered from here.)
- **Errors:**
  - `weak_passphrase`: *"Vælg en anden: mindst 12 tegn, og ikke den samme som din partners."* (Choose another: at least 12 characters, and not the same as your partner's.)
  - `already_claimed`: *"Den plads er taget. Log ind med din adgangskode i stedet."* (That spot is taken. Sign in with your password instead.) The screen then switches to sign-in.
- A link at the bottom, "Har du allerede en adgangskode? Log ind" (Already have a password? Sign in), goes to sign-in.

### 6.2 Sign-in — MUST
- Julehjerte, then *"Velkommen hjem"* (welcome home).
- One field, "Din adgangskode" (your password), with `autocomplete="current-password"` so iOS Keychain can fill it, plus a "Vis" toggle.
- Button: **"Lås op"** (unlock).
- `bad_passphrase`: the field shakes and shows *"Den kender jeg ikke — prøv igen."* (I don't know that one — try again.)
- Footnote: *"Lagt på hjemmeskærmen? Så skal du logge ind én gang dér også."* (Added to the home screen? Then you need to sign in once there too.)
- After success, show a 600 ms greeting fade, *"Hej Freja ♥"*, then the calendar.

### 6.3 Calendar — MUST
Top bar, distance band, greeting, hero, adventskrans, then the grid. The greeting depends on the time in *my* tz:
- 05–10: "God morgen"
- 10–17: "God eftermiddag"
- 17–23: "God aften"
- otherwise "Godnat"

**Hero card states:**

| Situation | Title | Body | CTA |
|---|---|---|---|
| Before door 0 unlocks | "Snart…" | "Kalenderen åbner søndag d. 29. november — om 5 t 12 m" | — |
| Today ready | "3. december" | "Dagens låge venter på dig ♥" | **Åbn låge 3** |
| Today opened | "3. december" | "Dagens låge er åbnet. Næste om 6 t 40 m." | "Læs igen" (ghost) |
| Today kommer snart | "3. december" | "Dagens låge bliver stadig pakket ind…" | — |
| Sunday, partner already opened | "2. søndag i advent" | "Freja har åbnet sin — åbn din, så tænder I lyset sammen ✦" | **Åbn låge 6** |
| Dec 25 onward | "Glædelig jul ♥" | "Alle 25 låger er åbnet." (or "…3 venter stadig") | "Gem vores jul" (Jan) |

Countdowns tick every second client-side from `server_now` offset (L2). The `setTimeout` at the next `unlocks_at` triggers a refetch (M2).

**Menu (≡):**
- "Vis engelsk / Show English" (gloss toggle)
- "Aftentema" (evening theme, later)
- "Log ud" (sign out, calls `jul_sign_out`)

### 6.4 Door stage + open view (daily door) — MUST
1. **Stage.** Tapping a *Klar* tile opens the sheet showing **one big closed door**: red panel, gold number, brass knob, perforated edge. Above it: "Låge 3 · torsdag d. 3. december". Below: *"Tryk på lågen for at åbne den"* (tap the door to open it). This second tap is the deliberate moment the user asked for, and it's the only thing that calls `jul_open`.
2. **Open.** The animation starts immediately (optimistic, §3.7) while `jul_open` is in flight. On success the content fills the letter. On `not_ready` or `locked`, the door swings back shut, the sheet shows the matching message and the tile re-renders.
3. **Letter (open view).** It scrolls and has a single column, max 34 em, in this order:
   1. Date line (micro, `--ink-2`): "TORSDAG D. 3. DECEMBER"
   2. **The note:** Fraunces 19/30 on `--card`, `white-space: pre-wrap`, `lang="en"`, rendered with `textContent` (L4). Signed *"— Sam"* in Caveat, `--red-deep`.
   3. **One extra.** It's a smaller card with a 13 px uppercase label, and there's only ever one:
      - **Tradition**, labelled for him "DANSK JUL" and for her "AMERIKANSK JUL": seed title (Fraunces 18) plus body (15/23).
      - **Memory**, labelled "KAN DU HUSKE…?" (do you remember…?): a polaroid with a 1.5° tilt, white 10 px frame and 34 px bottom, and the caption in Caveat underneath. Fallback rule from contract §3.4: memory with no photo and no caption shows the seed tradition instead.
      - **Task**, labelled "DAGENS LILLE OPGAVE" (today's little task): the task text, then a hint *"Send et ♥ når den er klaret"* (send a ♥ when it's done). Client rule, in the same spirit as the contract's memory fallback: if `extra_kind = 'task'` and `task` is empty, show the seed tradition instead.
   4. **Word of the day.** A stamp-like strip with a dashed border:
      - **Him:** "DAGENS ORD · **nisse** · *NIS-seh* · Christmas elf"
      - **Her:** "DAY'S WORD · **snow day** · snefri"
   5. **Replies.** This is the composer (§6.8, *later this week*). Until it ships, show nothing.
4. Close with a ✕ (top right, 44 px), Esc, or a swipe down on mobile. Focus returns to the tile.

### 6.5 Sunday gift view — MUST (layout), glow *later*
Same stage and swing, but the door has a gold frame. The letter order is:
1. **Advent header:** a small adventskrans with candle *n* lighting up (a match-strike flame grows in 600 ms) and the title "2. søndag i advent" in `--gold-ink`.
2. **The note**, the same as daily.
3. **"Gaven"** (the gift): a kraft-paper gift tag (rotated −3°, punched hole, red string) holding `gift_hint` in Caveat 24.
4. **"Dagens date"** (today's date): a pine-outlined card with `date_idea`.
5. **Together line** (later): either *"Freja har også åbnet sin ✦ I har tændt lyset sammen."* (Freja has opened hers too — you lit the candle together), or *"Når Freja åbner sin, tænder I lyset sammen."* (when Freja opens hers, you'll light it together), which updates from polling.
6. Word of the day strip.
7. Replies.

Sundays have `default_extra = 'none'`, so there's no tradition/memory/task block. That keeps the gift day uncluttered.

### 6.6 Juleaften finale (door 24) — by Dec 23
- The stage door is pine green and carries the big woven julehjerte and the label "JULEAFTEN". It swings open like the other doors. A later polish option is to have the heart "unweave" (its two lobes rotate apart); the prototype doesn't do this.
- The open view switches to a **night palette**: a deep pine-to-ink gradient, slow snowfall (40 CSS flakes, 12–20 s fall; none when reduced-motion), all four adventskrans candles lit, and the kalenderlys burned down to the last mark.
- Big "Glædelig jul, Freja" in Fraunces 40, then the note, gift tag, date idea and word ("Glædelig jul / Merry Christmas").
- Footer: *"Tak for en jul sammen — på 7.172 km afstand."* (Thank you for a Christmas together — 7,172 km apart.)

### 6.7 Write page `write.html` — MUST (text), photo *later*
**Title:** "Skriv til hende" / "Skriv til ham" (from `jul_writing.recipient`).

**Summary strip:**
- *"12 af 25 låger skrevet"* (12 of 25 doors written), with a thin progress bar.
- **Next due:** *"Næste: låge 4 åbner for hende fredag kl. 00.00 hendes tid (torsdag kl. 17.00 din tid)"* (next: door 4 opens for her Friday at 00:00 her time, Thursday at 17:00 your time). Both times come from `unlocks_at` formatted in each tz. This is the most useful line on the page.

**List (one row per door, 64 px tall):**
- Number tile (mini, same styling as the calendar)
- Date: "fre 4. dec"
- Kind chip: "Søndag" (gold) or "Juleaften" (red)
- Status pill, one of:
  - "Tom" (empty, `--ink-2`)
  - "Skrevet ✓" (written, pine)
  - "Åbnet 🔒" (opened, frozen) + "♥ 2" if there are replies
- An urgency tag on *empty* doors whose `unlocks_at` is under 48 h away: "Åbner i dag!" (red) or "Åbner i morgen" (gold-ink)

**Editor (full-screen sheet on mobile, right pane on desktop):**
- **Header:** "Låge 4 · fredag d. 4. december"
- **Unlock line:** "Åbner for hende: fre kl. 00.00 (hendes tid) = tor kl. 17.00 (din tid)"
- **"Dit brev"** (your letter): an autosizing textarea, at least 8 rows, Fraunces 18. Helper text: *"Det vigtigste. Resten er valgfrit."* (The main thing — the rest is optional.) A counter only appears when 3,600+ of the 4,000 characters are used. **An empty note means the door shows "kommer snart"**, and the helper says so.
- **Daily doors, "Lille ekstra"** (a little extra): a segmented control, preselected from `default_extra`:
  - *Tradition*: read-only preview of the seed: "Hun får denne:" (she gets this one) plus title and body. Nothing to write.
  - *Minde* (memory): photo picker (later; MVP shows caption only) and "Billedtekst" (caption).
  - *Opgave* (task): a textarea plus a **"Giv mig en idé"** (give me an idea) button that fills a random suggestion from §9.4.
- **Sunday and finale doors:**
  - "Gave-hint" (gift hint), with placeholder *"fx Kig i postkassen… 📬"* (e.g. check the mailbox)
  - "Dagens date" with an idea button. Under the date-idea field there's a tiny tz helper: "kl. 20.00 hos dig = kl. 03.00 hos hende" with a time picker. It's client-only, *later*.
- **Word of the day:** a read-only preview strip of what they'll see.
- **Sticky action bar:**
  - "Se som hende" (preview as her) is a ghost button. It opens the real open-view component with the draft data and a "FORHÅNDSVISNING" (preview) ribbon, and calls no RPCs.
  - **"Gem"** (save) is the primary button.
  - Status text: "Kladde gemt på telefonen" (draft saved on the phone, localStorage autosave every 1 s of idle), "Gemmer…" (saving), or "Gemt ✓ 14.02" (saved).
- **Frozen state** (`editable: false`): every field turns into rendered text on a `--paper-2` card with a 🔒 banner:
  - *"Hun åbnede denne torsdag kl. 07.12. Den kan ikke længere ændres."* (She opened this Thursday at 07:12. It can no longer be changed.)
  - Below it: **"Hendes svar"** (her replies) shows the replies (hearts as a row, text in Fraunces italic, photos as polaroids). Seeing them marks the "new reply" dot as read (localStorage of seen reply ids).
- **`not_editable` on save** (she opened it while he was editing): the sheet switches to the frozen state. Toast: *"Hun nåede at åbne den først. Din sidste ændring er kopieret, så den ikke går tabt."* (She opened it first. Your last change has been copied so it isn't lost.) The draft goes to the clipboard and stays in localStorage under `jul.lostDraft.<door>`.

### 6.8 Reply composer — *later this week* (Mon Nov 30)
It sits at the bottom of every opened door view (recipient only), and is calm and compact:
- **♥ button:** a big 56 px circle in red outline.
  - Tap → fills red with a 400 ms spring pop, then shows the label "Hjerte sendt" (heart sent).
  - **One heart per door.** The button stays filled if `replies` already contains a heart. With no delete RPC this prevents accidental spam (R1).
- **"Skriv tilbage"** (write back): expands a textarea in place with the placeholder *"Et par ord til Sam…"* (a few words to Sam…) and a **Send** button.
- **📷 "Send et billede"** (send a photo):
  - File input (`accept="image/*"`) → client resize (M1) → a preview polaroid with an optional caption → **Send** / "Fortryd" (cancel).
  - Sending always has a confirm step because it can't be undone.
  - If decoding fails: *"Det billede kunne jeg ikke læse. Vælg venligst et JPG."* (I couldn't read that image. Please pick a JPG.)
- **Sending:** buttons disable and the label reads "Sender…" (sending). On success, the reply appears in **"Dine svar"** (your replies) above the composer.
- `not_opened` can't normally happen; if it does, show "Åbn lågen først." (open the door first).

### 6.9 Test-clock banner — MUST
When `test_clock` is true (from `jul_me` / `jul_calendar`):
- A fixed **red-and-white diagonal-striped ribbon**, 36 px, at the very top of both pages, with body padding pushed down: **"TESTUR · viser lør 24. dec 12.00 · intet bliver gemt"** (test clock · showing … · nothing is saved).
- It can't be dismissed. Write-page save buttons are disabled with the tooltip "Testur — der gemmes ikke" (test clock — nothing is saved).

### 6.10 Error and system states — MUST

| Code / case | Where | Behaviour | Danish (English) |
|---|---|---|---|
| `unauthorized` | any | Clear token → sign-in, with a notice | "Du er blevet logget ud. Log ind igen." (You've been signed out.) |
| `bad_passphrase` | sign-in | shake + inline | "Den kender jeg ikke — prøv igen." |
| `weak_passphrase` | claim | inline | "Vælg en anden: mindst 12 tegn, og ikke den samme som din partners." |
| `already_claimed` | claim | inline → switch to sign-in | "Den plads er taget. Log ind i stedet." |
| `bad_identity` | claim | inline | "Vælg hvor du er først." (Pick where you are first.) |
| `locked` | door stage | door swings shut, toast | "Ikke endnu! Den åbner kl. 00.00." |
| `not_ready` | door stage | swing shut, tile → kommer snart | "Den er ikke helt pakket ind endnu ♥" |
| `not_opened` | reply | toast | "Åbn lågen først." |
| `not_editable` | write | frozen state + lost-draft copy | see §6.7 |
| `no_such_door` | any | toast | "Den låge findes ikke." |
| `test_session_read_only` | reply/save | toast | "Testur er slået til — der gemmes ikke noget." |
| network / offline | any | Toast that stays until it recovers; polling backs off 60 s → 120 s → 300 s | "Ingen forbindelse — jeg prøver igen om lidt." (No connection — trying again shortly.) |
| unknown | any | toast | "Noget gik galt. Prøv igen." |
| loading (first) | calendar | Grid shows 25 skeleton tiles with a slow shimmer (static when reduced-motion). The hero shows a flickering candle only. | — |

Toasts sit bottom-centre above the safe area, 1 line, auto-hide after 4 s, `role="status"`. The offline toast uses `aria-live="assertive"` and doesn't auto-hide.

---

## 7. Animation spec

| Animation | Duration / easing | Reduced-motion |
|---|---|---|
| Flame flicker (kalenderlys, krans) | 2.4 s infinite alternate; `scaleY 0.92↔1.06`, `rotate ±2°`, `opacity .9↔1`; per-flame `animation-delay` random | static flame |
| Ready-door breathing glow | 3.2 s ease-in-out infinite, `box-shadow` alpha 0.25 ↔ 0.55 | static glow |
| Locked shake | 300 ms, translateX 0 −4 4 −2 0 | none (toast only) |
| Sheet open | 320 ms `--ease-out`: translateY 24px → 0 + fade (mobile slides from bottom) | 160 ms fade |
| **Door swing** | **700 ms `--ease-out`**, `transform-origin: left`, `perspective: 1200px`, `rotateY(0 → −108deg)`; the inside warm radial glow fades in 0 → 1 over the same 700 ms | 200 ms cross-fade door → letter |
| Sparkles | 14 gold dots, 650 ms, launched at 250 ms, random vectors via `--dx/--dy` | none |
| Letter rise | starts at 520 ms, 450 ms `--ease-spring`, translateY 40 → 0, scale .96 → 1 | fade |
| Candle light (Sunday) | 600 ms: flame `scale 0 → 1.15 → 1` + halo bloom | flame appears |
| Together glow | 1.2 s halo bloom once, then a static halo | static halo |
| Tile pop (locked → ready while visible) | 320 ms spring scale .92 → 1 | none |
| Heart reply pop | 400 ms spring scale 1 → 1.25 → 1 + fill | fill only |
| Distance heart | 8 s along path (`offset-path`), pause 4 s | static heart at midpoint |
| Snow (finale) | 40 flakes, 12–20 s linear fall, sway ±20 px | none |

Total door-open time from tap to readable note is about **1.0 s**. It's long enough to feel like a moment and short enough not to annoy. Android gets `navigator.vibrate?.(12)` at the swing start; iOS ignores it.

---

## 8. Microcopy (Danish UI · English gloss shown in *his* view)

| Key | Danish | English gloss |
|---|---|---|
| app.title | Vores Julekalender | Our Christmas Calendar |
| nav.write (to her) / (to him) | Skriv til hende / Skriv til ham | Write for her / him |
| nav.calendar | Kalender | Calendar |
| nav.signout | Log ud | Sign out |
| greet.* | God morgen / God eftermiddag / God aften / Godnat | Good morning / afternoon / evening / Good night |
| hero.ready | Dagens låge venter på dig ♥ | Today's door is waiting for you |
| hero.cta | Åbn låge {n} | Open door {n} |
| hero.opened | Dagens låge er åbnet. Næste om {t}. | Today's door is open. Next in {t}. |
| hero.soon | Dagens låge bliver stadig pakket ind… | Today's door is still being wrapped… |
| hero.before | Kalenderen åbner om {t} | The calendar opens in {t} |
| hero.missed | Du har {k} uåbnede låger | You have {k} unopened doors |
| krans.caption | {k} af 4 lys tændt | {k} of 4 candles lit |
| door.stage.hint | Tryk på lågen for at åbne den | Tap the door to open it |
| door.locked.toast | Ikke endnu! Låge {n} åbner {dag} kl. 00.00 — om {t}. | Not yet! Opens {day} at midnight — in {t}. |
| door.soon.toast | {Navn} pakker stadig låge {n} ind. Kig igen lidt senere ♥ | {Name} is still wrapping door {n}. |
| label.tradition (him / her) | Dansk jul / Amerikansk jul | Danish Christmas / American Christmas |
| label.memory | Kan du huske…? | Do you remember…? |
| label.task | Dagens lille opgave | Today's little task |
| label.word | Dagens ord | Word of the day |
| label.gift | Gaven | The gift |
| label.date | Dagens date | Today's date |
| sunday.title | {n}. søndag i advent | {n}th Sunday of Advent |
| sunday.together | {Navn} har også åbnet sin ✦ I har tændt lyset sammen. | You lit the candle together. |
| sunday.waiting | Når {Navn} åbner sin, tænder I lyset sammen. | When {Name} opens theirs, you light it together. |
| finale.title | Glædelig jul, {navn} | Merry Christmas, {name} |
| reply.heart / sent | Send et hjerte / Hjerte sendt | Send a heart / Heart sent |
| reply.text | Skriv tilbage | Write back |
| reply.photo | Send et billede | Send a photo |
| reply.photo.err | Det billede kunne jeg ikke læse. Vælg venligst et JPG. | Please pick a JPG. |
| reply.mine | Dine svar | Your replies |
| write.progress | {k} af 25 låger skrevet | {k} of 25 doors written |
| write.next | Næste: låge {n} åbner for {hende} {dag} kl. 00.00 {hendes} tid ({din tid}) | Next: door {n} opens for her … |
| write.note | Dit brev | Your letter |
| write.note.help | Det vigtigste. Resten er valgfrit. | The main thing. The rest is optional. |
| write.empty.help | Uden brev viser lågen »kommer snart«. | Without a letter, the door shows "coming soon". |
| write.extra | Lille ekstra | A little extra |
| write.idea | Giv mig en idé | Give me an idea |
| write.preview | Se som {hende} | Preview as her |
| write.save / saved / draft | Gem / Gemt ✓ {kl} / Kladde gemt på telefonen | Save / Saved / Draft saved on this phone |
| write.frozen | {Hun} åbnede denne {dag} kl. {kl}. Den kan ikke længere ændres. | She opened this … It can't be changed now. |
| write.status | Tom / Skrevet ✓ / Åbnet | Empty / Written / Opened |
| write.urgent | Åbner i dag! / Åbner i morgen | Opens today! / Opens tomorrow |
| test.banner | TESTUR · viser {tid} · intet bliver gemt | TEST CLOCK · nothing is saved |

The pronouns come from the partner id: her → *hun / hende / hendes*, him → *han / ham / hans*. Dates and times come from `Intl.DateTimeFormat('da-DK', {timeZone})`, which gives "torsdag d. 3. december" style and "17.00" times. Numbers use `Intl.NumberFormat('da-DK')`, giving "7.172 km".

---

## 9. M3 decision — seed content per recipient

### 9.1 Decision: **"Din jul, min jul"** (your Christmas, my Christmas)
Each calendar teaches the recipient **the other person's Christmas**:
- **His calendar → "Dansk jul":** Danish traditions, plus a Danish word of the day with a rough English pronunciation. The pronunciation is labelled *"cirka udtale"* (approximate) in the UI.
- **Her calendar → "Amerikansk jul":** American and Iowa traditions written in **his voice** ("back home…", "I'm sending you some of mine"), plus an American English Christmas or Midwest word with its **Danish** translation. `word_pronunciation` is `null` for her rows.

Why: a Dane gains nothing from being told about æbleskiver, but she'll enjoy learning what *his* December looks like. Because his seeds also teach him hers, the two calendars meet in the middle (door 19: *Yule* and *jul* share a root; door 14: there's a little Denmark in Iowa). The seed bodies are generic and public-safe, so they're fine in the public repo (H1). The personal touch comes from the notes.

### 9.2 Seeds — his calendar (`recipient_id = 'him'`): Dansk jul

| # | Date | tradition_title | tradition_body | word | word_translation | word_pronunciation |
|---|---|---|---|---|---|---|
| 0 | 29/11 | Adventskransen | Four candles on a wreath of greenery. One more is lit each Advent Sunday, so by the fourth Sunday all four burn together. | adventskrans | advent wreath | ad-VENTS-krans |
| 1 | 1/12 | Tv-julekalenderen | Every December, Danish TV airs a Christmas series in 24 episodes, one a day until Christmas Eve. Whole families watch it together. | julekalender | Christmas calendar | YOO-leh-ka-len-ner |
| 2 | 2/12 | Kalenderlyset | A tall candle marked 1–24. You burn it down one number a day, and it's very easy to forget and burn three days at once. | kalenderlys | calendar candle | ka-LEN-ner-lüs |
| 3 | 3/12 | Pakkekalenderen | Twenty-four tiny wrapped presents, one for each morning. Usually small things: socks, sweets, a pencil, a note. | pakke | package, present | PAK-keh |
| 4 | 4/12 | Nisserne | Small Christmas elves in red caps who live in attics and barns. Leave them a bowl of rice porridge with butter, or expect mischief. | nisse | Christmas elf | NIS-seh |
| 5 | 5/12 | Nissedøren | In many homes a tiny door appears on a wall in December. Overnight, the nisser behind it leave little pranks and treats. | nissedør | elf door | NIS-seh-dur |
| 6 | 6/12 | Gløgg | Hot spiced red wine with raisins and chopped almonds, so you finish the cup with a spoon. | gløgg | mulled wine | glurg (round your lips) |
| 7 | 7/12 | Æbleskiver | Round, fluffy pancake balls made in a special pan and dipped in jam and powdered sugar. Despite the name, there's usually no apple. | æbleskiver | "apple slices" | EH-bleh-skee-ver |
| 8 | 8/12 | Julefrokosten | The Christmas lunch with colleagues or friends: herring, rye bread, warm dishes, snaps and songs. It can last all afternoon and well into the night. | julefrokost | Christmas lunch | YOO-leh-froh-kost |
| 9 | 9/12 | Skål! | Danes toast with eye contact: look the person in the eyes, say skål, drink, and look at them again before you put the glass down. | skål | cheers | skawl |
| 10 | 10/12 | Julehjerter | Woven paper hearts in red and white, hung on the tree. The oldest one known was made by Hans Christian Andersen. | julehjerte | Christmas heart | YOO-leh-yair-deh |
| 11 | 11/12 | Kravlenisser | Paper elves you cut out and place so they look like they're crawling over shelves, lamps and picture frames. | kravlenisse | crawling elf | KROW-leh-nis-seh |
| 12 | 12/12 | Pebernødder | Tiny spiced cookies baked by the hundreds. Children fill their pockets, and a few always end up under the sofa. | pebernødder | "pepper nuts" | PEH-wer-nuh-ther |
| 13 | 13/12 | Lucia | On 13 December, children in white gowns walk in a candlelit procession singing the Lucia song. It came from Sweden and has been loved in Denmark since the 1940s. | Luciaoptog | Lucia procession | loo-SEE-ah-op-toh |
| 14 | 14/12 | Juletræet | A real tree, often bought close to Christmas and decorated with woven hearts, small Danish flags and sometimes real candles. | juletræ | Christmas tree | YOO-leh-treh |
| 15 | 15/12 | Flag på træet | Strings of little Danish flags go on the tree. Dannebrog is said to be the oldest national flag still in use. | Dannebrog | the Danish flag | DAN-neh-broh |
| 16 | 16/12 | Klejner | Twisted knots of dough fried in fat and flavoured with cardamom and lemon. A classic of Danish Christmas baking. | klejner | fried Christmas knots | KLY-ner |
| 17 | 17/12 | Brunkager | Very thin, crisp spiced cookies with an almond on top. The dough is often made weeks ahead. | brunkager | "brown cakes" | BROON-kah-yer |
| 18 | 18/12 | Hygge | The cozy, candlelit, unhurried feeling of being together. December is when everything gets most hyggeligt. | hygge | coziness | HOO-geh |
| 19 | 19/12 | J-dag | On the first Friday of November, Tuborg's Christmas beer is released, and many Danes treat that evening as the unofficial start of Christmas. | julebryg | Christmas brew | YOO-leh-brü |
| 20 | 20/12 | Levende lys | Danes burn more candles than almost anyone. In December, real candles are lit on nearly every table and windowsill. | levende lys | real candles ("living lights") | LEH-veh-neh lüs |
| 21 | 21/12 | Vintersolhverv | The shortest day. In Copenhagen the sun is up for only about seven hours. From tomorrow the light starts coming back. | vintersolhverv | winter solstice | VIN-ter-sohl-verv |
| 22 | 22/12 | Julemærket | The Christmas seal was invented in Denmark in 1904 by a postal clerk. Sales still raise money for children. | julemærke | Christmas seal | YOO-leh-mair-keh |
| 23 | 23/12 | Lillejuleaften | "Little Christmas Eve": the tree gets its last decorations, and many families eat rice porridge together. | lillejuleaften | Little Christmas Eve | LIL-leh-YOO-leh-af-ten |
| 24 | 24/12 | Juleaften | The big night is the 24th: duck or roast pork with crackling, caramelised potatoes and red cabbage; risalamande with one hidden whole almond; dancing hand in hand around the tree; then presents. | Glædelig jul | Merry Christmas | GLEH-the-lee yool |

### 9.3 Seeds — her calendar (`recipient_id = 'her'`): Amerikansk jul (in his voice)

| # | Date | tradition_title | tradition_body | word | word_translation |
|---|---|---|---|---|---|
| 0 | 29/11 | The season starts after Thanksgiving | Back home, Christmas season officially begins the day after Thanksgiving, which was Thursday 26 November this year. That weekend the lights and trees go up. | the holidays | højtiderne (fra Thanksgiving til nytår) |
| 1 | 1/12 | Lights on every house | Americans cover houses, trees and lawns in lights. Driving slowly through neighbourhoods to look at them counts as a real night out. | string lights | lyskæder |
| 2 | 2/12 | Elf on the Shelf | A small elf watches the kids by day and flies to the North Pole each night to report to Santa, landing somewhere new each morning. Basically America's cousin of your nissedør. | North Pole | Nordpolen |
| 3 | 3/12 | Ugly sweater parties | Everyone wears the loudest, tackiest Christmas sweater they can find. Blinking lights and bells win extra points. | ugly sweater | grim julesweater |
| 4 | 4/12 | Cookie exchange | Everyone bakes a big batch of one kind of cookie, then you swap, and everyone goes home with a dozen different kinds. | a dozen | et dusin (12) |
| 5 | 5/12 | Gingerbread houses | Little houses built from gingerbread, glued together with icing and covered in candy. Most of the candy gets eaten during construction. | gingerbread house | peberkagehus |
| 6 | 6/12 | Christmas movie season | Home Alone, Elf, It's a Wonderful Life: December evenings are for watching the same favourites every single year. | binge-watch | se det hele i én køre |
| 7 | 7/12 | Candy canes | Red-and-white striped peppermint sticks bent into a hook, so they hang on the tree. | candy cane | stribet pebermyntestok |
| 8 | 8/12 | Eggnog | A thick, sweet, cold drink of milk, cream, eggs and nutmeg, sometimes spiked with bourbon or rum. People either love it or really don't. | eggnog | æggepunch |
| 9 | 9/12 | Christmas cards | Families mail cards with a photo of everyone, and the ones you receive get taped around a doorway or onto the fridge. | season's greetings | julehilsner |
| 10 | 10/12 | Puppy chow | A very Midwest snack: cereal tossed in melted chocolate and peanut butter, then shaken in a bag of powdered sugar. Despite the name, it's for people. | puppy chow | "hundefoder" (men det er slik) |
| 11 | 11/12 | Snow day | When enough snow falls, schools close for the day. Kids check the news at 6 a.m. hoping their school is on the list. | snow day | snefri |
| 12 | 12/12 | Wind chill | Iowa weather reports give two temperatures: the real one, and what it "feels like" with the wind. In winter the second one can be brutal. | wind chill | "føles som"-temperatur |
| 13 | 13/12 | White elephant | A gift-swap game where on your turn you can steal someone else's present. The silliest gift is usually the most fought over. | white elephant | gavebytte med "tyveri" |
| 14 | 14/12 | A little Denmark in Iowa | About an hour and a half west of Des Moines is Elk Horn, a Danish-American town with a real windmill brought over from Denmark and a museum of Danish America. | Danish-American | dansk-amerikaner |
| 15 | 15/12 | Mistletoe | A sprig hung over a doorway. If two people meet beneath it, they're supposed to kiss. | mistletoe | mistelten |
| 16 | 16/12 | Caroling | Groups walk from house to house singing Christmas songs at the door, and are sometimes rewarded with hot cocoa. | caroling | at synge julesange fra dør til dør |
| 17 | 17/12 | Christmas radio | From early November, some radio stations play nothing but Christmas music until the 25th. | jingle | lille melodi; at klingre |
| 18 | 18/12 | The Grinch | A Dr. Seuss character who tries to steal Christmas. Calling someone a Grinch means they're being a Christmas grump. | Grinch | julesur person |
| 19 | 19/12 | Yule | The old English word "Yule" comes from the same Old Norse root as your "jul". Our word is the same as yours, just older. | yuletide | juletid |
| 20 | 20/12 | Stockings | Stockings hang by the fireplace and get filled overnight with small gifts, candy and an orange in the toe. | stocking stuffer | lille gave til julestrømpen |
| 21 | 21/12 | Light from the west | On the shortest day, Des Moines gets about nine hours of daylight, roughly two more than Copenhagen. I'm sending you some of mine. | solstice | solhverv |
| 22 | 22/12 | Candlelight service | On Christmas Eve, many churches end the service with everyone holding a small candle, singing "Silent Night" in the dark. | Silent Night | Glade jul (den danske udgave) |
| 23 | 23/12 | Milk and cookies | On Christmas Eve, kids leave cookies and milk for Santa and carrots for the reindeer. In the morning only crumbs are left. | sleigh | kane |
| 24 | 24/12 | Christmas morning | In America the big moment is the morning of the 25th: pajamas, stockings, presents, cinnamon rolls. Tonight we do it your way; tomorrow morning, mine. | Merry Christmas | Glædelig jul |

Seed rows for Sundays (0, 6, 13, 20) and door 24 still carry a tradition. It isn't shown in the door, because `default_extra = 'none'` there, but it's available for the writer's preview and the finale footer. The **word of the day is shown on every door.**

### 9.4 Write-page idea lists (client-side constants in `write.js`, no contract change)

**Tiny tasks** ("Giv mig en idé" on *Opgave*). They're short and never big, as the user asked.
1. Send me a photo of the view from your window right now.
2. Light a candle tonight and send me a picture of it.
3. Make a hot drink at the same time as me, then call.
4. Tell me the first place you'd take me if I were there today.
5. Take a photo of something red today.
6. Learn one word in my language and use it in a text.
7. Wear something Christmassy on our next call.
8. Draw a tiny nisse and send it to me.
9. Tell me your favourite Christmas memory from when you were little.
10. Go for a short walk and send me the coldest-looking photo.
11. Write down three things you love about this December.
12. Bake one cookie from my Christmas this week.

**Sunday date ideas** ("Giv mig en idé" on *Dagens date*):
1. Same Christmas film, same time. I'll count us down on FaceTime.
2. Æbleskiver (or pancakes) together on a video call.
3. Gløgg and cocoa call: same drink, two kitchens.
4. Walk our cities' Christmas lights while we call.
5. Wrap presents together on video, no peeking.
6. One recipe, two kitchens: cook it and eat together on a call.
7. Gingerbread house build-off, judged live.
8. Cut julehjerter together. I'll send you the template.

### 9.5 Recommended `default_extra` rotation (for `0001_base.sql`)
Daily doors in order [1–5, 7–12, 14–19, 21–23] cycle **tradition → memory → tradition → memory → task**:
- **Tradition:** 1, 3, 7, 9, 12, 15, 18, 21
- **Memory:** 2, 4, 8, 10, 14, 16, 19, 22
- **Task:** 5, 11, 17, 23

That gives four small tasks in total, "here and there". A memory door the writer leaves empty falls back to the tradition, so nothing ever looks empty.

---

## 10. Accessibility checklist
- `<html lang="da">`. Notes, seed bodies and English glosses carry `lang="en"`.
- Doors are real `<button>`s in an `<ol>` (calendar order), each with the `aria-label` from §5. Locked doors stay focusable (they explain themselves) but use `aria-disabled="true"`.
- Sheets use `<dialog>` + `showModal()`, which gives native focus trap and Esc. `aria-labelledby` points at the door title, and focus returns to the invoking tile.
- Focus ring: `outline: 3px solid var(--gold-ink); outline-offset: 3px` on `:focus-visible`, never removed.
- Tap targets are at least 44 × 44 (doors ≥ 51 px at 320 wide; icon buttons 44; heart 56).
- State is never colour-only: every state has a glyph (🔒, ✎, bow, ajar panel, ✦) plus an aria-label.
- Contrast is AA for all text tokens (§2.1). Gold is never used for text; `--gold-ink` is used instead.
- `prefers-reduced-motion: reduce` swaps every animation for its §7 fallback, globally via `[data-motion="reduce"]`. The prototype has a toggle for it.
- Text scales: all sizes are in `rem`, and the layout is tested at 200 % zoom (the grid stays 5 columns, tiles grow and the page scrolls).
- Toasts use `role="status"`; the offline toast uses `aria-live="assertive"`.
- Form fields have visible labels (no placeholder-only labels). Errors are linked with `aria-describedby`.

---

## 11. Requested contract changes
**No blocking changes. The MVP works entirely on the contract as written.** These are optional, in priority order:

| # | Request | Why | Workaround without it |
|---|---|---|---|
| R1 | *(later, optional)* `public.jul_unreply(p_token uuid, p_reply_id bigint)`: delete your own reply if `created_at > now() − interval '10 min'` | Lets you undo an accidental photo or heart | One heart per door (client-side), and a confirm step before sending a photo |
| R2 | *(later, optional)* add `'test_clock'` to `jul_writing`'s result | The write page could show the banner without a second call | Call `jul_me` once on `write.html` load (it's needed anyway for names) |
| R3 | *(later, optional)* `jul_seen_replies` / last-seen marker server-side | A "new reply" dot that's synced across devices | Seen reply ids in `localStorage['jul.seenReplies']`, per device |
| R4 | **Declined by design:** names in `jul_status` | Would make the claim screen warmer | Use cities ("Jeg er i København") so no names leak pre-auth |

Checks the build should confirm against the contract (no change needed):
- `jul_reply(kind='photo')` accepts a `p_body` caption alongside `p_photo_path`. The CHECK constraint allows it, and the UI uses it.
- `jul_writing.content.seed` is used for the writer's preview of tradition and word.
- `partner_opened_at` is exposed for all doors. The UI only *uses* it on Sundays.

---

## 12. Implementation mapping (prototype → real files)

The prototype's `<style>` and `<script>` are split by banner comments. Lift them like this:

| Prototype section | Real file |
|---|---|
| `/* == tokens == */` (light + dark), `/* == base == */`, `/* == motifs == */`, `/* == header == */`, `/* == hero == */` (incl. calendar layout), `/* == krans == */`, `/* == door tile == */`, `/* == sheet / stage / letter == */`, `/* == write == */`, `/* == auth == */`, `/* == toast / banner == */`, `/* == motion / reduced == */` | `assets/css/app.css`, in the same order (drop `/* == prototype controls == */`) |
| inline `<svg class="sprite">` (julehjerte, lock, pencil, bow, star, flame gradient) | paste into both `index.html` and `write.html` right after `<body>`. Don't use `display:none` on it, because Chrome then stops rendering the gradient. |
| `// == auth ==` (claim + sign-in) and `// == screens / banner ==` | `assets/js/calendar.js` (`index.html` overlay); the banner helper is shared with `write.js` |
| `// == header.js ==` (clocks, distance) | `assets/js/header.js` |
| `// == format.js ==` (Intl helpers, pronouns, countdown) | used by both pages: put it in `api.js` or a new `assets/js/format.js` (a file addition, not a contract change) |
| `// == calendar.js ==` (tile state, grid render, hero, krans, stage, letter) | `assets/js/calendar.js` |
| `// == write.js ==` (list, editor, frozen, ideas) | `assets/js/write.js` |
| `// == photo.js ==` (resize/re-encode) | `assets/js/photo.js` (this is the real M1 code, not a mock) |
| `// == mock api ==` | **delete**; replaced by `api.js` `rpc()` calls with the same JSON shapes |
| `// == prototype controls ==` | **delete** |

**Element hooks (keep these names):**
- **Door tile:** every tile gets both modifier classes *and* data attributes with the same meaning. The prototype CSS uses the attribute selectors; a stylesheet written against the classes works the same way.

  | State | Class | Attribute |
  |---|---|---|
  | locked | `.door--locked` | `[data-state="locked"]` |
  | kommer snart | `.door--soon` | `[data-state="soon"]` |
  | ready | `.door--ready` | `[data-state="ready"]` |
  | opened | `.door--opened` | `[data-state="opened"]` |
  | daily | `.door--daily` | `[data-kind="daily"]` |
  | Sunday | `.door--sunday` | `[data-kind="sunday"]` |
  | finale | `.door--finale` | `[data-kind="finale"]` |
  | together | `.door--together` | `[data-together]` |
  | today | `.door--today` | `[data-today]` |

  `data-n="<door_no>"` is on the button too.
- **Tile internals:**
  - `.door__inside` (the pine interior, holds ✦ or ♥)
  - `.door__panel` (the hinged front)
  - inside the panel: `.door__num`, `.door__star` (door 0), `.door__heart` + `.door__corner` (door 24), `.door__glyph` (lock/pencil), `.door__bow` (ready), `.door__sub` (Sunday micro-label)
- `#grid` (`<ol>`), `#hero`, `#krans`, `#clocks`, `#sheet` (`<dialog>`), `.stage`, `.stage__door`, `.letter`, `.letter__note`, `.extra[data-kind]`, `.word`, `.gift-tag`, `.date-card`, `.replies`, `.composer`, `#test-banner`, `#toast`
- `write.html`: `#write-list`, `.wrow[data-status="empty|written|opened"]`, `#editor`, `#editor-form`, `[name=note|extra_kind|memory_caption|task|gift_hint|date_idea]` (these match the `jul_save` jsonb keys exactly)
- Root attributes: `html[data-who="him|her"]`, `[data-gloss="on"]`, `[data-motion="reduce"]`, `[data-theme="dark"]`

---

## 13. Decisions for the user
1. **Names.** What should the site call each of you? The prototype uses placeholders "Sam" and "Freja".
2. **M3 framing.** Is "Din jul, min jul" right (Danish Christmas for you, American/Iowa Christmas in your voice for her)? Do you want to edit any of her 25 seed lines so they sound like you?
3. **English glosses.** Should they be on for you by default and off for her? Both of you can toggle them.
4. **Evening/dark theme.** Should it follow the phone's dark mode automatically (recommended), or stay always light?
5. **Door 24 finale.** Is the night theme with snow too much, or just right for juleaften?
