---
name: export-and-check
description: Make a cut into files for Shorts, Reels, TikTok, YouTube, LinkedIn, X or a podcast, fix the sound, and read the checks. Use for exporting, delivering, loudness, framing and batches.
---

# Export and check

1. **Before**: `review-cut`. If everything is struck or a line reads wrong, say so and stop.
2. **Sound**: `check-sound` for the platform. It answers with the loudness before and after.
3. **Export**: `export-clip` with `platforms`, such as `reels, youtube`. It never replaces an earlier file.
4. **Read the row** in `exports`: `status`, `checks`, and `problem` when there is one.
5. **Look**: beside each file is a `.jpg` of six moments. If you can see pictures, open it: is a face or the hands cut off
   by the crop, does a caption sit on a face? Report what you see; the person decides. If you can't, say the picture
   wasn't looked at.

## What each platform gets

| Platform | Frame | Frame rate | Longest | Loudness |
|---|---|---|---|---|
| Shorts | 1080×1920 | 30 | 3:00 | -14 LUFS |
| Reels | 1080×1920 | 30 | 1:30 | -14 LUFS |
| TikTok | 1080×1920 | 30 | 10:00 | -14 LUFS |
| YouTube | 1920×1080 | the footage's own | 12 h | -14 LUFS |
| LinkedIn | 1080×1080 | 30 | 10:00 | -14 LUFS |
| X | 1280×720 | 30 | 2:20 | -14 LUFS |
| Podcast | sound only | | | -16 LUFS |

True peak stays under -1 dBTP everywhere. The longest length and largest size are advice as of 2026-10-30: platforms
change them, so a file over one is `worth a look`, not broken.

## When a check fails

- **Fix what is only format** by exporting again. **Never change the content to pass a check**: a length over the limit
  needs a shorter cut, and that is the person's choice. Offer `short-version`.
- **Loudness** off after a fix usually means one very loud sound among quiet speech. Say where, and offer `medium` or
  `strong` clean-up.
- **Quiet room sound** (-40 LUFS or lower) is left alone on purpose. Offer music or a voice-over instead.
- **Cropping** wide footage to a tall frame keeps under a third of its width; the person can move the window any way and
  zoom it on the Frame page. When nobody has set it, say it is in the middle, and offer Blurred sides, which keeps the
  whole picture.

## Many clips

A recipe is a row in `recipes`; a job is a row in `batch` with the clip, the recipe's name and the cut. Add the rows,
then `run-batch`. One clip failing doesn't stop the others: read each row's `result`.

## Handing over

`handoff` writes an EDL that Premiere, Resolve and Avid open against the original file, the captions as SRT, and the
script. The EDL carries the cuts only, not the framing, captions or sound.
