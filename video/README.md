# The film of Transcript Cutter

`out/transcript-cutter.mp4`: silent, 1920×1080, 30 fps, 40 seconds. `out/transcript-cutter.webp` is a short moving picture cut from it,
and `out/poster.png` its last frame.

The film is one take on a timeline. It opens on a line as it was said, a pen strikes the first try and the "um", and the strip
that is left runs under everything. Each job is a pause in that strip that opens until the real screen fills the frame.

Everything on the screens is the real suite with its own made-up sample. The words, the waveform, the cuts and the running times in the
strip are worked out by the suite's own cutting code (`capture/data.mjs`). The pointer is drawn from where the mouse
was while recording. The setup chat is stills of the Halfdesk app 0.1.6.

## Render it

```bash
npm install
npx remotion render src/index.tsx Main out/transcript-cutter.mp4 --muted --crf 17 --image-format png
```

The moving picture is the composition `Loop`, turned into WebP:

```bash
npx remotion render src/index.tsx Loop loop.mp4 --muted --crf 12
ffmpeg -i loop.mp4 -vf fps=10 -c:v libwebp_anim -quality 74 -compression_level 6 -preset text -loop 0 out/transcript-cutter.webp
```

Add `--browser-executable=<path>` to use a Chrome Headless Shell that is already there.

## Record the screens again

`capture/` has the scripts as they were used. `rec.mjs` drives the page of `npx halfdesk dev` on a clock of its own and takes one
picture per frame, so nothing is dropped; `script.mjs`, `frame.mjs`, `export.mjs` and `result.mjs` are the takes, in that order.
`setup.mjs` drives the app over CDP on port 9333. They write to `rec/` in the folder they are run from.

## Licences

**Remotion has its own licence**: free for individuals and for companies of up to 3 employees; larger companies need a
company licence. See [remotion.dev/license](https://www.remotion.dev/license). It is used only here, never in `suite/`.

The Inter font in `public/` is under the SIL Open Font License 1.1 (`public/inter-LICENSE.txt`).
