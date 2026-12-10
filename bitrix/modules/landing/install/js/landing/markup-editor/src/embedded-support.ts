import { Type } from 'main.core';

type SupportError = {
	code?: string,
	feature?: string,
};

type EmbeddedEditor = {
	write?: unknown,
	discard?: unknown,
	getState?: () => unknown,
};

const FEATURE_IGNORED = 'feature-ignored';
// the names without which the retouch editor keeps its own chrome and history
const REQUIRED_FEATURES = ['history', 'chrome'];

/**
 * The features of the mount for the embedded mode: no chrome, no history and nothing that lives in them.
 * The selection stays on: the chat of the sites takes it.
 */
export const EMBEDDED_FEATURES = Object.freeze({
	aiChat: false,
	filePicker: false,
	about: false,
	history: false,
	chrome: false,
});

/**
 * Tells whether the mounted retouch editor runs in the embedded mode. An older package of the SDK skips
 * the unknown names of the features (onError feature-ignored during the mount) and keeps its chrome,
 * so the support is checked on the editor that got ready.
 */
export class EmbeddedSupport
{
	#ignoredRequired: boolean = false;

	/**
	 * @returns Whether the error is taken: feature-ignored is a fact of the support, not a message for the user.
	 */
	noteError(error: SupportError): boolean
	{
		if (!Type.isObject(error) || error.code !== FEATURE_IGNORED)
		{
			return false;
		}

		if (REQUIRED_FEATURES.includes(String(error.feature)))
		{
			this.#ignoredRequired = true;
		}

		return true;
	}

	async check(editor: unknown): Promise<boolean>
	{
		if (this.#ignoredRequired || !Type.isObject(editor))
		{
			return false;
		}

		const { write, discard, getState } = editor as EmbeddedEditor;
		if (!Type.isFunction(write) || !Type.isFunction(discard) || !Type.isFunction(getState))
		{
			return false;
		}

		try
		{
			const state: unknown = await (editor as EmbeddedEditor).getState!();
			const features: unknown = Type.isObject(state) ? (state as { features?: unknown }).features : null;
			if (!Type.isObject(features))
			{
				return false;
			}

			return REQUIRED_FEATURES.every((name) => (features as Record<string, unknown>)[name] === false);
		}
		catch
		{
			return false;
		}
	}
}
