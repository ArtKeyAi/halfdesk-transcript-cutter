import { ActionButton, Page, Parameters, Schedules, Section } from '@halfdesk/dashboard';

export function Settings() {
  return (
    <Page title="Settings" description="How a new cut starts, and what this computer can do.">
      <Section title="How new cuts start" description="A cut you already have keeps its own choices."><Parameters /></Section>
      <Section title="This computer" description="Importing and exporting use FFmpeg. A speech engine is only needed to write transcripts here."><div><ActionButton name="check-desk">Check this computer</ActionButton></div></Section>
      <Section title="The sample" description="Three made-up workshop clips to try things on."><div className="flex flex-wrap items-start gap-2"><ActionButton name="add-sample">Add the sample</ActionButton><ActionButton name="remove-sample">Remove the sample</ActionButton></div></Section>
      <Section title="On a timetable" description="These run on their own once you turn them on in the app."><Schedules /></Section>
    </Page>
  );
}
