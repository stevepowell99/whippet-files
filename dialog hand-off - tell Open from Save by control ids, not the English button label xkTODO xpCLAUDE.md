# Dialog hand-off: tell Open from Save by control ids, not the English button label

- **Defect:** `dialogKind` in `file-dialog-handoff.js` calls a dialog Open only when button 1 reads "Open" (English)
  - On a non-English Windows ("Ouvrir", "Öffnen") every Open dialog becomes `other`: filled in, never pressed
  - Breaks the hub rule "No English-only code that reads text"
- **Fix:** decide by structure, as the Select Folder case already does
  - file-name `Edit` id 1148 in a `ComboBox` → open
  - id 1001 in a `ComboBox` (under `FloatNotifySink`) → save, never pressed
  - id 1152 directly in the dialog → folder
- **Decision for Steve first:** structure cannot see a relabelled Open button
  - Apps relabel it ("Insert" in Office, "Attach", "Upload"); today those are only filled in
  - By structure they would be pressed, so a picked file is inserted or attached at once
  - Recommendation: accept that; it is what the pick means, and none of those presses overwrites anything
- **Check:** `node test/manual-file-dialog.cjs` (it runs on a hidden desktop, so it can run without asking), plus a relabelled Open case added to it
