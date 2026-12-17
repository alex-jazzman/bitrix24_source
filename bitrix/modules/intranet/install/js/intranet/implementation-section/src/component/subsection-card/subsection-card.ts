import { Loc } from 'main.core';
import { formatCount } from 'intranet.implementation-section.format';

import { StepCell } from '../step-cell/step-cell';
import { Text2Xs, TextSm, TextXs } from '../typography';
import { type StepModel } from '../../model/implementation-section/types';

import './subsection-card.css';

export const SubsectionCard = {
	name: 'IntranetImplementationSubsectionCard',
	components: {
		StepCell,
		Text2Xs,
		TextSm,
		TextXs,
	},
	props: {
		subsection: {
			type: Object,
			required: true,
		},
		parentDisabled: {
			type: Boolean,
			default: false,
		},
		isReadOnly: { type: Boolean, default: false },
	},
	computed: {
		isDisabled(): boolean
		{
			return this.parentDisabled || this.subsection.disabled;
		},
		availableSteps(): StepModel[]
		{
			return this.subsection.steps.filter((step: StepModel) => !step.disabled && step.status !== 'disabled');
		},
		completedSteps(): number
		{
			return this.availableSteps.filter((step: StepModel) => step.status === 'done').length;
		},
		counterText(): string
		{
			return Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_SUBSECTION_COUNTER', {
				'#COMPLETED#': formatCount(this.completedSteps),
				'#TOTAL#': formatCount(this.availableSteps.length),
			}) ?? '';
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
		<article
				class="intranet-implementation-section-subsection-card --ui-context-content-light"
				:class="{ '--disabled': isDisabled }"
				:data-testid="'razdel-vnedreniya-subsection-' + subsection.code"
		>
			<div class="intranet-implementation-section-subsection-card__header">
				<TextSm
					class="intranet-implementation-section-subsection-card__title"
					tag="div"
					wrap="break-words"
				>
					{{ subsection.title }}
				</TextSm>
				<TextXs
					class="intranet-implementation-section-subsection-card__counter"
					tag="div"
				>
					{{ counterText }}
				</TextXs>
				<div
					class="intranet-implementation-section-subsection-card__progress"
				>
					<div
						v-for="(step, index) in availableSteps"
						:key="step.code"
						class="intranet-implementation-section-subsection-card__progress-segment"
						:class="{ '--completed': index < completedSteps }"
					></div>
				</div>
			</div>
			<Text2Xs
				v-if="isDisabled && subsection.disabledReason"
				class="intranet-implementation-section-subsection-card__reason"
				tag="div"
				wrap="break-words"
			>
				{{ subsection.disabledReason }}
			</Text2Xs>
			<div class="intranet-implementation-section-subsection-card__steps">
				<StepCell
					v-for="step in availableSteps"
					:key="step.code"
					:step="step"
					:parent-disabled="isDisabled"
					:is-read-only="isReadOnly"
				/>
			</div>
		</article>
	`,
};
