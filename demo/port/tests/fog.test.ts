import { fogSignal, isSafeToSail } from '../src/signals/fog';
import { hornPattern } from '../src/signals/horn';
import { check, equal } from './harness';

equal('a clear morning', fogSignal(8_000), 'clear');
equal('a grey one', fogSignal(1_200), 'haze');
check('nothing sails blind', !isSafeToSail(150));
equal('the horn speaks twice when closed', hornPattern(150).length, 2);
