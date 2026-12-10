import { paramBagFlowStrip, regeneratorGlobal, reloadGuard, selfImport } from './build/plugins';

export default {
	input: './src/core.ts',
	output: './core.js',
	namespace: 'BX',
	adjustConfigPhp: false,
	protected: true,
	browserslist: true,
	transformClasses: [
		'EventEmitter',
		'BaseEvent',
		'OrderedArray',
		'ParamBag',
	],
	treeshake: {
		moduleSideEffects: (id: string) => {
			return id.includes('/internal/bx')
				|| id.includes('/legacy/')
				|| id.includes('/internal/polyfill')
				|| id.includes('/polyfill/core/lib/')
				|| id.includes('/fixfontsize/dist/fixfontsize.bundle.js')
			;
		},
	},
	plugins: [selfImport('src/internal/self-import.ts'), regeneratorGlobal(), paramBagFlowStrip(), reloadGuard()],
	rebuild: [
		'main.core.minimal',
		'main.core.promise',
		'main.core.ajax',
	],
};
