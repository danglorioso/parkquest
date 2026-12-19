import { defaultDistanceUnit, type DistanceUnit } from '@parkquest/types';
import { deviceSetting, phoneLocale } from '@/lib/deviceSetting';

// Miles or kilometers for every distance in the app, with feet or meters for
// elevation (Settings › Preferences › Distance). Kept on the phone; until
// it's picked, it follows the phone's region (US and UK → miles, most other
// places → kilometers). Formatters are in @parkquest/types (distance.ts).

const setting = deviceSetting<DistanceUnit>('pq-distance-unit', ['mi', 'km'], () => defaultDistanceUnit(phoneLocale()));

export const useDistanceUnit = setting.use;
export const setDistanceUnit = setting.set;
