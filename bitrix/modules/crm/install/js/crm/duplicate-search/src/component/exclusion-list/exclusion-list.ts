import { Text } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Checkbox } from 'ui.system.checkbox.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw } from 'vue';

import { loadExclusions } from '../../feature/load-exclusions/load-exclusions';
import { loadExclusionCount } from '../../feature/load-exclusion-count/load-exclusion-count';
import { restoreExclusion } from '../../feature/restore-exclusion/restore-exclusion';
import {
	prepareBatch,
	confirmAndStart as startConfirmedBatch,
	stopBatch,
	disposeBatch,
} from '../../feature/restore-exclusion-batch/restore-exclusion-batch';
import { ExclusionList as ExclusionListModel } from '../../model/exclusion-list/exclusion-list';
import { type ExclusionQuery } from '../../model/exclusion-list/types';
import { ExclusionToolbar } from '../exclusion-toolbar/exclusion-toolbar';
import './exclusion-list.css';

const filterTimers = new WeakMap<ExclusionListModel, number>();
type ConfirmationDialog = { close: () => void };
const confirmationDialogs = new WeakMap<ExclusionListModel, ConfirmationDialog>();
let surfaceCounter = 0;

type BatchSnapshot = {
	status?: string,
	preparedCount?: number,
	succeededCount?: number,
	failedCount?: number,
	unprocessedCount?: number,
	selectionChanged?: boolean,
	remainingIsEstimated?: boolean,
	preparationComplete?: boolean,
	errors?: { entityId?: number, title?: string, detailUrl?: string, message?: string }[],
};

export const CrmExclusionList = defineComponent({
	name: 'CrmDuplicateSearchExclusionList',
	components: { UiButton, Checkbox, TextSm, ExclusionToolbar },
	props: {
		entityTypeId: { type: Number, required: true },
		gridId: { type: String, required: true },
	},
	emits: ['closed', 'restricted'],
	setup()
	{
		return {
			buttonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			primaryButtonStyle: AirButtonStyle.FILLED,
			buttonSize: ButtonSize.SMALL,
		};
	},
	data(): {
		model: ExclusionListModel,
		revision: number,
		isBusy: boolean,
		isBatchRunning: boolean,
		isBatchActive: boolean,
		batchContainerId: string,
		isStopping: boolean,
		errorMessage: string,
		}
	{
		surfaceCounter++;

		return {
			batchContainerId: `${this.gridId}-exclusion-surface-${surfaceCounter}`,
			isBatchActive: false,
			model: markRaw(new ExclusionListModel()),
			revision: 0,
			isBusy: false,
			isBatchRunning: false,
			isStopping: false,
			errorMessage: '',
		};
	},
	computed: {
		viewState(): { query: ExclusionQuery, loading: boolean, count: number | null }
		{
			void this.revision;

			return { query: this.model.query, loading: this.model.loading, count: this.model.count };
		},
		visibleItems(): ExclusionListModel['items']
		{
			return this.model.items.slice(0, this.revision >= 0 ? undefined : 0);
		},
		isEmpty(): boolean
		{
			return this.revision >= 0
				&& !this.model.loading
				&& this.model.items.length === 0
				&& this.model.error === null;
		},
		selectableCount(): number
		{
			return this.revision >= 0
				? Math.min(
					this.model.items.filter((item) => item.canRestore !== false).length,
					ExclusionListModel.MAX_PAGE_SELECTION,
				)
				: 0;
		},
		selectionLimit(): number
		{
			return ExclusionListModel.MAX_PAGE_SELECTION;
		},
		selectedCount(): number
		{
			return this.revision >= 0 ? this.model.selectedPageIds.size : 0;
		},
		controlsBusy(): boolean
		{
			return this.isBusy || this.isBatchActive || this.isStopping || this.viewState.loading;
		},
		batchSummary(): BatchSnapshot
		{
			return this.revision >= 0
				? (this.model.batchSnapshot ?? {}) as BatchSnapshot
				: {};
		},
	},
	mounted(): void
	{
		void this.reload();
	},
	unmounted(): void
	{
		this.cancelFilterReload();
		this.closeConfirmation();
		void disposeBatch(this.model as ExclusionListModel);
		this.model.dispose();
		this.refresh();
	},
	methods: {
		refresh(): void
		{
			this.revision++;
		},
		cancelFilterReload(): void
		{
			window.clearTimeout(filterTimers.get(this.model as ExclusionListModel));
			filterTimers.delete(this.model as ExclusionListModel);
		},
		async beforeClose(): Promise<boolean>
		{
			this.cancelFilterReload();
			this.closeConfirmation();

			return this.isBatchActive || this.isStopping ? this.stopBatch() : true;
		},
		async reload(refreshCount: boolean = true): Promise<void>
		{
			this.errorMessage = '';
			this.model.reset(this.model.query);
			this.refresh();
			const [, count] = await Promise.all([
				loadExclusions(this.model as ExclusionListModel, this.entityTypeId, this.model.query),
				refreshCount ? loadExclusionCount(this.entityTypeId) : Promise.resolve(null),
			]);
			if (count?.type === 'success')
			{
				this.model.count = count.count;
			}
			this.errorMessage = this.model.error ? this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_READ_FAILED') : '';
			this.refresh();
		},
		async loadMore(): Promise<void>
		{
			if (this.controlsBusy || this.model.loading || !this.model.hasMore)
			{
				return;
			}

			this.model.loading = true;
			this.refresh();
			await loadExclusions(this.model as ExclusionListModel, this.entityTypeId, this.model.query);
			this.errorMessage = this.model.error ? this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_READ_FAILED') : '';
			this.refresh();
		},
		async changeFilter(field: 'entityId' | 'name', value: string): Promise<void>
		{
			if (this.controlsBusy)
			{
				return;
			}
			const filter = { ...this.model.query.filter };
			if (field === 'entityId')
			{
				const id = Number(value);
				if (value.trim() === '' || !Number.isInteger(id) || id <= 0)
				{
					delete filter.entityId;
				}
				else
				{
					filter.entityId = id;
				}
			}
			else if (value.trim() === '')
			{
				delete filter.name;
			}
			else
			{
				filter.name = value;
			}

			this.model.query = { ...this.model.query, filter };
			this.cancelFilterReload();
			filterTimers.set(this.model as ExclusionListModel, window.setTimeout(() => {
				filterTimers.delete(this.model as ExclusionListModel);
				void this.applyQuery(this.model.query);
			}, 250));
			this.refresh();
		},
		async changeSort(sortBy: 'id' | 'name', direction: 'asc' | 'desc'): Promise<void>
		{
			await this.applyQuery({ ...this.model.query, sortBy, direction });
		},
		async changePageSize(pageSize: 20 | 50 | 100): Promise<void>
		{
			await this.applyQuery({ ...this.model.query, pageSize });
		},
		async applyQuery(query: ExclusionQuery): Promise<void>
		{
			if (this.controlsBusy)
			{
				return;
			}
			this.cancelFilterReload();
			this.model.clearSelection();
			this.model.query = query;
			await this.reload(false);
		},
		togglePage(checked: boolean): void
		{
			if (this.controlsBusy)
			{
				return;
			}
			const itemIds = this.model.items.map((item) => item.entityId);
			this.model.togglePage(itemIds, checked, (item) => item.canRestore !== false);
			this.refresh();
		},
		toggleRow(entityId: number, checked: boolean): void
		{
			if (!this.controlsBusy)
			{
				this.model.togglePage([entityId], checked, (row) => row.canRestore !== false);
				this.refresh();
			}
		},
		async restoreOne(entityId: number): Promise<void>
		{
			const removedIndex = this.model.items.findIndex((item) => item.entityId === entityId);
			if (this.controlsBusy || this.model.pendingEntityIds.has(entityId))
			{
				return;
			}

			this.isBusy = true;
			this.refresh();
			const result = await restoreExclusion(this.model as ExclusionListModel, this.entityTypeId, entityId);
			this.isBusy = false;
			this.errorMessage = result.type === 'error' ? this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') : '';
			this.refresh();
			if (result.type === 'success')
			{
				await this.$nextTick();
				const links = this.$el.querySelectorAll('[data-testid^="crm-duplicate-search-exclusion-card-"]');
				const nextLink = links[Math.min(removedIndex, links.length - 1)] as HTMLElement | undefined;
				(nextLink ?? this.$el)?.focus();
			}
		},
		async prepareSelection(mode: 'page' | 'all'): Promise<void>
		{
			if (this.controlsBusy)
			{
				return;
			}
			this.cancelFilterReload();
			this.model.selectionMode = mode;
			if (mode === 'all')
			{
				this.model.selectedPageIds.clear();
			}
			this.errorMessage = '';
			this.isBusy = true;
			this.isBatchActive = true;
			this.refresh();
			try
			{
				const outcome = await prepareBatch(this.model as ExclusionListModel, this.entityTypeId, this.gridId, {
					containerId: this.batchContainerId,
					onUpdate: () => {
						this.errorMessage = this.model.error ? this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_READ_FAILED') : '';
						this.refresh();
					},
					onTerminal: () => {
						this.isBatchActive = false;
						this.isBatchRunning = false;
						this.isStopping = false;
						this.refresh();
					},
				}) as { type?: string, count?: number };
				this.isBatchRunning = outcome.type === 'started';
				this.isBatchActive = this.isBatchRunning || outcome.type === 'confirmation';
				if (outcome.type === 'confirmation')
				{
					this.showAllDialog(outcome.count ?? 0);
				}
			}
			catch
			{
				this.isBatchActive = false;
				this.errorMessage = this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED');
			}
			finally
			{
				this.isBusy = false;
				this.refresh();
			}
		},
		async restoreSelectedPage(): Promise<void>
		{
			await this.prepareSelection('page');
		},
		async selectAll(): Promise<void>
		{
			await this.prepareSelection('all');
		},
		closeConfirmation(): void
		{
			confirmationDialogs.get(this.model as ExclusionListModel)?.close();
			confirmationDialogs.delete(this.model as ExclusionListModel);
		},
		showAllDialog(count: number): void
		{
			const messageBox = MessageBox.create({
				title: this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TITLE'),
				message: Text.encode(this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TEXT').replace('#COUNT#', String(count))),
				yesCaption: this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM'),
				cancelCaption: this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CANCEL'),
				buttons: MessageBoxButtons.YES_CANCEL,
				useAirDesign: true,
				onYes: (): boolean => {
					confirmationDialogs.delete(this.model as ExclusionListModel);
					const outcome = startConfirmedBatch(this.model as ExclusionListModel);
					this.isBatchRunning = (outcome as { type?: string }).type === 'started';
					this.refresh();

					return true;
				},
				onCancel: (): boolean => {
					confirmationDialogs.delete(this.model as ExclusionListModel);
					void this.stopBatch();
					this.refresh();

					return true;
				},
			});
			confirmationDialogs.set(this.model as ExclusionListModel, messageBox);
			messageBox.show();
		},
		async stopBatch(): Promise<boolean>
		{
			this.closeConfirmation();
			this.isStopping = true;
			this.refresh();
			try
			{
				await stopBatch(this.model as ExclusionListModel);
				this.isBatchActive = false;
				this.isBatchRunning = false;

				return true;
			}
			catch
			{
				this.errorMessage = this.loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED');

				return false;
			}
			finally
			{
				this.isStopping = false;
				this.refresh();
			}
		},
	},
	template: `
		<section :id="batchContainerId" class="crm-duplicate-search-exclusion-list" data-testid="crm-duplicate-search-exclusion-region"
			:aria-busy="viewState.loading" :aria-label="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_REGION')" aria-live="polite" tabindex="-1">
			<ExclusionToolbar :query="viewState.query" :selected-count="selectedCount" :selectable-count="selectableCount" :busy="controlsBusy"
				@filter="changeFilter" @sort="changeSort" @page-size="changePageSize" @select-page="togglePage"
				@select-all="selectAll" @restore-page="restoreSelectedPage" />
			<div v-if="errorMessage" class="crm-duplicate-search-exclusion-list__status" role="alert">{{ errorMessage }}</div>
			<div v-else-if="viewState.loading && visibleItems.length === 0" class="crm-duplicate-search-exclusion-list__status" role="status">
				{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_LOADING') }}
			</div>
			<div v-else-if="isEmpty" class="crm-duplicate-search-exclusion-list__empty" data-testid="crm-duplicate-search-exclusion-empty">
				<TextSm tag="div">{{ viewState.count > 0 ? loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_NO_MATCH') : loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_EMPTY') }}</TextSm>
				<UiButton v-if="viewState.query.filter.entityId || viewState.query.filter.name"
					:dataset="{ testid: 'crm-duplicate-search-exclusion-reset-filter' }"
					:text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESET_FILTER')" :style="buttonStyle" :size="buttonSize"
					@click="applyQuery({ ...viewState.query, filter: {} })" />
			</div>
			<div v-else class="crm-duplicate-search-exclusion-list__rows">
				<div v-for="item in visibleItems" :key="item.entityId" class="crm-duplicate-search-exclusion-list__row"
					:data-testid="'crm-duplicate-search-exclusion-row-' + item.entityId">
					<Checkbox :data-testid="'crm-duplicate-search-exclusion-select-' + item.entityId"
						:model-value="model.selectedPageIds.has(item.entityId)"
						:disabled="controlsBusy || item.canRestore === false || (!model.selectedPageIds.has(item.entityId) && selectedCount >= selectionLimit)"
						:aria-label="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_SELECT_ROW', { '#TITLE#': item.title })"
						@update:model-value="toggleRow(item.entityId, $event)" />
					<a :href="item.detailUrl" :data-testid="'crm-duplicate-search-exclusion-card-' + item.entityId">{{ item.title }}</a>
					<UiButton :dataset="{ testid: 'crm-duplicate-search-exclusion-restore-' + item.entityId }"
						:text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE')"
						:aria-label="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_RESTORE_ROW', { '#TITLE#': item.title })"
						:style="buttonStyle" :size="buttonSize" :loading="model.pendingEntityIds.has(item.entityId)" :disabled="controlsBusy || item.canRestore === false"
						@click="restoreOne(item.entityId)" />
				</div>
			</div>
			<div v-if="selectedCount >= selectionLimit" class="crm-duplicate-search-exclusion-list__status" role="status">
				{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SELECTION_LIMIT') }}
			</div>
			<div v-if="model.batchSnapshot || isBatchActive" class="crm-duplicate-search-exclusion-list__status" role="status"
				:data-testid="'crm-duplicate-search-exclusion-status'">
				<div v-if="isBatchActive && (!model.batchSnapshot || batchSummary.status === 'PREPARING')">
					{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_LOADING') }}
				</div>
				<template v-else>
					<div v-if="batchSummary.preparationComplete !== false">
						{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SELECTED_COUNT', { '#COUNT#': String(batchSummary.preparedCount ?? 0) }) }}
					</div>
					<div v-if="isBatchRunning">{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_PROGRESS', {
						'#SUCCEEDED#': String(batchSummary.succeededCount ?? 0), '#FAILED#': String(batchSummary.failedCount ?? 0),
						'#UNPROCESSED#': String(batchSummary.unprocessedCount ?? 0) }) }}</div>
					<div>{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_SUCCEEDED', { '#COUNT#': String(batchSummary.succeededCount ?? 0) }) }}</div>
					<div>{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_FAILED', { '#COUNT#': String(batchSummary.failedCount ?? 0) }) }}</div>
					<div v-if="batchSummary.preparationComplete !== false">{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_UNPROCESSED', { '#COUNT#': String(batchSummary.unprocessedCount ?? 0) }) }}</div>
					<div v-if="batchSummary.selectionChanged || batchSummary.remainingIsEstimated || batchSummary.preparationComplete === false">{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_ESTIMATE') }}</div>
					<ul v-if="batchSummary.errors?.length">
						<li v-for="(error, index) in batchSummary.errors" :key="index">
							<a v-if="error.detailUrl && error.title" :href="error.detailUrl">{{ error.title }}</a>
							<span>{{ error.message }}</span>
						</li>
					</ul>
				</template>
			</div>
			<div v-if="isBatchActive || isStopping" class="crm-duplicate-search-exclusion-list__actions">
				<UiButton v-if="!isStopping" :text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOP')" :style="primaryButtonStyle" :size="buttonSize"
					@click="stopBatch" />
				<TextSm v-else tag="span" role="status">{{ loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOPPING') }}</TextSm>
			</div>
			<UiButton v-if="model.hasMore" :dataset="{ testid: 'crm-duplicate-search-exclusion-load-more' }"
				:text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_LOAD_MORE')" :style="buttonStyle" :size="buttonSize"
				:loading="viewState.loading" :disabled="viewState.loading || controlsBusy" @click="loadMore" />
		</section>
	`,
});
