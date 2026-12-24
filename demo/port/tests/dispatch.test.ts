import { dispatch } from '../src/harbor/dispatch';
import { parseClock } from '../src/shared/time';
import { check, equal } from './harness';

const party = { pier: 'North Quay', size: 2 };
const morning = parseClock('05:30');

equal('fog keeps people in the hall', dispatch(party, morning, 100).kind, 'wait');

const clear = dispatch(party, morning, 6_000);
check('a clear morning sends them to a berth', clear.kind === 'board' && clear.berth === 'N1');
check('the message names the berth', clear.message.includes('berth N1'));
