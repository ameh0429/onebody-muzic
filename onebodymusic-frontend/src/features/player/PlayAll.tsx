import { Play, Shuffle } from 'lucide-react';
import { usePlayer } from './PlayerProvider';

export function PlayAll({ songIds, showShuffle = false }: { songIds: string[]; showShuffle?: boolean }) {
  const player = usePlayer();
  function playShuffled() {
    const shuffled = [...songIds];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex]!, shuffled[index]!];
    }
    player.playQueue(shuffled);
  }
  return <div className="play-all-actions">
    <button className="btn" disabled={!songIds.length || player.busy} onClick={() => player.playQueue(songIds)}><Play size={18}/>Play all</button>
    {showShuffle && <button className="btn" disabled={!songIds.length || player.busy} onClick={playShuffled}><Shuffle size={18}/>Shuffle</button>}
  </div>;
}
