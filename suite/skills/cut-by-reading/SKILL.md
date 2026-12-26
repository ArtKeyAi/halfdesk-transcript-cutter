---
name: cut-by-reading
description: Cut footage by its transcript. Use for a rough cut, a shorter version, taking out repeats, false starts, fillers, pauses or tangents, or bringing something back.
---

# Cut by reading

The transcript is the timeline. You take sentences out by number; the picture and the sound follow, on whole frames.

## In this order

1. **Read it all first**: `review-cut` with the clip and the cut. It lists every sentence as `in`, `part` or `cut`, with
   its time, what is said twice, the fillers left, and joins that land close to a word.
2. **The mechanical pass**: `tidy`. It drops fillers and the earlier of two takes, and shortens pauses. Set `pacing` only
   when asked: `natural` shortens pauses of 0.6 s and more to 0.4 s, `snappy` shortens those of 0.35 s to 0.2 s, `leave`
   touches none. Both numbers keep half the pause on each side, so no word is clipped.
3. **The judgement pass**: `strike` with `mode: cut` and a `why`, in one call per reason. Look for:
   - a false start: a sentence left hanging, then begun again;
   - a tangent: take it out and the sentence after still follows the one before;
   - the same point made twice in different words: keep the clearer one;
   - an opening that only clears its throat.
4. **Read the cut again** with `review-cut`, only the lines that are in, from top to bottom. Each must follow the last.
   A pronoun whose noun you struck, or a "so" that answers nothing, means bring something back (`mode: restore`).
5. **Report** the running time, what went and why, and the joins to listen to.

## A shorter version

Start with `new-cut`, so the long one stays. Choose one idea that stands alone: a claim and its proof, a problem and its
fix, a step with its result. Keep its first sentence strong and its last sentence finished. Strike the rest. Don't reach
the length by making pauses `snappy` alone, and never by speeding speech up.

Loud isn't the same as interesting. You choose from meaning; if the person has a different highlight in mind, theirs wins.

## When there are no words

With no transcript, each stretch of speech is one piece without text. `tidy` with `retakes: false` and `fillers: false`
still tightens the pauses. Don't guess what is said. Footage where nobody speaks comes in two-second pieces.

## Pitfalls

- Two takes that look the same can differ in one word that matters. Read both; when the first is the fuller one, use
  `strike` on the second and don't run `tidy` with `retakes`.
- "Uh" inside a quotation, a name or a joke may be meant. Say which you left.
- A join marked close to a word may clip it. It isn't an error: name it so the person listens.
