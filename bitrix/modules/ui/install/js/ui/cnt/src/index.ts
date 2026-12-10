import 'ui.fonts.opensans';
import Counter, { type CounterOptions } from './cnt';
import CounterColor, { type CounterColorValue } from './cnt-color';
import CounterSize, { type CounterSizeValue } from './cnt-size';
import { type CounterStyleValue } from './cnt-style';

export type {
	CounterOptions,
	CounterColorValue,
	CounterSizeValue,
	CounterStyleValue,
};

export { CounterStyle } from './cnt-style';

export {
	Counter,
	CounterColor,
	CounterSize,
};
