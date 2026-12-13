# Languages (English, Russian)

## 1. Purpose
The whole interface in English or Russian, switched at any time, per device.

## 2. Concepts
| Word | Meaning |
|---|---|
| Message | One UI text with a key, like `tab.goals`. |
| Catalog | One JSON file per language: `src/i18n/en.json`, `src/i18n/ru.json`. |
| Library catalog | Russian skill names, done-when and reasons, route texts: `src/i18n/ru.library.json`. English lives in the library code. |

## 3. Data
- Keys are flat, dotted, grouped by screen (`gate.*`, `goals.*`, `formulate.*`...).
- Placeholders: `{name}`, `{n}`... replaced as text (never HTML).
- Counted texts use plural keys: `key.one`, `key.few`, `key.many`, `key.other`
  (`Intl.PluralRules`; English uses `one` and `other`).
- A missing Russian text falls back to English; a missing English text shows the key, and a test fails.

## 4. Lifecycle
English is the default. The choice is stored on this device only (`opsLang`); the HTML `lang`
attribute follows it. Dates are formatted for the chosen language.

## 5. Measures
`en.json` and `ru.json` must have the same keys (checked by a test).

## 6. Screens
An EN / RU switch in the header and on the sign-in screen.

## 7. Persistence
This device only; what people type on the board is never translated.

## 8. Acceptance
- Switching to RU changes tab names without a reload and keeps the choice in `opsLang`.
- Every key in `en.json` exists in `ru.json` and the other way round.

## 9. Later
More languages: add a catalog and a button.
