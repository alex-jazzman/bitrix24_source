import { Loc, Text, Type } from 'main.core';
import { LabelSize, LabelStyle } from 'ui.system.label';
import { Label } from 'ui.system.label.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { defineComponent } from 'ui.vue3';

import { diagramStore } from '../../blocks/stores/diagram';
import { TEST_RUN_INTENT_TARGET_PHRASES, TEST_RUN_REASON_CODE_PHRASES } from '../constants';
import { blockPortTitleOf } from '../lib/block-port-title';

import './test-run-summary.css';

const OUTPUT_PORT_ID_PATTERN = /^o(\d+)$/;

const VISIBLE_ITEMS_LIMIT = 5;

const EXECUTED_CATEGORY = {
	key: 'executed',
	phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_EXECUTED',
	labelStyle: LabelStyle.TINTED_WARNING,
};

const SAFE_CATEGORIES = [
	{
		key: 'skipped',
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_SKIPPED',
		labelStyle: LabelStyle.TINTED_NO_ACCENT,
	},
	{
		key: 'withTestData',
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_WITH_TEST_DATA',
		labelStyle: LabelStyle.TINTED,
	},
	{
		key: 'pinned',
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_PINNED',
		labelStyle: LabelStyle.TINTED_VIOLET,
	},
];

export const TestRunSummary = defineComponent({
	name: 'BizprocdesignerTestRunSummary',
	components: { BIcon, Label },
	props: {
		summary: {
			/** @type RunSummary | null */
			type: Object,
			default: null,
		},
		triggerBlockId: {
			type: String,
			default: '',
		},
	},
	setup()
	{
		return {
			idPrefix: `bizprocdesigner-test-run-summary-${Text.getRandom().toLowerCase()}`,
			labelSize: LabelSize.SM,
			iconSet: Outline,
			diagram: diagramStore(),
		};
	},
	data()
	{
		return {
			isExpanded: false,
		};
	},
	computed: {
		executedItems()
		{
			const actions = (this.summary?.executed ?? []).filter(
				(item) => this.triggerBlockId === '' || item.activityRef?.blockId !== this.triggerBlockId,
			);

			return this.toItems(actions, EXECUTED_CATEGORY);
		},
		safeItems()
		{
			return SAFE_CATEGORIES.flatMap((category) => this.toItems(this.summary?.[category.key], category));
		},
		totalCount()
		{
			return this.executedItems.length + this.safeItems.length;
		},
		executedVerdict()
		{
			const count = this.executedItems.length;

			return Loc.getMessagePlural('BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_EXECUTED_VERDICT', count, {
				'#COUNT#': count,
				'#TOTAL#': this.totalCount,
			}) ?? '';
		},
		isSafe()
		{
			return Array.isArray(this.summary?.executed) && this.executedItems.length === 0;
		},
		visibleItems()
		{
			const items = [...this.executedItems, ...this.safeItems];

			return this.isExpanded ? items : items.slice(0, VISIBLE_ITEMS_LIMIT);
		},
		isCollapsible()
		{
			return this.totalCount > VISIBLE_ITEMS_LIMIT;
		},
	},
	methods: {
		loc(code, replacements = null)
		{
			return Loc.getMessage(code, replacements) ?? '';
		},
		toItems(items, category)
		{
			return (items ?? []).map((item, index) => ({
				key: `${category.key}:${index}:${(item.activityPath ?? []).join('/')}`,
				category: category.key,
				title: item.title ?? '',
				isNested: (item.activityPath?.length ?? 0) > 1,
				label: this.loc(category.phrase),
				labelStyle: category.labelStyle,
				targets: this.targetTitlesOf(item),
				reason: this.reasonOf(item),
				port: this.portOf(item),
			}));
		},
		targetTitlesOf(item)
		{
			return (item.targets ?? [])
				.filter((id) => Type.isStringFilled(id))
				.map((id) => this.targetTitleOf(id))
				.join(', ');
		},
		targetTitleOf(id)
		{
			const phrase = Object.hasOwn(TEST_RUN_INTENT_TARGET_PHRASES, id)
				? TEST_RUN_INTENT_TARGET_PHRASES[id]
				: '';

			return (phrase && this.loc(phrase)) || id;
		},
		reasonOf(item)
		{
			const code = item.reasonCode;
			if (!Type.isStringFilled(code))
			{
				return '';
			}

			const phrase = Object.hasOwn(TEST_RUN_REASON_CODE_PHRASES, code)
				? TEST_RUN_REASON_CODE_PHRASES[code]
				: '';

			return (phrase && this.loc(phrase)) || code;
		},
		portOf(item)
		{
			const portId = item.portId;
			if (!Type.isStringFilled(portId))
			{
				return '';
			}

			const title = this.canvasPortTitleOf(item, portId);
			if (title)
			{
				return this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_PORT_TITLE', { '#PORT#': title });
			}

			const number = OUTPUT_PORT_ID_PATTERN.exec(portId)?.[1] ?? portId;

			return this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_PORT', { '#PORT#': number });
		},
		canvasPortTitleOf(item, portId)
		{
			if ((item.activityPath?.length ?? 0) > 1)
			{
				return '';
			}

			const block = this.diagram.blocks.find((candidate) => candidate.id === item.activityRef?.blockId);

			return blockPortTitleOf(block, portId);
		},
	},
	template: `
		<section
			class="bizprocdesigner-test-run-summary"
			data-testid="bizprocdesigner-editor-test-run-summary"
		>
			<div
				v-if="executedItems.length > 0"
				class="bizprocdesigner-test-run-summary__verdict"
				data-testid="bizprocdesigner-editor-test-run-summary-executed"
			>
				<div class="bizprocdesigner-test-run-summary__verdict-title --warning">
					<BIcon :name="iconSet.ALERT" :size="18" class="bizprocdesigner-test-run-summary__icon"/>
					<span :id="idPrefix + '-verdict'">{{ executedVerdict }}</span>
				</div>
				<div
					class="bizprocdesigner-test-run-summary__caption"
					data-testid="bizprocdesigner-editor-test-run-summary-executed-warning"
				>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_EXECUTED_WARNING') }}</div>
			</div>
			<div
				v-else-if="isSafe"
				:id="idPrefix + '-verdict'"
				class="bizprocdesigner-test-run-summary__verdict-title --safe"
				data-testid="bizprocdesigner-editor-test-run-summary-safe"
			>
				<BIcon :name="iconSet.SHIELD_CHECKED" :size="18" class="bizprocdesigner-test-run-summary__icon"/>
				<span>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_SAFE') }}</span>
			</div>
			<ul
				v-if="visibleItems.length > 0"
				:id="idPrefix + '-list'"
				class="bizprocdesigner-test-run-summary__items"
				:aria-labelledby="executedItems.length > 0 || isSafe ? idPrefix + '-verdict' : null"
			>
				<li
					v-for="item in visibleItems"
					:key="item.key"
					class="bizprocdesigner-test-run-summary__item"
					:data-category="item.category"
					data-testid="bizprocdesigner-editor-test-run-summary-item"
				>
					<span class="bizprocdesigner-test-run-summary__item-title">
						<span>{{ item.title }}</span>
						<span v-if="item.isNested" class="bizprocdesigner-test-run-summary__caption">
							{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_NESTED') }}
						</span>
					</span>
					<span
						v-if="item.targets || item.reason || item.port"
						class="bizprocdesigner-test-run-summary__details"
					>
						<span
							v-if="item.targets"
							data-testid="bizprocdesigner-editor-test-run-summary-item-targets"
						>{{ item.targets }}</span>
						<span
							v-if="item.reason"
							data-testid="bizprocdesigner-editor-test-run-summary-item-reason"
						>{{ item.reason }}</span>
						<span
							v-if="item.port"
							data-testid="bizprocdesigner-editor-test-run-summary-item-port"
						>{{ item.port }}</span>
					</span>
					<Label
						:value="item.label"
						:style="item.labelStyle"
						:size="labelSize"
						data-testid="bizprocdesigner-editor-test-run-summary-label"
					/>
				</li>
			</ul>
			<button
				v-if="isCollapsible"
				type="button"
				class="bizprocdesigner-test-run-summary__more"
				:aria-expanded="isExpanded ? 'true' : 'false'"
				:aria-controls="idPrefix + '-list'"
				data-testid="bizprocdesigner-editor-test-run-summary-more"
				@click="isExpanded = !isExpanded"
			>
				{{
					isExpanded
						? loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_LESS')
						: loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_MORE', { '#COUNT#': totalCount })
				}}
			</button>
		</section>
	`,
});
