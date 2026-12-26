# Test report

**Halfdesk app 0.1.6**, **halfdesk CLI 0.1.2**. Linux with FFmpeg 6.1.1, and Windows 11 with FFmpeg 8.0. The suite was called
something else until 1.1.0.

| # | Check | Result |
|---|---|---|
| 1 | Unit and action tests, `npm test` | Pass: 72 of 72 |
| 2 | `halfdesk validate` | Pass: 0 errors, 1 warning, explained below |
| 3 | Numbers checked another way | Pass, list below |
| 4 | Every page on demo, empty and worst data, light and dark, 1440 and 900 wide (`dev/check-pages.mjs`) | Pass: 84 of 84 page views: no thrown error, nothing too wide, no NaN or undefined |
| 4 | Every control driven like a person (`dev/check-controls.mjs`) | Pass: 54 of 54 |
| 4 | Dev log | Pass: no new errors. Two old entries are from a missing-file read fixed early on |
| 4 | An hour of speech: 9,000 words, long German, Arabic, Japanese, emoji, HTML and caption codes, reduced motion | Pass: a strike shows in 0.14 s |
| 5 | Ungated actions with `halfdesk run` | Pass: 13 of 14. `transcribe` has no speech engine here and says what to do; see the next row |
| 5 | `transcribe` with a real faster-whisper (model small, on this computer) | Pass: 56 words in 6 sentences |
| 5 | Gated actions, `transcribe-cloud` and `delete-clip` | Pass: both stop with exit code 4. Their logic is tested against a local fake server and a scratch folder |
| 6 | The real app: import review, setup with real answers, first win, every page, video and sound playing, export, import, sound fix | Pass, on a clean copy with no data, as a new person gets it |
| 6 | Setup answers took effect | Pass: YouTube, Snappy, Clean and Medium were in `preferences.md`, on the export button and in the next imported clip's cut |
| 6 | Skip setup | Pass: every page on an empty desk says what it is for, and the sample opens from there |
| 6 | A gated action in the app | Pass: it waited on Footage, and the clip's files were still there. Nothing was approved |
| 7 | One real workflow | Pass: **Make a rough cut ran in the app** on the agent it found on this machine. No sign-in was made. Result below |
| 8 | Windows 11 and real camera footage, in the installed app | Pass, see below |

## Windows 11 and real footage, 24 December 2026

Halfdesk 0.1.6, FFmpeg 8.0, faster-whisper 1.2.1, an RTX 3050 without CUDA libraries. In the installed app, with real mouse events.

| What | Result |
|---|---|
| Import of the packed 1.0.0, setup, the sample, every page | Pass |
| Play, hear the joins, cut words by dragging, undo, bring back, move the frame | Pass |
| Fix the sound (8 s) and export for Reels (16 s) | Pass, 9 of 9 checks |
| **Make a rough cut** with a real agent (Claude) | Pass in 49 s: 0:53.4 to 0:47.5, each strike with its reason |
| File names with spaces, accents, Arabic and signs, and a very long one | Pass |
| Files left locked, or left in the temp folder, after an export | None |
| A real phone clip with no sound, 478×850 at 60 fps | Pass, 8 of 8 checks |
| A Spanish interview filmed upright on a phone, 39 s | Pass: 121 words, 9 of 9 checks |
| An English press interview in a noisy room, 56 s | Pass: 11 ums and uhs out, -24.0 to -14.0 LUFS, 9 of 9 checks. The finished file, transcribed again, says what the cut says |

Fixed on the way: transcripts failed on a computer with an NVIDIA card and no CUDA libraries; footage dropped on the desk only
landed in the inbox; a voice in a noisy room was called "nobody speaks", with no way to add words from the page; the Whisper
test used the real Whisper on Windows and fetched its model; popups had no room around their text.

In 1.0.3, after the first person tried it:

- **Clean-up now takes the room out.** FFmpeg's noise filter hardly touched these two rooms, and Strong brought the noise closer
  to the voice. How far the voice stands above the pauses, in dB, over the first 30 s:

  | | As recorded | Medium, 1.0.2 | Strong, 1.0.2 | Medium, 1.0.3 | Strong, 1.0.3 |
  |---|---|---|---|---|---|
  | Press interview | 5.1 | 4.7 | 2.3 | 12.5 | 15.9 |
  | Phone interview | 8.1 | 8.3 | 5.1 | 16.4 | 20.5 |

  Whisper heard the same 84 words in the press interview before and after, on Medium and on Strong. In the Spanish one, 9 and 8
  of 90 words came out differently, and 5 on Light, which removes no noise.
- Picking a level does the work. Before, it only changed a setting, and nothing said so.
- A new cut asks for its name and opens by itself. Before, the page stayed on the old one. Cuts can be renamed, and a line says
  which one is being edited. Tried with real clicks in a separate copy of the app.

In 1.0.4:

- **The crop is always in reach.** The window was only there on Crop, with nothing saying so, and a tall clip had none at all: it
  was cut from its middle. It now moves both ways and zooms to 300%, and Blurred sides and Black bars offer the way back.
  `npm test` checks by colour that the file shows the window that was set.
- **One file from three pages.** Script, Frame and Sound show what each puts into the export and whether it changed since, and
  a finished file lists what went into it. Tried with real clicks in a separate copy, at 1440 and 1000 pixels wide.

The two interviews are from Wikimedia Commons (Manuel Gonzales, CC BY-SA 4.0; Biswarup Ganguly, CC BY 3.0). They aren't in this
project.

In 1.1.0:

- **The name is Transcript Cutter.** An installed copy keeps its folder, clips and cuts when it updates; only the name changes.
- The film and the pictures show today's pages, with the made-up workshop sample.

## The real workflow

The agent read the cut, ran the tidy action, and struck the greeting with the reason "A greeting; line 2 opens stronger".
The cut went from 0:48.6 to 0:36.9. The line struck by hand before the run stayed struck, with no reason added to it.

## Numbers checked another way

- Pause and strike arithmetic against values worked out by hand; frames in an export counted by ffprobe (90 for a 3.0 s cut).
- The right moments are in the export: brightness read at five times from footage that flips black and white each second.
- Loudness in a row against a separate FFmpeg measurement of the finished file, within 0.15 LUFS.
- Speech starts against FFmpeg's own silence detector, within 0.06 s.
- The EDL's last timecode equals the cut's frame count.
- Extremes: an empty cut reads 0:00.0, times never round up, silence reads as not measured rather than -70.

## The one warning

`ElevenLabs has an official MCP server with sign-in, but the suite only offers a key.` The action uploads a sound file from
this computer from a script, with the key. Offering a sign-in the action doesn't use would mislead people.

## Found and fixed

- Runs that changed the same cut at the same moment could lose each other's work: of eight strikes started together, two
  vanished, though each said it was done. A cut is now read, changed and saved as one step, and all eight stay, checked by
  `npm test`. One limit is left: a change made on the page in the same instant as an agent's can still replace it.
- Words clipped by short pauses: speech engines end words up to 0.15 s early. Words now reach the edges of their sound.
- Tidy changed a cut's pauses to the preference without being asked. It now keeps the cut's own.
- Before-and-after and transcripts didn't refresh on the dev page after a run.
- Wide clips were squashed in the detail sheet; the sheet also covered the approval it had just started.
- Newly added footage took the page away from the clip being cut.
- A crop at the far right of odd-sized footage reached one pixel outside the picture.
- Setup choices read as ids ("tiktok"); they now read as names.
- Captions left a single word alone on screen; sentences are now shared out evenly.
- Making the preview took five times as long as it needed to.

## Known limits

- The app's file picker takes files up to 200 MB. Bigger footage is copied into the inbox folder by hand; the Footage page
  opens it.
- Playing the cut jumps between parts of a preview, so a join can hold for a moment that isn't in the exported file.
- One window position is used for the whole cut; it doesn't follow someone who moves.
- Caption fonts are the computer's own. A script with no font shows boxes.
- If the person and an agent change the same cut in the same half second, the later save wins. Undo brings the other back.
- Length and size limits are as of 2026-10-30, from the skill's table. They are shown as advice.
- The package is 14.6 MB, nearly all of it the sample.
