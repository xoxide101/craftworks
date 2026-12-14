# CraftWorks

**CraftWorks** is an open-source, 100% local/offline **Microsoft Works & Modern Office (Fluent 2)** web suite and **drop-in embeddable document plugin** designed to run anywhere with zero build step and zero external dependencies.

Maintained for [github.com/xoxide101](https://github.com/xoxide101) as part of the **Craft Suite**.

---

## Modules Included (7 Built-In Apps)

- **📝 Word Processor (`js/mod-word.js`):** WYSIWYG paper sheet editor, fonts, sizes, text/highlight colors, headings, alignment, bullet & numbered lists, insert tables, Find & Replace, Print PDF, `.html` & `.doc` export.
- **📊 Spreadsheet (`js/mod-sheet.js`):** Formula bar (`fx`), live formula engine (`=SUM`, `=AVG`/`=AVERAGE`, `=MIN`, `=MAX`, `=COUNT`, `=IF`, arithmetic & cell ranges), Currency/Percent/Bold formatting, live column stats, CSV export, and **1-click `📈 Make Graph`**.
- **📈 2D & 3D Graphs Studio (`js/mod-graph.js`):** 16 pure-SVG chart formats with multi-series CSV support, **By-Series** or **Heat Map** coloring, live **3D Depth** slider, Save SVG, and 300/600 DPI PNG export:
  - **3D:** 3D Block Bar Grid, 3D Cylinder, 3D Cone Grid, 3D Layered Area Ribbon, 3D Pie, 3D Stepped-Height Pie, 3D Donut Ring, 3D Horizontal Bar.
  - **2D:** Bar, Horizontal Bar, Line, Area, Pie, Donut, Scatter, Radar.
- **🗒️ Notepad (`js/mod-notepad.js`):** Line-numbered monospace editor, live Markdown split preview, Word Wrap, Find & Replace, Sort A–Z, Dedupe, Trim Blanks, Timestamp, `.txt`/`.md` export, and Send to Word.
- **📽️ PowerPoint Slides (`js/mod-slides.js`):** 16:9 slide editor, thumbnail rail, 5 themes, speaker notes, **Fullscreen `F5` Present Mode**, HTML deck & Print Handout export.
- **🖼️ Image Viewer & Quick Editor (`js/mod-image.js`):** Open, drag-and-drop, or paste (`Ctrl+V`) PNG/JPG/WebP/GIF/SVG/BMP/ICO; rotate `±90°`, flip, brightness/contrast/grayscale/sepia/invert, checkerboard toggle, and export PNG/JPG/WebP.
- **📚 PDF & EPUB Document Viewer (`js/mod-viewer.js`):** Native browser PDF stage + built-in zero-dependency pure-JS EPUB unpacker (`DecompressionStream('deflate-raw')`) with chapter TOC, inline image resolver, `A−/A+` sizing, and Paper/Sepia/Night reading themes.

---

## Embeddable Plugin SDK, View/Edit Modes & Universal Highlighter Pins

- **Single-Section Mode (`single: true` / `?single=1`):** Displays only the requested module cleanly without other suite tabs.
- **View Mode & Edit Mode (`viewMode: 'view' | 'edit'` / `?view=1`):** Every section supports a clean formatted **View Mode** (hides editing ribbon) and full **Edit Mode**, with an optional `locked: true` flag to keep embedded viewers strictly read-only.
- **Universal `🖍 Highlighter & Pin Callout` System (`js/craftworks-highlighter.js`):** Works across **all 7 sections** in both View and Edit modes — drag a highlight area or select text to assign tracked **Session & Document Pin IDs (`P1`, `P2`, `P3`, …)** with callout notes, a Pins Drawer, JSON export, and live `cw:pin` `postMessage` callbacks to the host app.

```html
<script src="../craftworks/js/craftworks-plugin.js"></script>
<script>
  CraftWorksPlugin.openModal({
    mode: 'word',      // 'word' | 'sheet' | 'graph' | 'notepad' | 'slides' | 'image' | 'viewer'
    viewMode: 'view',  // 'view' | 'edit'
    single: true,      // show only this section
    sessionId: 'S-01', // tracked on every Highlight Pin ID
    title: 'Project Brief',
    doc: { html: '<h1>Formatted Document</h1><p>Ready to view or highlight.</p>' },
    onPin(ev) { console.log('Pinned callout:', ev.pin.fullId, ev.pin); },
    onSave(doc) { console.log('Saved document + pins:', doc); }
  });
</script>
```

Open `plugin-demo.html` to test both Modal and Inline embedded modes.

---

## Supported Document Formats

### Read with layout
- **Word / Documents:** `.docx`, `.odt`, `.rtf` (via PluginsCraft `CraftDocs` engine), `.html` / `.htm`, `.mht` / `.mhtml`, `.eml` (saved emails), `.vcf` (vCard contacts), `.ics` (calendar events), `.md`, `.epub`, `.fb2`, `.txt`
- **Spreadsheets:** `.xlsx`, `.ods`, `.csv`, `.tsv`, `.slk` (SYLK), `.dif` (Data Interchange Format)
- **Presentations:** `.pptx`, `.odp`
- **Images, Comics & PDF:** `.cbz` (Comic Book ZIP with 1-page, 2-page spread & webtoon strip modes), `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.svg`, `.pdf`

### Text only (legacy binary recovery)
- **Old binary documents:** `.doc`, `.dot`, `.wri` (Windows Write), `.wps` (MS Works), `.wpd` (WordPerfect)
- **Old binary spreadsheets:** `.xls`, `.xlt`, `.wks`, `.xlr`, `.wk1`, `.wk3`, `.wk4`, `.123`
- **Old binary presentations:** `.ppt`, `.pps`, `.pot`

Legacy binary files display an inline notice (*"Only the text came out of this file. The original file is kept."*) and set `textOnly: true` in `CraftWorksImport.read()`.

---

## Standalone Modules (Vendorable by SynCraft & Other Apps)

- `js/craftworks-import.js` — `window.CraftWorksImport` (`v: 1`): zero-dependency format importer, bomb-safe ZIP reader (`unzip`), and strict HTML sanitizer (`cleanHtml`).
- `js/craftworks-formula.js` — `window.CraftWorksFormula`: pure-JS spreadsheet formula evaluator (`=SUM`, `=AVG`, `=MIN`, `=MAX`, `=COUNT`, `=IF`, `#CYCLE` loop guard).
- `js/craftworks-present.js` — `window.CraftWorksPresent`: standalone fullscreen slide presenter (`open(slides, { start, onClose, theme })`).

---

## Run Locally & Test

Zero build step — open through any static web server (Apache, Nginx, or `python -m http.server 8000`) and visit `index.html`.

Run the unit tests (requires Node 18+):

```bash
npm test
```

## License

MIT — see [LICENSE](LICENSE).
