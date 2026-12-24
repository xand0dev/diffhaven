import { hasRoomFor, seatsLeft } from '../src/transit/capacity';
import { sailings } from '../src/transit/timetable';
import { check } from './harness';

for (const sailing of sailings) {
  const left = seatsLeft(sailing);
  check(`${sailing.vessel} has a whole number of seats`, Number.isInteger(left) && left >= 0);
  check('the last seat can be taken', left === 0 || hasRoomFor(sailing, left));
  check('one more cannot', !hasRoomFor(sailing, left + 1));
}
