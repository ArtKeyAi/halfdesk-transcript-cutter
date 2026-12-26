---
name: captions
description: Get captions right. Use for misheard words and names in a transcript, how captions look, where they sit, and captions as a file.
---

# Captions

Captions come from the clip's transcript, placed on the cut. A platform's own buttons cover part of the frame, and the
export keeps captions clear of them.

| Platform | Covered at the top | bottom | left | right |
|---|---|---|---|---|
| Shorts | 15% | 22% | 5% | 15% |
| Reels | 13% | 22% | 6% | 17% |
| TikTok | 12.5% | 22% | 6% | 17% |
| YouTube, LinkedIn, X | 5% | 5% | 5% | 5% |

## The spelling pass

The transcript is `clips/<slug>/words.json`: `words` is a list of `{ "t": word, "s": start, "e": end }`.

1. Read it as sentences. Look for names, products, trade words, numbers and homophones that make no sense where they are.
2. Change only the `t` of a word that was clearly misheard. Keep every time, the count and the order: the captions and
   the cut are tied to them. Keep the punctuation at a word's end; it decides where sentences and lines break.
3. Take the spelling of names from "About you" or from the person, never from a guess.
4. Report each change as before and after, then the ones you weren't sure of, unchanged.

Never reword, shorten or tidy what was said, not even to make it fit: a long line is set smaller by the export.

## Looks

`word by word` shows the line and lights each word as it is said; `clean` shows whole lines; `none` burns nothing in.
Every export has an `.srt` beside it, so captions can also be uploaded and switched off by the viewer. The person sets
the look on the Frame page. A script with letters this computer has no font for shows boxes: look at the export's sheet.
