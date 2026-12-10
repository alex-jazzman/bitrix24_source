export type InputModalityValue = 'keyboard' | 'pointer' | 'unknown';

const MODALITIES: Set<string> = new Set(['keyboard', 'pointer']);

/**
 * The way of input of the user: the value FocusMonitor of ui.a11y keeps on the root of the document.
 */
export const InputModality = {
	get(): InputModalityValue
	{
		const modality = document.documentElement.dataset.inputModality;

		return MODALITIES.has(modality) ? modality : 'unknown';
	},
};
