import { Loc } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BIcon } from 'ui.icon-set.api.vue';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { HeadlineXl, TextMd, TextSm, Text2Xs, TextXs } from 'ui.system.typography.vue';

import { type CompanyUsageState, type CompanyWindowId } from '../const/types';
import { formatUsedPercent, formatUsedPercentParts } from '../lib/format-limit';
import { LimitsLoader } from './limits-loader';
import { CompanyQuotaHeader } from './company-quota-header';

import './company-limit-card.css';
import './company-usage.css';

export const CompanyUsage = defineComponent({
	name: 'VibecodeconnectorAiLimitsCompanyUsage',
	components: { BIcon, UiButton, HeadlineXl, TextMd, TextSm, Text2Xs, TextXs, LimitsLoader, CompanyQuotaHeader },
	props: {
		state: { type: Object as PropType<CompanyUsageState>, required: true },
		windowId: { type: String as PropType<CompanyWindowId>, required: true },
		retry: { type: Function as PropType<(action: 'refresh' | 'retry') => void>, required: true },
	},
	setup()
	{
		return {
			refreshIcon: Outline.REFRESH,
			AirButtonStyle,
			ButtonSize,
			formatUsedPercent,
			formatUsedPercentParts,
		};
	},
	computed: {
		title(): string
		{
			return this.message(`TITLE_${this.windowId.toUpperCase()}`);
		},
		loading(): boolean
		{
			return this.state.status === 'idle' || this.state.status === 'loading' || this.state.refreshing === true;
		},
		initialLoading(): boolean
		{
			return this.loading && this.state.usage === null && this.state.status !== 'error';
		},
		available(): boolean
		{
			return this.state.usage?.windowId === this.windowId && this.state.usage.availability !== 'unavailable';
		},
		empty(): boolean
		{
			const usage = this.state.usage;

			return this.available && usage !== null
				&& usage.totalUsedPercent === 0 && usage.groups.length === 0;
		},
	},
	methods: {
		message(key: string): string
		{
			return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_USAGE_${key}`) ?? '';
		},
		visualPercent(percent: number): number
		{
			return Math.max(0, Math.min(100, percent));
		},
		handleRetry(action: 'refresh' | 'retry'): void
		{
			if (!this.loading)
			{
				this.retry(action);
			}
		},
	},
	template: `
		<main class="vibecodeconnector-ai-limits-usage --ui-context-content-light"
			aria-labelledby="company-usage-title" :aria-busy="loading" data-testid="company-usage">
			<section class="vibecodeconnector-ai-limits-usage__sheet">
				<CompanyQuotaHeader :title="title" headingTag="h1" headingId="company-usage-title">
					<div class="vibecodeconnector-ai-limits-usage__summary">
						<dl class="vibecodeconnector-ai-limits-usage__total">
							<Text2Xs v-show="available" tag="dt">{{ message('TOTAL') }}</Text2Xs>
							<dd class="vibecodeconnector-ai-limits-usage__total-row">
								<button type="button" class="vibecodeconnector-ai-limits-usage__refresh"
									:aria-label="message('REFRESH_ARIA')" :title="message('REFRESH_ARIA')"
									:disabled="loading" data-testid="company-usage-refresh" @click="handleRetry('refresh')">
									<BIcon :name="refreshIcon" :size="16" aria-hidden="true"/>
								</button>
								<HeadlineXl v-if="available" tag="span" class="vibecodeconnector-ai-limits-usage__total-value"
									data-testid="company-usage-total">
									{{ formatUsedPercent(state.usage.totalUsedPercent) }}
								</HeadlineXl>
							</dd>
						</dl>
					</div>
				</CompanyQuotaHeader>
				<div class="vibecodeconnector-ai-limits-usage__body">
					<div class="vibecodeconnector-ai-limits-usage__content">
						<div v-if="available && state.status === 'error'"
							class="vibecodeconnector-ai-limits-usage__actual">
							<TextMd tag="p" role="alert">{{ message('ERROR') }}</TextMd>
						</div>
						<div v-if="initialLoading" class="vibecodeconnector-ai-limits-usage__placeholder">
							<LimitsLoader/>
						</div>
						<template v-else-if="!available">
							<div class="vibecodeconnector-ai-limits-usage__placeholder">
								<TextMd tag="p" role="status">{{ message('UNAVAILABLE') }}</TextMd>
								<UiButton :text="message('RETRY')" :style="AirButtonStyle.FILLED" :size="ButtonSize.LARGE"
									:disabled="loading" :dataset="{ testid: 'company-usage-retry' }" @click="handleRetry('retry')"/>
							</div>
						</template>
						<template v-else>
							<TextMd v-if="empty" tag="p" class="vibecodeconnector-ai-limits-usage__empty" role="status">
								{{ message('EMPTY') }}
							</TextMd>
							<TextSm v-else-if="state.usage.groups.length === 0" tag="p" role="status"
								class="vibecodeconnector-ai-limits-usage__empty">{{ message('NO_BREAKDOWN') }}</TextSm>
							<ul v-else class="vibecodeconnector-ai-limits-usage__groups">
								<li v-for="(group, index) in state.usage.groups" :key="group.id + '-' + index"
									class="vibecodeconnector-ai-limits-usage__group" data-testid="company-usage-group">
									<div class="vibecodeconnector-ai-limits-usage__row-heading">
										<TextMd :id="'company-usage-group-' + index" tag="span">{{ group.title }}</TextMd>
										<HeadlineXl tag="span" class="vibecodeconnector-ai-limits-usage__value">
											<template v-for="(part, index) in formatUsedPercentParts(group.usedPercent)" :key="index">
												<TextXs v-if="part.type === 'percentSign' || part.type === 'literal'"
													class="vibecodeconnector-ai-limits-usage__percent-sign">{{ part.value }}</TextXs>
												<template v-else>{{ part.value }}</template>
											</template>
										</HeadlineXl>
									</div>
									<div class="vibecodeconnector-ai-limits-usage__track" role="progressbar"
										:aria-labelledby="'company-usage-group-' + index" :aria-valuenow="visualPercent(group.usedPercent)"
										aria-valuemin="0" aria-valuemax="100" :aria-valuetext="formatUsedPercent(group.usedPercent)">
										<div class="vibecodeconnector-ai-limits-usage__bar" data-testid="company-usage-bar"
											:style="{ width: visualPercent(group.usedPercent) + '%' }"/>
									</div>
								</li>
							</ul>
						</template>
					</div>
				</div>
			</section>
		</main>
	`,
});
