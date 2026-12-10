import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { HeadlineXs, Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { LIMIT } from '../../const/approval';
import { type RuleSet } from '../../const/types';
import { type DraftRequest, draftFromText } from '../../feature/draft-from-text/draft-from-text';

import './text-mode.css';

const TEXT_ROWS = 4;

/**
 * The mode that writes the rules for the employee: they describe what they usually approve in their
 * own words, and the description comes back as a set of rules.
 *
 * What comes back is a draft. It is shown in the same editor the employee writes rules in, changed
 * there and stored by the same save - the mode has no way of its own to write anything.
 *
 * The answer of the model does not arrive with the request: the question goes into a queue, and the
 * waiting may take as long as the queue does. So the waiting is stopped whenever the employee wants,
 * and nothing that goes wrong - a refusal, a silence, a lost connection - costs them the text they
 * wrote: the description stays in the field, to be sent again or edited.
 */
export const TextMode = defineComponent({
	name: 'BizprocApprovalRulesTextMode',
	components: {
		Alert,
		BIcon,
		BInput,
		UiButton,
		BxHeadlineXs: HeadlineXs,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		/** signed document type the rules are drafted for; without one there is nothing to draft about */
		documentType: {
			type: String,
			default: null,
		},
		/** the set is not empty: a draft replaces what is in it, so it asks first */
		hasRules: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['draft'],
	setup(): Object
	{
		return { AirButtonStyle, AlertDesign, ButtonSize, InputDesign, InputSize, Outline, TEXT_ROWS };
	},
	data(): { text: string, waiting: boolean, error: string, confirming: boolean, request: DraftRequest | null }
	{
		return {
			text: '',
			waiting: false,
			error: '',
			/** a draft would replace the rules of the set, so the replacement waits for a yes */
			confirming: false,
			/** the drafting in flight: nothing draws it, so nothing watches it either */
			request: null,
		};
	},
	computed:
	{
		isTypeKnown(): boolean
		{
			return this.documentType !== null && this.documentType !== '';
		},
		isTooLong(): boolean
		{
			return this.text.length > LIMIT.DRAFT_TEXT_LENGTH;
		},
		canBuild(): boolean
		{
			return this.isTypeKnown && !this.waiting && this.text.trim() !== '' && !this.isTooLong;
		},
		lengthHint(): string
		{
			return this.isTooLong
				? this.loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_TOO_LONG', {
					'#LIMIT#': String(LIMIT.DRAFT_TEXT_LENGTH),
				})
				: ''
			;
		},
	},
	/** A drafting nobody is left to wait for: the mode leaves, and the waiting leaves with it. */
	beforeUnmount(): void
	{
		this.request?.cancel();
		this.request = null;
	},
	methods:
	{
		onTextChange(text: string): void
		{
			this.text = text;
			this.error = '';
		},
		/** A set with rules in it is replaced only after the employee says so. */
		onBuild(): void
		{
			if (!this.canBuild)
			{
				return;
			}

			if (this.hasRules)
			{
				this.confirming = true;

				return;
			}

			void this.build();
		},
		confirmBuild(): void
		{
			this.confirming = false;
			void this.build();
		},
		cancelBuild(): void
		{
			this.confirming = false;
		},
		/** Stops the waiting. The description stays where it is, and so does the set. */
		stopWaiting(): void
		{
			this.request?.cancel();
		},
		async build(): Promise<void>
		{
			if (this.waiting || this.documentType === null)
			{
				return;
			}

			this.waiting = true;
			this.error = '';
			this.request = markRaw(draftFromText(this.text, this.documentType));

			const outcome = await this.request.outcome;

			this.waiting = false;
			this.request = null;
			if (outcome.cancelled)
			{
				return;
			}

			const draft: RuleSet | null = outcome.set;
			if (draft === null)
			{
				this.error = outcome.error === ''
					? this.loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_FAILED')
					: outcome.error
				;

				return;
			}

			this.$emit('draft', draft);
		},
	},
	template: `
		<div class="bizproc-approval-rules-text-mode" data-testid="bizproc-approval-rules-text-mode">
			<div class="bizproc-approval-rules-text-mode__header">
				<BIcon :name="Outline.AI_STARS" :size="20" aria-hidden="true"/>
				<BxHeadlineXs>{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_TITLE') }}</BxHeadlineXs>
			</div>

			<BxTextSm class="bizproc-approval-rules-text-mode__hint">
				{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_HINT') }}
			</BxTextSm>

			<BInput
				:modelValue="text"
				:label="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_LABEL')"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_PLACEHOLDER')"
				:rowsQuantity="TEXT_ROWS"
				resize="vertical"
				:size="InputSize.Sm"
				:design="isTypeKnown ? InputDesign.Grey : InputDesign.Disabled"
				:readonly="!isTypeKnown"
				stretched
				data-testid="bizproc-approval-rules-text-mode-input"
				@update:modelValue="onTextChange"
			/>

			<BxText3Xs
				v-if="lengthHint"
				class="bizproc-approval-rules-text-mode__too-long"
				data-testid="bizproc-approval-rules-text-mode-too-long"
			>
				{{ lengthHint }}
			</BxText3Xs>

			<Alert
				v-if="!isTypeKnown"
				:design="AlertDesign.tinted"
				data-testid="bizproc-approval-rules-text-mode-no-type"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_NO_TYPE') }}
			</Alert>

			<Alert
				v-if="confirming"
				:design="AlertDesign.tintedWarning"
				data-testid="bizproc-approval-rules-text-mode-confirm"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_REPLACE_CONFIRM') }}
				<div class="bizproc-approval-rules-text-mode__confirm-actions">
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_REPLACE_YES')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED"
						data-testid="bizproc-approval-rules-text-mode-confirm-yes"
						@click="confirmBuild"
					/>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_CANCEL')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-text-mode-confirm-no"
						@click="cancelBuild"
					/>
				</div>
			</Alert>

			<BxText3Xs
				v-if="error"
				class="bizproc-approval-rules-text-mode__error"
				data-testid="bizproc-approval-rules-text-mode-error"
			>
				{{ error }}
			</BxText3Xs>

			<div class="bizproc-approval-rules-text-mode__actions">
				<UiButton
					v-if="!waiting"
					:text="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_BUILD')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					:disabled="!canBuild"
					data-testid="bizproc-approval-rules-text-mode-build"
					@click="onBuild"
				/>

				<template v-else>
					<BxText3Xs
						class="bizproc-approval-rules-text-mode__waiting"
						data-testid="bizproc-approval-rules-text-mode-waiting"
					>
						{{ loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_WAITING') }}
					</BxText3Xs>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_TEXT_MODE_STOP')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-text-mode-stop"
						@click="stopWaiting"
					/>
				</template>
			</div>
		</div>
	`,
});
