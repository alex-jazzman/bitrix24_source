import { Runtime, Type } from 'main.core';

/**
 * The fields of the preview are the fields of the executor form of `bizproc.setup-template`, and the
 * preview is opened by an action of its own - so the extension is fetched on that action and not with
 * every settings form. `Runtime.loadExtension` caches, so a second open costs nothing.
 */
const EXTENSION: string = 'bizproc.setup-template';

export type SetupTemplateApi = {
	/** Chain of controls the executor form renders one field by. */
	FormElement: Record<string, unknown>,
	isPickerOpenKey: (event: KeyboardEvent) => boolean,
	PICKER_ROW_SELECTOR: string,
};

let api: SetupTemplateApi | null = null;
let loading: Promise<SetupTemplateApi> | null = null;

export function loadSetupTemplate(): Promise<SetupTemplateApi>
{
	if (api !== null)
	{
		return Promise.resolve(api);
	}

	if (loading === null)
	{
		loading = Runtime.loadExtension(EXTENSION)
			.then((exports: unknown) => {
				const candidate = exports as Partial<SetupTemplateApi> | null;
				if (
					!Type.isObjectLike(candidate?.FormElement)
					|| !Type.isFunction(candidate?.isPickerOpenKey)
					|| !Type.isStringFilled(candidate?.PICKER_ROW_SELECTOR)
				)
				{
					throw new Error(`TaskNodeActivity: ${EXTENSION} is missing the fields of the executor form`);
				}

				const loaded = candidate as SetupTemplateApi;
				api = loaded;

				return loaded;
			})
			.catch((error: Error) => {
				loading = null;

				throw error;
			});
	}

	return loading;
}

/** Filled in only after the load resolved: nothing but the preview draws the fields. */
export function getSetupTemplate(): SetupTemplateApi | null
{
	return api;
}
