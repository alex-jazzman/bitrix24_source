import { Dom, Loc } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Draggable } from 'ui.draganddrop.draggable';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { hint } from 'ui.vue3.directives.hint';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { LIMIT, OUTCOME, OUTCOME_PHRASES } from '../../const/approval';
import { type Rule, type ValidationError } from '../../const/types';
import {
	addRule,
	createRule,
	moveRule,
	orderRules,
	removeRule,
	reorderRules,
} from '../../lib/rule-order/rule-order';

import './rule-list.css';

const MOVE_UP = -1;
const MOVE_DOWN = 1;
const HINT_MAX_WIDTH = 320;
const CARD_SELECTOR = '.bizproc-approval-rule-card';
const DRAG_HANDLE_SELECTOR = '.bizproc-approval-rule-card__drag-handle';
// The default of the library: the options of `Draggable` ask for it explicitly.
const DRAG_TRANSITION_DURATION = 150;
// Own mark of the card a drop would land on: the class the library sets is internal to it.
const CARD_OVER_CLASS = '--over';

/** The card the drag entered or left, as `ui.draganddrop.draggable` names it in its events. */
type DragCardEvent = BaseEvent<{ enter?: HTMLElement, out?: HTMLElement }>;

/**
 * The rules of the set in the order they are parsed in: the first rule that matches decides, so the
 * order of the cards is the order of the parsing and the `sort` the set is saved with. A card tells
 * the outcome of its rule and how many groups of conditions lead to it; the rule itself is edited in
 * the editor the card opens.
 *
 * The automation being off dims the list but changes nothing in it: the rules stay, and so does the
 * notification switch next to the automation one.
 */
export const RuleList = defineComponent({
	name: 'BizprocApprovalRulesRuleList',
	components: {
		BIcon,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	directives: { hint },
	mixins: [locMixin],
	props: {
		rules: {
			type: Array as PropType<Rule[]>,
			required: true,
		},
		/** signed document type a rule added here is bound to; null leaves a new rule for every type */
		documentType: {
			type: String,
			default: null,
		},
		/** a set of a head: the employee reads it and changes nothing in it */
		readOnly: {
			type: Boolean,
			default: false,
		},
		/** the automation is off: the list is dimmed, the rules are kept */
		dimmed: {
			type: Boolean,
			default: false,
		},
		/**
		 * What a refused save named, addressed by the place of a rule in the parsing. The list is the
		 * screen the employee pressed «Сохранить» on, so it is the screen the refusal is shown on.
		 */
		errors: {
			type: Array as PropType<ValidationError[]>,
			default: () => [],
		},
		/**
		 * How many decisions of the employee each suggested rule rests on, by its client id. The number
		 * belongs to the screen only: it stays with the rule through its edits and is never saved.
		 */
		basisByClientId: {
			type: Map as PropType<Map<string, number>>,
			default: () => new Map(),
		},
	},
	emits: ['change', 'add', 'remove', 'reorder', 'edit'],
	setup(): Object
	{
		return { Outline, MOVE_UP, MOVE_DOWN };
	},
	data(): { dragList: Draggable | null, overCard: HTMLElement | null }
	{
		return { dragList: null, overCard: null };
	},
	computed:
	{
		orderedRules(): Rule[]
		{
			return orderRules(this.rules);
		},
		canEdit(): boolean
		{
			return !this.readOnly;
		},
		canAdd(): boolean
		{
			return this.canEdit && this.rules.length < LIMIT.RULES;
		},
		isEmpty(): boolean
		{
			return this.rules.length === 0;
		},
		/**
		 * The first refusal of every rule, by the place the rule holds. A card carries that one alone:
		 * the rest belong to the groups and the conditions, and those are read in the editor it opens.
		 */
		errorByRule(): Map<number, string>
		{
			const byRule = new Map<number, string>();

			this.errors.forEach((error: ValidationError) => {
				if (error.ruleIndex !== null && !byRule.has(error.ruleIndex))
				{
					byRule.set(error.ruleIndex, error.message);
				}
			});

			return byRule;
		},
		addHintOptions(): Record<string, unknown> | null
		{
			return this.canAdd
				? null
				: {
					text: this.loc('BIZPROC_APPROVAL_RULES_ADD_LIMIT_HINT', {
						'#LIMIT#': String(LIMIT.RULES),
					}),
					popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
				}
			;
		},
	},
	/**
	 * The cards are dragged by the shared library of the platform: a drag starts on the handle only,
	 * and a set that is only read is never dragged at all.
	 */
	mounted(): void
	{
		const container = this.$refs.list as HTMLElement | undefined;
		if (!container || !this.canEdit)
		{
			return;
		}

		const dragList = new Draggable({
			container,
			draggable: CARD_SELECTOR,
			dragElement: DRAG_HANDLE_SELECTOR,
			type: Draggable.MOVE,
			// a rule leaves the list by the delete action only, never by a drop
			dropzone: [],
			transitionDuration: DRAG_TRANSITION_DURATION,
		});

		dragList.subscribe('enter', this.onDragEnter);
		dragList.subscribe('out', this.onDragOut);
		dragList.subscribe('end', this.onDragEnd);

		// the library keeps private fields, and a reactive proxy would cut them off
		this.dragList = markRaw(dragList);
	},
	beforeUnmount(): void
	{
		this.dragList?.destroy();
		this.dragList = null;
		this.overCard = null;
	},
	methods:
	{
		outcomePhrase(rule: Rule): string
		{
			return this.loc(OUTCOME_PHRASES[rule.outcome] ?? OUTCOME_PHRASES.APPROVE);
		},
		/** «Оставить вручную» is a decision of the rule and the end of the parsing, not a rule that did nothing. */
		isTerminal(rule: Rule): boolean
		{
			return rule.outcome === OUTCOME.MANUAL;
		},
		outcomeHint(rule: Rule): string
		{
			return this.isTerminal(rule) ? this.loc('BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL_HINT') : '';
		},
		/** How many groups of conditions lead to the outcome: the card says the size, the editor the sense. */
		groupsTitle(rule: Rule): string
		{
			return Loc.getMessagePlural('BIZPROC_APPROVAL_RULES_RULE_GROUPS', rule.groups.length, {
				'#COUNT#': String(rule.groups.length),
			}) ?? '';
		},
		basis(rule: Rule): number | null
		{
			return this.basisByClientId.get(rule.clientId) ?? null;
		},
		basisTitle(count: number): string
		{
			return Loc.getMessagePlural('BIZPROC_APPROVAL_RULES_RULE_BASIS', count, {
				'#COUNT#': String(count),
			}) ?? '';
		},
		basisLabel(count: number): string
		{
			return this.loc('BIZPROC_APPROVAL_RULES_RULE_BASIS_ARIA', { '#COUNT#': String(count) });
		},
		ruleError(index: number): string
		{
			return this.errorByRule.get(index) ?? '';
		},
		onEdit(clientId: string): void
		{
			if (!this.canEdit)
			{
				return;
			}

			this.$emit('edit', clientId);
		},
		/**
		 * A rule is added for the type the employee is looking at: that is the type its conditions are
		 * written from, and the editor it opens offers the fields of it straight away.
		 */
		onAdd(): void
		{
			if (!this.canAdd)
			{
				return;
			}

			this.$emit('change', addRule(this.rules, createRule(this.documentType)));
			this.$emit('add');
		},
		onRemove(clientId: string): void
		{
			if (!this.canEdit)
			{
				return;
			}

			this.$emit('change', removeRule(this.rules, clientId));
			this.$emit('remove', clientId);
		},
		onMove(clientId: string, offset: number): void
		{
			if (!this.canEdit)
			{
				return;
			}

			const moved = moveRule(this.rules, clientId, offset);
			if (moved === this.rules)
			{
				return;
			}

			this.$emit('change', moved);
			this.$emit('reorder', moved.map((rule: Rule) => rule.clientId));
		},
		/** The order of the cards on the screen, the drag of the library included. */
		cardOrder(): string[]
		{
			const container = this.$refs.list as HTMLElement | undefined;

			return container
				? [...container.children]
					.map((card) => (card as HTMLElement).dataset.ruleId)
					.filter((clientId): clientId is string => Boolean(clientId))
				: []
			;
		},
		/**
		 * The card a drop would land on is marked by the list itself, off the events of the library, so
		 * the mark does not depend on the name of a class the library keeps to itself.
		 */
		onDragEnter(event: DragCardEvent): void
		{
			const card = event.getData()?.enter ?? null;
			if (card !== null)
			{
				Dom.addClass(card, CARD_OVER_CLASS);
				this.overCard = card;
			}
		},
		onDragOut(event: DragCardEvent): void
		{
			const card = event.getData()?.out ?? null;
			if (card !== null)
			{
				Dom.removeClass(card, CARD_OVER_CLASS);
			}

			if (this.overCard === card)
			{
				this.overCard = null;
			}
		},
		/**
		 * The library has already left the cards in the order they were dropped in, so the order of the
		 * DOM is the order the employee sees - and it becomes the order of the rules.
		 */
		onDragEnd(): void
		{
			// a drop leaves no `out` for the card it landed on, so the mark of the list goes here
			if (this.overCard)
			{
				Dom.removeClass(this.overCard, CARD_OVER_CLASS);
				this.overCard = null;
			}

			const order = this.cardOrder();
			const reordered = reorderRules(this.rules, order);
			if (reordered === this.rules)
			{
				return;
			}

			this.$emit('change', reordered);
			this.$emit('reorder', order);
		},
	},
	template: `
		<div
			class="bizproc-approval-rules-list"
			:class="{ '--dimmed': dimmed, '--read-only': readOnly }"
			data-testid="bizproc-approval-rules-list"
		>
			<div v-if="isEmpty" class="bizproc-approval-rules-list__empty">
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_LIST_EMPTY') }}</BxTextSm>
			</div>

			<div ref="list" class="bizproc-approval-rules-list__cards">
				<div
					v-for="(rule, index) in orderedRules"
					:key="rule.clientId"
					class="bizproc-approval-rule-card"
					:class="{ '--invalid': ruleError(index) !== '' }"
					:data-rule-id="rule.clientId"
					:data-testid="'bizproc-approval-rule-card-' + index"
				>
					<div
						v-if="canEdit"
						class="bizproc-approval-rule-card__drag-handle"
						:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_DRAG')"
						:data-testid="'bizproc-approval-rule-drag-' + index"
					>
						<BIcon :name="Outline.DRAG_M" :size="20" aria-hidden="true"/>
					</div>

					<component
						:is="canEdit ? 'button' : 'div'"
						:type="canEdit ? 'button' : null"
						class="bizproc-approval-rule-card__body"
						:class="{ '--static': !canEdit }"
						:data-testid="'bizproc-approval-rule-open-' + index"
						@click="onEdit(rule.clientId)"
					>
						<BxTextSm class="bizproc-approval-rule-card__outcome" :class="{ '--terminal': isTerminal(rule) }">
							{{ outcomePhrase(rule) }}
						</BxTextSm>
						<BxText3Xs class="bizproc-approval-rule-card__groups">{{ groupsTitle(rule) }}</BxText3Xs>
						<template v-if="basis(rule) !== null">
							<BxText3Xs
								class="bizproc-approval-rule-card__basis"
								aria-hidden="true"
								:data-testid="'bizproc-approval-rule-basis-' + index"
							>
								<BIcon :name="Outline.AI_STARS" :size="14"/>
								{{ basisTitle(basis(rule)) }}
							</BxText3Xs>
							<span class="bizproc-approval-rule-card__sr-only">{{ basisLabel(basis(rule)) }}</span>
						</template>
						<BxText3Xs v-if="isTerminal(rule)" class="bizproc-approval-rule-card__terminal">
							{{ outcomeHint(rule) }}
						</BxText3Xs>
						<BxText3Xs
							v-if="ruleError(index)"
							class="bizproc-approval-rule-card__error"
							:data-testid="'bizproc-approval-rule-error-' + index"
						>
							{{ ruleError(index) }}
						</BxText3Xs>
					</component>

					<div v-if="canEdit" class="bizproc-approval-rule-card__actions">
						<button
							type="button"
							class="bizproc-approval-rule-card__action"
							:class="{ '--disabled': index === 0 }"
							:aria-disabled="index === 0"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_MOVE_UP')"
							:data-testid="'bizproc-approval-rule-move-up-' + index"
							@click="onMove(rule.clientId, MOVE_UP)"
						>
							<BIcon :name="Outline.CHEVRON_TOP_M" :size="18" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-approval-rule-card__action"
							:class="{ '--disabled': index === orderedRules.length - 1 }"
							:aria-disabled="index === orderedRules.length - 1"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_MOVE_DOWN')"
							:data-testid="'bizproc-approval-rule-move-down-' + index"
							@click="onMove(rule.clientId, MOVE_DOWN)"
						>
							<BIcon :name="Outline.CHEVRON_DOWN_M" :size="18" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-approval-rule-card__action"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_DELETE')"
							:data-testid="'bizproc-approval-rule-delete-' + index"
							@click="onRemove(rule.clientId)"
						>
							<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
						</button>
					</div>
				</div>
			</div>

			<button
				v-if="canEdit"
				v-hint="addHintOptions"
				type="button"
				class="bizproc-approval-rules-list__add"
				:class="{ '--disabled': !canAdd }"
				:aria-disabled="!canAdd"
				data-testid="bizproc-approval-rules-add"
				@click="onAdd"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<span>{{ loc('BIZPROC_APPROVAL_RULES_RULE_ADD') }}</span>
			</button>
		</div>
	`,
});
