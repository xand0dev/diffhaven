import { parseClock } from '../src/shared/time';
import { nextFerry } from '../src/transit/ferry';
import { check, equal } from './harness';

const early = nextFerry('North Quay', parseClock('05:30'));
equal('the first boat is the Alma', early?.sailing.vessel, 'Alma');

const closing = nextFerry('North Quay', parseClock('05:40'));
check('a closing gate sends people to the next boat', closing?.sailing.vessel === 'Tern');

equal('an unknown pier has no boats', nextFerry('Nowhere', 0), null);
