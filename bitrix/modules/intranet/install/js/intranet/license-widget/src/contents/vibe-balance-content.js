import { Dom, Loc, Tag, Text } from 'main.core';
import { Center, Position } from 'ui.notification';
import { DateTimeFormat, Timezone } from 'main.date';
import { getPlatformUrl, openPlatform } from 'vibecodeconnector.open-platform';
import { formatVibeBalance } from 'intranet.vibe-balance-format';
import 'ui.system.tooltip';
import 'ui.icon-set.actions';
import 'ui.icon-set.outline';

import { Content } from './content';
import { VibeBalanceAction } from '../vibe-balance-action';
import { type ConfigOptions } from '../types/options';
import { type VibeBalanceOptions } from '../types/vibe-balance';

export class VibeBalanceContent extends Content
{
	#action;
	#button = null;
	#currentAction;
	#balanceTooltip;
	#formattedBalance;
	#refreshButton = null;

	constructor(options: VibeBalanceOptions)
	{
		super(options);
		this.#formattedBalance = this.#hasBalance() ? formatVibeBalance(options.balance) : null;
		this.#currentAction = options.action;
		this.#balanceTooltip = this.#getBalanceTooltip(options.lastFetchedAt);
		this.#action = new VibeBalanceAction({
			purchaseUrl: options.purchaseUrl,
			onWaiting: () => this.#setWaiting(true),
			onSettled: () => this.#setWaiting(false),
			onActionChange: (action) => this.#setAction(action),
			onError: (message) => this.#showError(message),
			onRefresh: (data) => this.#updateBalance(data),
			onRefreshWaiting: () => this.#setRefreshWaiting(true),
			onRefreshSettled: () => this.#setRefreshWaiting(false),
		});
	}

	getConfig(): ConfigOptions
	{
		return { html: this.getLayout(), minHeight: '55px' };
	}

	getLayout(): HTMLElement
	{
		return this.cache.remember('layout', () => Tag.render`
			<div
				class="license-widget-item license-widget-item--secondary license-widget-vibe-balance"
				data-balance-alert="${this.getOptions().balanceAlert ?? 'none'}"
				data-testid="intranet-vibe-balance-root"
			>
				<div class="license-widget-inner">
					<div class="license-widget-vibe-balance__main">
						${this.#getMain()}
					</div>
					${this.#getAction()}
				</div>
			</div>
		`);
	}

	#hasBalance(): boolean
	{
		return this.getOptions().balanceState === 'available' && this.getOptions().balance !== null
			&& this.getOptions().balance !== undefined;
	}

	#getValue(): HTMLElement
	{
		const value = Tag.render`
			<span>
				<span data-testid="intranet-vibe-balance-value">${this.#formattedBalance}</span>
				<span aria-hidden="true">\u00A0Ꝟ</span>
			</span>
		`;
		if (this.#balanceTooltip !== '')
		{
			Dom.attr(value, 'data-ui-tooltip', this.#balanceTooltip);
			Dom.attr(value, 'data-ui-tooltip-position', 'bottom');
		}

		return value;
	}

	#getBalanceTooltip(timestamp: ?number): string
	{
		if (!Number.isInteger(timestamp) || timestamp <= 0)
		{
			return '';
		}

		const format = DateTimeFormat.getFormat('FORMAT_DATETIME');
		if (!format)
		{
			return '';
		}

		const date = DateTimeFormat.format(format, Timezone.UserTime.getDate(timestamp));

		return Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_UPDATED_AT', { '#DATE#': date }) ?? '';
	}

	#getMain(): HTMLElement
	{
		const icon = Tag.render`
			<span class="license-widget-item-icon license-widget-vibe-balance__icon" aria-hidden="true">
				<span class="ui-icon-set --o-vibecode"></span>
			</span>
		`;
		const title = Tag.render`<span>${Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_TITLE') ?? ''}</span>`;

		return Tag.render`
			<div class="license-widget-content">
				${this.#getPlatformButton(icon, 'platform-icon')}
				<div class="license-widget-item-content license-widget-vibe-balance__content">
					<div class="license-widget-item-name">
						${this.#getPlatformButton(title, 'platform')}
						${this.#hasBalance() ? this.#getHelp(true) : null}
					</div>
					${this.#hasBalance() ? Tag.render`
						<div class="license-widget-item-info license-widget-vibe-balance__value-row">
							<span class="license-widget-item-info-text">
								${this.#getPlatformButton(this.#getValue(), 'platform-balance')}
							</span>
							${this.#getRefreshButton()}
						</div>
					` : Tag.render`<div class="license-widget-item-link">${this.#getHelp(false)}</div>`}
				</div>
			</div>
		`;
	}

	#getRefreshButton(): HTMLButtonElement
	{
		this.#refreshButton = Tag.render`
			<button
				type="button"
				class="license-widget-vibe-balance__refresh"
				data-testid="intranet-vibe-balance-refresh"
				aria-label="${Loc.getMessage('INTRANET_VIBE_BALANCE_REFRESH_ARIA')}"
				onclick="${() => this.#action.refresh()}"
			>
				<span class="ui-icon-set --o-refresh" aria-hidden="true"></span>
			</button>
		`;

		return this.#refreshButton;
	}

	#setRefreshWaiting(waiting): void
	{
		Dom.attr(this.#refreshButton, 'aria-disabled', waiting ? 'true' : 'false');
		Dom.attr(this.#refreshButton, 'aria-busy', waiting ? 'true' : 'false');
		Dom.toggleClass(this.#refreshButton, '--waiting', waiting);
	}

	#updateBalance({ balance, lastFetchedAt, balanceAlert }): void
	{
		const options = this.getOptions();
		this.setOptions({ ...options, balance, lastFetchedAt, balanceAlert });
		this.#formattedBalance = formatVibeBalance(balance);
		this.#balanceTooltip = this.#getBalanceTooltip(lastFetchedAt);
		const layout = this.getLayout();
		Dom.attr(layout, 'data-balance-alert', balanceAlert ?? 'none');
		const value = layout.querySelector('[data-testid="intranet-vibe-balance-value"]');
		Dom.replace(value.parentElement, this.#getValue());
		const label = Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_GO') ?? '';
		const title = Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_TITLE') ?? '';
		for (const target of ['platform-icon', 'platform', 'platform-balance'])
		{
			const button = layout.querySelector(`[data-testid="intranet-vibe-balance-${target}"]`);
			const name = [
				`${label}: ${title}`,
				target === 'platform-balance' ? this.#formattedBalance : null,
				this.#balanceTooltip,
			].filter(Boolean).join('. ');
			Dom.attr(button, 'aria-label', name);
		}
	}

	#getHelp(asIcon: boolean): HTMLButtonElement
	{
		const label = Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_HELP_ARIA') ?? '';

		return Tag.render`
			<button
				type="button"
				class="${asIcon ? 'license-widget-item-help' : 'license-widget-item-link-text'}"
				data-testid="intranet-vibe-balance-help"
				aria-label="${label}"
				onclick="${() => BX.Helper.show('redirect=detail&code=28506820')}"
			>
				${asIcon ? '' : label}
			</button>
		`;
	}

	#getPlatformButton(content: HTMLElement, target: string): HTMLButtonElement
	{
		const label = Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_GO') ?? '';
		const accessibleLabel = [
			`${label}: ${Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_TITLE') ?? ''}`,
			target === 'platform-balance' ? this.#formattedBalance : null,
			this.#balanceTooltip,
		].filter(Boolean).join('. ');

		const button = Tag.render`
			<button
				type="button"
				class="license-widget-vibe-balance__platform-button"
				data-testid="intranet-vibe-balance-${target}"
				aria-label="${accessibleLabel}"
				onclick="${() => this.#openDashboard()}"
			>
				${content}
			</button>
		`;
		button.disabled = !getPlatformUrl();

		return button;
	}

	#getAction(): ?HTMLElement
	{
		if (this.#hasBalance() && this.#currentAction === 'none')
		{
			return null;
		}

		if (!this.#hasBalance() && !getPlatformUrl())
		{
			return null;
		}

		if (this.#hasBalance() && this.#currentAction === 'requested')
		{
			return this.#getRequestedStatus();
		}

		const label = this.#hasBalance()
			? this.#getActionLabel(this.#currentAction)
			: Loc.getMessage('INTRANET_LICENSE_WIDGET_VIBE_BALANCE_GO') ?? '';
		this.#button = Tag.render`
			<button
				type="button"
				class="license-widget-item-btn license-widget-vibe-balance__button"
				data-testid="intranet-vibe-balance-action"
				aria-label="${label}"
				onclick="${() => this.#runAction()}"
			>
				${label}
			</button>
		`;

		return this.#button;
	}

	#getRequestedStatus(): HTMLElement
	{
		return Tag.render`
			<span class="license-widget-vibe-balance__status" data-testid="intranet-vibe-balance-action">
				${this.#getActionLabel('requested')}
			</span>
		`;
	}

	#runAction(): void
	{
		if (this.#hasBalance())
		{
			this.#action.run(this.#currentAction);

			return;
		}

		this.#openDashboard();
	}

	#openDashboard(): void
	{
		openPlatform();
	}

	#getActionLabel(action): string
	{
		const suffix = { purchase: 'PURCHASE', request: 'REQUEST', requested: 'REQUESTED' }[action];

		return Loc.getMessage(`INTRANET_LICENSE_WIDGET_VIBE_BALANCE_${suffix}`) ?? '';
	}

	#setWaiting(waiting): void
	{
		if (this.#button)
		{
			Dom.attr(this.#button, 'aria-disabled', waiting ? 'true' : 'false');
			Dom.toggleClass(this.#button, '--waiting', waiting);
		}
	}

	#setAction(action): void
	{
		this.#currentAction = action;
		if (this.#button)
		{
			if (action === 'requested')
			{
				const restoreFocus = document.activeElement === this.#button;
				const status = this.#getRequestedStatus();
				if (restoreFocus)
				{
					Dom.attr(status, 'tabindex', '-1');
				}
				Dom.replace(this.#button, status);
				this.#button = null;
				if (restoreFocus)
				{
					status.focus();
				}

				return;
			}

			this.#button.textContent = this.#getActionLabel(action);
			this.#button.disabled = true;
			Dom.attr(this.#button, 'aria-label', this.#getActionLabel(action));
		}
	}

	#showError(message): void
	{
		Center.notify({
			content: Text.encode(message),
			position: Position.TOP_RIGHT,
			useAirDesign: true,
			announce: false,
		});
	}
}
