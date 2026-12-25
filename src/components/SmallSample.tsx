import { SMALL_SAMPLE } from '@/lib/analytics';

/** BT-65: the hover text of a faded row. */
export const SMALL_TITLE = `Small sample: fewer than ${SMALL_SAMPLE} settled bets, too few to read as a finding`;

export function SmallMark({ title = SMALL_TITLE }: { title?: string }) {
  return (
    // drawn by CSS, so the cell's text stays the number alone
    <span className="ml-1 cursor-help text-[10px] text-amber-300/70 after:content-['◔']" title={title} aria-label="small sample" data-testid="small-sample" />
  );
}
