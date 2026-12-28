# PoseMatch

**Find Your Pose. Capture Your Moment.**

PoseMatch is a mobile-first web app (PWA) for people who don't know how to pose.
Upload a reference photo, see it as a transparent overlay on your live camera,
match the pose, and capture. No account, no backend — every photo stays on your device.

> **Status:** Phase 1 (MVP) complete — Home screen, live camera (rear by default,
> front/rear switch, error screens), the reference overlay (upload, drag/pinch,
> flip, resize, opacity, show/hide, rule-of-thirds grid), capturing (shutter,
> photo shape 3:4 / 4:3 / 1:1 / 9:16 / 16:9, 3 s / 10 s self-timer, preview, save /
> share, Retake), and offline PWA support (installable app, service worker,
> "Ready to work offline" and "New version ready → Reload" notices).
>
> **Phase 2A complete** — **My Photos** gallery (newest-first grid, full-screen
> viewer, download, share where supported, delete with confirmation, loading /
> empty / error states) and the **saved reference library** (uploaded references
> auto-save best-effort without blocking the overlay, reusable from the camera,
> deletable with confirmation). No database version bump — existing photos and
> references are untouched. Phase 2B (original SVG poses + offline guides) and
> Phase 2C (AI pose matching) are planned, not implemented.
>
> **Live app:** https://sudarshan002006.github.io/POSEMATCH/

---

## Requirements

- Node.js 20 or newer (built with Node 26) and npm
- A modern browser: Chrome on Android, Safari on iPhone, or Chrome/Edge on a computer

## Run it on your computer

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. `localhost` counts as a secure context, so the
webcam works here without HTTPS.

## Run it on your phone

Browsers only allow camera access over **HTTPS** (or on `localhost`). Your phone is
not `localhost`, so use one of these two ways — both keep working without any
account or deploy.

### Option A — HTTPS dev server on your Wi-Fi (works well on Android Chrome)

```bash
npm run dev:https
```

1. Make sure your phone is on the **same Wi-Fi** as your computer.
2. Vite prints a **Network** address such as `https://192.168.1.23:5173/`.
3. The first time, Windows Firewall asks whether Node.js may use the network —
   click **Allow** (Private networks).
4. Open the `https://192.168.x.x:5173` address on your phone.
5. The certificate is self-signed by the dev server, so the browser warns you first:
   - **Android Chrome:** "Your connection isn't private" → **Advanced** → **Proceed to 192.168.x.x (unsafe)**.
   - **iPhone Safari:** "This Connection Is Not Private" → **Show Details** → **visit this website** → **Visit Website**.
     If Safari refuses or keeps asking, use Option B — iPhone is strict about certificates.

### Option B — HTTPS tunnel (most reliable on iPhone Safari)

Tunnels terminate HTTPS with a real, trusted certificate and forward to your local
dev server, so phones see no warning at all.

1. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
   (for example `winget install Cloudflare.cloudflared`).
2. Terminal 1 — start the normal dev server:
   ```bash
   npm run dev
   ```
3. Terminal 2 — open a quick tunnel:
   ```bash
   cloudflared tunnel --url http://localhost:5173
   ```
4. cloudflared prints a URL like `https://random-words.trycloudflare.com`.
   Open that on your phone — camera-ready HTTPS, any device, any network.

(Any similar tool works, e.g. ngrok. The Vite config already allows tunnel hostnames.)

## Publish updates to GitHub Pages

The live app is hosted for free on GitHub Pages at
**https://sudarshan002006.github.io/POSEMATCH/**.

```bash
npm run deploy
```

This builds the app, adds `.nojekyll` and a `404.html` fallback (so opening
`/POSEMATCH/camera` directly still works), and publishes the `dist/` folder to the
`gh-pages` branch. GitHub Pages is set to serve from that branch. The `main`
branch holds the source code.

Note: the site lives in a sub-folder, so `vite.config.ts` builds asset URLs under
`/POSEMATCH/`, and `main.tsx` gives the router the same base path. `npm run dev`
still runs at the root (`http://localhost:5173/`).

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on `http://localhost:5173` (computer only) |
| `npm run dev:https` | Dev server over HTTPS on your Wi-Fi, for testing on phones |
| `npm run build` | Type-check and build the production files into `dist/` |
| `npm run preview` | Serve the production build locally at `http://localhost:4173/POSEMATCH/` (includes the service worker) |
| `npm run preview:https` | Serve the production build over HTTPS on your Wi-Fi |
| `npm run deploy` | Build and publish the app to GitHub Pages (`gh-pages` branch) |
| `npm test` | Run the unit tests once (overlay geometry, upload checks, capture crops, photo shapes, gallery helpers, reference library saving, share support) |
| `npm run test:watch` | Re-run the unit tests while you edit |
| `npm run lint` | Run the oxlint code checker |

## Project structure

```
public/                     icon.svg + app icons (192/512 any, 192/512 maskable, apple-touch 180)
scripts/
├─ generate-icons.mjs      regenerates the PNG icons from the SVG motif (headless Chrome)
└─ prepare-pages.mjs       adds .nojekyll + 404.html for GitHub Pages
src/
├─ main.tsx                 mounts React + router, loads the font and CSS
├─ App.tsx                  routes: / → Home, /camera → Camera, /photos → My Photos
├─ index.css                Tailwind v4 + design tokens (colors, motion, safe areas)
├─ vite-env.d.ts            Vite + vite-plugin-pwa client types
├─ components/
│  ├─ BrandMark.tsx         logo mark
│  ├─ PwaStatus.tsx         service-worker registration + offline/update notices
│  └─ ui/                   Button (+ buttonStyles), IconButton, Spinner
├─ features/
│  ├─ home/                 HomeScreen + SVG illustration
│  ├─ gallery/
│  │  ├─ GalleryScreen.tsx  My Photos: loading / empty / error, newest-first grid
│  │  └─ PhotoViewer.tsx    full-screen viewer: Download / Share / Delete + confirm
│  └─ camera/
│     ├─ CameraScreen.tsx   layout + state (overlay, grid, shape, timer, captured photo)
│     ├─ CameraStage.tsx    the photo-shaped frame: video · overlay · grid · countdown · loading
│     ├─ CameraError.tsx    friendly camera error screens
│     ├─ ReferenceOverlay.tsx  the transparent photo + drag/pinch handling
│     ├─ ReferenceLibrarySheet.tsx  saved reference library: reuse, upload, delete
│     ├─ OverlayPanel.tsx   thumbnail, library, opacity slider, eye/flip/size/reset
│     ├─ CaptureBar.tsx     timer chip · shutter · grid toggle
│     ├─ CountdownBadge.tsx self-timer number + Cancel
│     ├─ AspectSheet.tsx    "Photo shape" bottom sheet (3:4, 4:3, 1:1, 9:16, 16:9)
│     ├─ ResultView.tsx     captured photo preview: Save to Gallery / Download / Share / Retake
│     └─ ThirdsGrid.tsx     rule-of-thirds guide
├─ hooks/
│  ├─ useCamera.ts          getUserMedia lifecycle: start, switch, errors, background
│  ├─ useReference.ts       turns a picked file into a ready-to-show reference
│  ├─ useReferenceLibrary.ts  saved reference list: load, add, remove
│  ├─ useDialogFocus.ts     modal focus: initial focus, Tab trap, Escape, restore
│  ├─ useCountdown.ts       drift-free 3 s / 10 s self-timer
│  └─ useElementSize.ts     measures the stage (ResizeObserver)
└─ lib/
   ├─ aspect.ts             photo shape presets + "fit inside the stage" CSS math + tests
   ├─ capture.ts            centre-crop to the chosen shape, mirror for selfies, JPEG + tests
   ├─ db.ts                 IndexedDB v2 (photos, references, settings); no migration in 2A
   ├─ gallery.ts            My Photos formatting + downloadable file helpers + tests
   ├─ referenceLibrary.ts   quota-safe reference auto-save, display names + tests
   ├─ share.ts              share sheet with download fallback, dated file names + tests
   ├─ cameraSupport.ts      support checks + human-readable camera error messages
   ├─ geometry.ts           pure overlay math (fit, drag, pinch, scale, flip) + tests
   ├─ image.ts              upload checks, EXIF-aware decode, downscale to 2048px + tests
   ├─ overlay.ts            overlay opacity limits (10–80%, default 35%)
   └─ cn.ts                 tiny className joiner
```

## How the live camera works (in one minute)

1. `useCamera` checks the context (HTTPS? camera API available?), then calls
   `navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })`.
   `ideal` means "prefer the rear camera, but fall back to whatever exists".
2. The returned `MediaStream` is attached to a `<video>` element with
   `autoPlay playsInline muted` — `playsInline` stops iPhone Safari from opening
   the video full-screen.
3. Front-camera preview is mirrored with CSS (`scaleX(-1)`) only, so moving right
   feels like moving right.
4. Each request gets a number. If you switch cameras, tap Try Again, leave the
   screen, or background the app while the permission prompt is open, the old
   request's number goes stale and its stream is thrown away.
5. When the app goes to the background the tracks are stopped (camera light off),
   and the camera is reopened when you come back. Leaving the screen always stops
   the tracks.
6. `CameraStage` is a frame with the chosen photo shape. Capture uses the same shape
   to compute the crop for the saved photo, so the saved picture matches what you saw.

## How the reference overlay works (in one minute)

1. **Picking a photo.** "Add reference photo" (and later the thumbnail) is a
   `<label>` around a visually-hidden `<input type="file" accept="image/*">`, so the
   phone's own photo picker opens — no custom picker, no permissions needed.
2. **Checking the file** (`lib/image.ts`). Before decoding, the file must be an
   image (not a PDF/SVG/text/empty) and at most 20 MB. Then it is decoded, EXIF
   rotation is applied (sideways phone photos come out upright), images smaller
   than 160 px on a side are rejected, and anything larger than 2048 px on its
   longest side is redrawn smaller. Problems become short, human messages in an
   alert banner — a failed pick never replaces the overlay you already had.
3. **Describing the overlay** (`lib/geometry.ts`). The photo's position is stored as
   fractions of the stage: `cx, cy` (its centre, 0.5 = middle), `scale` (1 = fits
   inside the stage), and `flipX`. Because these are fractions, the overlay stays
   in the same relative place when the phone rotates or the stage resizes.
4. **Gestures.** `ReferenceOverlay` listens to Pointer Events on a transparent
   layer over the whole stage: one finger drags (`cx/cy += movement / stage size`),
   two fingers pinch (scale follows the change in finger distance, and the photo
   follows the midpoint between the fingers). All math is in pure functions with
   unit tests; the component only remembers where the gesture started.
5. **Buttons.** Opacity slider 10–80% (default 35%), show/hide, flip, smaller
   (+25%), bigger (+25%), reset; and the grid toggle in the top bar.
6. **Never in the photo.** Everything above the `<video>` — overlay, grid, loading
   cover — is plain DOM layered on top. Capture draws only the camera pixels, so
   none of it can leak into a saved picture.

## How capture, saving and photo shapes work (in one minute)

1. **Shutter.** The big white circle in the middle of the bottom bar takes the
   photo. It is disabled while the camera is still starting or a picture is being
   prepared, so you can never capture a black frame.
2. **What actually gets saved** (`lib/capture.ts`). The app does *not* screenshot
   the screen. It makes an off-screen `<canvas>`, works out the centred crop of the
   live video that has the chosen shape (the same framing CSS `object-cover` shows
   in the preview), and copies those camera pixels into the canvas as a JPEG
   (quality 0.92, longest side at most 1440 px). The overlay, grid, countdown and
   buttons live in the page, not in the `<video>`, so they cannot appear in the photo.
3. **Front camera.** The preview is mirrored with CSS; raw video pixels are not. So
   for the front camera the canvas is flipped left↔right before drawing — the saved
   selfie looks exactly like the preview. `mirrored: true` is stored alongside it.
4. **Photo shape.** The pill in the top-right (`3:4`) opens the **Photo shape** sheet
   with five options: **Portrait 3:4** (default), **Landscape 4:3**, **Square 1:1**,
   **Story 9:16** and **Wide 16:9**. Picking one reshapes the live stage; the
   reference overlay is re-fitted inside the new frame, and both the preview and
   the saved photo use the same shape. Everything is covered by unit tests for the
   crop and output-size math.
5. **Self-timer.** The Timer chip cycles Off → 3s → 10s. While it runs, a big amber
   number counts down at the top of the stage and a **Cancel** button appears; the
   shutter also turns amber and cancels the timer. Overlay controls, the shape pill
   and camera switch are locked during the countdown so the shot cannot change
   mid-count. The timer counts against a fixed end time, so it never runs long.
6. **Preview → save.** After capturing you see the photo full-screen (exact 3:4
   frame, or whichever shape you chose). A web page is not allowed to write
   straight into a phone's Gallery app, so the buttons use the route each device
   actually supports:
   - **iPhone / iPad — Save to Gallery** (big button): opens the iOS share sheet,
     where you tap **Save Image** (it always has it). A **Download** button sits
     beside Retake and saves the JPG to Files → Downloads.
   - **Android — Download photo** (big button): saves the JPG to the phone's
     `Downloads` folder. Android share menus differ by brand and usually have no
     "Save to Gallery" entry, so downloading is the reliable route — Gallery apps
     list the picture under **Downloads**. **Share** beside Retake opens the
     Android share menu for WhatsApp, Photos, etc.
   - **Computer — Download photo** (big button) saves the JPG to the Downloads
     folder; **Share** appears when the browser has a share dialog.
   - Files are named `posematch-YYYYMMDD-HHMMSS.jpg`; sharing failures (other than
     the user closing the menu) fall back to a download (`lib/share.ts`).
   - **Retake** (or ✕) — returns to the live camera with the overlay, grid, shape,
     timer and opacity exactly as you left them.
   - Every successful save also stores a copy in PoseMatch's own IndexedDB `photos`
     store, shown in **My Photos**, silently ignored if storage is full or blocked.
7. **No server.** Nothing is uploaded; the only storage is the browser's IndexedDB
   on this device.

## How My Photos and the saved reference library work (in one minute)

1. **My Photos.** The **My Photos** button on Home (or `/POSEMATCH/photos`) shows
   every saved photo newest-first in a 2 / 3 / 4-column grid on phones / tablets /
   desktops. Tapping a photo opens the full-screen viewer with its date and pixel
   size, **Download**, **Share** (only when the browser can share image files —
   otherwise a full-width **Download photo** button is shown), and **Delete photo**.
   Downloads and shares use the same dated `posematch-YYYYMMDD-HHMMSS.jpg` file as
   the camera preview (`lib/gallery.ts`, `lib/share.ts`).
2. **Deleting.** Deleting a photo always asks "Delete this photo?" first, with
   **Keep photo** focused by default. Confirming removes only that record from
   IndexedDB; other photos and references are untouched. Thumbnails and viewer
   images use temporary object URLs that are revoked when no longer needed.
3. **States and dialogs.** My Photos has a loading state, an empty state that
   points to **Start Posing**, and an error state with **Try again** if IndexedDB
   can't be read. The viewer and the library sheet take focus when opened, keep
   `Tab` inside, close on `Escape`, and return focus to the control that opened
   them (`hooks/useDialogFocus.ts`).
4. **Saved reference library.** A reference photo that passes the upload checks is
   auto-saved to the existing IndexedDB `references` store (no database version
   bump). Saving is best-effort: if storage is full or blocked, the reference still
   appears over the camera and a short note explains it wasn't saved. A successful
   auto-save does not trigger the persistent-storage prompt.
5. **Reusing and deleting references.** With a reference loaded, the library icon
   beside the thumbnail opens the **Reference library** sheet; before any
   reference is loaded, the **Reference library** button on the camera's empty
   state opens it. Pick a saved reference to put it straight on the overlay
   without re-encoding or saving a duplicate, upload a new photo from the sheet,
   or delete a saved reference after confirmation. If the reference on the overlay
   is deleted from the library, it stays on the camera until you leave. The sheet
   has its own loading, empty and error states (with **Try again** and the upload
   option still available).
6. **Storage safety.** Phase 2A uses the existing `photos`, `references` and
   `settings` stores as-is: no migration, no bulk deletes, and every delete
   removes only the single record the user confirmed.

## How offline / install works (in one minute)

1. **Production only.** `npm run build` generates the web app manifest, the app
   icons and `sw.js` (a Workbox service worker) through `vite-plugin-pwa`.
   `npm run dev` never registers a service worker, so development always loads the
   latest files.
2. **App shell cached.** The service worker precaches the HTML, JS, CSS, fonts,
   icons and manifest on the first visit. After that, Home, the camera screen, the
   overlay, capturing, My Photos and the saved reference library all start without
   a network connection (deep links like `/POSEMATCH/photos` included).
3. **Notices (`PwaStatus`).** The first time the cache is ready, a small toast says
   **"Ready to work offline"** and hides itself after a few seconds. When a new build
   is published, the new worker installs in the background and a **"New version
   ready"** toast appears with a **Reload** button; tapping it switches to the new
   version (`skipWaiting` is only triggered by the user).
4. **Install.** On Android Chrome use **Menu → Install app / Add to Home screen**;
   on iPhone Safari use **Share → Add to Home Screen**. The app opens full-screen
   using the PoseMatch icon. Installation needs HTTPS — the GitHub Pages URL above
   is already HTTPS, so that is the easiest way to install on a phone. (A
   self-signed dev certificate is not reliable for installing / service workers.)
5. **GitHub Pages base.** Because the site is served from `/POSEMATCH/`,
   `vite.config.ts` sets that base for builds, the manifest `start_url` / `scope` /
   icons and the workbox navigation fallback, and the router gets the same basename.

## Phone test checklist — Phase 2A (My Photos + reference library)

- [ ] On Home, **My Photos** sits below **Start Posing** and opens the gallery; with no saved photos you see the **No photos yet** state and a **Start Posing** button.
- [ ] Save a photo from the camera preview, return Home → **My Photos**: the photo is listed newest-first with its date. Tap it → the full-screen viewer shows the photo, date, size, **Download** (and **Share** if your browser can share files), and **Delete photo**.
- [ ] **Download** saves a `posematch-…jpg` copy; **Share** opens the device share sheet, and closing it shows "Not shared" without deleting or downloading anything.
- [ ] **Delete photo** → "Delete this photo?" with **Keep photo** focused. **Keep photo** keeps it; **Delete photo** removes only that photo and shows "Photo deleted from this device." Other photos remain.
- [ ] In the camera, upload a reference photo → the overlay appears and a note says "Saved to your reference library." Tap the library icon beside the thumbnail → the saved reference is listed as active; tap it to reuse it.
- [ ] Before adding a reference, the **Reference library** button under **Add reference photo** opens the same sheet (empty state explains that uploads are saved automatically). Use **Upload new photo** there to add and save one.
- [ ] In the library sheet, tap the trash icon on a saved tile → "Delete saved reference?" with **Keep it** focused. **Delete reference** removes only that saved reference; the photo gallery is untouched.
- [ ] If device storage is full, uploading a reference still shows the overlay, with a non-blocking note saying it wasn't saved to the library.
- [ ] Optional (computer): `Esc` closes the gallery viewer and the library sheet; `Tab` stays inside the open dialog; focus returns to the tile or button that opened it.

## Phone test checklist — Checkpoint 4 (PWA)

- [ ] Open **https://sudarshan002006.github.io/POSEMATCH/** in Chrome (Android) or Safari (iPhone). The Home screen appears with its styles (not a blank page).
- [ ] After a few seconds a small **"Ready to work offline"** notice appears near the top, then disappears on its own.
- [ ] **Android install:** Chrome menu (⋮) → **Install app** (or **Add to Home screen**) → open PoseMatch from the home screen. It opens full-screen with the PoseMatch icon and no browser bar.
- [ ] **iPhone install:** Safari → Share → **Add to Home Screen** → open the new icon from the home screen.
- [ ] Turn on **Airplane Mode** (or turn off Wi-Fi/data), close and reopen the installed app: Home loads, **Start Posing** opens the camera, the overlay and capture/save still work.
- [ ] Turn the network back on and reopen the app: it still works normally.
- [ ] Optional (update toast): after a new version is deployed, open the app online, wait a moment, then tap **Reload** in the "New version ready" notice — the updated app loads. Tapping **✕** keeps the old version until the next reload.
- [ ] Optional (computer): `npm run build` → `npm run preview` → open `http://localhost:4173/POSEMATCH/`; in DevTools → Application → Service Workers you can see `sw.js` activated for `/POSEMATCH/`.

## Phone test checklist — Checkpoint 3

- [ ] Open the camera screen: the bottom bar now shows a **Timer** chip (left), a big white **shutter** circle (middle) and the **grid** button (right).
- [ ] Tap the **shutter** → a full-screen **Preview** appears showing your photo (no overlay and no grid lines in it), framed just like the preview was.
- [ ] Tap **Retake** → you're back on the live camera; your reference overlay is still there in the same place, with the grid and timer as you set them.
- [ ] **Save on Android:** the big button says **Download photo**. Tap it → the button turns **Downloaded** and the note says "Saved to Downloads — open your Gallery → Downloads album, or the Files app." Check your Gallery app's **Downloads** album (or Files → Downloads) for `posematch-…jpg`.
- [ ] **Share on Android** (smaller button next to Retake): opens the Android share menu with the photo — pick WhatsApp/Photos/etc., or close it and the note says "Not shared."
- [ ] **Save on iPhone:** the big button says **Save to Gallery**. Tap it → the iOS share sheet opens → tap **Save Image** → the button turns **Saved** and the note says "Saved — open your Photos app to see it." Check Photos. Closing the share sheet leaves it unsaved and explains what to do.
- [ ] **Download** (the other smaller button next to Retake on phones): starts a `.jpg` download named like `posematch-20261226-223500.jpg`; find it in Downloads (Android) or Files → Downloads (iPhone). On a computer the big button is **Download photo** and does the same.
- [ ] **Front camera selfie:** switch to the front camera, line up, take the photo. The preview and the saved photo should both be mirrored like the preview (left and right not swapped).
- [ ] **Timer 3s:** tap the Timer chip once → it shows "3s". Tap the shutter → a big amber 3 counts 3, 2, 1, then the preview opens after about 3 seconds. Overlay buttons are locked during the count.
- [ ] **Cancel timer:** start the 3s timer and tap **Cancel** (or the amber shutter) → countdown disappears, no photo is taken, and the controls unlock.
- [ ] **Timer 10s:** tap Timer again → "10s", same behaviour with a 10-second count. Tap once more to return to "Timer" (off).
- [ ] **Photo shape:** tap the pill in the top-right (shows `3:4`) → the **Photo shape** sheet opens with 3:4, 4:3, 1:1, 9:16 and 16:9. Pick each one: the camera frame reshapes to fit the screen, the pill updates, and the reference overlay stays inside the frame.
- [ ] Take a photo in **1:1** and **16:9** (or 4:3 / 9:16): the Preview and the saved photo have that same shape.
- [ ] Tap outside the shape sheet (the dimmed area) or the ✕ → it closes without changing anything.
- [ ] **Close (✕) on Preview** returns to the camera too; **Close (✕) on the camera screen** returns Home and the camera light turns off.
- [ ] Optional (computer): `Tab` reaches the shutter, timer, shape pill and preview buttons; `Enter` activates them and `Escape` closes the shape sheet.

## Phone test checklist — Checkpoint 2

- [ ] On the camera screen (no photo yet), the bottom shows a wide **Add reference photo** button and a hint.
- [ ] Tap it → your phone's photo picker opens (Gallery / Photos).
- [ ] Pick a portrait photo. It appears semi-transparent over the live camera at **35%** opacity,
      centered, fully visible inside the 3:4 frame (a tall photo touches top & bottom, a wide one touches the left & right).
- [ ] **Drag** the photo with one finger: it follows your finger and stops at the stage edges.
- [ ] **Pinch** with two fingers: it grows and shrinks around your fingers (it cannot get smaller than ~1/3 or bigger than 3.5× the fit size).
- [ ] **Opacity slider:** dragging it changes the photo's transparency live; the number reads 10%–80%. 35% should still let you see yourself clearly.
- [ ] **Eye button:** hides the overlay; tap again to bring it back in the same place.
- [ ] **Flip button:** mirrors the photo left↔right (the button turns amber while flipped; helpful for front-camera selfies).
- [ ] **−** and **+** make the photo smaller/bigger in steps; they grey out at the limits.
- [ ] **Reset** (↺) becomes active after you move/scale/flip, and puts the photo back centered, full fit, unflipped.
- [ ] **Grid button** (top right): toggles the rule-of-thirds guide over the camera.
- [ ] **Change the photo:** tap the small thumbnail (bottom left, next to the slider) → picker opens → choose a different photo. It starts centered and unflipped again; opacity stays where you set it.
- [ ] **Photo rotation:** pick a photo taken in portrait on your phone — it should appear upright, not sideways.
- [ ] **Wide photo:** pick a landscape photo — it fits by width, centered vertically.
- [ ] **Invalid files:** try a very large photo (over 20 MB) if you have one → a message says the photo is too big and the limit is 20 MB. (On Android you can also pick a PDF/document if the picker offers it → "That file isn't a photo.") The message has an ✕ to dismiss and your current overlay stays.
- [ ] **Front camera + overlay:** switch to the front camera — the preview is mirrored, the overlay stays un-mirrored; the flip button mirrors the overlay if you want it to face the same way.
- [ ] **Rotate the phone / resize the window:** the stage and overlay stay inside the screen and the overlay keeps its relative place.
- [ ] **Close (✕):** returns Home and the camera indicator turns off.
- [ ] **Optional (computer):** `Tab` reaches the reference picker and Enter opens the file dialog.

## Phone test checklist — Checkpoint 1

- [ ] Home screen loads on your phone; fonts and layout look right.
- [ ] **Start Posing** asks for camera permission (first time) and shows the live preview.
- [ ] The preview uses the **rear camera** by default.
- [ ] The **switch** button (top right) flips to the front camera; the preview is mirrored
      and the status in the top bar says "Front camera". Switch back.
- [ ] If your device has only one camera, the switch button is hidden.
- [ ] Tap **✕**: you return Home and the camera indicator turns off.
- [ ] Deny camera access (or block it in site settings) and reload `/camera`:
      you see the "Camera access is blocked" screen with tips. Allow it again and
      **Try Again** opens the camera.
- [ ] Open another camera app, then retry PoseMatch: you should see the
      "Camera is already in use" screen instead of a frozen preview.
- [ ] Send the app to the background and come back: the preview resumes on its own.

## Privacy

No backend, no login, no analytics, no network requests for your photos. The
camera stream is used only inside your browser.
