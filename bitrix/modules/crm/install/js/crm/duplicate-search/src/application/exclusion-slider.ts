import { Loc } from 'main.core';
import { SidePanel } from 'main.sidepanel';

import { searchService } from '../infrastructure/service/search/search';

export type ExclusionSliderParams = {
	entityTypeId: number,
	onClosed?: () => void,
	onRestricted: (message: string) => void,
};

export class ExclusionSlider
{
	#sliderId: string | null = null;
	#destroyed = false;
	#opening: Promise<void> | null = null;
	readonly #params: ExclusionSliderParams;

	constructor(params: ExclusionSliderParams)
	{
		this.#params = params;
	}

	open(): Promise<void>
	{
		if (!this.#opening)
		{
			this.#opening = this.#open().finally(() => {
				this.#opening = null;
			});
		}

		return this.#opening ?? Promise.resolve();
	}

	async #open(): Promise<void>
	{
		try
		{
			const { url } = await searchService.getExclusionGridUrl(this.#params.entityTypeId);
			if (this.#destroyed)
			{
				return;
			}
			this.#sliderId = url;
			SidePanel.Instance.open(url, {
				width: 900,
				cacheable: false,
				events: { onCloseComplete: (): void => this.#params.onClosed?.() },
			});
		}
		catch
		{
			this.#params.onRestricted(Loc.getMessage('CRM_DUPLICATE_SEARCH_ERROR_ACCESS_DENIED') ?? '');
			this.#params.onClosed?.();
		}
	}

	isOpen(): boolean
	{
		return !this.#destroyed && (this.#opening !== null || (this.#sliderId !== null
			&& (SidePanel.Instance.getSlider(this.#sliderId)?.isOpen() ?? false)));
	}

	close(): void
	{
		if (this.#sliderId)
		{
			SidePanel.Instance.getSlider(this.#sliderId)?.close();
		}
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.close();
	}
}
