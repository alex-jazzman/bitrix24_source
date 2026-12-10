import { Page, Type } from 'main.core';
import type { MainToolPickerState, MainToolSelection } from '../../model/picker/types';
import { MainToolService } from '../../infrastructure/service/main-tool';

export class MainToolPickerController
{
	#state: MainToolPickerState;

	constructor(state: MainToolPickerState)
	{
		this.#state = state;
	}

	async apply(selection: MainToolSelection): Promise<string>
	{
		const { presetId, applyForAll } = selection ?? {};
		const preset = this.#state.availablePresets.find((item) => item.id === presetId);
		if (
			!Type.isStringFilled(presetId)
			|| !Type.isBoolean(applyForAll)
			|| !preset
			|| (applyForAll && (!this.#state.canManageAll || !preset.canApplyForAll))
			|| (!applyForAll && !this.#state.canChangePersonal && !this.#state.canManageAll)
		)
		{
			throw Object.assign(new Error('Invalid main tool selection.'), {
				errors: [{ code: 'MAIN_TOOL_INVALID_ARGUMENT' }],
			});
		}

		const response = await MainToolService.apply({ presetId, applyForAll });
		if (!Type.isStringFilled(response?.data?.url))
		{
			throw new Error('Missing main tool URL.');
		}

		return response.data.url;
	}

	navigate(url: string): void
	{
		if (url === document.location.pathname + document.location.search)
		{
			document.location.reload();
		}
		else
		{
			Page.redirect(url);
		}
	}
}
