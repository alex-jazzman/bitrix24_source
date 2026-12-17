import { Reflection } from 'main.core';
import 'ui.fonts.opensans';
import 'ui.design-tokens.air';

import ProgressRound, { type ProgressRoundOptions } from './progressround';
import ProgressRoundColor from './progressround-color';
import ProgressRoundStatus from './progressround-status';

import './css/style.css';
import './css/air.css';

export { ProgressRound, ProgressRoundColor, ProgressRoundStatus };
export type { ProgressRoundOptions };

const UI = Reflection.namespace('BX.UI') as Record<string, unknown>;

/** @deprecated use BX.UI.ProgressRound or import { ProgressRound } from 'ui.progressround' */
UI.Progressround = ProgressRound;
