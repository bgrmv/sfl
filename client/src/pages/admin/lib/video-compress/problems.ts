import type { CompressProblem } from './messages';

/** What the page says after the name of the file. */
export const PROBLEMS: Record<CompressProblem, string> = {
  unreadable: 'it is damaged or not a video',
  codec:
    'this browser cannot read it: try another browser, or compress it with the script',
  encoder: 'this browser cannot compress it: try Chrome or Edge',
  absent: 'this browser cannot compress videos: try Chrome or Edge',
  broken: 'compressing broke off: try again, or compress it with the script',
};
