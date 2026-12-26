# Credits

## ffmpeg-skill

- **Source:** [kajisho5/ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill), version 4.40.44, commit
  [`6e452fe4f3f1d15787a02c061e4a7736bf1fa2b6`](https://github.com/kajisho5/ffmpeg-skill/tree/6e452fe4f3f1d15787a02c061e4a7736bf1fa2b6)
- **Licence:** MIT, one licence for the whole repository. Text: [THIRD_PARTY_LICENSES/ffmpeg-skill-MIT.txt](THIRD_PARTY_LICENSES/ffmpeg-skill-MIT.txt)
- **Copyright line:** Copyright (c) 2026 kajisho5
- **What was used:** its method and its numbers, adapted into this suite's own Node scripts and skills. That is: the order
  of an edit and the check after it, the platform table (frames, limits, loudness, safe zones), the pause, filler and
  threshold rules, the evening of the voice (high-pass, de-esser,
  compressor), two-pass loudness with a second try when the encoder adds peaks, the rule that
  room sound is never raised, and what a skill should leave to the person. None of its Python files ships here.
- **What isn't from it:** taking the room noise out for Medium and Strong. That is this suite's own code (`suite/lib/clean.mjs`).

**Creator:** Shogo Kajiyama. Public contacts:

| Where | Contact | Found on |
|---|---|---|
| GitHub | [@kajisho5](https://github.com/kajisho5) | the repository |
| Website | https://seventh-well.com/ | [GitHub profile](https://github.com/kajisho5) |
| X | [@kebura_P](https://x.com/kebura_P) | [GitHub profile](https://github.com/kajisho5) |
| LinkedIn | [in/seventhwell](https://www.linkedin.com/in/seventhwell) | [GitHub profile](https://github.com/kajisho5) |
| Sponsor page | https://github.com/sponsors/kajisho5 | [the project's site](https://kajisho5.github.io/ffmpeg-skill/) |
| Email | none published | |

## The sample

The scripts, the people and the drawings are made up for this suite (`dev/make-sample.mjs`). The voices are the ones built
into FFmpeg's flite filter ([Flite](http://www.festvox.org/flite/), Carnegie Mellon University). No real person is in it.
