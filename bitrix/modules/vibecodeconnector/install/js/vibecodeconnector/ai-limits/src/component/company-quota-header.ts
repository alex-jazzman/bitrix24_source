import { Text } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { HeadlineMd, Text2Xs } from 'ui.system.typography.vue';
import './company-quota-header.css';

export const CompanyQuotaHeader = defineComponent({
	name: 'VibecodeconnectorAiLimitsCompanyQuotaHeader',
	components: { HeadlineMd, Text2Xs },
	props: {
		title: { type: String, required: true },
		subtitle: { type: String, default: null },
		headingTag: { type: String as PropType<'h1' | 'h2'>, default: 'h2' },
		headingId: { type: String, default: null },
	},
	setup()
	{
		return { grainId: `vibecodeconnector-company-grain-${Text.getRandom(8)}` };
	},
	template: `
		<header class="vibecodeconnector-ai-limits-company__sheet --ui-context-edge-dark">
			<svg class="vibecodeconnector-ai-limits-company__grain" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
				<filter :id="grainId">
					<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/>
				</filter>
				<rect width="100%" height="100%" :filter="'url(#' + grainId + ')'"/>
			</svg>
			<div class="vibecodeconnector-ai-limits-company__aurora" aria-hidden="true">
				<span class="--blob-1"/><span class="--blob-2"/><span class="--blob-3"/><span class="--blob-4"/>
			</div>
			<div class="vibecodeconnector-ai-limits-company__heading">
				<img src="/bitrix/js/vibecodeconnector/ai-limits/images/company-ai-star.png" alt="" aria-hidden="true"
					class="vibecodeconnector-ai-limits-company__plate" data-testid="company-usage-art"/>
				<div class="vibecodeconnector-ai-limits-company__heading-text">
					<HeadlineMd :id="headingId" :tag="headingTag" class="vibecodeconnector-ai-limits-company__title">
						{{ title }}
					</HeadlineMd>
					<Text2Xs v-if="subtitle" tag="p" class="vibecodeconnector-ai-limits-company__subtitle"
						data-testid="company-usage-subtitle">{{ subtitle }}</Text2Xs>
				</div>
				<slot/>
			</div>
		</header>
	`,
});
