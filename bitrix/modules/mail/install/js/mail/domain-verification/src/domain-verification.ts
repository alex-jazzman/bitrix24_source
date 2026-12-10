import { ajax, Dom, Event, Loc, Tag } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { EventEmitter } from 'main.core.events';
import 'ui.buttons';
import 'ui.design-tokens';
import 'ui.design-tokens.air';

import { type DomainItem, type RefreshResponse, type StatusResponse } from './types';
import './style.css';

type Options = { container: HTMLElement, initialStatus?: StatusResponse };

const CONSENT_GRANTED_EVENT = 'Mail.MigrationNotice:onConsentGranted';

export class DomainVerification
{
	#container: HTMLElement;
	#status: StatusResponse | null;
	#pending = false;
	#root: HTMLElement | null = null;
	#subscribed = false;
	#handleConsentGranted = (): void => {
		void this.#loadStatus();
	};

	constructor({ container, initialStatus }: Options)
	{
		this.#container = container;
		this.#status = initialStatus ?? null;
	}

	show(): void
	{
		if (!this.#subscribed)
		{
			EventEmitter.subscribe(CONSENT_GRANTED_EVENT, this.#handleConsentGranted);
			this.#subscribed = true;
		}

		if (this.#status === null)
		{
			void this.#loadStatus();

			return;
		}

		if (this.#status.nextCursor !== null)
		{
			void this.#loadStatus(this.#status);

			return;
		}
		this.#renderWaiting(this.#status);
	}

	destroy(): void
	{
		if (this.#subscribed)
		{
			EventEmitter.unsubscribe(CONSENT_GRANTED_EVENT, this.#handleConsentGranted);
			this.#subscribed = false;
		}
		this.#clearRoot();
	}

	#clearRoot(): void
	{
		this.#root?.remove();
		this.#root = null;
	}

	async #loadStatus(initial: StatusResponse | null = null): Promise<void>
	{
		try
		{
			this.#status = await this.#loadAllPages(initial);
			this.#renderWaiting(this.#status);
		}
		catch
		{
			this.#clearRoot();
		}
	}

	async #loadAllPages(initial: StatusResponse | null = null): Promise<StatusResponse>
	{
		if (initial === null)
		{
			const response = await ajax.runAction('mailservice.Domain.verificationStatus');

			return this.#loadPage(response.data as StatusResponse, []);
		}

		return this.#loadPage(initial, []);
	}

	async #loadPage(status: StatusResponse, items: DomainItem[]): Promise<StatusResponse>
	{
		if (status.status !== 'available')
		{
			return status;
		}
		const collected = [...items, ...status.items];
		if (status.nextCursor === null)
		{
			return { ...status, items: collected, nextCursor: null };
		}
		const response = await ajax.runAction('mailservice.Domain.verificationStatus', {
			data: { cursor: status.nextCursor },
		});

		return this.#loadPage(response.data as StatusResponse, collected);
	}

	#renderWaiting(status: StatusResponse): void
	{
		this.#clearRoot();
		if (status.status !== 'available' || status.items.length === 0)
		{
			return;
		}

		const domains = status.items.filter(({ status: itemStatus }: DomainItem) => itemStatus === 'waiting')
			.map(({ domain }: DomainItem) => domain).join(', ');
		const unavailable = status.items.filter(({ status: itemStatus }: DomainItem) => itemStatus === 'unavailable')
			.map(({ domain }: DomainItem) => domain).join(', ');
		const title = this.#message('MAIL_DOMAIN_VERIFICATION_TITLE', 'Подтверждение домена');
		const root: HTMLElement = Tag.render`
			<div class="mail-domain-verification" data-testid="mail-domain-verification">
				<div class="mail-domain-verification__content">
					<div class="mail-domain-verification__title">${title}</div>
					<div class="mail-domain-verification__text"></div>
					<div class="mail-domain-verification__text" data-testid="mail-domain-verification-unavailable"></div>
				</div>
				<button class="ui-btn ui-btn-primary mail-domain-verification__button" type="button"
					data-testid="mail-domain-verification-check">
					${this.#message('MAIL_DOMAIN_VERIFICATION_CHECK', 'Проверить подтверждение')}
				</button>
				<div class="mail-domain-verification__status" aria-live="polite"></div>
			</div>
		`;
		const text = root.querySelector('.mail-domain-verification__text');
		if (text instanceof HTMLElement)
		{
			text.textContent = domains === ''
				? ''
				: this.#message(
					'MAIL_DOMAIN_VERIFICATION_WAITING',
					'Ожидается подтверждение домена: #DOMAINS#',
					{ '#DOMAINS#': domains },
				);
			if (domains === '')
			{
				Dom.remove(text);
			}
		}
		const unavailableText = root.querySelector('[data-testid="mail-domain-verification-unavailable"]');
		if (unavailableText instanceof HTMLElement)
		{
			if (unavailable === '')
			{
				Dom.remove(unavailableText);
			}
			else
			{
				unavailableText.textContent = this.#unavailableMessage(unavailable);
			}
		}
		const button = root.querySelector('button');
		if (button instanceof HTMLButtonElement)
		{
			Event.bind(button, 'click', () => this.#refresh());
		}
		this.#root = root;
		Dom.append(root, this.#container);
	}

	async #refresh(): Promise<void>
	{
		if (this.#pending || this.#status === null)
		{
			return;
		}
		this.#pending = true;
		const button = this.#root?.querySelector<HTMLButtonElement>('button');
		if (button)
		{
			button.disabled = true;
		}

		try
		{
			const refreshed = await ajax.runAction('mailservice.Domain.refresh');
			const refresh = refreshed.data as RefreshResponse;
			if (refresh.status !== 'refreshed')
			{
				this.#showMessage(this.#failureMessage(refresh));

				return;
			}

			const oldDomains = this.#status.items
				.filter(({ status: itemStatus }: DomainItem) => itemStatus === 'waiting')
				.map(({ domain }: DomainItem) => domain);
			const status = await this.#loadAllPages();
			if (status.status !== 'available')
			{
				const message = this.#message(
					'MAIL_DOMAIN_VERIFICATION_FAILED',
					'Не удалось проверить домен. Попробуйте позже.',
				);
				this.#showMessage(message);

				return;
			}
			const waiting = new Set(status.items.map(({ domain }: DomainItem) => domain));
			const confirmed = oldDomains.filter((domain: string) => !waiting.has(domain));
			if (confirmed.length > 0)
			{
				if (status.items.length === 0)
				{
					this.#showConfirmed(confirmed);
				}
				else
				{
					this.#status = status;
					this.#renderWaiting(status);
					this.#showMessage(this.#confirmedMessage(confirmed));
				}

				return;
			}
			this.#status = status;
			this.#renderWaiting(status);
		}
		catch (error)
		{
			const response = (error as { data?: RefreshResponse })?.data;
			if (response?.status === 'busy' || response?.status === 'throttled')
			{
				this.#showMessage(this.#failureMessage(response));

				return;
			}
			const message = this.#message(
				'MAIL_DOMAIN_VERIFICATION_FAILED',
				'Не удалось проверить домен. Попробуйте позже.',
			);
			this.#showMessage(message);
		}
		finally
		{
			this.#pending = false;
			if (button?.isConnected)
			{
				button.disabled = false;
				button.focus();
			}
		}
	}

	#showConfirmed(domains: string[]): void
	{
		this.#clearRoot();
		const root: HTMLElement = Tag.render`
			<div class="mail-domain-verification mail-domain-verification--confirmed"
				data-testid="mail-domain-verification" role="status" aria-live="polite"></div>
		`;
		root.textContent = this.#confirmedMessage(domains);
		this.#root = root;
		Dom.append(root, this.#container);
	}

	#showMessage(message: string): void
	{
		const status = this.#root?.querySelector('.mail-domain-verification__status');
		if (status instanceof HTMLElement)
		{
			status.textContent = message;
		}
	}

	#unavailableMessage(domains: string): string
	{
		return `${this.#message(
			'MAIL_DOMAIN_VERIFICATION_FAILED',
			'Не удалось проверить домен. Попробуйте позже.',
		)} ${domains}`;
	}

	#confirmedMessage(domains: string[]): string
	{
		return this.#message(
			'MAIL_DOMAIN_VERIFICATION_CONFIRMED',
			'Домен подтверждён: #DOMAINS#',
			{ '#DOMAINS#': domains.join(', ') },
		);
	}

	#failureMessage(response: RefreshResponse): string
	{
		if (response.status === 'busy')
		{
			return this.#message('MAIL_DOMAIN_VERIFICATION_BUSY', 'Проверка уже выполняется. Попробуйте позже.');
		}

		if (response.status === 'throttled')
		{
			const timestamp = response.nextAttemptAt === null
				? Number.NaN
				: Math.floor(new Date(response.nextAttemptAt).getTime() / 1000);
			if (!Number.isFinite(timestamp))
			{
				return this.#message(
					'MAIL_DOMAIN_VERIFICATION_LATER_UNKNOWN',
					'Повторная проверка будет доступна позже.',
				);
			}

			try
			{
				const timeFormat = DateTimeFormat.getFormat('SHORT_TIME_FORMAT') || 'H:i';
				const time = DateTimeFormat.format(timeFormat, timestamp);

				return this.#message(
					'MAIL_DOMAIN_VERIFICATION_LATER',
					'Повторная проверка будет доступна в #TIME#.',
					{ '#TIME#': time },
				);
			}
			catch
			{
				return this.#message(
					'MAIL_DOMAIN_VERIFICATION_LATER_UNKNOWN',
					'Повторная проверка будет доступна позже.',
				);
			}
		}

		return this.#message('MAIL_DOMAIN_VERIFICATION_FAILED', 'Не удалось проверить домен. Попробуйте позже.');
	}

	#message(key: string, fallback: string, replacements: Record<string, string> = {}): string
	{
		let message = Loc.getMessage(key, replacements) || fallback;
		for (const [placeholder, value] of Object.entries(replacements))
		{
			message = message.replaceAll(placeholder, value);
		}

		return message;
	}
}
