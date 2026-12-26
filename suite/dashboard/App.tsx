// Transcript Cutter: the menu runs in the order of the work, and opens on the script.
import { AudioIcon, DownloadIcon, FileTextIcon, ImageIcon, LayersIcon, Pages, RunPanel, SettingsIcon, StatusDot, useApprovals, useSuite, VideoIcon } from '@halfdesk/dashboard';
import { DropFootage } from './components/add';
import { DeskProvider } from './components/desk';
import { PlayerProvider } from './components/player';
import { Style } from './components/style';
import { Exports } from './pages/Exports';
import { Footage } from './pages/Footage';
import { Frame } from './pages/Frame';
import { Recipes } from './pages/Recipes';
import { ScriptPage } from './pages/Script';
import { Settings } from './pages/Settings';
import { Sound } from './pages/Sound';

export default function App() {
  const name = useSuite().data?.name ?? '';
  const waiting = (useApprovals().data ?? []).some((a) => a.type === 'gate');
  return (
    <DeskProvider>
      <PlayerProvider>
        <Style />
        <Pages layout="sidebar" initial="script" header={{ title: name }} pages={[
          { id: 'footage', title: 'Footage', icon: <VideoIcon />, content: <Footage />, badge: waiting ? <StatusDot tone="waiting" /> : undefined },
          { id: 'script', title: 'Script', icon: <FileTextIcon />, content: <ScriptPage /> },
          { id: 'frame', title: 'Frame', icon: <ImageIcon />, content: <Frame /> },
          { id: 'sound', title: 'Sound', icon: <AudioIcon />, content: <Sound /> },
          { id: 'exports', title: 'Exports', icon: <DownloadIcon />, content: <Exports /> },
          { id: 'recipes', title: 'Recipes', icon: <LayersIcon />, content: <Recipes /> },
          { id: 'settings', title: 'Settings', icon: <SettingsIcon />, group: 'secondary', content: <Settings /> },
        ]} />
        <DropFootage />
        <RunPanel labels={{ 'import-clip': 'Adding the footage', 'export-clip': 'Making the file', 'check-sound': 'Cleaning the sound', 'run-batch': 'Working through the batch', transcribe: 'Writing down the words', 'delete-clip': 'Deleting the clip', 'transcribe-cloud': 'Sending the sound' }} />
      </PlayerProvider>
    </DeskProvider>
  );
}
