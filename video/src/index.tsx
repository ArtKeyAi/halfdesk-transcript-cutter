import { Composition, registerRoot } from 'remotion';
import { Film, LENGTH } from './Film';
import { Loop, LOOP } from './Loop';
registerRoot(() => (
  <>
    <Composition id="Main" component={Film} width={1920} height={1080} fps={30} durationInFrames={LENGTH} />
    <Composition id="Loop" component={Loop} width={1280} height={800} fps={30} durationInFrames={LOOP} />
  </>
));
