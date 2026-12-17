import { Loc, Type } from 'main.core';
import { HeadlineLg, HeadlineSm, HeadlineXs, TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { BMenu } from 'ui.system.menu.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import { type LimitsView, type ResetOffer } from '../const/types';
import { formatMultiplier, formatUsedPercent, formatVibeAmount, formatPersonalWindowName } from '../lib/format-limit';
import { getAgentName } from '../lib/agent-name';
import { formatTierName } from '../lib/tier-name';
import { formatResetDate, formatTileResetDuration, resetTimestamp } from '../lib/window-time';
import { PersonalWindows } from './windows';
import { PersonalSkeleton } from './personal-skeleton';
import { BIcon } from 'ui.icon-set.api.vue';
import { Outline, Solid } from 'ui.icon-set.api.core';
import 'ui.icon-set.solid';
import 'ui.icon-set.outline';

import './personal.css';

export const Personal = defineComponent({
	name: 'VibecodeconnectorAiLimitsPersonal',
	components: {
		HeadlineLg, HeadlineSm, HeadlineXs, TextSm, TextXs,
		PersonalWindows, PersonalSkeleton, UiButton, BIcon, BMenu,
	},
	props: {
		refreshSubscription: { type: Function as PropType<(action: 'refresh' | 'retry') => void>, default: null },
		openPersonalAccess: { type: Function as PropType<() => Promise<boolean>>, default: null },
		confirmReset: { type: Function as PropType<(offer: ResetOffer) => Promise<unknown>>, default: null },
		view: { type: Object as PropType<LimitsView | null>, default: null },
		loading: { type: Boolean, default: false },
		loadFailed: { type: Boolean, default: false },
		resetPending: { type: Boolean, default: false },
	},
	emits: ['block-mounted', 'quota-action'],
	setup()
	{
		return {
			productIcon: Solid.CROWN as string, refreshIcon: Outline.REFRESH, moreIcon: Outline.MORE_M,
			AirButtonStyle, ButtonSize,
			formatVibeAmount, formatMultiplier, formatTierName,
			agentName: getAgentName(),
		};
	},
	data()
	{
		return {
			now: Date.now(),
			clock: undefined as number | undefined,
			openingAccess: false,
			subscriptionMenuOpen: false,
			subscriptionHeader: null as { effectiveTier: unknown; nextChargeAt: string | null } | null,
		};
	},
	mounted(): void
	{
		this.clock = window.setInterval(() => { this.now = Date.now(); }, 60000);
	},
	beforeUnmount(): void
	{
		window.clearInterval(this.clock);
	},
	watch: {
		view: {
			immediate: true,
			handler(): void
			{
				if (!this.loading || !this.subscriptionHeader) { this.rememberSubscriptionHeader(); }
			},
		},
		loading(loading: boolean): void
		{
			if (!loading) { this.rememberSubscriptionHeader(); }
		},
	},
	computed: {
		initialLoading(): boolean
		{
			return this.loading && !this.view;
		},
		backgroundRefreshing(): boolean
		{
			return this.loading && this.subscriptionHeader !== null
				&& this.view?.scope === 'personal' && this.view.ui.eligible && this.view.state !== 'blocked';
		},
		visible(): boolean
		{
			return this.view?.scope === 'personal' && this.view.ui.eligible;
		},
		tierCode(): unknown
		{
			return this.view?.personalContext?.effectiveTier
				?? (this.backgroundRefreshing ? this.subscriptionHeader?.effectiveTier : null);
		},
		tierName(): string | null
		{
			return formatTierName(this.tierCode);
		},
		status(): string
		{
			if (this.view?.state === 'blocked')
			{
				return this.message('PERSONAL_BLOCKED');
			}

			return this.message('UNAVAILABLE');
		},
		chargeIn(): string | null
		{
			return this.remaining(this.view?.presentation.nextChargeAt
				?? (this.backgroundRefreshing ? this.subscriptionHeader?.nextChargeAt : null) ?? null);
		},
		changeTierDisabled(): boolean
		{
			return !this.openPersonalAccess || this.openingAccess || this.loading || this.view?.state === 'blocked';
		},
		actualDate(): string | null
		{
			return this.date(this.view?.actualAt ?? null);
		},
		previousTier(): string | null
		{
			const tier = this.view?.presentation.previousTier;

			return tier === 'FREE' ? null : formatTierName(tier);
		},
		windowsText(): string
		{
			return this.message('PERSONAL_WINDOWS', {
				'#WINDOWS#': this.view?.windows.map(formatPersonalWindowName).join(', ') ?? '',
			});
		},
		stops(): boolean
		{
			return this.view?.windows.some((window) => window.isBlocking) ?? false;
		},
		attentionWindow(): LimitsView['windows'][number] | null
		{
			if (this.view?.availability !== 'fresh' || this.view.state === 'blocked')
			{
				return null;
			}

			return this.view.windows.reduce((maximum, window) => {
				return Type.isNumber(window.usedPercent) && Number.isFinite(window.usedPercent)
					&& (window.status === 'warning' || window.status === 'exhausted')
					&& window.usedPercent > (maximum?.usedPercent ?? -Infinity)
					? window : maximum;
			}, null as LimitsView['windows'][number] | null);
		},
		attentionText(): string
		{
			const window = this.attentionWindow;
			if (!window)
			{
				return '';
			}
			const key = window.status === 'exhausted'
				? (window.isBlocking ? 'STATUS_EXHAUSTED_ARIA' : 'STATUS_CONTINUES_ARIA') : 'STATUS_WARNING_ARIA';

			return this.message(key, {
				'#WINDOW_NAME#': formatPersonalWindowName(window),
				'#PERCENT#': formatUsedPercent(window.usedPercent),
			});
		},
		resetIn(): string | null
		{
			return this.remaining(this.attentionWindow?.resetAt ?? null);
		},
	},
	methods: {
		rememberSubscriptionHeader(): void
		{
			const view = this.view;
			this.subscriptionHeader = view?.scope === 'personal' && view.availability === 'fresh'
				&& view.ui.eligible && view.state !== 'blocked'
				? { effectiveTier: view.personalContext?.effectiveTier, nextChargeAt: view.presentation.nextChargeAt }
				: null;
		},
		toggleSubscriptionMenu(): void
		{
			if (this.changeTierDisabled)
			{
				return;
			}
			this.subscriptionMenuOpen = !this.subscriptionMenuOpen;
			if (this.subscriptionMenuOpen)
			{
				this.$emit('quota-action', 'subscription', 'open_menu');
			}
		},
		async changeTier(action: 'change_plan' | 'cancel_subscription'): Promise<void>
		{
			if (this.changeTierDisabled)
			{
				return;
			}
			this.$emit('quota-action', 'subscription', action);
			this.openingAccess = true;
			try
			{
				await this.openPersonalAccess();
			}
			finally
			{
				this.openingAccess = false;
			}
		},
		reset(): void
		{
			const reset = this.view?.reset;
			if (!this.resetPending && !this.loading && this.confirmReset && reset?.offer)
			{
				void this.confirmReset({ ...reset.offer, validUntil: reset.validUntil } as ResetOffer);
			}
		},
		message(key: string, replacements: Record<string, string> = {}): string
		{
			return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
		},
		remaining(value: string | null): string | null
		{
			const timestamp = resetTimestamp(value);

			return timestamp !== null && timestamp > this.now ? formatTileResetDuration(timestamp, this.now) : null;
		},
		date(value: string | null): string | null
		{
			const timestamp = resetTimestamp(value);

			return timestamp === null ? null : formatResetDate(timestamp);
		},
	},
	template: `
		<main class="vibecodeconnector-ai-limits-personal --ui-context-content-light" :aria-busy="loading">
			<HeadlineSm tag="h1">{{ agentName }}</HeadlineSm>
			<div v-if="initialLoading" role="status" :aria-label="message('LOADING_ARIA')">
				<PersonalSkeleton/>
			</div>
			<TextSm v-else-if="!backgroundRefreshing
				&& (!visible || view.availability === 'unavailable' || view.state === 'blocked')"
				tag="p" role="status">{{ status }}</TextSm>
			<UiButton v-if="loadFailed && refreshSubscription" :text="message('PERSONAL_REFRESH')"
				:size="ButtonSize.SMALL" :style="AirButtonStyle.OUTLINE" :disabled="loading || resetPending"
				@click="refreshSubscription('retry')"/>
			<template v-if="visible">
				<section v-if="view.displayTier" class="vibecodeconnector-ai-limits-personal__card">
					<HeadlineSm tag="h2" accent>{{ formatTierName(view.displayTier.code) }}</HeadlineSm>
				</section>
				<section v-else-if="tierName || chargeIn || view.presentation.nextChargeAmount"
					class="vibecodeconnector-ai-limits-personal__card --subscription" :data-tier="tierName"
					@vue:mounted="$emit('block-mounted', 'subscription', $event.el)">
					<button v-if="refreshSubscription" type="button" class="vibecodeconnector-ai-limits-personal__refresh"
						:aria-label="message('PERSONAL_REFRESH')" :title="message('PERSONAL_REFRESH')"
						:disabled="loading || resetPending" @click="refreshSubscription('refresh')">
						<BIcon :name="refreshIcon" :size="20" aria-hidden="true"/>
					</button>
					<HeadlineLg v-if="tierName" tag="h2" accent>{{ tierName }}</HeadlineLg>
					<div class="vibecodeconnector-ai-limits-personal__subscription-details">
						<TextSm v-if="previousTier && tierCode === 'FREE'" tag="p">
							{{ message('PERSONAL_PREVIOUS', { '#TIER#': previousTier }) }}
						</TextSm>
						<TextSm tag="p">
							{{ chargeIn ? message('PERSONAL_CHARGE_IN', { '#DURATION#': chargeIn })
								: message('PERSONAL_CHARGE_DATE', { '#DATE#': '—' }) }}
						</TextSm>
						<TextSm v-if="view.presentation.nextChargeAmount" tag="p">
							{{ message('PERSONAL_CHARGE_AMOUNT', {
								'#AMOUNT#': formatVibeAmount(view.presentation.nextChargeAmount.amount) }) }}
						</TextSm>
						<TextSm v-if="tierCode === 'FREE' && view.presentation.proMonthlyPrice
							&& view.presentation.proLimitMultiplier" tag="p">
							{{ message('PERSONAL_PRO', { '#MULTIPLIER#': formatMultiplier(view.presentation.proLimitMultiplier),
								'#AMOUNT#': formatVibeAmount(view.presentation.proMonthlyPrice.amount) }) }}
						</TextSm>
					</div>
					<div class="vibecodeconnector-ai-limits-personal__actions">
						<UiButton :text="message('PERSONAL_CHANGE_TIER')" :style="AirButtonStyle.FILLED_WHITE"
							:disabled="changeTierDisabled" :loading="openingAccess" @click="changeTier('change_plan')"/>
						<template v-if="view.personalContext?.hasPaidSubscription">
							<button type="button" ref="subscriptionMenuButton"
								class="vibecodeconnector-ai-limits-personal__more"
								:aria-label="message('BILLING_MANAGE')" :title="message('BILLING_MANAGE')"
								aria-haspopup="menu" :aria-expanded="subscriptionMenuOpen" :disabled="changeTierDisabled"
								@click="toggleSubscriptionMenu">
								<BIcon :name="moreIcon" :size="24" aria-hidden="true"/>
							</button>
							<BMenu v-if="subscriptionMenuOpen && !changeTierDisabled"
								:options="{ bindElement: $refs.subscriptionMenuButton,
									className: 'vibecodeconnector-ai-limits-subscription-menu',
									items: [{ title: message('PERSONAL_CANCEL_SUBSCRIPTION'),
										onClick: () => changeTier('cancel_subscription') }] }"
								@close="subscriptionMenuOpen = false"/>
						</template>
					</div>
				</section>
				<div v-if="attentionWindow" class="vibecodeconnector-ai-limits-personal__notice"
					:class="{ '--exhausted': attentionWindow.status === 'exhausted' }" role="status">
					<div class="vibecodeconnector-ai-limits-personal__notice-icon">
						<BIcon :name="productIcon" :size="22" aria-hidden="true"/>
					</div>
					<div class="vibecodeconnector-ai-limits-personal__notice-text">
						<TextXs tag="p" accent>{{ attentionText }}</TextXs>
						<TextXs v-if="resetIn" tag="p">
							{{ message('RESET_IN', { '#DURATION#': resetIn }) }}
						</TextXs>
					</div>
				</div>
				<section v-if="view.windows.length" class="vibecodeconnector-ai-limits-personal__card --quotas"
					@vue:mounted="$emit('block-mounted', 'quota', $event.el)">
					<div class="vibecodeconnector-ai-limits-personal__quota-heading">
						<HeadlineXs tag="h2" accent>{{ message('PERSONAL_QUOTAS') }}</HeadlineXs>
						<div v-if="confirmReset && (resetPending || (view.availability === 'fresh' && view.actions.reset
							&& view.reset?.available && view.reset.offer))" class="vibecodeconnector-ai-limits-personal__reset">
							<UiButton :text="message('RESET_CONFIRM')" :size="ButtonSize.SMALL"
								:style="AirButtonStyle.OUTLINE" :disabled="resetPending || loading"
								:loading="resetPending" @click="reset"/>
						</div>
					</div>
					<PersonalWindows :windows="view.windows" :loading="loading" :tileSize="68"
						:historical="view.availability === 'stale'"/>
					<TextXs v-if="view.availability === 'stale' && actualDate" tag="p"
						class="vibecodeconnector-ai-limits-personal__actual" data-testid="ai-limits-actual-caption">
						{{ message('PERSONAL_ACTUAL', { '#DATE#': actualDate }) }}
					</TextXs>
					<TextSm v-if="tierCode === 'FREE' && view.state === 'exhausted' && stops" tag="p">
						{{ message('PERSONAL_FREE_EXHAUSTED') }}
					</TextSm>
				</section>
				<section class="vibecodeconnector-ai-limits-personal__card --explanation">
					<HeadlineXs tag="h2" accent>{{ message('PERSONAL_EXPLANATION') }}</HeadlineXs>
					<TextXs tag="p">
						{{ message('PERSONAL_SUBSCRIPTION_DESCRIPTION', { '#COPILOT_NAME#': agentName }) }}
					</TextXs>
					<TextXs v-if="view.windows.length" tag="p">{{ windowsText }}</TextXs>
					<TextXs v-if="stops" tag="p">{{ message('PERSONAL_STOP') }}</TextXs>
					<TextXs tag="p">{{ message('PERSONAL_INDEPENDENT') }}</TextXs>
				</section>
			</template>
		</main>
	`,
});
