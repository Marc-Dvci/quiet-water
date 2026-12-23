// Every sentence the wearer reads. Nothing here ever calls the water safe or clear: the Lens only knows where
// the watcher has looked.

import { OutlineProblem } from "./Pool";

export interface Words {
  title: string;
  detail: string;
  /** A small third line for what to do next, or "". */
  hint: string;
}

export const words = (title: string, detail = "", hint = ""): Words => ({ title, detail, hint });

/** "6.4 s" under ten seconds, "34 s" above. */
export function secs(s: number): string {
  const tenths = Math.round(s * 10) / 10;
  return tenths < 10 ? `${tenths.toFixed(1)} s` : `${Math.round(s)} s`;
}

/** "6 min 20 s", "2 min", or "40 s" under a minute. Rounded like `secs`, so a gap never reads longer than the watch. */
export function minSecs(s: number): string {
  const total = Math.round(s);
  const m = Math.floor(total / 60);
  const r = total % 60;
  if (m === 0) return `${r} s`;
  return r === 0 ? `${m} min` : `${m} min ${r} s`;
}

export const SETUP = {
  title: "Pinch each corner of the pool",
  corner: (n: number) => `Corner ${n} of 4. Stand where you will watch from.`,
  hint: "Face a corner, then pinch",
  problems: {
    count: "Four corners are needed",
    "short-side": "Two corners are too close",
    "not-convex": "One corner sits inside the others",
    small: "That pool is too small",
    large: "That pool is too large",
  } as Record<OutlineProblem, string>,
  again: "Pinch the four corners again.",
};

export const MENU = {
  title: (size: string) => `Pool outlined: ${size}`,
  detail: "Practise spotting trouble first, or start your watch.",
};

export const DRILL = {
  roundTitle: (round: number, rounds: number) => `Practice, round ${round} of ${rounds}`,
  firstDetail: "Pinch anyone who needs help.",
  laterDetail: "Look for the quiet one.",
  playingTitle: "Playing",
  playingDetail: "Splashing and moving about. Keep watching.",
  foundTitle: (s: number) => `Found after ${secs(s)}`,
  foundDetail: "Helping them to the edge.",
  revealTitle: "Here",
  revealDetail: (s: number) => `Quiet for ${secs(s)}. No splash, no shout.`,
  missedTitle: (s: number) => `Not found in ${secs(s)}`,
  lookedSplashing: (s: number) => `For ${secs(s)} of it you were watching the splashing.`,
  lookedAtThem: (s: number) => `You looked right at them for ${secs(s)}.`,
  lookedElsewhere: (s: number) => `For ${secs(s)} of it you were looking at other water.`,
  next: "Pinch to go on",
  lessonTitle: "Drowning is quiet",
  lessonDetail: "Upright, head back, mouth at the water. They can't wave or call out.",
  resultsFaster: "Faster every round",
  resultsTitle: (rounds: number) => `${rounds} rounds`,
  roundLabel: (round: number) => `Round ${round}`,
  notFound: "not found",
};

export const WATCH = {
  startTitle: "On watch",
  startDetail: "Water you haven't looked at for 10 s gets marked.",
  handOverTitle: (min: number) => `${min} minutes on watch`,
  handOverDetail: "Hand over to the next watcher.",
  summaryTitle: (s: number) => `Watched for ${minSecs(s)}`,
  summaryLongest: (s: number, place: string) => `Longest any water went unseen: ${secs(s)}, ${place}.`,
  summaryNone: "No water went 10 s unseen.",
};

export const BUTTONS = {
  practise: "Practise spotting",
  watch: "Start watch",
  redo: "Outline again",
  again: "Practise again",
  end: "End watch",
};
