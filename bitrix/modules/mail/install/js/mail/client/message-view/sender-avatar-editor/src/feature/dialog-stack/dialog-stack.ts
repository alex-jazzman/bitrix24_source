import { Runtime } from 'main.core';

type ButtonExports = typeof import('ui.vue3.components.button');
type TypographyExports = typeof import('ui.system.typography.vue');

// The controls of the popup: loaded when it opens, not with the avatar shown in every letter.
export type DialogStack = {
	Button: ButtonExports['Button'];
	AirButtonStyle: ButtonExports['AirButtonStyle'];
	ButtonSize: ButtonExports['ButtonSize'];
	TextSm: TypographyExports['TextSm'];
	TextXs: TypographyExports['TextXs'];
};

type ExtensionLoader = (...extensions: string[]) => Promise<DialogStack>;

export function createDialogStackLoader(
	loadExtensions: ExtensionLoader = (...extensions) => {
		return Runtime.loadExtension(...extensions) as unknown as Promise<DialogStack>;
	},
): () => Promise<DialogStack>
{
	let stackPromise: Promise<DialogStack> | null = null;

	return (): Promise<DialogStack> => {
		if (!stackPromise)
		{
			const loading = loadExtensions('ui.vue3.components.button', 'ui.system.typography.vue');
			// A failed load is not remembered: the next opening tries again.
			loading.catch(() => {
				if (stackPromise === loading)
				{
					stackPromise = null;
				}
			});
			stackPromise = loading;
		}

		return stackPromise;
	};
}

export const loadDialogStack = createDialogStackLoader();
