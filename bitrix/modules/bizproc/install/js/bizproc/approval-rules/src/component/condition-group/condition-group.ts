import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Text3Xs } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { hint } from 'ui.vue3.directives.hint';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { LIMIT } from '../../const/approval';
import {
	type AiCondition,
	type Condition,
	type ConditionGroup,
	type DocumentField,
	type FieldCondition,
	type Logic,
	type ValidationError,
} from '../../const/types';
import {
	addCondition,
	createAiCondition,
	createFieldCondition,
	isFieldCondition,
	moveCondition,
	removeCondition,
	replaceCondition,
	setGroupLogic,
} from '../../lib/condition/condition';
import { AiConditionEditor } from '../ai-condition/ai-condition';
import { ConditionRow } from '../condition-row/condition-row';
import { LogicSwitch } from '../logic-switch/logic-switch';

import './condition-group.css';

const MOVE_UP = -1;
const MOVE_DOWN = 1;
const HINT_MAX_WIDTH = 320;

/**
 * A group of conditions and the logic that joins them. The logic of the group is about the conditions
 * inside it alone - the groups themselves are joined by the logic of the rule - and both switches
 * say so in their captions.
 *
 * A condition of the group is either a comparison with a field of the document or a question to the
 * model. The second is offered only while the AI flag is on; one written before it was turned off
 * stays in the group and is shown as it is.
 */
export const ConditionGroupEditor = defineComponent({
	name: 'BizprocApprovalRulesConditionGroup',
	components: {
		AiConditionEditor,
		BIcon,
		ConditionRow,
		LogicSwitch,
		BxText3Xs: Text3Xs,
	},
	directives: { hint },
	mixins: [locMixin],
	props: {
		group: {
			type: Object as PropType<ConditionGroup>,
			required: true,
		},
		fields: {
			type: Array as PropType<DocumentField[]>,
			required: true,
		},
		/** the AI flag is on and the agreement is accepted */
		aiAvailable: {
			type: Boolean,
			default: false,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		errors: {
			type: Array as PropType<ValidationError[]>,
			default: () => [],
		},
		index: {
			type: Number,
			default: 0,
		},
		/** how many groups the rule holds: a lone group has nowhere to move */
		total: {
			type: Number,
			default: 1,
		},
	},
	emits: ['update:group', 'remove', 'move'],
	setup(): Object
	{
		return { MOVE_UP, MOVE_DOWN, Outline };
	},
	computed:
	{
		conditions(): Condition[]
		{
			return this.group.conditions;
		},
		canEdit(): boolean
		{
			return !this.readOnly;
		},
		canAdd(): boolean
		{
			return this.canEdit && this.conditions.length < LIMIT.CONDITIONS;
		},
		canAddAi(): boolean
		{
			return this.canAdd && this.aiAvailable;
		},
		isEmpty(): boolean
		{
			return this.conditions.length === 0;
		},
		/** The group as a whole was refused: an empty group, an unknown logic, too many conditions. */
		groupError(): string
		{
			return this.errors.find((error: ValidationError) => error.conditionIndex === null)?.message ?? '';
		},
		addHintOptions(): Record<string, unknown> | null
		{
			return this.canAdd
				? null
				: {
					text: this.loc('BIZPROC_APPROVAL_RULES_CONDITION_LIMIT_HINT', {
						'#LIMIT#': String(LIMIT.CONDITIONS),
					}),
					popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
				}
			;
		},
	},
	methods:
	{
		isField(condition: Condition): boolean
		{
			return isFieldCondition(condition);
		},
		asFieldCondition(condition: Condition): FieldCondition
		{
			return condition as FieldCondition;
		},
		asAiCondition(condition: Condition): AiCondition
		{
			return condition as AiCondition;
		},
		/** What was refused about this very condition, wherever the refusal came from. */
		errorOf(conditionIndex: number): string
		{
			return this.errors.find(
				(error: ValidationError) => error.conditionIndex === conditionIndex,
			)?.message ?? '';
		},
		change(group: ConditionGroup): void
		{
			this.$emit('update:group', group);
		},
		onLogicChange(logic: Logic): void
		{
			if (this.canEdit)
			{
				this.change(setGroupLogic(this.group, logic));
			}
		},
		onConditionChange(condition: Condition): void
		{
			this.change({ ...this.group, conditions: replaceCondition(this.conditions, condition) });
		},
		onConditionRemove(clientId: string): void
		{
			if (this.canEdit)
			{
				this.change({ ...this.group, conditions: removeCondition(this.conditions, clientId) });
			}
		},
		onConditionMove(clientId: string, offset: number): void
		{
			const moved = moveCondition(this.conditions, clientId, offset);
			if (this.canEdit && moved !== this.conditions)
			{
				this.change({ ...this.group, conditions: moved });
			}
		},
		onAddField(): void
		{
			if (this.canAdd)
			{
				this.change({ ...this.group, conditions: addCondition(this.conditions, createFieldCondition()) });
			}
		},
		onAddAi(): void
		{
			if (this.canAddAi)
			{
				this.change({ ...this.group, conditions: addCondition(this.conditions, createAiCondition()) });
			}
		},
		/** The arrows do what a drag does, for the keyboard and for a pointer that missed the handle. */
		onMoveGroup(offset: number): void
		{
			if (this.canEdit)
			{
				this.$emit('move', this.group.clientId, offset);
			}
		},
		onRemoveGroup(): void
		{
			if (this.canEdit)
			{
				this.$emit('remove', this.group.clientId);
			}
		},
	},
	template: `
		<div
			class="bizproc-approval-rules-group"
			:data-group-id="group.clientId"
			:data-testid="'bizproc-approval-rules-group-' + index"
		>
			<div class="bizproc-approval-rules-group__header">
				<div
					v-if="canEdit"
					class="bizproc-approval-rules-group__drag-handle"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_DRAG')"
					:data-testid="'bizproc-approval-rules-group-drag-' + index"
				>
					<BIcon :name="Outline.DRAG_M" :size="20" aria-hidden="true"/>
				</div>
				<LogicSwitch
					:logic="group.logic"
					:readOnly="readOnly"
					:caption="loc('BIZPROC_APPROVAL_RULES_GROUP_LOGIC')"
					:testId="'bizproc-approval-rules-group-logic-' + index"
					@update:logic="onLogicChange"
				/>
				<div v-if="canEdit && total > 1" class="bizproc-approval-rules-group__order">
					<button
						type="button"
						class="bizproc-approval-rules-group__action"
						:class="{ '--disabled': index === 0 }"
						:aria-disabled="index === 0"
						:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_MOVE_UP')"
						:data-testid="'bizproc-approval-rules-group-move-up-' + index"
						@click="onMoveGroup(MOVE_UP)"
					>
						<BIcon :name="Outline.CHEVRON_TOP_M" :size="16" aria-hidden="true"/>
					</button>
					<button
						type="button"
						class="bizproc-approval-rules-group__action"
						:class="{ '--disabled': index === total - 1 }"
						:aria-disabled="index === total - 1"
						:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_MOVE_DOWN')"
						:data-testid="'bizproc-approval-rules-group-move-down-' + index"
						@click="onMoveGroup(MOVE_DOWN)"
					>
						<BIcon :name="Outline.CHEVRON_DOWN_M" :size="16" aria-hidden="true"/>
					</button>
				</div>
				<button
					v-if="canEdit"
					type="button"
					class="bizproc-approval-rules-group__remove"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_GROUP_DELETE')"
					:data-testid="'bizproc-approval-rules-group-delete-' + index"
					@click="onRemoveGroup"
				>
					<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
				</button>
			</div>

			<div class="bizproc-approval-rules-group__conditions">
				<div
					v-for="(condition, conditionIndex) in conditions"
					:key="condition.clientId"
					class="bizproc-approval-rules-group__condition"
				>
					<ConditionRow
						v-if="isField(condition)"
						:condition="asFieldCondition(condition)"
						:fields="fields"
						:readOnly="readOnly"
						:error="errorOf(conditionIndex)"
						:index="conditionIndex"
						@update:condition="onConditionChange"
						@remove="onConditionRemove"
					/>
					<AiConditionEditor
						v-else
						:condition="asAiCondition(condition)"
						:fields="fields"
						:available="aiAvailable"
						:readOnly="readOnly"
						:error="errorOf(conditionIndex)"
						:index="conditionIndex"
						@update:condition="onConditionChange"
						@remove="onConditionRemove"
					/>
					<div v-if="canEdit && conditions.length > 1" class="bizproc-approval-rules-group__actions">
						<button
							type="button"
							class="bizproc-approval-rules-group__action"
							:class="{ '--disabled': conditionIndex === 0 }"
							:aria-disabled="conditionIndex === 0"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_MOVE_UP')"
							:data-testid="'bizproc-approval-rules-condition-move-up-' + conditionIndex"
							@click="onConditionMove(condition.clientId, MOVE_UP)"
						>
							<BIcon :name="Outline.CHEVRON_TOP_M" :size="16" aria-hidden="true"/>
						</button>
						<button
							type="button"
							class="bizproc-approval-rules-group__action"
							:class="{ '--disabled': conditionIndex === conditions.length - 1 }"
							:aria-disabled="conditionIndex === conditions.length - 1"
							:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_MOVE_DOWN')"
							:data-testid="'bizproc-approval-rules-condition-move-down-' + conditionIndex"
							@click="onConditionMove(condition.clientId, MOVE_DOWN)"
						>
							<BIcon :name="Outline.CHEVRON_DOWN_M" :size="16" aria-hidden="true"/>
						</button>
					</div>
				</div>

				<BxText3Xs v-if="isEmpty" class="bizproc-approval-rules-group__empty">
					{{ loc('BIZPROC_APPROVAL_RULES_GROUP_EMPTY') }}
				</BxText3Xs>
			</div>

			<BxText3Xs
				v-if="groupError"
				class="bizproc-approval-rules-group__error"
				:data-testid="'bizproc-approval-rules-group-error-' + index"
			>
				{{ groupError }}
			</BxText3Xs>

			<div v-if="canEdit" class="bizproc-approval-rules-group__add">
				<button
					v-hint="addHintOptions"
					type="button"
					class="bizproc-approval-rules-group__add-button"
					:class="{ '--disabled': !canAdd }"
					:aria-disabled="!canAdd"
					:data-testid="'bizproc-approval-rules-condition-add-' + index"
					@click="onAddField"
				>
					<BIcon :name="Outline.PLUS_M" :size="18" aria-hidden="true"/>
					<BxText3Xs tag="span">{{ loc('BIZPROC_APPROVAL_RULES_CONDITION_ADD') }}</BxText3Xs>
				</button>
				<button
					v-if="canAddAi"
					type="button"
					class="bizproc-approval-rules-group__add-button"
					:data-testid="'bizproc-approval-rules-ai-condition-add-' + index"
					@click="onAddAi"
				>
					<BIcon :name="Outline.AI_STARS" :size="18" aria-hidden="true"/>
					<BxText3Xs tag="span">{{ loc('BIZPROC_APPROVAL_RULES_AI_CONDITION_ADD') }}</BxText3Xs>
				</button>
			</div>
		</div>
	`,
});
