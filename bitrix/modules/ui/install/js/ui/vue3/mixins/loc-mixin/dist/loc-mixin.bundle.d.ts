/* eslint-disable */
declare global {
	namespace BX.Vue3.Mixins {
		const locMixin: {
			methods: {
				loc(name: string, replacements?: {
					[key: string]: string;
				}): string;
			};
		};
	}
}

export {};
