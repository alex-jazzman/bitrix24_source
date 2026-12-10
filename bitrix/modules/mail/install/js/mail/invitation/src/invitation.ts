import { Dom, Event, Loc, Tag } from 'main.core';
import { Button, ButtonIcon, AirButtonStyle } from 'ui.buttons';
import { Input } from 'ui.system.input';
import { SidePanelWrapper } from 'mail.sidepanelwrapper';
import { SidePanel, type Slider } from 'main.sidepanel';
import { EventEmitter } from 'main.core.events';
import { Headline, Text } from 'ui.system.typography';

import { loadMetadata, type PendingInvitationMetadata } from './infrastructure/service/metadata/metadata';
import { revealInvitation } from './infrastructure/service/reveal/reveal';
import './invitation.css';

export class Invitation
{
	static #active: Invitation | null = null;
	#sliderId: string | null = null;
	#hostSlider: Slider | null = null;
	#onHostClose = (): void => {
		this.#clear();
	};

	#title: HTMLElement | null = null;
	#footer: HTMLElement | null = null;
	#container: HTMLElement | null = null;
	#status: HTMLElement | null = null;
	#email: HTMLElement | null = null;
	#actions: HTMLElement | null = null;
	#result: HTMLElement | null = null;
	#link: HTMLAnchorElement | null = null;
	#secretInput: HTMLTextAreaElement | null = null;
	#revealButton: Button | null = null;
	#previousFocus: HTMLElement | null = null;
	#generation: number = 0;
	#attempted: boolean = false;
	#onPageHide = (): void => {
		this.#clear();
	};

	static open(mailboxId: string): void
	{
		Invitation.#active?.dispose();
		const invitation = new Invitation();
		Invitation.#active = invitation;
		invitation.open(mailboxId);
	}

	open(mailboxId: string): void
	{
		this.dispose();
		const container = Tag.render`<div class="mail-invitation --ui-context-content-light"></div>`;
		this.mount(container, mailboxId);
		this.#sliderId = `mail-invitation-${this.#generation}-${Date.now()}`;
		const footer = Tag.render`<div class="mail-invitation__footer"></div>`;
		this.#footer = footer;
		Dom.append(this.#actions, footer);
		this.#title = Headline.render(this.#message('TITLE'), { tag: 'h1', size: 'md' });
		const generation = this.#generation;
		SidePanelWrapper.open({
			id: this.#sliderId,
			titleText: this.#title,
			content: container,
			footer: this.#footer,
			width: Math.min(735, document.documentElement.clientWidth),
			events: {
				onCloseStart: () => {
					if (generation === this.#generation)
					{
						this.#clear();
					}
				},
				onDestroy: () => {
					if (generation === this.#generation)
					{
						this.#clear();
					}
				},
			},
		});
	}

	mount(container: HTMLElement, mailboxId: string): void
	{
		this.#clear();
		this.#previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		this.#container = container;
		this.#attempted = false;
		Dom.addClass(container, 'mail-invitation');

		this.#status = Tag.render`<div role="status" aria-live="polite" tabindex="-1"></div>`;
		Dom.attr(this.#status, 'aria-label', this.#message('STATUS_ARIA_LABEL'));
		this.#actions = Tag.render`<div class="mail-invitation__actions"></div>`;
		Dom.append(this.#status, container);
		Dom.append(this.#actions, container);
		Event.bind(window, 'pagehide', this.#onPageHide);
		this.#hostSlider = SidePanel.Instance.getSliderByWindow(window);
		if (this.#hostSlider)
		{
			EventEmitter.subscribe(this.#hostSlider, 'SidePanel.Slider:onCloseStart', this.#onHostClose);
			EventEmitter.subscribe(this.#hostSlider, 'SidePanel.Slider:onDestroy', this.#onHostClose);
		}

		if (!mailboxId)
		{
			this.#showUnavailable();

			return;
		}

		Dom.attr(container, 'aria-busy', 'true');
		this.#setStatus('LOADING');
		void this.#load(mailboxId, this.#generation);
	}

	dispose(): void
	{
		const sliderId = this.#sliderId;
		this.#clear();
		if (sliderId)
		{
			SidePanel.Instance.getSlider(sliderId)?.close(true);
		}
	}

	#clear(): void
	{
		this.#generation++;
		Event.unbind(window, 'pagehide', this.#onPageHide);
		if (this.#hostSlider)
		{
			EventEmitter.unsubscribe(this.#hostSlider, 'SidePanel.Slider:onCloseStart', this.#onHostClose);
			EventEmitter.unsubscribe(this.#hostSlider, 'SidePanel.Slider:onDestroy', this.#onHostClose);
			this.#hostSlider = null;
		}
		this.#wipeSecret();
		if (this.#container)
		{
			Dom.clean(this.#container);
			Dom.attr(this.#container, 'aria-busy', 'false');
		}
		Dom.clean(this.#footer);
		Dom.clean(this.#title);
		this.#footer = null;
		this.#title = null;
		this.#sliderId = null;
		this.#attempted = false;
		this.#container = null;
		this.#status = null;
		this.#email = null;
		this.#actions = null;
		this.#revealButton = null;
		if (this.#previousFocus?.isConnected)
		{
			this.#previousFocus.focus();
		}
		this.#previousFocus = null;
	}

	async #load(mailboxId: string, generation: number): Promise<void>
	{
		const metadata = await loadMetadata(mailboxId);
		if (generation !== this.#generation || !this.#actions)
		{
			return;
		}

		if (!metadata)
		{
			this.#showUnavailable();

			return;
		}

		if (metadata.status === 'received')
		{
			this.#showReceived();

			return;
		}

		Dom.attr(this.#container, 'aria-busy', 'false');
		Dom.clean(this.#status);
		this.#email = Tag.render`
			<div class="mail-invitation__email">
				<img src="/bitrix/images/mail/mailservice-icon/post-mailhost-icon.svg" alt="">
			</div>
		`;
		Dom.append(Text.render(metadata.email, { size: 'md', tag: 'p', wrap: 'break-words' }), this.#email);
		Dom.insertBefore(this.#email, this.#status);
		this.#revealButton = this.#button('REVEAL', () => {
			void this.#reveal(metadata, generation);
		});
		this.#revealButton.renderTo(this.#actions);
	}

	async #reveal(metadata: PendingInvitationMetadata, generation: number): Promise<void>
	{
		if (this.#attempted || generation !== this.#generation)
		{
			return;
		}
		this.#attempted = true;
		this.#revealButton?.setDisabled(true);
		Dom.attr(this.#container, 'aria-busy', 'true');
		this.#setStatus('REVEALING');
		const url = await revealInvitation(metadata.mailboxId);
		if (generation !== this.#generation || !this.#actions)
		{
			return;
		}

		if (!url)
		{
			const refreshed = await loadMetadata(metadata.mailboxId);
			if (generation !== this.#generation || !this.#actions)
			{
				return;
			}

			if (refreshed?.status === 'received')
			{
				this.#showReceived();
			}
			else
			{
				this.#showUnavailable();
			}

			return;
		}

		Dom.attr(this.#container, 'aria-busy', 'false');
		Dom.clean(this.#actions);
		this.#setStatus(metadata.manualDelivery ? 'MANUAL_DELIVERY' : 'READY');
		this.#result = Tag.render`<div class="mail-invitation__result" tabindex="-1"></div>`;
		if (metadata.manualDelivery)
		{
			const input = new Input({
				rowsQuantity: 3,
				readonly: true,
				resize: 'none',
				stretched: true,
				ariaLabel: this.#message('LINK_ARIA_LABEL'),
			});
			const field = input.render();
			this.#secretInput = field.querySelector('textarea');
			if (this.#secretInput)
			{
				this.#secretInput.value = url;
			}
			Dom.append(field, this.#result);
			this.#button('COPY', () => {
				void this.#copy(generation);
			}).renderTo(this.#actions);
		}
		else
		{
			const link: HTMLAnchorElement = Tag.render`
				<a class="mail-invitation__link" target="_blank" rel="noopener noreferrer"></a>
			`;
			this.#link = link;
			link.href = url;
			link.textContent = this.#message('OPEN');
			Dom.append(link, this.#result);
		}
		Dom.append(this.#result, this.#container);
		this.#result?.focus();
	}

	async #copy(generation: number): Promise<void>
	{
		try
		{
			await navigator.clipboard.writeText(this.#secretInput?.value ?? '');
			if (generation === this.#generation && this.#result)
			{
				this.#setStatus('COPIED');
			}
		}
		catch
		{
			if (generation === this.#generation && this.#result)
			{
				this.#setStatus('COPY_FAILED');
				this.#status?.focus();
			}
		}
	}

	#showReceived(): void
	{
		this.#wipeSecret();
		Dom.remove(this.#email);
		this.#email = null;
		Dom.attr(this.#container, 'aria-busy', 'false');
		Dom.clean(this.#actions);
		if (this.#title)
		{
			this.#title.textContent = this.#message('RECEIVED_TITLE');
		}
		this.#setStatus('RECEIVED_DESCRIPTION');
		this.#status?.focus();
	}

	#wipeSecret(): void
	{
		if (this.#link)
		{
			this.#link.removeAttribute('href');
			this.#link.textContent = '';
		}

		if (this.#secretInput)
		{
			this.#secretInput.value = '';
		}
		Dom.remove(this.#result);
		this.#link = null;
		this.#secretInput = null;
		this.#result = null;
	}

	#showUnavailable(): void
	{
		this.#wipeSecret();
		Dom.remove(this.#email);
		this.#email = null;
		Dom.attr(this.#container, 'aria-busy', 'false');
		Dom.clean(this.#actions);
		this.#setStatus('UNAVAILABLE');
		this.#status?.focus();
	}

	#setStatus(key: string): void
	{
		Dom.clean(this.#status);
		Dom.append(Text.render(this.#message(key), { size: 'md', tag: 'p', wrap: 'break-words' }), this.#status);
	}

	#button(key: string, onclick: () => void, style: string = AirButtonStyle.FILLED): Button
	{
		return new Button({
			text: this.#message(key),
			onclick: () => {
				onclick();

				return {};
			},
			useAirDesign: true,
			style,
			collapsedIcon: ButtonIcon.MAIL,
		});
	}

	#message(key: string): string
	{
		return Loc.getMessage(`MAIL_INVITATION_${key}`) ?? '';
	}
}
