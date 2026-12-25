# Artwork images

Every frame holds a real textile: twenty photographs of the workshop's own cloths, and 21 open-access Indian printed
textiles from the Art Institute of Chicago, the Cleveland Museum of Art and Cooper Hewitt (all CC0). Slots, titles and
credits are in `src/museum/config/workshopTextiles.ts` and `sourcedTextiles.ts`; see
[docs/MUSEUM.md](../../docs/MUSEUM.md#the-textiles-that-hang-now).

The generated stand-ins (`hero-…`, `feature-…`, `study-…` and the like) depict no documented design and make no cultural or
historical claim.

## Replacing an image

1. Drop the new image into this folder (JPG recommended; sRGB; long edge 2048–4096 px).
   **Any aspect ratio works**: the frame, mat and spotlight are generated from the
   image's intrinsic size, so nothing else needs to change.
2. Either keep the same filename (e.g. `hero-01.jpg`), or point the entry at the new
   file in `src/museum/config/artworks.ts` (`image: '/artworks/<file>'`).
3. In the same entry, fill in the real metadata (`title`, `artisan`, `region`,
   `material`, `technique`, `year`, `description`) and remove `placeholder: true`
   so the UI stops labelling it as a placeholder.
4. Optional: set `physicalWidth` (metres) to show the piece at true scale, or adjust
   `maxWidth` / `maxHeight` to change the size it is fitted to.

## Regenerating the placeholders

    node scripts/generate-placeholders.mjs

(This uses the Vite dev server and headless Chrome via puppeteer-core; set
`CHROME_PATH` if Chrome is not at the default Windows location, and `ONLY=hero-01.jpg`
to render a subset.) Running it overwrites same-named files here, so do not
run it after the real images have been added under those names.
