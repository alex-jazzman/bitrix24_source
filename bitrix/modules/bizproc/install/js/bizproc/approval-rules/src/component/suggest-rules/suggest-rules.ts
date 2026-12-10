import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Text3Xs } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { LIMIT } from '../../const/approval';
import { type Rule } from '../../const/types';
import { type SuggestOutcome, type SuggestRequest, suggestRules } from '../../feature/suggest-rules/suggest-rules';
import { mergeSuggestions } from '../../lib/suggestion-merge/suggestion-merge';

import './suggest-rules.css';

export type SuggestedRules = {
	added: Rule[],
	basisByClientId: Map<string, number>,
};

type ButtonVm = { button?: { getContainer: () => HTMLElement | null } | null };

type SuggestRulesData = {
	waiting: boolean,
	message: string,
	isError: boolean,
	/** read to a screen reader only: how many suggestions went to the form */
	announcement: string,
	/** the request in flight: nothing draws it, so nothing watches it either */
	request: SuggestRequest | null,
};

/**
 * The button that suggests rules by the decisions the employee has already made on the opened type.
 *
 * The suggestions are joined to the rules the form holds at the moment they arrive, unsaved edits
 * included, and only the new ones are handed to the editor - after the last rule of the form and no
 * further than the limit of the set. Nothing is written here: the form keeps them as a draft until
 * the employee saves the set.
 *
 * A request is asked for by the press alone. It is stopped by the employee, by another type picked
 * under it and by the button leaving the screen; whatever answers after that changes nothing.
 */
export const SuggestRules = defineComponent({
	name: 'BizprocApprovalRulesSuggestRules',
	components: {
		BIcon,
		UiButton,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		/** signed document type the suggestions are asked for; without one there is nothing to ask about */
		documentType: {
			type: String,
			default: null,
		},
		/** the rules of the form as they stand: a suggestion equal to one of them is not added */
		formRules: {
			type: Array as PropType<Rule[]>,
			default: () => [],
		},
	},
	emits: ['suggest'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, Outline };
	},
	data(): SuggestRulesData
	{
		return {
			waiting: false,
			message: '',
			isError: false,
			announcement: '',
			request: null,
		};
	},
	computed:
	{
		isTypeKnown(): boolean
		{
			return this.documentType !== null && this.documentType !== '';
		},
	},
	watch:
	{
		/** The suggestions are about the type they were asked for: another type leaves them nowhere to go. */
		documentType(): void
		{
			this.stop();
			this.showMessage('');
		},
	},
	beforeUnmount(): void
	{
		this.stop();
	},
	methods:
	{
		/** Stops the request in flight, if any: whatever it answers later goes nowhere. */
		stop(): void
		{
			if (this.request === null)
			{
				return;
			}

			this.request.cancel();
			this.request = null;
			this.finishWaiting();
		},
		showMessage(message: string, isError: boolean = false): void
		{
			this.message = message;
			this.isError = isError;
			this.announcement = '';
		},
		/** Stops the waiting: the form stays as it is. */
		onCancel(): void
		{
			this.stop();
		},
		async onSuggest(): Promise<void>
		{
			if (this.waiting || !this.isTypeKnown)
			{
				return;
			}

			this.waiting = true;
			this.showMessage('');
			const request = markRaw(suggestRules(this.documentType));
			this.request = request;
			this.focusControl('cancel');

			const outcome: SuggestOutcome = await request.outcome;

			// a stopped request has already given the button back, and a newer one may be in flight by now
			if (outcome.cancelled || this.request !== request)
			{
				return;
			}

			this.request = null;
			this.finishWaiting();
			this.apply(outcome);
		},
		finishWaiting(): void
		{
			const hadFocus = this.hasFocus();
			this.waiting = false;
			if (hadFocus)
			{
				this.focusControl('suggest');
			}
		},
		apply(outcome: SuggestOutcome): void
		{
			if (outcome.status === null)
			{
				this.showMessage(
					outcome.error === '' ? this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_FAILED') : outcome.error,
					true,
				);

				return;
			}

			if (outcome.status === 'not_enough_history' || outcome.suggestions.length === 0)
			{
				this.showMessage(this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_NOT_ENOUGH_HISTORY'));

				return;
			}

			const merged = mergeSuggestions(this.formRules, outcome.suggestions);
			if (merged.skipped > 0)
			{
				this.showMessage(
					Loc.getMessagePlural('BIZPROC_APPROVAL_RULES_SUGGEST_SKIPPED', merged.skipped, {
						'#COUNT#': String(merged.skipped),
						'#LIMIT#': String(LIMIT.RULES),
					}) ?? '',
				);
			}
			else if (merged.added.length === 0)
			{
				this.showMessage(this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_ALL_DUPLICATES'));
			}

			if (merged.added.length > 0)
			{
				const suggested: SuggestedRules = { added: merged.added, basisByClientId: merged.basisByClientId };
				this.$emit('suggest', suggested);
				this.announcement = this.loc('BIZPROC_APPROVAL_RULES_SUGGEST_ADDED_ARIA', {
					'#COUNT#': String(merged.added.length),
				});
			}
		},
		hasFocus(): boolean
		{
			const root = this.$el as HTMLElement | null;
			const active = document.activeElement;

			return Boolean(root?.contains?.(active)) || active === document.body;
		},
		/** The control the employee pressed leaves the screen, so the focus goes to the one that took its place. */
		focusControl(ref: 'suggest' | 'cancel'): void
		{
			void this.$nextTick(() => {
				const button = (this.$refs[ref] as ButtonVm | undefined)?.button?.getContainer() ?? null;
				button?.focus();
			});
		},
	},
	template: `
		<div
			v-if="isTypeKnown"
			class="bizproc-approval-rules-suggest"
			data-testid="bizproc-approval-rules-suggest"
		>
			<div
				class="bizproc-approval-rules-suggest__actions"
				:aria-busy="waiting ? 'true' : 'false'"
				data-testid="bizproc-approval-rules-suggest-actions"
			>
				<UiButton
					v-if="!waiting"
					ref="suggest"
					:text="loc('BIZPROC_APPROVAL_RULES_SUGGEST')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					:leftIcon="Outline.AI_STARS"
					:dataset="{ testid: 'bizproc-approval-rules-suggest-button' }"
					@click="onSuggest"
				/>
				<UiButton
					v-else
					ref="cancel"
					:text="loc('BIZPROC_APPROVAL_RULES_SUGGEST_CANCEL')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:dataset="{ testid: 'bizproc-approval-rules-suggest-cancel' }"
					@click="onCancel"
				/>
			</div>

			<div
				class="bizproc-approval-rules-suggest__status"
				:class="{ '--error': isError }"
				role="status"
				aria-live="polite"
				data-testid="bizproc-approval-rules-suggest-status"
			>
				<template v-if="waiting">
					<BxText3Xs class="bizproc-approval-rules-suggest__waiting" aria-hidden="true">
						{{ loc('BIZPROC_APPROVAL_RULES_SUGGEST_WAITING') }}
					</BxText3Xs>
					<span class="bizproc-approval-rules-suggest__sr-only">
						{{ loc('BIZPROC_APPROVAL_RULES_SUGGEST_BUSY_ARIA') }}
					</span>
				</template>
				<template v-else>
					<BxText3Xs
						v-if="message"
						class="bizproc-approval-rules-suggest__message"
						data-testid="bizproc-approval-rules-suggest-message"
					>
						{{ message }}
					</BxText3Xs>
					<span v-if="announcement" class="bizproc-approval-rules-suggest__sr-only">
						{{ announcement }}
					</span>
				</template>
			</div>
		</div>
	`,
});
