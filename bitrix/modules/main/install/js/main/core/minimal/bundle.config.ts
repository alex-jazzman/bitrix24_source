import { regeneratorGlobal, reloadGuard } from '../build/plugins';

export default {
	input: './src/main.core.minimal.ts',
	output: './dist/main.core.minimal.bundle.js',
	namespace: 'BX',
	adjustConfigPhp: false,
	browserslist: true,
	transformClasses: [
		'EventEmitter',
		'BaseEvent',
		'OrderedArray',
	],
	plugins: [regeneratorGlobal(), reloadGuard()],
};
