import { formatClock, minutesUntil, parseClock } from '../src/shared/time';
import { sailings, sailingsFrom } from '../src/transit/timetable';
import { check, equal } from './harness';

equal('a clock survives the round trip', formatClock(parseClock('06:05')), '06:05');
equal('waiting through midnight', minutesUntil(parseClock('23:50'), parseClock('00:10')), 20);

const times = sailings.map((sailing) => sailing.departs);
check('sailings are sorted', times.every((time, i) => i === 0 || (times[i - 1] ?? 0) <= time));
check('every pier has a way out', sailings.every((sailing) => sailingsFrom(sailing.to).length > 0));
