import { isVibeBalanceVisible } from './types/vibe-balance';
import { VibeBalanceContent } from './contents/vibe-balance-content';
import { MarketContent } from './contents/market-content';
import { Cache, Type, Tag } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Popup } from './popup';
import type { GeneralOptions } from './types/options';
import './style.css';

export class LicenseWidget
{
	#cache = new Cache.MemoryCache();
	static #instance: LicenseWidget;

	constructor()
	{
		EventEmitter.subscribe(
			EventEmitter.GLOBAL_TARGET,
			'BX.Intranet.ImplementationSection:stateChanged',
			(event) => {
				const implementationSection = event.getData()?.implementationSection;
				if (Type.isPlainObject(implementationSection))
				{
					this.#updateImplementationSection(implementationSection);
				}
			},
		);
	}

	static getInstance(): LicenseWidget
	{
		if (!this.#instance)
		{
			this.#instance = new this();
		}

		return this.#instance;
	}

	show(): void
	{
		this.#getPopup().show();
	}

	setOptions(options: GeneralOptions): LicenseWidget
	{
		this.#cache.set('options', options);

		return this;
	}

	getOptions(): GeneralOptions
	{
		return this.#cache.get('options', {});
	}

	#updateImplementationSection(implementationSection: Object): void
	{
		const options = this.getOptions();
		const implementationSectionOptions = {
			...options.data?.implementationSection,
			...implementationSection,
		};
		this.#cache.set('options', {
			...options,
			data: {
				...options.data,
				implementationSection: implementationSectionOptions,
			},
		});

		const popup = this.#cache.get('popup', null);
		popup?.updateImplementationSection(implementationSectionOptions);
	}

	#getPopup(): Popup
	{
		return this.#cache.remember('popup', () => {
			return new Popup({
				target: this.getOptions().buttonWrapper,
				loader: this.getOptions().loader,
				content: {
					...this.getOptions().data,
				},
			});
		});
	}
}

export function renderLicenseBilling(options: Object): HTMLElement
{
	const content: Array<HTMLElement> = [];
	if (options.market?.isAvailable === true)
	{
		content.push(new MarketContent({ ...options.market, isSmall: false }).getLayout());
	}
	if (isVibeBalanceVisible(options.vibeBalance))
	{
		content.push(new VibeBalanceContent(options.vibeBalance).getLayout());
	}

	return Tag.render`<div>${content}</div>`;
}
