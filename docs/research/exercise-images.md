# Exercise images/animations for Gym Log v2

Researched: 2026-12-14. Primary sources only (repo READMEs/LICENSE, the live wger API, GitHub API). I am not a lawyer; "unclear" means unclear.

## Summary

- Best technical fit: **free-exercise-db** (static JSON + JPGs, bundleable, offline-friendly) but its **image copyright is unresolved**, per its own README. Data/text is clean (Unlicense).
- Best legal fit: **wger** (per-image Creative Commons license + author metadata), but only ~290 of 986 English exercises have images, mixed quality/formats, and CC-BY-SA/CC-BY requires attribution (and share-alike for SA).
- **ExerciseDB**: not usable as a free bundle. Repo is a landing page; media terms unclear/paid.
- No animations/GIFs in any candidate with clear licensing.

## 1. free-exercise-db (yuhonas)

Source: https://github.com/yuhonas/free-exercise-db
- **Data license:** Unlicense / public domain. README: "Released into the public domain under The Unlicense, adapted and re-worked from the upstream project wrkout/exercises.json" (README; LICENSE at https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/LICENSE).
- **Image license: unclear / not granted.** README: "These images were originally sourced from an upstream project. Do not assume they are public domain; review copyright ownership before using them in commercial or public-facing projects" and links open issue https://github.com/yuhonas/free-exercise-db/issues/13. In that issue a commenter says some images appear to come from ExRx.net and calls for takedown; the maintainer replies he could swap in placeholders or move to another source (gymvisual.com). Issue still open when checked. Related: https://github.com/yuhonas/free-exercise-db/issues/2 (same question, no license answer).
- **Size/format:** `dist/exercises.json` has 887 exercises and 1,746 image refs (I counted from https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json). `exercises/` holds 2,633 files totalling about 99.6 MB (GitHub tree API, `repos/yuhonas/free-exercise-db/git/trees/main?recursive=1`). Stills (JPG, usually 2 per exercise showing start/end positions), no animations. Fields: name, force, level, mechanic, equipment, primary/secondary muscles, instructions, category, images, id.
- **Hosting/offline:** Static files, no key. README offers jsDelivr (versioned release tags, recommended for production) or raw.githubusercontent.com ("can be rate limited"). Can be self-hosted on GitHub Pages and cached by a service worker. No stated hotlinking terms.
- **Coverage (name search in exercises.json):** Goblet Squat, Barbell Hip Thrust, Face Pull, Romanian Deadlift, Plank, Full Range-Of-Motion Lat Pulldown / Close-Grip Front Lat Pulldown: yes. Cable fly: only "Cable Rear Delt Fly", dumbbell/decline flyes and "Butterfly" (no plain cable fly by name; would need alias mapping). Landmine: "Landmine 180's" and "Landmine Linear Jammer" only, no landmine press.
- **Maintenance:** latest push 2026-12-14, not archived (GitHub API `repos/yuhonas/free-exercise-db`). Repo ~97 MB.
- **Red flags:** image provenance, as above.

## 2. wger

Sources: https://github.com/wger-project/wger (README), https://github.com/wger-project/docs/blob/master/docs/api/api.rst, live API https://wger.de/api/v2/
- **Code license:** AGPL-3.0-or-later. **Exercise/ingredient data:** "Creative Commons (see individual entries)" (wger README, License section). Documentation CC-BY-SA-4.0.
- **Image license:** per image. Each `/api/v2/exerciseimage/` record carries `license`, `license_author`, `license_object_url`, `is_ai_generated`. License table (`/api/v2/license/`): CC-BY-SA 3, CC-BY-SA 4, CC-BY 4, CC0, ODbL. Of the 400 images I sampled (of 402 total), 308 are CC-BY-SA 4, 88 are CC-BY-SA 3, 4 are CC0, and 46 are flagged AI-generated. Some records have empty author fields (e.g. the first record), so attribution data is incomplete for those. Using these means attributing the author and license, and share-alike applies to adapted images (check https://creativecommons.org/licenses/by-sa/4.0/). Whether SA reaches the app itself is a legal question I did not resolve.
- **Size/format:** 986 English exercises (`/api/v2/exerciseinfo/?language=2`), 290 with at least one image; 402 images total. Mixed formats: png 265, jpg/jpeg 81, webp 45, gif 5, jfif 3, avif 1 (from my sample). Mostly stills; a few GIFs. Sizes vary; thumbnails (200/400 px) are served by the API.
- **Hosting/offline:** Public read endpoints need no auth (api.rst). I found no documented rate limit or hotlinking policy in the API docs. wger.de sits behind a bot check (Anubis) for browsers, so hotlinking is risky; to be safe, download once and bundle, keeping the license/author JSON. The whole project is self-hostable.
- **Coverage (English names, image count):** Landmine press 0; Fly With Cable 2; Dumbbell Goblet Squat 3; Hip Thrust 1; face pull variants only (dumbbell, band, TRX), 1 each; Close-grip supinated lat pulldown 1, Wide-grip pulldown 0; Romanian Deadlift 1; Plank 9. Weak for landmine and pulldown basics.
- **Maintenance:** wger repo pushed 2026-12-13; exerciseinfo records updated in 2026 (GitHub API; API).

## 3. ExerciseDB (exercisedb-api)

Source: https://github.com/ExerciseDB/exercisedb-api
- README claims 11,000+ exercises, 15,000+ videos, 20,000+ images, 5,000+ GIFs. Repo has only LICENSE and README.md (AGPL-3.0 label); the data and media are not in the repo, and the README gives no license for media.
- Access is via a hosted API (cdn.exercisedb.dev) with "Pricing Plans" and separate Terms of Use that I could not verify; also listed on RapidAPI. README itself says the playground is not for production.
- Last push 2025-11-25 (GitHub API); 3 commits.
- Verdict: **media license unclear, requires a live service; not suitable for bundling.** Do not scrape the media.

## 4. Others

- wrkout/exercises.json is free-exercise-db's upstream (named in its README); same image provenance concern, not investigated separately.
- I did not find other primary-source candidates with clearly licensed animations. Not evaluated: ExRx.net (images are proprietary, per the issue #13 discussion, not verified in an ExRx license).

## Recommendation

1. **Safest v2:** keep the text description plus search links, and add wger images as an optional layer. Pre-fetch a small curated subset of wger images into the repo, with a `credits.json` (author, license, source URL) and a Credits screen. This is the only candidate with an explicit license per image.
2. **Easiest/best-looking, higher risk:** free-exercise-db. Use its **JSON (instructions, muscles, equipment) freely**, but do not ship its images until issue #13 resolves or you accept the risk. Whether the images are copyrightable by third parties is unknown. For a few-user private app the practical risk is lower, but this app is on public GitHub Pages, so redistribution would be public.
3. **Size/offline:** the full free-exercise-db image set is ~100 MB (too large to precache). Bundle only the exercises the app lists (say 100 exercises, 2 JPGs each, ~5-8 MB at the dataset's size; check actual file sizes) or lazy-cache images on first view with a service worker (cache-first runtime cache). wger thumbnails (400x400) would be smaller. Add `exercises.json`-derived slim index (~name, aliases, equipment, image paths) of well under 1 MB.
4. **App work:** build a name-to-dataset mapping once, offline, and commit it (curated ID map, not runtime fuzzy matching), because names differ (e.g. "Cable Fly" vs "Fly With Cable"/"Butterfly", "Lat Pulldown" vs "Close-Grip Front Lat Pulldown"). Fall back to the text description + search link when there is no match (landmine press has no good match in either dataset). Show attribution for any wger image.
5. For landmine press and anything missing, the fallback needs to stay.
