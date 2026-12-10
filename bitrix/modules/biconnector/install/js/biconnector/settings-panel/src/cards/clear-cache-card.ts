import { Dom, Tag, Event, Loc } from 'main.core';
import { Button, AirButtonStyle, ButtonSize, ButtonState } from 'ui.buttons';
import { Countdown } from 'ui.countdown';
import { FocusHint } from 'biconnector.focus-hint';
import { LiveAnnouncer } from 'ui.a11y';
import { resolveErrorHtml } from 'biconnector.error-message';
import { CollapsibleCard } from '../card/collapsible-card';
import { CardHint } from '../card/card-hint';
import { SettingsApi } from '../api/settings-api';
import { type ClearCacheData, type CardConstructorOptions } from '../types';

declare const BX: any;

type ClearCacheState = 'ready' | 'waiting-cache' | 'running';

const DESCRIPTION_ID = 'biconnector-settings-clear-cache-time-left';

export class ClearCacheCard
{
	#card: CollapsibleCard;
	#button: Button | null = null;
	#state: ClearCacheState;
	#timeout: number;
	#minutesLeft: number = 0;
	#description: HTMLElement | null = null;
	#hint: FocusHint | null = null;

	constructor(data: ClearCacheData, options: CardConstructorOptions = {})
	{
		this.#state = data.canClearCache ? 'ready' : 'waiting-cache';
		this.#timeout = data.clearCacheTimeout ?? 0;

		this.#card = new CollapsibleCard({
			id: 'clear-cache',
			title: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_TITLE') ?? '',
			iconClass: '--o-refresh',
			collapsed: options.collapsed,
		});
	}

	getLayout(): HTMLElement
	{
		const layout = this.#card.getLayout();
		const content = this.#card.getContentContainer();

		const hint = new CardHint({
			text: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_HINT') ?? '',
			link: {
				text: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LINK_MORE') ?? '',
				helpCode: '21000502',
			},
		});

		Dom.append(hint.getLayout(), content);

		this.#button = new Button({
			text: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_BUTTON') ?? '',
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE_ACCENT_2,
			size: ButtonSize.SMALL,
			icon: 'o-refresh',
			dataset: { testid: 'biconnector-settings-clear-cache-btn' },
			onclick: () => {
				void this.#clearCache();
			},
		} as any);

		const description: HTMLElement = Tag.render`<visually-hidden id="${DESCRIPTION_ID}"></visually-hidden>`;
		this.#description = description;

		const buttonContainer: HTMLElement = Tag.render`
			<div class="biconnector-settings-card__action-row"></div>
		`;
		this.#button.renderTo(buttonContainer);
		Dom.append(description, buttonContainer);
		Dom.append(buttonContainer, content);

		this.#setState(this.#state);
		if (this.#state === 'waiting-cache')
		{
			this.#initCountdown();
		}

		this.#initButtonHint();

		return layout;
	}

	#setState(state: ClearCacheState): void
	{
		this.#state = state;
		if (!this.#button)
		{
			return;
		}

		const node = this.#button.getContainer();
		this.#setButtonSpinning(state === 'running');

		if (state !== 'waiting-cache')
		{
			this.#minutesLeft = 0;
			if (this.#description)
			{
				this.#description.textContent = '';
			}
		}

		if (state === 'ready')
		{
			this.#button.setState(null);
			Dom.attr(node, { 'aria-disabled': null, 'aria-describedby': null, 'aria-busy': null });
			this.#hideHint();

			return;
		}

		if (state === 'running')
		{
			Dom.attr(node, { 'aria-disabled': 'true', 'aria-busy': 'true', 'aria-describedby': null });

			return;
		}

		this.#button.setState(ButtonState.DISABLED);
		Dom.attr(node, { 'aria-disabled': 'true', 'aria-busy': null });
		this.#updateMinutes();
	}

	#updateMinutes(): void
	{
		const minutes = this.#timeout > 0 ? Math.ceil(this.#timeout / 60) : 0;
		if (minutes === this.#minutesLeft || !this.#button || !this.#description)
		{
			return;
		}

		this.#minutesLeft = minutes;
		const node = this.#button.getContainer();
		if (minutes > 0 && this.#state === 'waiting-cache')
		{
			this.#description.textContent = this.#getMinutesText(minutes);
			Dom.attr(node, 'aria-describedby', DESCRIPTION_ID);
		}
		else
		{
			this.#description.textContent = '';
			Dom.attr(node, 'aria-describedby', null);
		}
	}

	#getMinutesText(minutes: number): string
	{
		return Loc.getMessagePlural(
			'BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_HINT_TIME_LEFT',
			minutes,
			{ '#COUNT#': String(minutes) },
		) ?? '';
	}

	#initButtonHint(): void
	{
		if (!this.#button)
		{
			return;
		}

		const node = this.#button.getContainer();
		node.setAttribute('data-hint-no-icon', '');
		this.#hint = FocusHint.bind(node, {
			popupParameters: {
				offsetLeft: -60,
				angle: {
					offset: 160,
				},
			},
			getText: () => this.#getMinutesText(Math.ceil(this.#timeout / 60)),
			canShow: () => this.#canShowHint(),
		});

		Event.bind(node, 'mouseenter', () => {
			if (this.#canShowHint())
			{
				this.#hint?.show(node);
			}
		});
		Event.bind(node, 'mouseleave', () => this.#hideHint());
	}

	#canShowHint(): boolean
	{
		return this.#state === 'waiting-cache' && this.#timeout > 0;
	}

	#hideHint(): void
	{
		this.#hint?.hide();
	}

	async #clearCache(): Promise<void>
	{
		if (this.#state !== 'ready' || !this.#button)
		{
			return;
		}

		this.#setState('running');
		LiveAnnouncer.announce(Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_PROGRESS_ARIA') ?? '');

		try
		{
			const response = await SettingsApi.clearCache();
			BX.UI.Notification.Center.notify({
				content: Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_SUCCESS'),
				autoHideDelay: 2000,
			});
			this.#timeout = response.data.timeoutToNextClearCache;
			this.#setState('waiting-cache');
			this.#initCountdown();
			if (this.#minutesLeft > 0)
			{
				LiveAnnouncer.announce(this.#getMinutesText(this.#minutesLeft));
			}
		}
		catch (response)
		{
			this.#setState('ready');
			BX.UI.Notification.Center.notify({
				content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_ERROR')),
			});
		}
	}

	#setButtonSpinning(spinning: boolean): void
	{
		if (!this.#button)
		{
			return;
		}

		const icon = this.#button.getContainer().querySelector('.ui-icon-set') as HTMLElement;
		if (icon)
		{
			Dom.toggleClass(icon, 'biconnector-settings-card__icon--spinning', spinning);
		}
	}

	#initCountdown(): void
	{
		if (this.#timeout <= 0)
		{
			return;
		}

		new Countdown({
			seconds: this.#timeout,
			onTimerEnd: () => {
				this.#timeout = 0;
				this.#setState('ready');
			},
			onTimerUpdate: (data: { seconds: number }) => {
				this.#timeout = data.seconds;
				this.#updateMinutes();
			},
		} as any);
	}
}
