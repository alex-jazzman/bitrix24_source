// Field-by-field comparison of a set of the group's records (API-07) — opened by an explicit user
// action (`component/group-card`'s "Сравнить" button), never on the result screen's own open: a
// dynamic type carries dozens of displayed fields and a group is never capped in size, so this
// only ever asks for the records already shown in the card, not the whole group.
//
// The selected layout uses one column per record, a full-row fill on differing fields, a two-label
// switcher for "только отличия" / "все поля", and fixed-width columns with horizontal scroll
// regardless of how many records are compared.
//
// A hidden field is shown the same way `component/match-value` already shows one on the result
// screen — same placeholder text, same "the record stays visible, only the value does not" rule —
// so the tool does not describe the same thing two different ways depending on which screen the
// user is on.
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { BLine } from 'ui.system.skeleton.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Switcher } from 'ui.vue3.components.switcher';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';

import { loadGroupFields } from '../../feature/load-group-fields/load-group-fields';
import type { CompareField, CompareItem, ResultItem } from '../../types';
import './field-compare.css';

type FieldCompareStatus = 'loading' | 'error' | 'limitExceeded' | 'empty' | 'ready';

// What a single cell actually shows, decided once in `rows` instead of three times in the template.
// A hidden cell never carries the value it hides — the placeholder replaces it here, not in the
// markup, so there is no branch left in which the withheld string could reach the DOM.
type CompareCellState = 'value' | 'empty' | 'hidden';

type CompareCell = {
	state: CompareCellState,
	text: string,
};

type CompareRow = {
	fieldId: string,
	fieldTitle: string,
	isDiffering: boolean,
	cellsByEntityId: Record<number, CompareCell>,
};

// `Item::FIELD_NAME_ID`. The identifier names a record, it is not one of the attributes a merge
// decision weighs: it differs across every group by construction, so as a compared field it was
// always the first row, always filled, and always counted as a difference.
const IDENTIFIER_FIELD_ID = 'ID';
const RECORD_PAGE_SIZE = 10;
const FIELD_PAGE_SIZE = 20;

type FieldCompareData = {
	status: FieldCompareStatus,
	errorMessage: string,
	limitMessage: string,
	fieldsByEntityId: Record<number, CompareField[]>,
	showAllFields: boolean,
	recordPage: number,
	fieldPage: number,
	requestGeneration: number,
};

export const FieldCompare = defineComponent({
	name: 'CrmDuplicateSearchFieldCompare',

	components: {
		Alert,
		BLine,
		UiButton,
		Switcher,
		Text2Xs,
		TextSm,
	},

	props: {
		runId: {
			type: Number,
			required: true,
		},
		groupId: {
			type: Number,
			required: true,
		},
		// Source of the columns to render (id and title) — the group card's currently shown page of
		// records, not the whole group.
		records: {
			type: Array as PropType<ResultItem[]>,
			required: true,
		},
		mergeLimit: {
			type: Number,
			required: true,
		},
	},

	emits: ['restricted', 'reloadResult'],

	setup()
	{
		return {
			errorAlertDesign: AlertDesign.tintedAlert,
			limitAlertDesign: AlertDesign.tintedWarning,
			retryButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			buttonSize: ButtonSize.SMALL,
			skeletonRows: [0, 1, 2],
			recordPageSize: RECORD_PAGE_SIZE,
			fieldPageSize: FIELD_PAGE_SIZE,
			// The legacy switcher paints "вкл"/"выкл" inside its own track. Here the two states are
			// already named by the labels on either side, so the word in the track was a third
			// caption for the same control — and one that says nothing, because neither view is the
			// control being "off". The Air variant renders the track wordless.
			switcherOptions: { useAirDesign: true },
		};
	},

	data(): FieldCompareData
	{
		return {
			status: 'loading',
			errorMessage: '',
			limitMessage: '',
			fieldsByEntityId: {},
			showAllFields: false,
			recordPage: 0,
			fieldPage: 0,
			requestGeneration: 0,
		};
	},

	computed: {
		entityIds(): number[]
		{
			return this.records.map((record: ResultItem): number => record.entityId);
		},

		exceedsLimit(): boolean
		{
			return this.records.length > this.mergeLimit;
		},

		// One row per field, in the order the server returned them for the first record that has
		// an answer — every record of the same group shares the same entity type, so the same
		// field catalog applies to all of them.
		rows(): CompareRow[]
		{
			const source = this.records.find(
				(record: ResultItem): boolean => this.fieldsByEntityId[record.entityId] !== undefined,
			);

			if (!source)
			{
				return [];
			}

			return this.fieldsByEntityId[source.entityId]
				// The identifier moves to the card's head: among the compared fields it made the
				// loudest row the least informative one and added a phantom entry to the "отличий" count —
				// in a pair of records that was half of everything the filter reported.
				.filter((field: CompareField): boolean => field.fieldId !== IDENTIFIER_FIELD_ID)
				.map((field: CompareField): CompareRow => {
					const cellsByEntityId: Record<number, CompareCell> = {};
					let isDiffering = false;

					this.records.forEach((record: ResultItem): void => {
						const cell = (this.fieldsByEntityId[record.entityId] ?? [])
							.find((candidate: CompareField): boolean => candidate.fieldId === field.fieldId);

						isDiffering = isDiffering || (cell?.isDiffering ?? false);
						cellsByEntityId[record.entityId] = this.displayCell(cell);
					});

					return { fieldId: field.fieldId, fieldTitle: field.fieldTitle, isDiffering, cellsByEntityId };
				})
			;
		},

		visibleRows(): CompareRow[]
		{
			return this.showAllFields ? this.rows : this.rows.filter((row: CompareRow): boolean => row.isDiffering);
		},

		pageRows(): CompareRow[]
		{
			return this.visibleRows.slice(this.fieldPage * FIELD_PAGE_SIZE, (this.fieldPage + 1) * FIELD_PAGE_SIZE);
		},

		pageRecords(): ResultItem[]
		{
			return this.records.slice(this.recordPage * RECORD_PAGE_SIZE, (this.recordPage + 1) * RECORD_PAGE_SIZE);
		},

		diffCount(): number
		{
			return this.rows.filter((row: CompareRow): boolean => row.isDiffering).length;
		},

		totalCount(): number
		{
			return this.rows.length;
		},
	},

	created(): void
	{
		void this.loadFields();
	},

	watch: {
		showAllFields(): void
		{
			this.fieldPage = 0;
		},
		// The card's own page of shown records can grow ("Показать ещё") or shrink ("Не дубль")
		// while this panel stays open — either one calls for a fresh comparison, not a stale one.
		entityIds(newIds: number[], oldIds: number[]): void
		{
			if (JSON.stringify(newIds) === JSON.stringify(oldIds))
			{
				return;
			}

			this.recordPage = 0;
			this.fieldPage = 0;
			void this.loadFields();
		},
	},

	methods: {
		async loadFields(): Promise<void>
		{
			const requestGeneration = ++this.requestGeneration;

			// Never sent — checked against `mergeLimit` before the transport is even called, not
			// merely disabled in the UI one level up.
			if (this.exceedsLimit)
			{
				this.status = 'limitExceeded';
				this.limitMessage = this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_LIMIT_EXCEEDED', {
					'#LIMIT#': String(this.mergeLimit),
					'#SHOWN#': String(this.records.length),
				});

				return;
			}

			this.status = 'loading';
			this.errorMessage = '';

			const outcome = await loadGroupFields(this.runId, this.groupId, this.entityIds);
			if (requestGeneration !== this.requestGeneration)
			{
				return;
			}

			switch (outcome.type)
			{
				case 'success':
					this.applyItems(outcome.items);
					break;

				case 'reloadResult':
					this.$emit('reloadResult');
					break;

				case 'restricted':
					this.$emit('restricted', outcome.message);
					break;

				case 'limitExceeded':
					this.status = 'limitExceeded';
					this.limitMessage = outcome.message;
					break;

				default:
					this.status = 'error';
					this.errorMessage = outcome.message;
			}
		},

		applyItems(items: CompareItem[]): void
		{
			const fieldsByEntityId: Record<number, CompareField[]> = {};
			items.forEach((item: CompareItem): void => {
				fieldsByEntityId[item.entityId] = item.fields;
			});

			this.fieldsByEntityId = fieldsByEntityId;
			this.status = items.some((item: CompareItem): boolean => item.fields.length > 0) ? 'ready' : 'empty';
		},

		// Three states, where the shipped screen drew two. `value` is absent entirely on a hidden
		// field and an explicit '' on a blank one (API-07), so "blank" and "closed by
		// permissions" are told apart here and each gets the rendering the owner accepted on the
		// variants page. Drawing a blank field as literally nothing collapsed its row to half the
		// height of a filled one and broke the column's rhythm — on a company 31 of 50 rows.
		//
		// A field missing from a record's answer altogether keeps the permission wording rather
		// than the blank one: the contract says every record of a group carries the same catalog,
		// so this cannot be a normal blank, and the merge it feeds is irreversible.
		displayCell(cell: CompareField | undefined): CompareCell
		{
			if (!cell || cell.isHidden)
			{
				return { state: 'hidden', text: this.loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_HIDDEN') };
			}

			const value = cell.value ?? '';

			return value === ''
				? { state: 'empty', text: this.loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_VALUE_EMPTY') }
				: { state: 'value', text: value }
			;
		},
	},

	template: `
		<div class="crm-duplicate-search-field-compare" :data-testid="'crm-duplicate-search-result-compare-' + groupId">
			<div v-if="status === 'loading'" class="crm-duplicate-search-field-compare__skeleton">
				<BLine v-for="row in skeletonRows" :key="row" :height="20" />
			</div>

			<div
				v-else-if="status === 'error'"
				:data-testid="'crm-duplicate-search-result-compare-error-' + groupId"
				class="crm-duplicate-search-field-compare__error"
			>
				<Alert :design="errorAlertDesign">
					<TextSm tag="div">{{ errorMessage }}</TextSm>
					<UiButton
						:dataset="{ testid: 'crm-duplicate-search-result-compare-retry-btn-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_ERROR_RETRY')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="loadFields"
					/>
				</Alert>
			</div>

			<div
				v-else-if="status === 'limitExceeded'"
				:data-testid="'crm-duplicate-search-result-compare-limit-' + groupId"
				class="crm-duplicate-search-field-compare__limit"
			>
				<Alert :design="limitAlertDesign">
					<TextSm tag="span">{{ limitMessage }}</TextSm>
				</Alert>
			</div>

			<TextSm
				v-else-if="status === 'empty'"
				tag="div"
				:data-testid="'crm-duplicate-search-result-compare-empty-' + groupId"
				class="crm-duplicate-search-field-compare__empty"
			>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_EMPTY') }}</TextSm>

			<template v-else>
				<div class="crm-duplicate-search-field-compare__toolbar">
					<TextSm
						tag="span"
						class="crm-duplicate-search-field-compare__filter-label"
						:class="{ '--active': !showAllFields }"
						:data-testid="'crm-duplicate-search-result-compare-filter-diff-' + groupId"
						@click="showAllFields = false"
					>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_DIFF', { '#COUNT#': String(diffCount) }) }}</TextSm>

					<span class="crm-duplicate-search-field-compare__toggle">
						<Switcher
							:data-testid="'crm-duplicate-search-result-compare-toggle-' + groupId"
							:is-checked="showAllFields"
							:options="switcherOptions"
							@check="showAllFields = true"
							@uncheck="showAllFields = false"
						/>
					</span>

					<TextSm
						tag="span"
						class="crm-duplicate-search-field-compare__filter-label"
						:class="{ '--active': showAllFields }"
						:data-testid="'crm-duplicate-search-result-compare-filter-all-' + groupId"
						@click="showAllFields = true"
					>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_ALL', { '#COUNT#': String(totalCount) }) }}</TextSm>
				</div>

				<TextSm
					v-if="visibleRows.length === 0"
					tag="div"
					:data-testid="'crm-duplicate-search-result-compare-no-diff-' + groupId"
					class="crm-duplicate-search-field-compare__no-diff"
				>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_NO_DIFF') }}</TextSm>

				<template v-else>
				<div
					v-if="records.length > recordPageSize"
					role="group"
					:aria-label="loc('CRM_DUPLICATE_SEARCH_RESULT_GROUP_SHOWN', { '#SHOWN#': String(pageRecords.length), '#TOTAL#': String(records.length) })"
					class="crm-duplicate-search-field-compare__toolbar"
				>
					<UiButton
						v-if="recordPage > 0"
						:dataset="{ testid: 'crm-duplicate-search-compare-records-previous-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="recordPage--"
					/>
					<Text2Xs tag="span">{{ recordPage * recordPageSize + 1 }}–{{ recordPage * recordPageSize + pageRecords.length }} / {{ records.length }}</Text2Xs>
					<UiButton
						v-if="(recordPage + 1) * recordPageSize < records.length"
						:dataset="{ testid: 'crm-duplicate-search-compare-records-next-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="recordPage++"
					/>
				</div>
				<div class="crm-duplicate-search-field-compare__scroller">
					<div
						v-for="record in pageRecords"
						:key="record.entityId"
						class="crm-duplicate-search-field-compare__card"
						:data-testid="'crm-duplicate-search-result-compare-card-' + groupId + '-' + record.entityId"
					>
						<div class="crm-duplicate-search-field-compare__card-head">
							<Text2Xs tag="span" class="crm-duplicate-search-field-compare__card-title">{{ record.title }}</Text2Xs>
							<Text2Xs tag="span" class="crm-duplicate-search-field-compare__card-id">#{{ record.entityId }}</Text2Xs>
						</div>

						<div
							v-for="row in pageRows"
							:key="row.fieldId"
							class="crm-duplicate-search-field-compare__row"
							:class="{ '--differs': row.isDiffering }"
						>
							<Text2Xs tag="span" class="crm-duplicate-search-field-compare__row-title">{{ row.fieldTitle }}</Text2Xs>
							<TextSm
								tag="span"
								class="crm-duplicate-search-field-compare__row-value"
								:class="'--' + row.cellsByEntityId[record.entityId].state"
							>{{ row.cellsByEntityId[record.entityId].text }}</TextSm>
						</div>
					</div>
				</div>
				<div
					v-if="visibleRows.length > fieldPageSize"
					role="group"
					:aria-label="loc('CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_ALL', { '#COUNT#': String(visibleRows.length) })"
					class="crm-duplicate-search-field-compare__toolbar"
				>
					<UiButton
						v-if="fieldPage > 0"
						:dataset="{ testid: 'crm-duplicate-search-compare-fields-previous-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="fieldPage--"
					/>
					<Text2Xs tag="span">{{ fieldPage * fieldPageSize + 1 }}–{{ fieldPage * fieldPageSize + pageRows.length }} / {{ visibleRows.length }}</Text2Xs>
					<UiButton
						v-if="(fieldPage + 1) * fieldPageSize < visibleRows.length"
						:dataset="{ testid: 'crm-duplicate-search-compare-fields-next-' + groupId }"
						:text="loc('CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN')"
						:style="retryButtonStyle"
						:size="buttonSize"
						@click="fieldPage++"
					/>
				</div>
				</template>
			</template>
		</div>
	`,
});
