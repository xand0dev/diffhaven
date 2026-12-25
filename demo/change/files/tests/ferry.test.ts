import { parseClock } from '../src/shared/time';
import { nextFerry } from '../src/transit/ferry';
import { check, equal } from './harness';

const WORKDAY = 40;
const NEW_YEAR = 1;

const early = nextFerry('North Quay', parseClock('05:30'), WORKDAY);
equal('the first boat is the Alma', early?.sailing.vessel, 'Alma');

const closing = nextFerry('North Quay', parseClock('05:40'), WORKDAY);
check('a closing gate sends people to the next boat', closing?.sailing.vessel === 'Tern');

equal('an unknown pier has no boats', nextFerry('Nowhere', 0, WORKDAY), null);

const holiday = nextFerry('North Quay', parseClock('05:30'), NEW_YEAR);
check('nobody sails before nine on a holiday', holiday === null || holiday.sailing.departs >= parseClock('09:00'));
