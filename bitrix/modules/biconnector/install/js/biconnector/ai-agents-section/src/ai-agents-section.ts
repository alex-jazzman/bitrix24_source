import { Dom, Event, Loc, Type } from 'main.core';
import { FeaturePromoter } from 'ui.info-helper';
import { Center as NotificationCenter, type ActionOptions, type Balloon } from 'ui.notification';

import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';

import {
	Availability,
	LaunchState,
	Severity,
	StatusAction,
	getStatusPresentation,
	resolveErrorState,
	resolveRefusalState,
	type AvailabilityParams,
} from './model/launch-state';
import { PanelOutcome, RightPanel } from './infrastructure/right-panel/right-panel';
import { ScenarioLaunch } from './infrastructure/service/scenario-launch/scenario-launch';

const CARD_ACTIVE_CLASS = '--active';

const CHAT_URL = '/online/?IM_DIALOG=chat';

// One notification follows the whole launch: every next message replaces the one before it.
const NOTIFICATION_ID = 'biconnector-ai-agents-launch';
const NOTIFICATION_POSITION = 'top-right';
const NOTICE_HIDE_MS = 4000;
const ERROR_HIDE_MS = 8000;

const Selector = Object.freeze({
	Card: '[data-role="card"]',
});

const ANALYTICS_CATEGORY = 'ai_agents';
const ANALYTICS_SECTION = 'ai_agents_section';
const ANALYTICS_EVENT = 'card_click';
const AnalyticsType = Object.freeze({
	Available: 'available',
	LowTariff: 'low_tariff',
});

const getMessage = (phraseId: string): string => {
	return Loc.getMessage(phraseId) as string;
};

type AnalyticsData = Parameters<typeof ApacheSupersetAnalytics.sendAnalytics>[2];

export type AiAgentsSectionParams = {
	containerId: string,
	cardIds: string[],
	availability: AvailabilityParams,
};

export class AiAgentsSection
{
	#container: HTMLElement;
	#availability: AvailabilityParams;
	#rightPanel: RightPanel;
	#launchService: ScenarioLaunch = new ScenarioLaunch();

	#cards: HTMLElement[] = [];
	#notifiedState: string | null = null;

	#isLaunching: boolean = false;
	#lastCard: HTMLElement | null = null;
	#releaseActiveCard: (() => void) | null = null;

	constructor(container: HTMLElement, params: AiAgentsSectionParams, rightPanel: RightPanel)
	{
		this.#container = container;
		this.#availability = params.availability;
		this.#rightPanel = rightPanel;
		this.#cards = [...container.querySelectorAll<HTMLElement>(Selector.Card)];

		Event.bind(this.#container, 'click', this.#handleClick);
		// The chat panel outlives the slider frame of the section.
		Event.bind(window, 'pagehide', this.#releaseCollapse);
	}

	static init(
		params: AiAgentsSectionParams,
		rightPanel: RightPanel = new RightPanel(),
	): AiAgentsSection | null
	{
		const container = document.getElementById(params?.containerId ?? '');
		if (!Type.isElementNode(container) || !Type.isArrayFilled(params.cardIds))
		{
			return null;
		}

		return new AiAgentsSection(container, params, rightPanel);
	}

	destroy(): void
	{
		Event.unbind(this.#container, 'click', this.#handleClick);
		Event.unbind(window, 'pagehide', this.#releaseCollapse);

		this.#releaseCollapse();
	}

	#handleClick = (event: MouseEvent): void => {
		const target = event.target as HTMLElement | null;
		const card = (target?.closest(Selector.Card) ?? null) as HTMLElement | null;
		if (!Type.isElementNode(card) || this.#isLaunching)
		{
			return;
		}

		const cardId = card.dataset.cardId ?? '';
		if (!Type.isStringFilled(cardId))
		{
			return;
		}

		// Track presses before local refusals, which send no request.
		this.#sendCardClick(cardId);

		void this.#launch(cardId, card);
	};

	async #launch(cardId: string, card: HTMLElement): Promise<void>
	{
		const refusal = resolveRefusalState(this.#availability.state);
		if (refusal !== null)
		{
			this.#showStatus(refusal, this.#availability.limitCode ?? '');

			return;
		}

		if (!this.#rightPanel.hasSurface())
		{
			this.#showStatus(LaunchState.LaunchNoSurface);

			return;
		}

		this.#startPending(card);

		try
		{
			this.#rightPanel.preload();

			const answer = await this.#launchService.launch(cardId);
			if (answer === null)
			{
				this.#showStatus(LaunchState.LaunchTimeout);

				return;
			}

			if (Type.isStringFilled(answer.errorCode) || answer.chatId <= 0)
			{
				this.#showStatus(resolveErrorState(answer.errorCode), answer.limitCode);

				return;
			}

			const outcome = await this.#rightPanel.show(answer.chatId);
			if (outcome !== PanelOutcome.Shown)
			{
				this.#showStatus(LaunchState.LaunchPanelFailed, '', answer.chatId);

				return;
			}

			this.#markActive(card);

			// BitrixGPT handles errors after the chat opens.
			this.#showStatus(LaunchState.LaunchStarted);
		}
		catch
		{
			this.#showStatus(LaunchState.LaunchFailed);
		}
		finally
		{
			this.#stopPending();
		}
	}

	#releaseCollapse = (): void => {
		this.#releaseActiveCard?.();
		this.#releaseActiveCard = null;
	};

	/** The card stays marked while its chat is open in the right panel. */
	#markActive(card: HTMLElement): void
	{
		this.#releaseActiveCard?.();
		this.#cards.forEach((item: HTMLElement): void => {
			Dom.removeClass(item, CARD_ACTIVE_CLASS);
		});

		Dom.addClass(card, CARD_ACTIVE_CLASS);

		const release = this.#rightPanel.onCollapse((): void => {
			Dom.removeClass(card, CARD_ACTIVE_CLASS);
			this.#releaseActiveCard = null;
		});
		this.#releaseActiveCard = (): void => {
			release();
			Dom.removeClass(card, CARD_ACTIVE_CLASS);
		};
	}

	#startPending(card: HTMLElement): void
	{
		this.#isLaunching = true;
		this.#lastCard = card;
		this.#tellLaunching(card);

		this.#showStatus(LaunchState.LaunchStarting);
	}

	#stopPending(): void
	{
		this.#isLaunching = false;
		this.#tellLaunching(null);
		this.#dropStartingNotice();
	}

	#dropStartingNotice(): void
	{
		if (this.#notifiedState === LaunchState.LaunchStarting)
		{
			NotificationCenter.getBalloonById(NOTIFICATION_ID)?.close();
			this.#notifiedState = null;
		}
	}

	/** aria-disabled keeps the launching card focusable. */
	#tellLaunching(card: HTMLElement | null): void
	{
		this.#cards.forEach((item: HTMLElement): void => {
			Dom.attr(item, 'aria-disabled', card === null ? null : 'true');
			Dom.attr(item, 'aria-busy', item === card ? 'true' : null);
		});
	}

	#showStatus(state: string, limitCode: string = '', chatId: number = 0): void
	{
		const presentation = getStatusPresentation(state);
		if (presentation === null)
		{
			return;
		}

		this.#notifyStatus(state, presentation.phraseId, presentation.action, presentation.severity, chatId);
		this.#offerTariff(state, limitCode);
	}

	#offerTariff(state: string, limitCode: string): void
	{
		if (state === LaunchState.RefusalTariff && Type.isStringFilled(limitCode))
		{
			new FeaturePromoter({ code: limitCode }).show();
		}
	}

	/** The message of the launch in the corner of the screen, with the retry or the chat link as its action. */
	#notifyStatus(state: string, phraseId: string, action: string, severity: string, chatId: number): void
	{
		const actions: ActionOptions[] = [];
		if (action === StatusAction.Retry)
		{
			actions.push({
				title: getMessage('BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_RETRY'),
				testId: StatusAction.Retry,
				events: {
					click: (event: Event, balloon: Balloon): void => {
						balloon.close();
						this.#retry();
					},
				},
			});
		}
		else if (action === StatusAction.ChatLink && chatId > 0)
		{
			actions.push({
				title: getMessage('BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_CHAT_LINK'),
				href: `${CHAT_URL}${chatId}`,
				testId: StatusAction.ChatLink,
			});
		}

		NotificationCenter.notify({
			id: NOTIFICATION_ID,
			content: getMessage(phraseId),
			position: NOTIFICATION_POSITION,
			autoHideDelay: severity === Severity.Error ? ERROR_HIDE_MS : NOTICE_HIDE_MS,
			actions: actions.length > 0 ? actions : null,
			testId: state,
			useAirDesign: true,
		});
		this.#notifiedState = state;
	}

	#retry(): void
	{
		const card = this.#lastCard;
		if (card === null || this.#isLaunching)
		{
			return;
		}

		const cardId = card.dataset.cardId ?? '';
		if (!Type.isStringFilled(cardId))
		{
			return;
		}

		this.#sendCardClick(cardId);

		void this.#launch(cardId, card);
	}

	#sendCardClick(cardId: string): void
	{
		const data = {
			c_section: ANALYTICS_SECTION,
			c_element: cardId,
			type: this.#availability.state === Availability.Tariff
				? AnalyticsType.LowTariff
				: AnalyticsType.Available,
		} as AnalyticsData;

		ApacheSupersetAnalytics.sendAnalytics(ANALYTICS_CATEGORY, ANALYTICS_EVENT, data);
	}
}
