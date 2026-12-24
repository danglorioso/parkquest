"use client";

import { defaultDistanceUnit, type DistanceUnit } from "@parkquest/types";
import { browserSetting } from "@/lib/browserSetting.client";

// Miles or kilometers for every distance on the site, with feet or meters for
// elevation (Settings › Appearance › Distance), as in the app. Kept in this
// browser; until it's picked, it follows the browser's language region (US
// and UK → miles, most other places → kilometers). Miles while rendering on
// the server. Formatters are in @parkquest/types (distance.ts).

const setting = browserSetting<DistanceUnit>("pq-distance-unit", ["mi", "km"], defaultDistanceUnit, "mi");

export const useDistanceUnit = setting.use;
export const setDistanceUnit = setting.set;
