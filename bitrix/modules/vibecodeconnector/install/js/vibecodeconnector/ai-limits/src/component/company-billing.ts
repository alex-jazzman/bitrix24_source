import { Extension, Loc, Page, Text, Type, Uri } from 'main.core';
import { Center, Position } from 'ui.notification';
import { DateTimeFormat, Timezone } from 'main.date';
import { defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';
import { BIcon } from 'ui.icon-set.api.vue';
import { Outline } from 'ui.icon-set.api.core';
import { InfoHelper } from 'ui.info-helper';
import { LiveAnnouncer } from 'ui.a11y';
import { formatVibeBalance } from 'intranet.vibe-balance-format';
import 'ui.icon-set.outline';
import 'ui.system.tooltip';
import { getPlatformUrl, openPlatform } from 'vibecodeconnector.open-platform';
import { CompanyBillingActions, type SubscriptionAction } from '../infrastructure/service/company-billing-actions';
import { useLimitsStore } from '../model/limits-store';
import { type CompanyBilling as BillingOptions, type CompanySubscription, type CompanyBalance } from '../const/types';

type SubscriptionIntent = 'trial' | 'purchase' | 'renew' | 'manage' | 'upgrade';
type CompanySubscriptionAction = SubscriptionAction & { text: string; intent?: SubscriptionIntent };

function getSubscriptionIntent(cta: string | undefined): SubscriptionIntent | undefined
{
	switch (cta)
	{
		case 'buy':
			return 'purchase';
		case 'trial':
		case 'purchase':
		case 'renew':
		case 'manage':
		case 'upgrade':
			return cta;
		default:
			return undefined;
	}
}

function isUsableBalance(result: { balance: string; lastFetchedAt: number } | null | undefined): boolean
{
	const { balance, lastFetchedAt } = result ?? {};

	return Type.isString(balance) && /^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(balance)
		&& lastFetchedAt !== undefined && Number.isFinite(lastFetchedAt) && lastFetchedAt > 0;
}

function getBoxSubscriptionAction(subscription: CompanySubscription): CompanySubscriptionAction | null
{
	if (!subscription.button?.link)
	{
		return null;
	}

	return {
		kind: 'url',
		target: subscription.button.link,
		text: subscription.button.text,
	};
}

export const CompanyBilling = defineComponent({
	name: 'VibecodeconnectorAiLimitsCompanyBilling',
	components: { UiButton, BIcon },
	props: {
		options: { type: Object as PropType<BillingOptions>, required: true },
	},
	emits: ['block-mounted', 'quota-action', 'quota-result'],
	setup()
	{
		return { AirButtonStyle, Outline, actions: new CompanyBillingActions(), store: useLimitsStore() };
	},
	data()
	{
		return { refreshing: false, waiting: false, subscriptionWaiting: false, requested: false };
	},
	watch: {
		options(): void { this.requested = false; },
	},
	computed: {
		subscription(): CompanySubscription
		{
			return this.options.vibePlus?.isAvailable ? this.options.vibePlus : this.options.market;
		},
		isVibePlus(): boolean { return this.options.vibePlus?.isAvailable === true; },
		title(): string
		{
			if (this.isVibePlus)
			{
				return this.message(this.subscription.isTrialActive ? 'VIBE_TRIAL' : 'VIBE_TITLE');
			}

			const isMarketRenamed = Extension.getSettings('vibecodeconnector.ai-limits').get('isMarketRenamed');
			if (this.options.delivery === 'box')
			{
				return this.subscription.title || this.message(isMarketRenamed ? 'MARKET' : 'MARKET_WEST');
			}

			return this.message(isMarketRenamed ? 'MARKET_TITLE' : 'MARKET_TITLE_WEST');
		},
		subscriptionWarning(): boolean
		{
			return this.subscription.isAlmostExpired === true && !this.subscription.isAutoPay;
		},
		subscriptionButtonStyle(): string
		{
			return !this.isVibePlus && (this.subscription.isPaid || this.subscription.isDemo)
				&& !this.subscription.isExpired && !this.subscription.isAlmostExpired
				? AirButtonStyle.OUTLINE : AirButtonStyle.FILLED;
		},
		description(): string
		{
			return this.options.delivery === 'box'
				? this.subscription.messages?.remainder ?? ''
				: this.subscription.tillMessage || this.subscription.daysLeftMessage || '';
		},
		helpCode(): string
		{
			const market = this.subscription;
			if (market.description?.landingCode) { return market.description.landingCode; }
			if (market.region === 'ru' && market.isLicenseNeverPayed && !market.canBuy)
			{
				return 'limit_benefit_market';
			}

			if (market.isDemo) { return 'limit_benefit_market_trial_active'; }

			return market.isSubscriptionBought ? 'limit_benefit_market_active' : 'limit_benefit_market';
		},
		subscriptionAction(): CompanySubscriptionAction | null
		{
			const subscription = this.subscription;
			if (this.isVibePlus)
			{
				return this.getVibePlusSubscriptionAction(subscription);
			}

			if (this.options.delivery === 'box')
			{
				return getBoxSubscriptionAction(subscription);
			}

			if (subscription.subscriptionAction?.type === 'url'
				&& subscription.subscriptionAction.openMode === 'sideSlider')
			{
				return {
					kind: 'slider',
					target: subscription.subscriptionAction.url,
					params: subscription.subscriptionAction.params,
					text: this.message('PURCHASE'),
					intent: 'purchase',
				};
			}

			if (!subscription.isPaid && !subscription.isDemo && !subscription.isDemoUsed)
			{
				return {
					kind: subscription.landingBuyCode ? 'promoter' : 'demo',
					target: subscription.isLicenseNeverPayed && !subscription.canBuy
						? 'limit_benefit_market' : subscription.landingBuyCode ?? '',
					text: this.message('TRY'),
					intent: 'trial',
				};
			}

			if (!subscription.isAdmin || subscription.isAutoPay)
			{
				return null;
			}

			return {
				kind: subscription.canBuy ? 'url' : 'promoter',
				target: subscription.canBuy ? subscription.buyPath ?? '' : 'limit_subscription_market_bundle',
				text: this.message(subscription.isPaid ? 'RENEW' : 'PURCHASE'),
				intent: subscription.isPaid ? 'renew' : 'purchase',
			};
		},
		isExternalBoxLink(): boolean
		{
			return this.options.delivery === 'box' && this.subscriptionAction?.kind === 'url'
				&& new URL(this.subscriptionAction.target, window.location.href).origin !== window.location.origin;
		},
		balance(): CompanyBalance { return this.options.vibeBalance; },
		hasBalance(): boolean { return this.balance.balanceState === 'available' && this.balance.balance !== null && this.balance.balance !== undefined; },
		balanceValue(): string { return this.hasBalance ? formatVibeBalance(this.balance.balance ?? '') : ''; },
		balanceUpdated(): string
		{
			const timestamp = this.balance.lastFetchedAt ?? 0;
			return timestamp > 0 ? this.message('UPDATED', {
				'#DATE#': DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATETIME'), Timezone.UserTime.getDate(timestamp)),
			}) : '';
		},
		balanceAction(): string
		{
			if (!this.hasBalance) { return getPlatformUrl() ? 'go' : 'none'; }

			return this.requested ? 'requested' : this.balance.action ?? 'none';
		},
		dashboardLink()
		{
			return {
				href: getPlatformUrl() || undefined,
				target: '_blank',
				rel: 'noopener noreferrer',
				'data-slider-ignore-autobinding': true,
				'aria-disabled': !getPlatformUrl(),
				onClick: this.handleDashboardClick,
			};
		},
		balanceActionText(): string
		{
			return this.message(({ purchase: 'TOPUP', request: 'REQUEST', requested: 'REQUESTED', go: 'GO' })
				[this.balanceAction] ?? 'GO');
		},
	},
	methods: {
		getVibePlusSubscriptionAction(subscription: CompanySubscription): CompanySubscriptionAction | null
		{
			if (subscription.cta === 'trial')
			{
				return { kind: 'vibeTrial', target: '', text: this.message('TRY'), intent: 'trial' };
			}

			if (!subscription.ctaTarget)
			{
				return null;
			}

			const purchase = subscription.cta === 'buy';

			return {
				kind: 'url',
				target: purchase
					? new Uri(subscription.ctaTarget).setQueryParam('request_product', 'vibe').toString()
					: subscription.ctaTarget,
				text: this.message(purchase ? 'PURCHASE' : 'MANAGE'),
				intent: getSubscriptionIntent(subscription.cta) ?? 'manage',
			};
		},
		refreshLabel(): string
		{
			return Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_REFRESH_ARIA') ?? '';
		},
		message(code: string, replacements = {}): string
		{
			return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_COMPANY_BILLING_${code}`, replacements) ?? '';
		},
		showHelp(): void
		{
			this.$emit('quota-action', 'subscription', 'help');
			if (this.isVibePlus) { InfoHelper.show('redirect=detail&code=26027119', {}); }
			else { this.actions.showHelp(this.helpCode); }
		},
		showBalanceHelp(): void
		{
			this.$emit('quota-action', 'balance', 'help');
			Reflect.get(Page.getRootWindow(), 'BX').Helper.show('redirect=detail&code=28506820');
		},
		handleDashboardClick(event: MouseEvent): void
		{
			if (openPlatform(event))
			{
				this.$emit('quota-action', 'balance', 'open_platform');
			}
		},
		trackSubscriptionLink(): void
		{
			if (this.subscriptionAction?.intent)
			{
				this.$emit('quota-action', 'subscription', this.subscriptionAction.intent);
			}
		},
		async runSubscription(): Promise<void>
		{
			if (this.subscriptionWaiting || !this.subscriptionAction) { return; }
			this.subscriptionWaiting = true;
			this.trackSubscriptionLink();
			try { await this.actions.subscription(this.subscriptionAction); }
			catch { this.showError(this.message('ERROR')); }
			finally { this.subscriptionWaiting = false; }
		},
		async refreshBalance(): Promise<void>
		{
			if (this.refreshing)
			{
				return;
			}

			this.refreshing = true;
			this.$emit('quota-action', 'balance', 'refresh');

			let status: 'success' | 'error' = 'error';
			try
			{
				const result = await this.actions.refreshBalance();
				this.store.updateCompanyBalance(result);
				status = isUsableBalance(result) ? 'success' : 'error';
			}
			catch
			{
				this.showError(Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_REFRESH_ERROR') ?? '');
			}
			finally
			{
				this.refreshing = false;
				this.$emit('quota-result', 'balance', 'refresh', status);
			}
		},
		async runBalance(): Promise<void>
		{
			if (this.waiting || this.balanceAction !== 'request')
			{
				return;
			}

			this.waiting = true;
			this.$emit('quota-action', 'balance', 'request_top_up');
			let status: 'success' | 'error' = 'error';
			try
			{
				await this.actions.requestTopUp();
				status = 'success';
				this.requested = true;
				LiveAnnouncer.announce(this.message('REQUESTED'), 'polite');
			}
			catch { this.showError(this.message('ERROR')); }
			finally
			{
				this.waiting = false;
				this.$emit('quota-result', 'balance', 'request_top_up', status);
			}
		},
		showError(message: string): void
		{
			Center.notify({
				content: Text.encode(message),
				position: Position.TOP_RIGHT,
				useAirDesign: true,
				announcePoliteness: 'assertive',
			});
		},
	},
	template: `
		<section v-if="subscription.isAvailable || balance.isAvailable" class="vibecodeconnector-ai-limits-company__billing"
			data-testid="ai-limits-company-billing">
			<div v-if="subscription.isAvailable" class="vcc-company-billing__row" data-testid="company-subscription"
				:class="{ '--alert': subscription.isExpired, '--warning': subscriptionWarning }"
				@vue:mounted="$emit('block-mounted', 'subscription', $event.el)">
				<span class="vcc-company-billing__market-icon">
					<BIcon :name="Outline.MARKET" :size="26"/>
				</span>
				<div class="vcc-company-billing__content">
					<div class="vcc-company-billing__title">
						<h2>{{ title }}</h2>
						<button type="button" class="vcc-company-billing__help" :aria-label="message('HELP')" @click="showHelp">
							<BIcon :name="Outline.QUESTION" :size="20"/>
						</button>
					</div>
					<div v-if="description" class="vcc-company-billing__description">{{ description }}</div>
				</div>
				<a v-if="isExternalBoxLink" :href="subscriptionAction.target" target="_blank" rel="noopener noreferrer"
					class="ui-btn --air ui-btn-no-caps" :class="subscriptionButtonStyle">
					<span class="ui-btn-text"><span class="ui-btn-text-inner">{{ subscriptionAction.text }}</span></span>
				</a>
				<UiButton v-else-if="subscriptionAction?.kind === 'url'"
					:key="subscriptionAction.target" :text="subscriptionAction.text" :link="subscriptionAction.target"
					:style="subscriptionButtonStyle" @click="trackSubscriptionLink"/>
				<UiButton v-else-if="subscriptionAction" :text="subscriptionAction.text" :loading="subscriptionWaiting"
					:style="subscriptionButtonStyle" @click="runSubscription"/>
				<span v-else-if="subscription.isAutoPay">{{ subscription.autoPayTitle }}</span>
			</div>
			<div v-if="balance.isAvailable" class="vcc-company-billing__row" :data-balance-alert="balance.balanceAlert"
				@vue:mounted="$emit('block-mounted', 'balance', $event.el)">
				<a class="vcc-company-billing__dashboard" v-bind="dashboardLink" :aria-label="message('GO')">
					<BIcon :name="Outline.VIBECODE" :size="30" class="vcc-company-billing__icon"/>
				</a>
				<div class="vcc-company-billing__content">
					<div class="vcc-company-billing__title">
						<h2><a class="vcc-company-billing__dashboard" v-bind="dashboardLink">{{ message('BALANCE') }}</a></h2>
						<button type="button" class="vcc-company-billing__help" :aria-label="message('HELP')" @click="showBalanceHelp">
							<BIcon :name="Outline.QUESTION" :size="20"/>
						</button>
					</div>
					<div v-if="hasBalance" class="vcc-company-billing__balance">
						<a class="vcc-company-billing__dashboard vcc-company-billing__value"
							v-bind="dashboardLink"
							:data-ui-tooltip="balanceUpdated || null" data-ui-tooltip-position="bottom">
							<span data-testid="company-vibe-balance-value">{{ balanceValue }}</span>&nbsp;Ꝟ
						</a>
						<button type="button" class="vcc-company-billing__help vcc-company-billing__refresh"
							:disabled="refreshing" :aria-busy="refreshing"
							:aria-label="refreshLabel()" @click="refreshBalance"
							data-testid="company-vibe-balance-refresh">
							<BIcon :name="Outline.REFRESH" :size="12" :class="{ '--refreshing': refreshing }"/>
						</button>
					</div>
				</div>
				<span v-if="balanceAction === 'requested'" class="vcc-company-billing__requested" role="status" data-testid="company-vibe-balance-action">
					{{ balanceActionText }}
				</span>
				<a v-else-if="balanceAction === 'go'" v-bind="dashboardLink" data-testid="company-vibe-balance-action"
					class="ui-btn --air ui-btn-no-caps" :class="AirButtonStyle.OUTLINE">
					<span class="ui-btn-text"><span class="ui-btn-text-inner">{{ balanceActionText }}</span></span>
				</a>
				<UiButton v-else-if="balanceAction === 'purchase' && balance.purchaseUrl"
					:key="balance.purchaseUrl" :text="balanceActionText" :link="balance.purchaseUrl"
					:style="AirButtonStyle.OUTLINE" :dataset="{ testid: 'company-vibe-balance-action' }"
					@click="$emit('quota-action', 'balance', 'purchase')"/>
				<UiButton v-else-if="balanceAction === 'request'" :text="balanceActionText" :loading="waiting"
					:style="AirButtonStyle.OUTLINE" :dataset="{ testid: 'company-vibe-balance-action' }" @click="runBalance"/>
			</div>
		</section>
	`,
});
