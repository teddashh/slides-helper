# 簡報小幫手 design

The app is an editorial workspace. Warm paper, ink, and a restrained vermilion accent frame the slide. Template themes change the slide, not the interface.

- App background #F5F2EB, surface #FFFEFA, text #242624, muted #676B65, accent #AE392A.
- Display: Georgia, Noto Serif TC, serif. Controls: system-ui, sans-serif. No remote fonts.
- Space: 4, 8, 12, 16, 24, 32, 48 px. Radius: 4 px. Rules: 1 px #D7D7CD.
- Body 16 px; secondary 14 px; headings 24–32 px. Slide text scales within its 16:9 frame.
- One primary action per area. Visible keyboard focus. Touch targets 44 px.
- Check 390, 768, and 1440 px widths. No horizontal page overflow.
- Themes are defined in templates/themes.json. Covers are decorative; text stays editable and never gets baked into a background image.
