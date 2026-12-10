import { Event, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { DateTimeFormat } from 'main.date';
import { DatePicker } from 'ui.date-picker';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { markRaw } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { diagramStore } from '../../../../entities/blocks';
import { ValueSelector } from '../../../../entities/common-node-settings';
import {
	useNodeSettingsStore,
	DragRuleEntity,
	RuleConstruction,
	getConnectedBlocksContextForConstruction,
	resolveRuleCollection,
	type OrderPayload,
} from '../../../../entities/node-settings';
import { useLoc } from '../../../../shared/composables';
import { EVALUATION_STAGE } from '../../../../shared/constants';
import { type Block } from '../../../../shared/types';
import { EditConditionExpression } from '../edit-condition-expression/edit-condition-expression';
import { SelectBooleanType } from '../select-boolean-type/select-boolean-type';
import { toDisplayedEndAt, toStoredEndAt, toStoredPickedEndAt } from './end-at';

import './style.css';

type Duration = { value: string, unit: string };

const DEFAULT_UNIT = 'm';

// Units of the interval, in the order the list offers them.
const DURATION_UNITS = Object.freeze([
	{ id: 'm', messageId: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_UNIT_MINUTES' },
	{ id: 'h', messageId: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_UNIT_HOURS' },
	{ id: 'd', messageId: 'BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_UNIT_DAYS' },
]);

export const LOOP_LIMIT_MIN = 1;

const toDuration = (duration: ?Duration): Duration => ({
	value: Type.isNil(duration?.value) ? '' : String(duration.value),
	unit: Type.isStringFilled(duration?.unit) ? duration.unit : DEFAULT_UNIT,
});

/**
 * The limit as the payload carries it: a whole number, or the text typed when it is none - the save
 * refuses such a value (ERR-LOOP-LIMIT-INVALID) and has to see it to say so. Nothing typed is no limit.
 */
const toLimit = (value: string): number | string | null => {
	const text = value.trim();
	if (text === '')
	{
		return null;
	}

	return /^\d+$/.test(text) ? Number(text) : text;
};

const stopDragStart = (event: DragEvent): void => {
	event.stopPropagation();
};

/**
 * The rows of the exit condition are moved like the condition blocks of a group. The loop itself stands in
 * a section that moves its constructions too, so the drag of a row stops here and does not start that one.
 */
const DragLoopCondition = {
	mounted(el: HTMLElement, binding: Object): void
	{
		Event.bind(el, 'dragstart', stopDragStart);
		DragRuleEntity.mounted(el, binding);
	},
	unmounted(el: HTMLElement): void
	{
		DragRuleEntity.unmounted(el);
	},
};

// @vue/component
export const EditLoopExpression = {
	name: 'EditLoopExpression',
	components: { BIcon, EditConditionExpression, RuleConstruction, SelectBooleanType },
	directives: { 'drag-loop-condition': DragLoopCondition },
	props:
	{
		/** @type LoopConstruction */
		construction:
		{
			type: Object,
			required: true,
		},
		ruleCard:
		{
			type: [Object, null],
			default: null,
		},
		/**
		 * @type Port | PortlessRule
		 * Rule of the row this loop belongs to. Without it the loop works on the single rule the panel shows.
		 */
		rulePort:
		{
			type: [Object, null],
			default: null,
		},
		/**
		 * True while the rule of the row has been reached (see isSectionLive): the value controls of the
		 * exit comparisons render legacy controls and wait for it.
		 */
		isLive:
		{
			type: Boolean,
			default: true,
		},
		// Nothing of the loop can be changed: the controls show the saved values only.
		readonly:
		{
			type: Boolean,
			default: false,
		},
	},
	setup(): { getMessage: () => string, iconSet: Outline, units: typeof DURATION_UNITS }
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			iconSet: Outline,
			units: DURATION_UNITS,
			limitMin: LOOP_LIMIT_MIN,
		};
	},
	computed:
	{
		...mapState(useNodeSettingsStore, ['nodeSettings', 'block', 'currentRule']),
		expression(): Object
		{
			return this.construction.expression ?? {};
		},
		limitText(): string
		{
			return Type.isNil(this.expression.limit) ? '' : String(this.expression.limit);
		},
		interval(): Duration
		{
			return toDuration(this.expression.interval);
		},
		endAtText(): string
		{
			return toDisplayedEndAt(this.expression.endAt);
		},
		conditions(): Array<Object>
		{
			return this.expression.conditions ?? [];
		},
		targetRulePort(): Object | null
		{
			return this.rulePort ?? this.currentRule;
		},
		connectedBlocksContext(): Object
		{
			return getConnectedBlocksContextForConstruction(
				this.block,
				this.targetRulePort?.id ?? null,
				this.ruleCard,
				this.construction,
				resolveRuleCollection(this.nodeSettings, this.targetRulePort),
			);
		},
		connectedBlocks(): Array<Block>
		{
			return this.connectedBlocksContext.allBlocks;
		},
		/** Ids of the controls, unique per loop: several rules and groups can each hold one. */
		controlIds(): { [string]: string }
		{
			const prefix = `editor-chart-node-settings-loop-${this.construction.id}`;

			return {
				limit: `${prefix}-limit`,
				interval: `${prefix}-interval`,
				intervalUnit: `${prefix}-interval-unit`,
				endAt: `${prefix}-end-at`,
				exitCondition: `${prefix}-exit-condition`,
			};
		},
	},
	created(): void
	{
		this.endAtPicker = null;
	},
	beforeUnmount(): void
	{
		this.endAtPicker?.destroy();
		this.endAtPicker = null;
	},
	methods:
	{
		...mapActions(useNodeSettingsStore, [
			'changeRuleExpression',
			'addLoopCondition',
			'deleteLoopCondition',
			'reorderLoopCondition',
		]),
		onDropCondition(payload: OrderPayload): void
		{
			this.reorderLoopCondition(this.construction, payload);
		},
		onLimitChange(event: Event): void
		{
			this.changeRuleExpression(this.construction, { limit: toLimit(event.target.value) });
		},
		onIntervalChange(props: { value?: string, unit?: string }): void
		{
			this.changeRuleExpression(this.construction, { interval: { ...this.interval, ...props } });
		},
		onEndAtChange(value: string): void
		{
			this.changeRuleExpression(this.construction, { endAt: toStoredEndAt(value) });
		},
		/**
		 * The interval is read by the running loop before every pause, so any value of the process can
		 * stand for it; the picked expression replaces the text, since a number next to it means nothing.
		 */
		onSelectIntervalValue(event: Event): void
		{
			this.selectValue(event.currentTarget, (value: string) => this.onIntervalChange({ value }));
		},
		/** The end date is evaluated once, when the loop starts, so any value of the process can stand for it. */
		onSelectEndAtValue(event: Event): void
		{
			this.selectValue(event.currentTarget, (value: string) => this.onEndAtChange(value));
		},
		selectValue(target: HTMLElement, onSelect: (value: string) => void): void
		{
			if (this.readonly)
			{
				return;
			}

			const selector = new ValueSelector(
				diagramStore(),
				this.block,
				this.targetRulePort?.id ?? null,
				this.connectedBlocks,
				EVALUATION_STAGE.IN_STARTED_WORKFLOW,
				this.connectedBlocksContext.sourceContext,
			);
			void selector.show(target).then((value: string) => {
				if (Type.isStringFilled(value))
				{
					onSelect(value);
				}
			});
		},
		/** A date picked in the calendar is written in the date format of the portal with the zone of the user. */
		onPickEndAt(event: Event): void
		{
			if (this.readonly)
			{
				return;
			}

			this.endAtPicker ??= markRaw(new DatePicker({
				targetNode: event.currentTarget,
				enableTime: true,
				selectedDates: this.getEndAtDate() ? [this.getEndAtDate()] : [],
				events: {
					onSelectChange: (selectEvent: BaseEvent): void => {
						const date = selectEvent.getTarget().getSelectedDate();
						if (date)
						{
							this.changeRuleExpression(this.construction, { endAt: toStoredPickedEndAt(date) });
						}
					},
				},
			}));
			this.endAtPicker.show();
		},
		getEndAtDate(): ?Date
		{
			return Type.isStringFilled(this.endAtText) ? DateTimeFormat.parse(this.endAtText) : null;
		},
	},
	template: `
		<div class="editor-chart-node-settings-edit-loop-expression">
			<div class="editor-chart-node-settings-edit-loop-expression__item">
				<label
					class="editor-chart-node-settings-edit-loop-expression__label"
					:for="controlIds.limit"
				>
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_LIMIT_LABEL') }}
				</label>
				<div class="ui-ctl ui-ctl-textbox editor-chart-node-settings-edit-loop-expression__number">
					<input
						:id="controlIds.limit"
						type="number"
						class="ui-ctl-element"
						data-testid="nodeLoopLimit"
						:min="limitMin"
						step="1"
						:readonly="readonly"
						:value="limitText"
						@change="onLimitChange"
					/>
				</div>
			</div>
			<div class="editor-chart-node-settings-edit-loop-expression__item">
				<label
					class="editor-chart-node-settings-edit-loop-expression__label"
					:for="controlIds.interval"
				>
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_INTERVAL_LABEL') }}
				</label>
				<div class="editor-chart-node-settings-edit-loop-expression__duration">
					<div class="ui-ctl ui-ctl-textbox editor-chart-node-settings-edit-loop-expression__value --with-select">
						<input
							:id="controlIds.interval"
							type="text"
							class="ui-ctl-element"
							data-testid="nodeLoopIntervalValue"
							required
							aria-required="true"
							:readonly="readonly"
							:value="interval.value"
							@change="onIntervalChange({ value: $event.target.value.trim() })"
						/>
						<button
							v-if="!readonly"
							type="button"
							class="editor-chart-node-settings-edit-loop-expression__select"
							data-testid="nodeLoopIntervalSelect"
							:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_DOCUMENT_SELECT')"
							:title="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_DOCUMENT_SELECT')"
							@click="onSelectIntervalValue"
						>
							<BIcon :name="iconSet.MORE_M" :size="20" aria-hidden="true"/>
						</button>
					</div>
					<div
						class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown editor-chart-node-settings-edit-loop-expression__unit"
						:class="{ '--disabled': readonly }"
					>
						<div class="ui-ctl-after ui-ctl-icon-angle"></div>
						<select
							:id="controlIds.intervalUnit"
							class="ui-ctl-element"
							data-testid="nodeLoopIntervalUnit"
							:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_INTERVAL_UNIT_ARIA_LABEL')"
							:disabled="readonly"
							:value="interval.unit"
							@change="onIntervalChange({ unit: $event.target.value })"
						>
							<option v-for="unit in units" :key="unit.id" :value="unit.id">
								{{ getMessage(unit.messageId) }}
							</option>
						</select>
					</div>
				</div>
			</div>
			<div class="editor-chart-node-settings-edit-loop-expression__item">
				<label
					class="editor-chart-node-settings-edit-loop-expression__label"
					:for="controlIds.endAt"
				>
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_END_AT_LABEL') }}
				</label>
				<div class="ui-ctl ui-ctl-textbox editor-chart-node-settings-edit-loop-expression__value --with-select --with-calendar">
					<input
						:id="controlIds.endAt"
						type="text"
						class="ui-ctl-element"
						data-testid="nodeLoopEndAt"
						autocomplete="off"
						:readonly="readonly"
						:value="endAtText"
						@change="onEndAtChange($event.target.value)"
					/>
					<button
						v-if="!readonly"
						type="button"
						class="editor-chart-node-settings-edit-loop-expression__select --calendar"
						data-testid="nodeLoopEndAtCalendar"
						:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_END_AT_CALENDAR_ARIA_LABEL')"
						:title="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_END_AT_CALENDAR_ARIA_LABEL')"
						@click="onPickEndAt"
					>
						<BIcon :name="iconSet.CALENDAR" :size="20" aria-hidden="true"/>
					</button>
					<button
						v-if="!readonly"
						type="button"
						class="editor-chart-node-settings-edit-loop-expression__select"
						data-testid="nodeLoopEndAtSelector"
						:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_DOCUMENT_SELECT')"
						:title="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_ACTION_DOCUMENT_SELECT')"
						@click="onSelectEndAtValue"
					>
						<BIcon :name="iconSet.MORE_M" :size="20" aria-hidden="true"/>
					</button>
				</div>
			</div>
			<div
				class="editor-chart-node-settings-edit-loop-expression__item"
				role="group"
				:aria-labelledby="controlIds.exitCondition"
			>
				<span
					:id="controlIds.exitCondition"
					class="editor-chart-node-settings-edit-loop-expression__label"
				>
					{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_EXIT_CONDITION_LABEL') }}
				</span>
				<div
					v-drag-loop-condition="onDropCondition"
					class="editor-chart-node-settings-edit-loop-expression__exit"
				>
					<RuleConstruction
						v-for="condition in conditions"
						:key="condition.id"
						:construction="condition"
						:ruleCardId="ruleCard?.id ?? ''"
						:readonly="readonly"
						:description="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_EXIT_CONDITION_DESCRIPTION')"
						data-testid="nodeLoopExitCondition"
					>
						<template #booleanTypeSwitcher>
							<SelectBooleanType :construction="condition" />
						</template>
						<template #deleteConstructionButton>
							<button
								v-if="!readonly"
								type="button"
								class="editor-chart-node-settings-delete-construction"
								data-testid="nodeLoopDeleteExitCondition"
								:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_DELETE_EXIT_CONDITION_ARIA_LABEL')"
								@click="deleteLoopCondition(construction, condition.id)"
							>
								<BIcon :name="iconSet.CROSS_M" :size="20" color="#a8adb4" aria-hidden="true"/>
							</button>
						</template>
						<template #condition>
							<EditConditionExpression
								:construction="condition"
								:isLive="isLive"
								:ruleCard="ruleCard"
								:rulePort="rulePort"
							/>
						</template>
					</RuleConstruction>
					<button
						v-if="!readonly"
						type="button"
						class="editor-chart-node-settings-edit-loop-expression__exit-add"
						data-testid="nodeLoopAddExitCondition"
						:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_ADD_EXIT_CONDITION_ARIA_LABEL')"
						@click="addLoopCondition(construction)"
					>
						<BIcon :name="iconSet.PLUS_L" :size="18" aria-hidden="true"/>
						<span>{{ getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_LOOP_ADD_EXIT_CONDITION') }}</span>
					</button>
				</div>
			</div>
		</div>
	`,
};
