// BT-245: opens a ladder's own board on the gauntlet whiteboard, playing or over.

import { ladderBoardUrl } from '@/lib/dayLinks';

export function LadderBoardLink({ id, className = '' }: { id: string; className?: string }) {
  return (
    <a className={`shrink-0 whitespace-nowrap rounded px-1.5 font-semibold text-indigo-200 hover:bg-indigo-600/30 ${className}`} href={ladderBoardUrl(id)} target="_blank" rel="noopener noreferrer" title="This ladder's board on the whiteboard" data-testid="ladder-board" onClick={(e) => e.stopPropagation()}>
      Board
    </a>
  );
}
