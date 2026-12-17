import { Event, Loc } from 'main.core';

import { type RawCard } from '../model/web-contract';
import { validateCards } from '../infrastructure/service/card-mapper';
import { DevScenarioService, type DevScenario } from '../infrastructure/service/dev-scenario-service';

export type DevViewer = {
	show(): void;
	close(): void;
};

export type DevViewerOptions = {
	section: 'dev';
	initiator: HTMLElement;
	allTypes: boolean;
	shareDisabled: boolean;
	devUseRawWelcome?: boolean;
};

export type DevScenariosOptions = {
	cards: RawCard[];
	userButton: HTMLButtonElement;
	developerButton: HTMLButtonElement;
	emptyButton: HTMLButtonElement;
	scenarioUrl: string;
	loadScenario?: (scenario: DevScenario) => Promise<unknown>;
	createViewer: (cards: RawCard[], options: DevViewerOptions) => DevViewer;
};

export class DevScenarios
{
	#options: DevScenariosOptions;
	#loadScenario: (scenario: DevScenario) => Promise<unknown>;
	#viewer: DevViewer | null = null;
	#pending = false;
	#destroyed = false;

	constructor(options: DevScenariosOptions)
	{
		this.#options = options;
		const service = new DevScenarioService(options.scenarioUrl);
		this.#loadScenario = options.loadScenario ?? ((scenario) => service.load(scenario));
		this.#options.userButton.textContent = Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_DEV_USER') ?? '';
		this.#options.developerButton.textContent = Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_DEV_ALL') ?? '';
		this.#options.emptyButton.textContent = Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_DEV_EMPTY') ?? '';
		Event.bind(options.userButton, 'click', this.#handleUserClick);
		Event.bind(options.developerButton, 'click', this.#handleDeveloperClick);
		Event.bind(options.emptyButton, 'click', this.#handleEmptyClick);
	}

	async startUser(): Promise<void>
	{
		await this.#start(this.#options.userButton, null);
	}

	async startAll(): Promise<void>
	{
		await this.#start(this.#options.developerButton, 'all');
	}

	async startEmpty(): Promise<void>
	{
		await this.#start(this.#options.emptyButton, 'empty');
	}

	destroy(): void
	{
		this.#destroyed = true;
		Event.unbind(this.#options.userButton, 'click', this.#handleUserClick);
		Event.unbind(this.#options.developerButton, 'click', this.#handleDeveloperClick);
		Event.unbind(this.#options.emptyButton, 'click', this.#handleEmptyClick);
		this.#viewer?.close();
		this.#viewer = null;
		this.#setPending(false);
	}

	async #start(initiator: HTMLButtonElement, scenario: DevScenario | null): Promise<void>
	{
		if (this.#pending || this.#destroyed)
		{
			return;
		}

		this.#setPending(true);
		try
		{
			this.#viewer?.close();
			this.#viewer = null;
			const cards = scenario === null ? this.#options.cards : await this.#loadScenario(scenario);
			validateCards(cards);
			if (this.#destroyed || cards.length === 0)
			{
				return;
			}

			this.#viewer = this.#options.createViewer(cards, {
				section: 'dev',
				initiator,
				allTypes: scenario === 'all',
				shareDisabled: scenario !== null,
				devUseRawWelcome: scenario === 'all',
			});
			this.#viewer.show();
		}
		catch (error)
		{
			console.error(error);
		}
		finally
		{
			this.#setPending(false);
		}
	}

	#setPending(pending: boolean): void
	{
		this.#pending = pending;
		for (const button of [this.#options.userButton, this.#options.developerButton, this.#options.emptyButton])
		{
			button.disabled = pending;
			if (pending)
			{
				button.setAttribute('aria-busy', 'true');
			}
			else
			{
				button.removeAttribute('aria-busy');
			}
		}
	}

	#handleUserClick = (): void => {
		void this.startUser();
	};

	#handleEmptyClick = (): void => {
		void this.startEmpty();
	};

	#handleDeveloperClick = (): void => {
		void this.startAll();
	};
}
