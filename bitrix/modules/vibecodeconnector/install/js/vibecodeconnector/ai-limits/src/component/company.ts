import { Loc, Text, Type } from 'main.core';
import { Center, Position } from 'ui.notification';
import { BIcon } from 'ui.icon-set.api.vue';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { HeadlineSm, HeadlineXl, TextLg, TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import { type CompanyWindowId, type LimitsView, type ResetOffer } from '../const/types';
import { formatUsedPercentParts, formatVibeAmount } from '../lib/format-limit';
import { billingLink, type BillingLink } from '../feature/open-billing';
import { formatResetDate, resetTimestamp } from '../lib/window-time';
import { Window } from './window';
import { CompanyBilling } from './company-billing';
import { LimitsLoader } from './limits-loader';
import { CompanyQuotaHeader } from './company-quota-header';

import './company-limit-card.css';
import './company.css';

export const Company = defineComponent({
	name: 'VibecodeconnectorAiLimitsCompany',
	components: {
		BIcon,
		LimitsLoader,
		HeadlineSm,
		HeadlineXl,
		TextLg,
		TextSm,
		TextXs,
		Window,
		UiButton,
		CompanyBilling,
		CompanyQuotaHeader,
	},
	props: {
		refreshCompany: { type: Function as PropType<() => void>, default: null },
		view: { type: Object as PropType<LimitsView | null>, default: null },
		loading: { type: Boolean, default: false },
		resetPending: { type: Boolean, default: false },
		openUsage: {
			type: Function as PropType<(windowId: CompanyWindowId, opener: HTMLElement) => boolean | void>,
			default: null,
		},
		notifyAdmin: { type: Function as PropType<(requestId: string | null) => Promise<void>>, default: null },
		confirmReset: { type: Function as PropType<(offer: ResetOffer) => Promise<unknown>>, default: null },
		openBilling: {
			type: Function as PropType<(link: BillingLink, view: LimitsView) => Promise<boolean>>,
			default: null,
		},
	},
	emits: ['block-mounted', 'quota-action', 'quota-result'],
	data()
	{
		return { notificationWaiting: false, notificationSent: false };
	},
	watch: {
		view(): void { this.notificationSent = false; },
	},
	setup()
	{
		return {
			refreshIcon: Outline.REFRESH,
			AirButtonStyle,
			ButtonSize,
			Type,
			formatVibeAmount,
			formatUsedPercentParts,
		};
	},
	computed: {
		showNotification(): boolean
		{
			return this.view?.availability === 'fresh' && !this.view.ui.isAdmin
				&& ['warning', 'exhausted'].includes(this.view.state) && Boolean(this.view.adminNotification);
		},
		hasNativeSubscription(): boolean
		{
			return this.view?.companyBilling?.market.isAvailable === true
				|| this.view?.companyBilling?.vibePlus.isAvailable === true;
		},
		visible(): boolean
		{
			return this.view?.scope === 'company' && this.view.ui.eligible;
		},
		status(): string
		{
			if (this.view?.state === 'blocked')
			{
				return this.message('COMPANY_BLOCKED');
			}

			return this.message('UNAVAILABLE');
		},
		activeSubscription(): boolean
		{
			return this.view?.subscription?.active === true
				&& resetTimestamp(this.view.subscription.checkedAt as string) !== null;
		},
		subscriptionEnd(): string | null
		{
			return this.activeSubscription ? this.date(this.view?.subscription?.endsAt as string) : null;
		},
		canReset(): boolean
		{
			return this.view?.availability === 'fresh' && this.view.ui.isAdmin && this.view.actions.reset
				&& this.view.reset?.available === true && this.view.reset.offer !== null;
		},
		canViewBalance(): boolean
		{
			return this.view?.ui.isAdmin === true && this.view.ui.canViewBalance;
		},
		actions(): BillingLink[]
		{
			return this.view
				? (['purchase', 'manage', 'settings', 'topup'] as BillingLink[])
					.filter((link) => billingLink(link, this.view) !== null) : [];
		},
	},
	methods: {
		windowName(window: LimitsView['windows'][number]): string
		{
			return this.message(`RESET_WINDOW_${window.id.toUpperCase()}`) || window.name || window.id;
		},
		usageUrl(windowId: string): string | null
		{
			return ['day', 'week', 'month'].includes(windowId) ? `/ai-limits/company/usage/${windowId}/` : null;
		},
		handleUsageClick(event: MouseEvent, windowId: string): void
		{
			if (!this.usageUrl(windowId) || event.defaultPrevented || event.button !== 0)
			{
				return;
			}
			this.$emit('quota-action', 'quota', 'open_usage', windowId);
			if (!this.openUsage || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			{
				return;
			}

			if (this.openUsage(windowId as CompanyWindowId, event.currentTarget as HTMLElement) !== false)
			{
				event.preventDefault();
			}
		},
		async handleNotify(): Promise<void>
		{
			if (!this.showNotification || !this.view?.actions.request || !this.notifyAdmin
				|| this.notificationWaiting || this.notificationSent) { return; }
			this.$emit('quota-action', 'quota', 'notify_admin');
			this.notificationWaiting = true;
			try
			{
				await this.notifyAdmin(this.view.adminNotification?.requestId ?? null);
				this.notificationSent = true;
			}
			catch
			{
				Center.notify({
					content: Text.encode(this.message('NOTIFY_ERROR')),
					position: Position.TOP_RIGHT,
					useAirDesign: true,
					announcePoliteness: 'assertive',
				});
			}
			finally { this.notificationWaiting = false; }
		},
		message(key: string, replacements: Record<string, string> = {}): string
		{
			return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
		},
		date(value: string | null): string | null
		{
			const timestamp = resetTimestamp(value);

			return timestamp === null ? null : formatResetDate(timestamp);
		},
		handleRefresh(): void
		{
			if (!this.loading && !this.resetPending && this.refreshCompany)
			{
				this.refreshCompany();
			}
		},
		handleReset(): void
		{
			const reset = this.view?.reset;
			if (!this.resetPending && !this.loading && this.canReset && this.confirmReset && reset?.offer)
			{
				void this.confirmReset({ ...reset.offer, validUntil: reset.validUntil } as ResetOffer);
			}
		},
		handleBilling(link: BillingLink): void
		{
			if (this.openBilling && this.view)
			{
				if (link === 'settings')
				{
					this.$emit('quota-action', 'quota', link);
				}
				else if (link === 'topup')
				{
					this.$emit('quota-action', 'balance', 'top_up');
				}
				else
				{
					this.$emit('quota-action', 'subscription', link);
				}
				void this.openBilling(link, this.view);
			}
		},
	},
	template: `
		<main class="vibecodeconnector-ai-limits-company --ui-context-content-light" :aria-busy="loading">
			<LimitsLoader v-if="loading && !view" class="vibecodeconnector-ai-limits-company__loader"/>
			<TextSm v-else-if="!visible || view.state === 'blocked'"
				tag="p" role="status">{{ status }}</TextSm>
			<template v-if="visible">
				<section v-if="!hasNativeSubscription" class="vibecodeconnector-ai-limits-company__card"
					@vue:mounted="$emit('block-mounted', 'subscription', $event.el)">
					<HeadlineSm tag="h2">{{ message('COMPANY_SUBSCRIPTION') }}</HeadlineSm>
					<TextSm tag="p">
						{{ message(activeSubscription ? 'COMPANY_ACTIVE' : 'COMPANY_UNCONFIRMED') }}
					</TextSm>
					<TextSm v-if="subscriptionEnd" tag="p">
						{{ message('COMPANY_ENDS', { '#DATE#': subscriptionEnd }) }}
					</TextSm>
				</section>
				<CompanyBilling v-if="view.companyBilling" :options="view.companyBilling"
					@block-mounted="(block, element) => $emit('block-mounted', block, element)"
					@quota-action="(block, action) => $emit('quota-action', block, action)"
					@quota-result="(block, action, status) => $emit('quota-result', block, action, status)"/>
				<section v-if="!view.companyBilling && canViewBalance && (view.presentation.balance || view.presentation.seatsCost30Days)"
					class="vibecodeconnector-ai-limits-company__card"
					@vue:mounted="$emit('block-mounted', 'balance', $event.el)">
					<HeadlineSm tag="h2">{{ message('COMPANY_BALANCE_TITLE') }}</HeadlineSm>
					<TextSm v-if="view.presentation.balance" tag="p">
						{{ message('COMPANY_BALANCE', { '#AMOUNT#': formatVibeAmount(view.presentation.balance.amount) }) }}
					</TextSm>
					<TextSm v-if="view.presentation.seatsCost30Days" tag="p">
						{{ message('COMPANY_COST', { '#AMOUNT#': formatVibeAmount(view.presentation.seatsCost30Days.amount) }) }}
					</TextSm>
				</section>
				<div v-if="!view.companyBilling && openBilling" class="vibecodeconnector-ai-limits-company__actions">
					<UiButton v-for="link in actions" :key="link" :style="AirButtonStyle.OUTLINE"
						:text="message('BILLING_' + link.toUpperCase())" @click="handleBilling(link)"/>
				</div>
				<section v-if="view.windows.length || view.availability === 'unavailable' || refreshCompany"
					class="vibecodeconnector-ai-limits-company__quotas" data-testid="company-quotas"
					@vue:mounted="$emit('block-mounted', 'quota', $event.el)">
					<CompanyQuotaHeader :title="message('COMPANY_QUOTAS')" :subtitle="message('COMPANY_INDEPENDENT')">
						<div v-if="refreshCompany || (confirmReset && view.ui.isAdmin && (canReset || resetPending))"
							class="vibecodeconnector-ai-limits-company__reset">
							<button v-if="refreshCompany" type="button" class="vibecodeconnector-ai-limits-company__refresh"
								:aria-label="message('COMPANY_REFRESH_ARIA')" :title="message('COMPANY_REFRESH_ARIA')"
								:disabled="loading || resetPending" data-testid="company-refresh" @click="handleRefresh">
								<BIcon :name="refreshIcon" :size="20" aria-hidden="true"/>
							</button>
							<UiButton v-if="confirmReset && view.ui.isAdmin && (canReset || resetPending)"
								:text="message('RESET_CONFIRM')" :size="ButtonSize.SMALL"
								:style="AirButtonStyle.FILLED_WHITE" class="--ui-context-content-light"
								:dataset="{ testid: 'company-reset' }"
								:disabled="resetPending || loading" :loading="resetPending" @click="handleReset"/>
						</div>
					</CompanyQuotaHeader>
					<div class="vibecodeconnector-ai-limits-company__quota-body">
					<div v-if="showNotification" class="vibecodeconnector-ai-limits-company__notification">
						<TextSm tag="p">
							{{ message(view.state === 'exhausted' ? 'NOTIFY_QUOTA_EXHAUSTED' : 'NOTIFY_QUOTA_WARNING') }}
						</TextSm>
						<TextSm v-if="notificationSent || view.adminNotification.sent" tag="p" role="status"
							class="vibecodeconnector-ai-limits-company__actual" data-testid="ai-limits-notification-sent">
							{{ message('NOTIFY_SENT') }}
						</TextSm>
						<UiButton v-else-if="notifyAdmin && view.actions.request" :text="message('NOTIFY_ADMIN')"
							:loading="notificationWaiting" :style="AirButtonStyle.OUTLINE" @click="handleNotify"/>
					</div>
					<TextSm v-if="view.availability === 'unavailable'" tag="p" role="status">{{ status }}</TextSm>
					<div v-else class="vibecodeconnector-ai-limits-company__windows">
						<div v-for="window in view.windows" :key="window.id"
							class="vibecodeconnector-ai-limits-company__window"
							:data-window-state="window.usedPercent === null ? 'unavailable'
								: view.availability === 'stale' && window.status === 'unavailable' ? 'normal' : window.status"
							data-testid="company-limit-window">
							<div class="vibecodeconnector-ai-limits-company__window-top">
								<TextLg tag="h3" class="vibecodeconnector-ai-limits-company__window-title">{{ windowName(window) }}</TextLg>
								<TextSm v-if="usageUrl(window.id)" tag="a" :href="usageUrl(window.id)"
									class="vibecodeconnector-ai-limits-company__details" data-testid="company-usage-details"
									:aria-label="message('USAGE_DETAILS_' + window.id.toUpperCase() + '_ARIA')"
									@click="handleUsageClick($event, window.id)">{{ message('USAGE_DETAILS') }}</TextSm>
							</div>
							<div class="vibecodeconnector-ai-limits-company__progress">
								<Window scope="company" :window="window" :loading="loading" :historical="view.availability === 'stale'"/>
								<HeadlineXl v-if="Type.isNumber(window.usedPercent)" tag="div"
									class="vibecodeconnector-ai-limits-company__value" data-testid="company-limit-percent">
									<template v-for="(part, index) in formatUsedPercentParts(window.usedPercent)" :key="index">
										<TextXs v-if="part.type === 'percentSign' || part.type === 'literal'"
											class="vibecodeconnector-ai-limits-company__percent-sign">{{ part.value }}</TextXs>
										<template v-else>{{ part.value }}</template>
									</template>
								</HeadlineXl>
							</div>
						</div>
					</div>
					</div>
				</section>
			</template>
		</main>
	`,
});
