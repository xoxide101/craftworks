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

## Embeddable Plugin SDK (`js/craftworks-plugin.js`)

Drop CraftWorks into any other web app (SynCraft, FoodCraft, MoneyCraft, FileCraft, NetCraft, FlowCraft) with one script:

```html
<script src="../craftworks/js/craftworks-plugin.js"></script>
<script>
  CraftWorksPlugin.openModal({
    mode: 'word', // 'word' | 'sheet' | 'graph' | 'notepad' | 'slides' | 'image' | 'viewer'
    title: 'Project Notes',
    doc: { html: '<h1>Hello from Host App</h1>' },
    onSave(updatedDoc) {
      console.log('Saved document:', updatedDoc);
    }
  });
</script>
```

Open `plugin-demo.html` to test both Modal and Inline embedded modes.

---

## Run Locally

Zero build step — open through any static web server (Apache, Nginx, or `python -m http.server 8000`) and visit `index.html`.
