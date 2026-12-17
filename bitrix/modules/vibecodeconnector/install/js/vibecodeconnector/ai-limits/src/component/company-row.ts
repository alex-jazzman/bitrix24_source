import { Loc } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import { BIcon } from 'ui.icon-set.api.vue';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

import { type LimitsView } from '../const/types';
import { formatRemainingPercent } from '../lib/format-limit';
import { attentionWindow } from '../feature/attention-window';
import './personal-row.css';

export const CompanyRow = defineComponent({
	name: 'VibecodeconnectorAiLimitsCompanyRow',
	components: { TextSm, TextXs, BIcon },
	props: {
		view: { type: Object as PropType<LimitsView>, required: true },
		openCompany: { type: Function as PropType<() => void>, required: true },
	},
	setup()
	{
		return {
			productIcon: Outline.GRAPHS_DIAGRAM as string,
			chevronIcon: Outline.CHEVRON_RIGHT_S as string,
		};
	},
	computed: {
		visible(): boolean
		{
			return this.view.scope === 'company' && this.view.ui.eligible;
		},
		attentionWindow(): LimitsView['windows'][number] | null
		{
			return attentionWindow(this.view);
		},
		attentionLevel(): string
		{
			return this.attentionWindow?.status ?? 'normal';
		},
		attentionText(): string
		{
			const window = this.attentionWindow;
			if (window === null) { return ''; }
			return this.message('COMPANY_ROW_REMAINING', {
				'#PERCENT#': formatRemainingPercent(window.usedPercent ?? 0),
			});
		},
		title(): string
		{
			return this.message('COMPANY_QUOTAS');
		},
	},
	methods: {
		message(key: string, replacements: Record<string, string> = {}): string
		{
			return Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
		},
		handleClick(): void
		{
			this.openCompany();
		},
	},
	template: `
		<div v-if="visible" class="vibecodeconnector-ai-limits-personal-row --company --ui-context-content-light"
			:data-limit-state="attentionLevel" :data-limit-active="attentionWindow !== null">
			<button type="button" data-testid="ai-limits-details" aria-haspopup="dialog"
				@click="handleClick" class="vibecodeconnector-ai-limits-personal-row__heading">
				<span class="vibecodeconnector-ai-limits-personal-row__icon" aria-hidden="true">
					<BIcon :name="productIcon" :size="16"/>
				</span>
				<span class="vibecodeconnector-ai-limits-personal-row__title">
					<TextSm tag="span" class="vibecodeconnector-ai-limits-personal-row__label">{{ title }}</TextSm>
					<TextXs v-if="attentionText" tag="span" class="vibecodeconnector-ai-limits-personal-row__status">
						{{ attentionText }}
					</TextXs>
				</span>
				<BIcon :name="chevronIcon" :size="20" aria-hidden="true"
					class="vibecodeconnector-ai-limits-personal-row__chevron"/>
			</button>
		</div>
	`,
});
