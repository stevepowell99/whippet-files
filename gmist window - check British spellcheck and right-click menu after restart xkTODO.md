# gmist window: check the British spellcheck and right-click menu after a Whippet restart

- Shipped 16 December 2026 in `ffd51fd` (`main.js`): gmist windows set `en-GB` spellchecker language and a `context-menu` handler. Not run: Whippet was not restarted.
- Check once Whippet has restarted (Steve restarts it; never restart it for him):
  - type "colour" and "color" in a local gmist file: only "color" is underlined
  - right-click a misspelled word: suggestions and "Add to dictionary"; right-click in plain text: cut, copy, paste
- If `en-GB` is not among `session.availableSpellCheckerLanguages`, the code falls back and logs a warning: look in the Whippet log for it, and the fix then needs the dictionary downloaded.
- Delete this file once seen working.
