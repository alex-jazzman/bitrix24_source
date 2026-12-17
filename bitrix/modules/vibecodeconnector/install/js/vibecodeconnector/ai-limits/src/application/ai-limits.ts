import { Type, Loc, Page, Text } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import {
	sendAiQuotaEvent,
	type AiQuotaElement,
	type AiQuotaResultElement,
	type AiQuotaSource,
	type AiQuotaWindow,
} from 'vibecodeconnector.ai-quota-analytics';
import { openEmbedSlider } from 'vibecodeconnector.embed';
import { Center, Position } from 'ui.notification';
import { BitrixVue, type App as VueApp } from 'ui.vue3';
import { createPinia } from 'ui.vue3.pinia';

import { type ResetOffer, type ResetOutcome, type ResetConfirmationOutcome, type LimitsView, type Scope } from '../const/types';
import { COMPANY_SLIDER_WIDTH } from '../const/company-slider';
import { useLimitsStore } from '../model/limits-store';
import { OpenBilling, type BillingLink } from '../feature/open-billing';
import { LoadLimits } from '../feature/load-limits';
import { App, type AnalyticsBlock, type SubscriptionRead } from './app';
import { ApiClient } from '../lib/api-client';
import { getAgentName } from '../lib/agent-name';
import { createRequestId } from '../lib/create-request-id';
import { Reset } from '../feature/reset';
import { ResetDialog } from '../component/reset-dialog';
import { ResetStatus } from '../component/reset-status';
import { PollOperation } from '../feature/poll-operation';
import { mapDtoToModel } from '../infrastructure/service/mappers';
import { ResetService } from '../infrastructure/service/reset-service';
import { PersonalPopup, type PersonalPopupNavigation } from './personal-popup';

export const COMPANY_ANALYTICS_SOURCE_KEY = 'vibecodeconnector.ai-limits.analytics-source';

export type ShownAnalyticsBlocks = Partial<Record<AnalyticsBlock, true>>;

type Options = {
	personalUrl: string;
	companyUrl?: string;
	source?: AiQuotaSource;
	onViewLoaded?: (view: LimitsView) => void;
};

export class AiLimits
{
	#options: Options & { source: AiQuotaSource };
	#app: VueApp | null = null;
	#loader: LoadLimits | null = null;
	#store: ReturnType<typeof useLimitsStore> | null = null;
	#view: LimitsView | null = null;
	#mountedScope: Scope | null = null;
	#api = new ApiClient();
	#reset = new Reset({ service: new ResetService(this.#api), uuid: createRequestId });
	#notificationRequestId: string | null = null;
	#confirmation: Promise<ResetConfirmationOutcome> | null = null;
	#dialog = new ResetDialog();
	#status = new ResetStatus();
	#poll: PollOperation;
	#disposed = false;
	#billing: OpenBilling | null = null;
	#personalPopup: PersonalPopup | null = null;
	#personalAccessPending = false;
	#onPersonalAccessOpened: (() => void) | null = null;
	#analyticsActive = false;
	#shownAnalyticsBlocks: ShownAnalyticsBlocks = {};
	#pendingAnalyticsBlocks = new Map<AnalyticsBlock, Element>();

	constructor(options: Options)
	{
		if (!Type.isString(options.personalUrl) || (options.personalUrl !== ''
			&& options.personalUrl !== '/?AI_LIMITS_POPUP=Y'
			&& !/^\/(?!\/)[^\s#?\\]+\/$/.test(options.personalUrl)))
		{
			throw new Error('Invalid AI personal limits URL');
		}

		if (options.companyUrl !== undefined
			&& (!Type.isString(options.companyUrl) || !/^\/(?!\/)[^\s#?\\]+\/$/.test(options.companyUrl)))
		{
			throw new Error('Invalid AI company limits URL');
		}
		this.#options = { ...options, source: options.source ?? 'unknown' };
		this.#poll = new PollOperation({
			port: this.#reset,
			onTerminal: (scope, status) => this.trackResult(scope, 'quota', 'reset', status),
			refresh: async (scope) => {
				try
				{
					await this.refreshScope(scope);
				}
				finally
				{
					this.setResetPending(scope, false);
				}
			},
			onChange: (scope, status) => {
				const result = status.outcome;
				if (result.kind !== 'operation' || result.operation.state !== 'APPLIED')
				{
					this.setResetPending(scope, result.kind === 'unresolved'
						|| (result.kind === 'operation' && result.operation.state === 'PROCESSING'));
				}
				this.#status.show(scope, status, () => {
					void this.#poll.recover(scope, () => {
						if (this.#reset.hasPending(scope))
						{
							this.trackAction(scope, 'quota', 'check_reset_status');
						}
					});
				});
			},
		});
	}

	openPersonal(onClose?: () => void): boolean
	{
		return this.openPersonalPopup(undefined, undefined, undefined, onClose);
	}

	openPersonalPopup(
		bindElement?: HTMLElement,
		view?: LimitsView,
		navigation?: PersonalPopupNavigation,
		onClose?: () => void,
	): boolean
	{
		if (this.#disposed || !this.#options.personalUrl)
		{
			return false;
		}
		this.#personalPopup?.destroy();
		const content = new AiLimits(this.#options);
		if (view)
		{
			content.renderPersonal(view);
		}
		const popup = new PersonalPopup(
			(container) => content.mount('personal', container),
			() => {
				content.destroy();
				if (this.#personalPopup === popup)
				{
					this.#personalPopup = null;
				}
				onClose?.();
			},
			content.#options.source,
			bindElement,
			navigation,
			() => content.activateAnalytics(),
		);
		this.#personalPopup = popup;
		content.#onPersonalAccessOpened = () => popup.destroy();

		return true;
	}

	openCompany(): void
	{
		if (!this.#options.companyUrl)
		{
			throw new Error('Missing AI company limits URL');
		}
		this.open(this.#options.companyUrl);
	}

	private open(url: string): void
	{
		const opener = document.activeElement;
		SidePanel.Instance.open(url, {
			width: COMPANY_SLIDER_WIDTH,
			cacheable: false,
			allowChangeHistory: false,
			autoFocus: true,
			data: { [COMPANY_ANALYTICS_SOURCE_KEY]: this.#options.source },
			focusTrap: {
				restoreFocus: () => {
					return !SidePanel.Instance.getTopSlider() && opener instanceof HTMLElement && opener.isConnected
						? opener : null;
				},
			},
			ariaLabel: Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_COMPANY_TITLE_ARIA') ?? '',
		});
	}

	mount(scope: Scope, container: HTMLElement): void
	{
		if (!['personal', 'company'].includes(scope) || !Type.isDomNode(container))
		{
			throw new Error('Invalid AI limits mount');
		}
		if (scope === 'personal' && !this.#options.personalUrl)
		{
			return;
		}
		const initialView = this.#view?.scope === scope ? this.#view : null;
		this.unmount();
		this.#mountedScope = scope;
		const pinia = createPinia();
		const store = useLimitsStore(pinia);
		this.#store = store;
		store.resetPending = this.#reset.hasPending(scope);
		this.#loader = new LoadLimits(store, undefined, {
			silentRefresh: scope === 'personal',
			autoRefresh: scope !== 'company',
			onLoaded: this.#options.onViewLoaded,
		});
		this.#billing = new OpenBilling((billingScope) => this.refreshScope(billingScope));
		this.#app = BitrixVue.createApp(App, {
			scope,
			store,
			trackBlock: (block: AnalyticsBlock, element: Element) => this.trackBlock(block, element),
			trackAction: (block: AnalyticsBlock, action: AiQuotaElement, windowId?: AiQuotaWindow) => {
				this.trackAction(scope, block, action, windowId);
			},
			trackResult: (block: AnalyticsBlock, action: AiQuotaResultElement, status: 'success' | 'error') => {
				this.trackResult(scope, block, action, status);
			},
			notifyAdmin: async (requestId: string | null): Promise<void> => {
				this.#notificationRequestId ??= requestId ?? createRequestId();
				await this.#api.notifyAdmin(this.#notificationRequestId);
			},
			confirmReset: (offer: ResetOffer) => {
				if (this.#confirmation)
				{
					return this.#confirmation;
				}

				if (scope === 'personal' && store.view && !mapDtoToModel(store.view).actions.reset)
				{
					return this.unavailable(scope);
				}

				this.trackAction(scope, 'quota', 'reset');

				return this.confirm(scope, offer);
			},
			refreshCompany: () => this.refreshManual('company', 'refresh'),
			refreshSubscription: (action: SubscriptionRead) => this.refreshManual('personal', action),
			openPersonalAccess: () => this.openPersonalAccess(),
			openBilling: (link: BillingLink, view: LimitsView) => this.openBilling(link, view),
		});
		this.#app.use(pinia);
		this.#app.mount(container);
		if (initialView)
		{
			this.#loader.hydrate(initialView);
		}
		else
		{
			void this.#loader.load(scope);
		}
	}

	activateAnalytics(shownBlocks: ShownAnalyticsBlocks = this.#shownAnalyticsBlocks): void
	{
		this.#shownAnalyticsBlocks = shownBlocks;
		this.#analyticsActive = true;
		for (const [block, element] of this.#pendingAnalyticsBlocks)
		{
			this.trackBlock(block, element);
		}
		this.#pendingAnalyticsBlocks.clear();
	}

	private trackBlock(block: AnalyticsBlock, element: Element): void
	{
		if (!this.#analyticsActive)
		{
			this.#pendingAnalyticsBlocks.set(block, element);

			return;
		}

		if (this.#mountedScope && element.isConnected && !this.#shownAnalyticsBlocks[block])
		{
			this.#shownAnalyticsBlocks[block] = true;
			sendAiQuotaEvent({
				event: 'show',
				c_section: analyticsSection(this.#mountedScope),
				c_sub_section: block,
				source: this.#options.source,
			});
		}
	}

	private trackAction(scope: Scope, block: AnalyticsBlock, action: AiQuotaElement, windowId?: AiQuotaWindow): void
	{
		sendAiQuotaEvent({
			event: 'click',
			c_section: analyticsSection(scope),
			c_sub_section: block,
			c_element: action,
			source: this.#options.source,
			window: windowId,
		});
	}

	private refreshManual(scope: Scope, action: SubscriptionRead): void
	{
		const loader = this.#loader;
		const store = this.#store;
		if (scope !== this.#mountedScope || !loader || !store || store.loading || store.resetPending)
		{
			return;
		}

		const block = scope === 'company' ? 'quota' : 'subscription';
		this.trackAction(scope, block, action);
		void loader.load(scope, true, (status) => this.trackResult(scope, block, action, status));
	}

	private trackResult(
		scope: Scope,
		block: AnalyticsBlock,
		action: AiQuotaResultElement,
		status: 'success' | 'error',
	): void
	{
		sendAiQuotaEvent({
			event: 'result',
			c_section: analyticsSection(scope),
			c_sub_section: block,
			c_element: action,
			source: this.#options.source,
			status,
		});
	}

	private async openPersonalAccess(): Promise<boolean>
	{
		const loader = this.#loader;
		if (this.#disposed || this.#personalAccessPending || !loader || this.#mountedScope !== 'personal')
		{
			return false;
		}
		this.#personalAccessPending = true;
		let opened = false;
		try
		{
			opened = openEmbedSlider({
				view: 'cowork-personal',
				sliderId: `vibecodeconnector-embed-cowork-personal-${createRequestId()}`,
				title: getAgentName(),
				loadErrorMessage: Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_UNAVAILABLE') ?? '',
				onOpened: () => {
					sendAiQuotaEvent({
						event: 'show',
						c_section: 'cowork_embed',
						c_sub_section: 'personal',
						source: 'personal',
					});
				},
				onClose: () => {
					if (this.#loader === loader)
					{
						this.#personalAccessPending = false;
						void loader.load('personal');
					}
				},
			});

			if (opened)
			{
				this.#onPersonalAccessOpened?.();
			}
			else
			{
				await this.notifyAccessUnavailable(loader);
			}

			return opened;
		}
		catch
		{
			await this.notifyAccessUnavailable(loader);

			return false;
		}
		finally
		{
			if (!opened)
			{
				this.#personalAccessPending = false;
			}
		}
	}

	private async notifyAccessUnavailable(loader: LoadLimits): Promise<void>
	{
		let center = Center;
		const rootWindow = Page.getRootWindow();
		if (rootWindow !== window)
		{
			try
			{
				const notification = await Reflect.get(rootWindow, 'BX').Runtime.loadExtension('ui.notification');
				center = notification.Center;
			}
			catch
			{
				// Fall back to the current frame when the root extension is unavailable.
			}
		}
		if (!this.#disposed && this.#loader === loader && this.#mountedScope === 'personal')
		{
			center.notify({
				content: Text.encode(Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_UNAVAILABLE') ?? ''),
				position: Position.TOP_RIGHT,
				useAirDesign: true,
				autofocus: false,
				testId: 'ai-limits-access-unavailable',
			});
		}
	}

	openBilling(link: BillingLink, view: LimitsView): Promise<boolean>
	{
		return this.#billing?.open(link, view) ?? Promise.resolve(false);
	}

	renderPersonal(view: LimitsView): void
	{
		if (!this.#options.personalUrl)
		{
			return;
		}
		if (view.scope !== 'personal')
		{
			throw new Error('Invalid AI personal limits view');
		}

		this.render(view);
	}

	renderCompany(view: LimitsView): void
	{
		if (view.scope !== 'company')
		{
			throw new Error('Invalid AI company limits view');
		}
		this.render(view);
	}

	private render(view: LimitsView): void
	{
		if (this.#loader && this.#mountedScope === view.scope)
		{
			this.#loader.hydrate(view);
		}
		else if (!this.#loader)
		{
			this.#view = view;
		}
	}

	private async refreshScope(scope: Scope): Promise<void>
	{
		if (this.#loader && this.#mountedScope === scope)
		{
			await this.#loader.load(scope);
		}
		else
		{
			await this.#api.read(scope);
		}
	}

	confirm(scope: Scope, offer: ResetOffer): Promise<ResetConfirmationOutcome>
	{
		if (this.#confirmation)
		{
			return this.#confirmation;
		}
		this.setResetPending(scope, true);
		const task = this.confirmCurrent(scope, offer);
		this.#confirmation = task;
		void task.then((result) => {
			if (result.kind === 'cancelled' || result.kind === 'unavailable')
			{
				this.setResetPending(scope, false);
			}
			if (this.#confirmation === task)
			{
				this.#confirmation = null;
			}
		});

		return task;
	}

	private setResetPending(scope: Scope, pending: boolean): void
	{
		if (this.#store && this.#mountedScope === scope)
		{
			this.#store.resetPending = pending;
		}
	}

	async recover(scope: Scope): Promise<ResetOutcome>
	{
		return this.#poll.recover(scope);
	}

	private async confirmCurrent(scope: Scope, input: ResetOffer): Promise<ResetConfirmationOutcome>
	{
		try
		{
			if (!['personal', 'company'].includes(scope))
			{
				return { kind: 'unavailable' };
			}

			if (!Array.isArray(input.resetWindows))
			{
				return this.unavailable(scope);
			}
			const offer: ResetOffer = {
				resetWindows: [...input.resetWindows],
				revision: input.revision,
				expiresAt: input.expiresAt,
				validUntil: input.validUntil,
			};

			if (this.#disposed)
			{
				return this.unavailable(scope);
			}
			const confirmed = await this.#dialog.open(scope, offer, (value) => {
				this.trackAction(scope, 'quota', value ? 'confirm_reset' : 'cancel_reset');
			});
			if (this.#disposed)
			{
				return { kind: 'unavailable' };
			}

			if (!confirmed)
			{
				return { kind: 'cancelled' };
			}
			const result = await this.#reset.confirm(scope, offer);
			if (this.#disposed)
			{
				return { kind: 'unavailable' };
			}
			this.#poll.watch(scope, result);

			return result;
		}
		catch
		{
			return this.unavailable(scope);
		}
	}

	private unavailable(scope: Scope): ResetOutcome
	{
		const outcome: ResetOutcome = { kind: 'unavailable' };
		this.#status.show(scope, { outcome, paused: false }, () => {
			void this.recover(scope);
		});

		return outcome;
	}

	destroy(): void
	{
		this.#disposed = true;
		this.#onPersonalAccessOpened = null;
		this.#personalPopup?.destroy();
		this.#dialog.dispose();
		this.#status.dispose();
		this.#poll.dispose();
		this.#reset.dispose();
		this.unmount();
	}

	private unmount(): void
	{
		this.#personalAccessPending = false;
		this.#pendingAnalyticsBlocks.clear();
		this.#billing?.dispose();
		this.#billing = null;
		this.#loader?.dispose();
		this.#loader = null;
		this.#store = null;
		this.#mountedScope = null;
		this.#app?.unmount();
		this.#app = null;
		this.#view = null;
	}
}

function analyticsSection(scope: Scope): 'company_screen' | 'personal_popup'
{
	return scope === 'company' ? 'company_screen' : 'personal_popup';
}
