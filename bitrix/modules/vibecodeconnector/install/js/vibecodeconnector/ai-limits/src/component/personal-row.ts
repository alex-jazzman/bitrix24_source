import { Loc } from 'main.core';
import { defineComponent, type PropType, ref, watchEffect } from 'ui.vue3';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import { BIcon } from 'ui.icon-set.api.vue';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { COWORK_ADMIN_ICON_CLASS } from 'vibecodeconnector.cowork-admin';

import { type LimitsView } from '../const/types';
import { getAgentName } from '../lib/agent-name';
import { formatTierName } from '../lib/tier-name';
import { formatRemainingPercent } from '../lib/format-limit';
import { attentionWindow } from '../feature/attention-window';
import './personal-row.css';

export const PersonalRow = defineComponent({
	name: 'VibecodeconnectorAiLimitsPersonalRow',
	components: { TextSm, TextXs, BIcon },
	props: {
		view: { type: Object as PropType<LimitsView>, required: true },
		openPersonal: { type: Function as PropType<() => void>, required: true },
	},
	setup()
	{
		const statusSpace = ref<HTMLElement | null>(null);
		const fullStatus = ref<HTMLElement | null>(null);
		const compactStatus = ref(false);

		watchEffect((onCleanup) => {
			const space = statusSpace.value;
			const full = fullStatus.value;
			if (!space || !full)
			{
				return;
			}

			const observer = new ResizeObserver(() => {
				compactStatus.value = full.getBoundingClientRect().width > space.getBoundingClientRect().width;
			});
			observer.observe(space);
			observer.observe(full);
			onCleanup(() => observer.disconnect());
		}, { flush: 'post' });

		return {
			statusSpace,
			fullStatus,
			compactStatus,
			productIcon: COWORK_ADMIN_ICON_CLASS,
			chevronIcon: Outline.CHEVRON_RIGHT_S as string,
		};
	},
	computed: {
		visible(): boolean
		{
			return this.view.scope === 'personal' && this.view.ui.eligible;
		},
		attentionWindow(): LimitsView['windows'][number] | null
		{
			return attentionWindow(this.view);
		},
		attentionLevel(): string
		{
			return this.attentionWindow?.status ?? 'normal';
		},
		remainingPercent(): string
		{
			const window = this.attentionWindow;

			return window === null ? '' : formatRemainingPercent(window.usedPercent ?? 0);
		},
		attentionText(): string
		{
			return this.remainingPercent && this.message('COMPANY_ROW_REMAINING', { '#PERCENT#': this.remainingPercent });
		},
		title(): string
		{
			const name = formatTierName(this.view.personalContext?.effectiveTier);

			const agentName = getAgentName();

			return name ? this.message('PERSONAL_ROW_TITLE', { '#COPILOT_NAME#': agentName, '#TIER#': name }) : agentName;
		},
	},
	methods: {
		message(key: string, replacements: Record<string, string> = {}): string
		{
			return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
		},
		handleClick(): void
		{
			this.openPersonal();
		},
	},
	template: `
		<div v-if="visible" class="vibecodeconnector-ai-limits-personal-row --personal --ui-context-content-light"
			:data-limit-state="attentionLevel" :data-limit-active="attentionWindow !== null">
			<button type="button" data-testid="ai-limits-details" aria-haspopup="dialog"
				:aria-label="compactStatus && attentionText ? title + ' ' + attentionText : undefined"
				@click="handleClick" class="vibecodeconnector-ai-limits-personal-row__heading">
				<span class="vibecodeconnector-ai-limits-personal-row__icon" aria-hidden="true">
					<span :class="productIcon" class="vibecodeconnector-ai-limits-personal-row__product-icon"></span>
				</span>
				<span class="vibecodeconnector-ai-limits-personal-row__title">
					<TextSm tag="span" class="vibecodeconnector-ai-limits-personal-row__label" :title="title">
						{{ title }}
					</TextSm>
					<TextXs v-if="attentionText" tag="span" class="vibecodeconnector-ai-limits-personal-row__status"
						:title="attentionText">
						<span ref="statusSpace" class="vibecodeconnector-ai-limits-personal-row__status-space">
							<span ref="fullStatus" class="vibecodeconnector-ai-limits-personal-row__status-full"
								:class="{ '--hidden': compactStatus }">{{ attentionText }}</span>
							<span :class="{ '--hidden': !compactStatus }">{{ remainingPercent }}</span>
						</span>
					</TextXs>
				</span>
				<BIcon :name="chevronIcon" :size="20" aria-hidden="true"
					class="vibecodeconnector-ai-limits-personal-row__chevron"/>
			</button>
		</div>
	`,
});
