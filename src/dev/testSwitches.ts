import { getPretendToday, setPretendToday, useToday } from '../lib/clock';
import { useJourneySlow, writeJourneySlow } from '../screens/journeys/sceneMotionDev';
import { useStackClouds, writeStackClouds } from '../staircase/cloudsSetting';
import { useStackCovers, writeStackCovers } from '../staircase/coverSetting';
import { useStackForeground, writeStackForeground } from '../staircase/foregroundSetting';
import { useStackGap, writeStackGap } from '../staircase/gapSetting';
import { useStackGround, writeStackGround } from '../staircase/groundSetting';
import { useStackShapes, writeStackShapes } from '../staircase/shapeSetting';
import { useStackSky, writeStackSky } from '../staircase/skySetting';
import { useStackSlow, writeStackSlow } from '../staircase/slowSetting';

/**
 * How many of the developer tools' switches change the real app on this device now: a pretend date,
 * pretend slow frames (journeys, Bookstack), and each Bookstack layer that's off. Settings says so.
 */
export function useTestSwitches(): number {
  // Follows a change of the pretend date.
  useToday();
  const pretend = getPretendToday() !== null;
  const layers = [useStackCovers(), useStackGap(), useStackShapes(), useStackSky(), useStackGround(), useStackClouds(), useStackForeground()];
  return [pretend, useJourneySlow(), useStackSlow(), ...layers.map((on) => !on)].filter(Boolean).length;
}

/** Everything as a family's device has it: the real date, no pretend slowness, every layer on. */
export function turnOffTestSwitches(): void {
  setPretendToday(null);
  writeJourneySlow(false);
  writeStackSlow(false);
  for (const write of [writeStackCovers, writeStackGap, writeStackShapes, writeStackSky, writeStackGround, writeStackClouds, writeStackForeground]) write(true);
}
