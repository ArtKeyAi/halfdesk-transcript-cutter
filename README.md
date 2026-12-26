# Transcript Cutter

[![A line is struck out of a transcript and the video gets shorter; then the crop for every platform, and one checked file](video/out/transcript-cutter.webp)](video/out/transcript-cutter.mp4)

**[Watch the film](video/out/transcript-cutter.mp4)** (40 seconds, silent). How it was made: [video/README.md](video/README.md).

An AI Suite for [Halfdesk](https://halfdesk.io): cut the footage you already have by reading it. The transcript is the
timeline. Strike a sentence and it leaves the video, squeeze a pause and the gap closes, press play and hear the cut before
anything is rendered. Then frame it, fix its sound and make the file each platform wants. Everything runs on your computer
with FFmpeg.

![The Script page: every word on its own piece of the waveform](docs/screenshots/01-script.png)

## What it does

- **Script.** The recording set as a page. Every word stands on its piece of the waveform and every pause is as wide as it
  is long. Drag over words and press Delete; drag a pause; strike a line. The strip along the top is the finished video at a
  fixed scale, so it gets shorter as you cut. Play skips what is out, and **Hear the joins** plays only the places where two
  parts meet.
- **Said twice.** When a line was recorded again, both takes are tied together in the margin. Hear both, keep one.
- **Footage.** Every clip as a picture you run the pointer along.
- **One file.** A strip on Script, Frame and Sound says what each puts into the export, and whether it has changed since.
- **Frame.** Drag one window, in any direction and as close as you like, and see what Shorts, Reels, TikTok, YouTube, LinkedIn
  and X each keep, with the app's own buttons drawn over it.
- **Sound.** Pick how much to clean, and it is done: the room goes down behind the voice. Before and after on one chart and
  under one play button.
- **Exports.** Each file is read back and measured: frame, codec, running time, loudness, peaks, black picture.
- **Recipes.** Do one clip the way you like, then the rest in a batch, at night if you want.

| | |
|---|---|
| ![Choosing words](docs/screenshots/02-choosing-words.png) | ![Frame, and what each platform keeps](docs/screenshots/03-frame.png) |
| ![Sound](docs/screenshots/04-sound.png) | ![Checks of an export](docs/screenshots/05-export-checks.png) |
| ![Footage](docs/screenshots/06-footage.png) | ![Dark](docs/screenshots/07-script-dark.png) |

The clips in the pictures are the made-up sample. Why the first page is what it is: [docs/IDEAS.md](docs/IDEAS.md).

## Setting it up

The app asks a few things in one short chat: your business (for the spelling of names), what you want done, and four
choices that each change something real: the platform exports go to, how pauses feel, how captions look, and how much voices
are cleaned up. Then **Open a sample clip** puts three made-up workshop clips on the desk, with nothing installed and no key.

![Setup, in the Halfdesk app](docs/screenshots/08-setup.png)

You need:

- **FFmpeg**, for your own footage: `brew install ffmpeg`, `winget install Gyan.FFmpeg` or `sudo apt install ffmpeg`.
- **A transcript**, if you want words rather than pauses. Any of: an SRT, VTT or word-timed JSON file; a Whisper on this
  computer (`pip install faster-whisper`, OpenAI's `whisper`, or whisper.cpp with a model; faster-whisper fetches its own model once, 486 MB for the usual one); or ElevenLabs with your key,
  which costs money and asks you every time. With none of them you still cut by the stretches of speech.

Two things always wait for your approval: deleting a clip, and sending sound to ElevenLabs. Nothing is ever posted.

## What came from the skill

The method is [ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) 4.40 by Shogo Kajiyama (MIT): the order of an edit,
measuring what was written, the platform table with its safe zones, the pause, filler and voice clean-up settings, two-pass
loudness, and what to leave to the person. The suite has its own code and doesn't run or include ffmpeg-skill.
See [CREDITS.md](CREDITS.md).

## What was added

- Cutting by transcript with live playback, on whole frames, with undo; several cuts of one clip
- Retakes found from the words, joins you can hear on their own, and a mark on joins cut close to a word
- A person's choices that an agent can't undo, and a reason beside everything an agent takes out
- One window for every platform's frame; a step closer at joins; captions previewed as they'll be burned
- Before and after for sound; a history of measured exports, with a note when the cut has changed since
- Recipes, a batch that shares its work between two runs, and a nightly run you can switch on
- An EDL, SRT and script for Premiere, Resolve or Avid
- Word times put back on their sound, because speech engines start and end words early

Not carried over from the skill: overlays, green screen, multicam, stabilising, music beds, HDR delivery and its other
special tools.

## Running this project

```bash
npm install
npm run dev          # the dashboard on a local page, with the sample
npm test             # 72 tests; they need FFmpeg
npx halfdesk validate
npx halfdesk open    # in the Halfdesk app
npm run pack         # dist/transcript-cutter-1.1.0.dsuite
```

`dev/` holds what made the sample and the page checks. What was tested, and how: [docs/REPORT.md](docs/REPORT.md).

## Licence

Apache-2.0, ArtKey AI. The licences of what it builds on are in [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).
