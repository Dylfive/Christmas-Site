# Family Christmas Tree

A simple, kid- and grandparent-friendly static Christmas tree photo-ornament website built with plain HTML, CSS, and JavaScript (no server, no build step). Ready to host on **GitHub Pages**.

## Features

- **Home — Spinnable 3D Christmas Tree (Three.js)**: Interactive 360° WebGL tree with layered drooping pine boughs, golden garland, snow dusting, wrapped gifts, glowing star topper, and real dynamic `PointLight` illumination. Drag/swipe or use the Spin Left / Pause Spin / Spin Right buttons to see ornaments on every side (automatic 2D SVG fallback if WebGL is unavailable).
- **Ornaments on Every Side**: Approved family photos hang around the full 360° tree in a golden-angle spiral as real 3D shapes (**Bauble**, **Frame**, **Tree**, or **Gingerbread**).
- **Multi-page Tree**: Handles 1 ornament or 100+ ornaments cleanly with **Previous Tree / Next Tree** buttons (36 ornaments per 3D tree page).
- **Twinkling Lights**: Real WebGL fairy lights + branch illumination with **Warm White**, **Multicolor**, and **Off** (preference is remembered on each device).
- **Enlarge & Download**: Tap any ornament to see it larger and click **Download Photo** to save the image file directly.
- **Copyright-Free Christmas Music**: Built-in Web Audio public-domain arrangements — cozy music-box *We Wish You a Merry Christmas* on the tree screen and upbeat *Jingle Bells* (with sleigh bells!) during the game, with a Music On/Off toggle.
- **Add a Photo Flow**:
  1. Pick a photo from a phone or computer.
  2. The browser automatically resizes it to max **800 px** and compresses it under **300 KB** (JPEG or WebP), which also strips EXIF/location metadata.
  3. Choose an ornament shape with a live SVG preview.
  4. Click **Hang it on the tree**. Photos are uploaded with random UUID filenames and appear after you approve them in Supabase.
- **Play — Protect the Tree!**: An upgraded Space Invaders-style canvas mini-game with:
  - **4 Enemies**: Coal Lumps, snowball-throwing Evil Snowmen, Frost Brutes (3 HP), and nimble Elf Drones.
  - **2 Bosses** (with HP bars): **King Coal** (Wave 3) and **Abominable Snow Boss** (Wave 6).
  - **Upgrades**: **Gingerbread** (shield), **Gumdrop** (triple shot), **Candy Cane** (faster fire), **Hot Cocoa** (+1 heart), and **Jingle Bell** (2× score).
  - **Shiny Ultimate Gift Boxes**: Catch a glowing golden gift (guaranteed from bosses, occasional drop starting Wave 2) to pick **1 of 3 ultimates**: Candy Laser, Ornament Nova, Twin Star Drones, Tinsel Rockets, Snowglobe Chill, or Sleigh Cannon (levelable up to Lv.3!).
- **Accessibility**: Large text and tap targets, high-contrast buttons, obvious Back buttons, keyboard navigation, and full `prefers-reduced-motion` support.

## Project Structure

```text
index.html          # Main static page (Tree, Upload, Game, Modal)
css/styles.css      # Responsive high-contrast styles & reduced motion
js/config.js        # Public Supabase URL & publishable key
js/shapes.js        # SVG tree art, lights, and 4 ornament shapes
js/supabase-client.js # supabase-js v2 client wrapper (no .select() on insert)
js/upload.js        # In-browser resize/compress (<800px, <300KB) & preview
js/game.js          # Canvas Space Invaders mini-game
js/app.js           # View routing, lights, pagination, modal & download
```

## How to Approve Photos

1. Open your project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Go to **Table Editor → `ornaments`**.
3. Preview the image path in **Storage → `ornaments`** if you want to inspect it first.
4. Change `approved` from `false` to `true` and save.
5. Refresh the website — the ornament will now appear on the tree!

## Manage Photos Menu (Upload, Edit Shape, Download, Remove)

The site includes an accessible **Manage Photos** button on the home screen (and **Edit / Remove** in each ornament popup).

Because your original Supabase RLS rules only allow visitors to `INSERT` and `SELECT (approved = true)`, editing shapes (`UPDATE`) or removing photos (`DELETE`) from the website will show a friendly notice until you enable those policies in Supabase.

If you want visitors on the site to be able to change ornament shapes and remove approved photos directly, run this SQL in **Supabase Dashboard → SQL Editor**:

```sql
-- Allow updating shape on approved ornaments
create policy "Allow visitors to edit approved ornaments"
  on public.ornaments
  for update
  to anon
  using (approved = true)
  with check (approved = true);

-- Allow deleting approved ornaments
create policy "Allow visitors to delete approved ornaments"
  on public.ornaments
  for delete
  to anon
  using (approved = true);

-- Allow deleting image files from the ornaments bucket
create policy "Allow visitors to delete ornament files"
  on storage.objects
  for delete
  to anon
  using (bucket_id = 'ornaments');
```

> **Note:** Only enable these anonymous `UPDATE`/`DELETE` policies if you're comfortable letting anyone with the site link edit or delete photos. For stricter moderation, leave them off and edit/remove photos in the Supabase Dashboard.

## Deploy to GitHub Pages

1. **Create a GitHub repository** (for example, `christmas-tree`).
2. **Push these files** to the `main` branch of that repository:
   ```bash
   git init
   git add .
   git commit -m "Initial Family Christmas Tree site"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```
3. On GitHub, open your repository and go to **Settings → Pages**.
4. Under **Build and deployment**:
   - **Source**: Deploy from a branch
   - **Branch**: `main` and folder `/ (root)`
   - Click **Save**.
5. Wait 1–2 minutes. Your site will be live at:
   `https://YOUR-USERNAME.github.io/YOUR-REPO/`

All asset paths are relative (`css/styles.css`, `js/app.js`, etc.), so the site works both at a custom domain root and inside a GitHub Pages subfolder.

## Security Notes

- Only the **publishable (anon)** Supabase key is used in `js/config.js`. Never place a `secret` or `service_role` key in client-side code.
- Visitor inserts do **not** chain `.select()` because RLS blocks reading unapproved rows.
