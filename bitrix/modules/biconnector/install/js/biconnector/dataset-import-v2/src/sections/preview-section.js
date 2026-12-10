import { Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { mapGetters } from 'ui.vue3.vuex';
import { Hint } from 'ui.hint';
import { LiveAnnouncer } from 'ui.a11y';

import { isFocusTarget } from '../lib/focus-return';
import { bindFocusHint, nameFocusHint } from '../lib/focus-hint';

const FOCUS_COLUMN_EVENT = 'biconnector:dataset-import-v2:focus-column';
const FOCUS_FIELD_EVENT = 'biconnector:dataset-import-v2:focus-field';
const CONNECTION_LOAD_EVENT = 'biconnector:dataset-import-v2:connection-load';
const CONNECTION_SECTION = '.biconnector-dataset-import-v2-connection-section';
const SECTION_REPLACE_SELECTOR = `${CONNECTION_SECTION}__replace`;
const SECTION_CHIP_SELECTOR = `${CONNECTION_SECTION}__chip`;

function isFocusLost()
{
	const active = document.activeElement;

	return active === null || active === document.body || active === document.documentElement;
}

export const PreviewSection = {
	inject: ['sourceId'],
	data()
	{
		return {
			titleMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_TITLE'),
			emptyMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_EMPTY'),
			allHiddenMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_ALL_HIDDEN'),
			systemEmptyMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SYSTEM_EMPTY'),
			scrollNextHint: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SCROLL_NEXT'),
			scrollPrevHint: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SCROLL_PREV'),
			invalidFormatMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_INVALID_FORMAT'),
			invalidFormatBadge: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_INVALID_FORMAT_BADGE'),
			validatingMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_VALIDATING'),
			reloadingMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_RELOADING'),
			connectionLoadingMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_LOADING'),
			sourceEmptyMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SOURCE_EMPTY'),
			retryMessage: Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_RETRY'),
			showScrollNext: false,
			showScrollPrev: false,
			highlight: { left: 0, top: 0, width: 0, height: 0 },
		};
	},
	beforeUnmount()
	{
		this.stopAutoScroll();
		this.unbindColumnHints();
		window.removeEventListener('resize', this.onResize);
		EventEmitter.unsubscribe(FOCUS_COLUMN_EVENT, this.onFocusColumnEvent);
	},
	computed:
	{
		...mapGetters([
			'hasData',
			'isSystem',
			'activeFieldIndex',
			'isValidating',
			'isReloadingPreview',
			'validationErrorsByField',
			'validationErrorCellSet',
			'validationErrors',
			'previewState',
			'connectionLoadErrorHtml',
		]),
		showLoader()
		{
			return this.isValidating || this.isReloadingPreview;
		},
		loaderMessage()
		{
			return this.isReloadingPreview ? this.reloadingMessage : this.validatingMessage;
		},
		totalErrorCount()
		{
			return this.visibleColumns.reduce((sum, column) => sum + column.errorCount, 0);
		},
		hasErrors()
		{
			return this.totalErrorCount > 0;
		},
		fieldsSettings()
		{
			return this.$store.state.config.fieldsSettings;
		},
		previewRows()
		{
			return this.$store.state.previewData.rows;
		},
		visibleColumns()
		{
			const errorCounts = this.validationErrorsByField;
			const columns = [];
			this.fieldsSettings.forEach((field, index) => {
				if (field.visible)
				{
					columns.push({
						field,
						index,
						errorCount: errorCounts[index] ?? 0,
					});
				}
			});

			return columns;
		},
		isTableShown()
		{
			return !['loading', 'error', 'empty'].includes(this.externalPreviewState)
				&& this.hasData
				&& this.visibleFields.length > 0
			;
		},
		columnHintsKey()
		{
			// The hints are bound anew only when the columns with a description change, not on every typed name
			return this.visibleColumns
				.map((column) => `${column.field.id || column.index}:${column.field.description ?? ''}`)
				.join('\n');
		},
		visibleFields()
		{
			return this.visibleColumns.map((column) => column.field);
		},
		previewEmptyMessage()
		{
			if (this.isSystem && !this.hasData)
			{
				return this.systemEmptyMessage;
			}

			if (this.hasData && this.visibleFields.length === 0)
			{
				return this.allHiddenMessage;
			}

			return this.emptyMessage;
		},
		isExternalConnection()
		{
			return this.sourceId !== 'csv' && this.sourceId !== 'system';
		},
		externalPreviewState()
		{
			return this.isExternalConnection ? this.previewState : null;
		},
		previewNoticeMessage()
		{
			if (this.hasData && (this.isSystem || this.isExternalConnection))
			{
				return this.systemEmptyMessage;
			}

			return '';
		},
		activeVisibleColumnIndex()
		{
			const idx = this.activeFieldIndex;
			if (idx < 0)
			{
				return -1;
			}

			return this.visibleColumns.findIndex((column) => column.index === idx);
		},
	},
	watch:
	{
		isReloadingPreview(isReloading, wasReloading)
		{
			if (isReloading && !wasReloading)
			{
				LiveAnnouncer.announce(this.reloadingMessage, 'polite');
			}
		},
		externalPreviewState(state, previousState)
		{
			// A region mounted together with its text is not heard by every screen reader: the loading is announced.
			if (state === 'loading' && previousState !== 'loading')
			{
				this.announceConnectionLoading();
			}

			if (state === 'error')
			{
				this.$nextTick(() => this.announceLoadError());
			}

			if (previousState === 'loading' && state !== 'loading' && this.isRetryPending)
			{
				this.isRetryPending = false;
				this.$nextTick(() => this.restoreFocusAfterRetry());
			}
		},
		activeVisibleColumnIndex(value)
		{
			if (value < 0)
			{
				return;
			}
			this.$nextTick(() => {
				this.scrollColumnIntoView(value);
				this.updateHighlight();
			});
		},
		visibleColumns()
		{
			this.$nextTick(() => {
				this.updateScrollState();
				this.updateHighlight();
				this.renameColumnHints();
			});
		},
		columnHintsKey()
		{
			this.$nextTick(() => this.refreshHints());
		},
		isTableShown(isShown)
		{
			// The table comes back with new nodes of its hints, also when the columns are the same as before.
			if (isShown)
			{
				this.$nextTick(() => this.refreshHints());
			}
		},
		previewRows()
		{
			this.$nextTick(() => {
				this.updateScrollState();
				this.updateHighlight();
			});
		},
	},
	mounted()
	{
		this.onResize = () => this.updateHighlight();
		window.addEventListener('resize', this.onResize);
		this.onFocusColumnEvent = (event) => {
			const data = event?.data ?? event;
			const fieldIndex = Array.isArray(data) ? data[0]?.index : data?.index;
			if (typeof fieldIndex !== 'number')
			{
				return;
			}
			const visibleIndex = this.visibleColumns.findIndex((column) => column.index === fieldIndex);
			if (visibleIndex < 0)
			{
				return;
			}
			this.$nextTick(() => this.scrollColumnIntoView(visibleIndex));
		};
		EventEmitter.subscribe(FOCUS_COLUMN_EVENT, this.onFocusColumnEvent);
		if (this.externalPreviewState === 'loading')
		{
			this.announceConnectionLoading();
		}
		this.$nextTick(() => {
			this.updateScrollState();
			this.updateHighlight();
			this.refreshHints();
		});
	},
	methods:
	{
		refreshHints()
		{
			if (!this.$el || typeof this.$el.querySelectorAll !== 'function')
			{
				return;
			}
			this.$el.querySelectorAll('[data-hint-init]').forEach((node) => {
				node.removeAttribute('data-hint-init');
			});
			Hint.init(this.$el);
			this.bindColumnHints();
		},
		bindColumnHints()
		{
			this.unbindColumnHints();
			const holders = this.$el.querySelectorAll('.biconnector-dataset-import-v2-preview__col-hint');
			this.columnHintUnbinds = [...holders].map((holder) => {
				return bindFocusHint(holder, holder.dataset.hintOwner ?? '');
			});
		},
		renameColumnHints()
		{
			this.$el?.querySelectorAll?.('.biconnector-dataset-import-v2-preview__col-hint').forEach((holder) => {
				nameFocusHint(holder, holder.dataset.hintOwner ?? '');
			});
		},
		unbindColumnHints()
		{
			this.columnHintUnbinds?.forEach((unbind) => unbind());
			this.columnHintUnbinds = [];
		},
		getColumnErrorsLabel(count)
		{
			return Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_COLUMN_ERRORS_ARIA').replace('#COUNT#', count);
		},
		formatCell(value)
		{
			if (value === null || value === undefined)
			{
				return '';
			}

			return String(value);
		},
		cellHasError(rowIndex, fieldIndex)
		{
			return this.validationErrorCellSet.has(`${rowIndex}_${fieldIndex}`);
		},
		updateScrollState()
		{
			const scroll = this.$refs.scroll;
			if (!scroll)
			{
				this.showScrollNext = false;
				this.showScrollPrev = false;

				return;
			}
			this.showScrollPrev = scroll.scrollLeft > 4;
			this.showScrollNext = scroll.scrollWidth - scroll.clientWidth - scroll.scrollLeft > 4;
		},
		onScroll()
		{
			this.updateScrollState();
		},
		startAutoScroll(direction)
		{
			this.stopAutoScroll();
			const stepPx = 6;
			const tick = () => {
				const scroll = this.$refs.scroll;
				if (!scroll)
				{
					return;
				}
				scroll.scrollLeft += direction * stepPx;
				this.updateScrollState();
				const canContinue = direction > 0 ? this.showScrollNext : this.showScrollPrev;
				if (canContinue)
				{
					this.scrollRafId = requestAnimationFrame(tick);
				}
				else
				{
					this.scrollRafId = null;
				}
			};
			this.scrollRafId = requestAnimationFrame(tick);
		},
		stopAutoScroll()
		{
			if (this.scrollRafId)
			{
				cancelAnimationFrame(this.scrollRafId);
				this.scrollRafId = null;
			}
		},
		scrollColumnIntoView(visibleIndex)
		{
			const scroll = this.$refs.scroll;
			if (!scroll)
			{
				return;
			}
			const th = scroll.querySelectorAll('.biconnector-dataset-import-v2-preview__th')[visibleIndex];
			if (!th)
			{
				return;
			}
			const colLeft = th.offsetLeft;
			const colRight = colLeft + th.offsetWidth;
			const viewLeft = scroll.scrollLeft;
			const viewRight = viewLeft + scroll.clientWidth;
			let target = null;
			if (colLeft < viewLeft)
			{
				target = colLeft;
			}
			else if (colRight > viewRight)
			{
				target = colRight - scroll.clientWidth;
			}
			if (target !== null)
			{
				scroll.scrollTo({ left: target, behavior: 'smooth' });
			}
		},
		onRetryClick()
		{
			this.isRetryPending = true;
			EventEmitter.emit(CONNECTION_LOAD_EVENT);
		},
		announceConnectionLoading()
		{
			LiveAnnouncer.announce(this.connectionLoadingMessage, 'polite');
		},
		announceLoadError()
		{
			const text = this.$refs.loadErrorText?.textContent.trim() ?? '';
			if (text !== '')
			{
				LiveAnnouncer.announce(text, 'polite');
			}
		},
		restoreFocusAfterRetry()
		{
			if (!isFocusLost())
			{
				return;
			}

			// "Retry" is drawn anew when the load fails again; otherwise the table is chosen by "Replace",
			// and in the edit mode, where it is absent, by the connection chip.
			const target = [
				this.$refs.retryButton,
				document.querySelector(SECTION_REPLACE_SELECTOR),
				document.querySelector(SECTION_CHIP_SELECTOR),
			].find((node) => isFocusTarget(node));
			target?.focus();
		},
		onColumnClick(fieldIndex)
		{
			this.$store.commit('setActiveFieldIndex', fieldIndex);
			EventEmitter.emit(FOCUS_FIELD_EVENT, { index: fieldIndex });
		},
		onColumnButtonClick(fieldIndex, event)
		{
			// Enter and Space give a click without a pointer (detail 0): the focus goes into the card of the column.
			this.$store.commit('setActiveFieldIndex', fieldIndex);
			EventEmitter.emit(FOCUS_FIELD_EVENT, { index: fieldIndex, focus: event.detail === 0 });
		},
		getColumnTitle(field)
		{
			return field.name || field.originalName || '';
		},
		getColumnSetupLabel(field)
		{
			return Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_COLUMN_SETUP_ARIA', {
				'#NAME#': this.getColumnTitle(field),
			});
		},
		updateHighlight()
		{
			const visibleIndex = this.activeVisibleColumnIndex;
			if (visibleIndex < 0)
			{
				return;
			}
			const scroll = this.$refs.scroll;
			if (!scroll)
			{
				return;
			}
			const th = scroll.querySelectorAll('.biconnector-dataset-import-v2-preview__th')[visibleIndex];
			const table = scroll.querySelector('.biconnector-dataset-import-v2-preview__table');
			if (!th || !table)
			{
				return;
			}
			const next = {
				left: th.offsetLeft,
				top: table.offsetTop,
				width: th.offsetWidth,
				height: table.offsetHeight,
			};
			if (
				next.left === this.highlight.left
				&& next.top === this.highlight.top
				&& next.width === this.highlight.width
				&& next.height === this.highlight.height
			)
			{
				return;
			}
			this.highlight = next;
		},
	},
	// language=Vue
	template: `
		<section class="biconnector-dataset-import-v2-preview">
			<header class="biconnector-dataset-import-v2-preview__header">
				<span
					class="biconnector-dataset-import-v2-preview__icon ui-icon-set --o-graphs-diagram"
					aria-hidden="true"
				></span>
				<span
					class="biconnector-dataset-import-v2-preview__title ui-typography-text-md"
					role="heading"
					aria-level="2"
				>{{ titleMessage }}</span>
				<span
					v-if="hasErrors"
					class="biconnector-dataset-import-v2-preview__header-badge"
				>
					<span
						class="biconnector-dataset-import-v2-preview__header-badge-icon ui-icon-set --o-alert-accent"
						aria-hidden="true"
					></span>
					<span class="biconnector-dataset-import-v2-preview__header-badge-text ui-typography-text-sm">{{ invalidFormatBadge }}</span>
					<span class="biconnector-dataset-import-v2-preview__header-badge-count">{{ totalErrorCount }}</span>
				</span>
			</header>
			<div
				v-if="previewNoticeMessage"
				class="biconnector-dataset-import-v2-preview__subtitle ui-typography-text-sm"
			>{{ previewNoticeMessage }}</div>

			<div v-if="externalPreviewState === 'loading'" class="biconnector-dataset-import-v2-preview__empty">
				<div
					class="biconnector-dataset-import-v2-preview__loader-indicator biconnector-dataset-import-v2-preview__loader-indicator--inline"
				>
					<span class="biconnector-dataset-import-v2-preview__loader-spinner"></span>
					<span class="biconnector-dataset-import-v2-preview__loader-text ui-typography-text-sm">{{ connectionLoadingMessage }}</span>
				</div>
			</div>

			<div
				v-else-if="externalPreviewState === 'error'"
				class="biconnector-dataset-import-v2-preview__empty biconnector-dataset-import-v2-preview__empty--error"
				data-testid="dataset-import-preview-error"
			>
				<span class="biconnector-dataset-import-v2-preview__error-icon ui-icon-set --o-alert-accent" aria-hidden="true"></span>
				<span
					ref="loadErrorText"
					class="biconnector-dataset-import-v2-preview__error-text ui-typography-text-sm"
					v-html="connectionLoadErrorHtml"
				></span>
				<button
					ref="retryButton"
					type="button"
					class="biconnector-dataset-import-v2-preview__retry ui-typography-text-sm"
					data-testid="dataset-import-preview-retry-btn"
					@click="onRetryClick"
				>{{ retryMessage }}</button>
			</div>

			<div v-else-if="externalPreviewState === 'empty'" class="biconnector-dataset-import-v2-preview__empty">
				{{ sourceEmptyMessage }}
			</div>

			<div v-else-if="!hasData || visibleFields.length === 0" class="biconnector-dataset-import-v2-preview__empty">
				{{ previewEmptyMessage }}
			</div>

			<div v-else class="biconnector-dataset-import-v2-preview__scroll-wrapper">
				<template v-if="showLoader">
					<div class="biconnector-dataset-import-v2-preview__loader-bg"></div>
					<div class="biconnector-dataset-import-v2-preview__sticky-anchor">
						<div
							class="biconnector-dataset-import-v2-preview__loader-indicator"
						>
							<span class="biconnector-dataset-import-v2-preview__loader-spinner"></span>
							<span class="biconnector-dataset-import-v2-preview__loader-text ui-typography-text-sm">{{ loaderMessage }}</span>
						</div>
					</div>
				</template>
				<div
					v-if="showScrollPrev || showScrollNext"
					class="biconnector-dataset-import-v2-preview__sticky-anchor"
					aria-hidden="true"
				>
					<div
						v-if="showScrollPrev"
						class="biconnector-dataset-import-v2-preview__scroll-ear biconnector-dataset-import-v2-preview__scroll-ear--prev"
						:title="scrollPrevHint"
						@mouseenter="startAutoScroll(-1)"
						@mouseleave="stopAutoScroll"
					>
						<span class="ui-icon-set --chevron-left"></span>
					</div>
					<div
						v-if="showScrollNext"
						class="biconnector-dataset-import-v2-preview__scroll-ear biconnector-dataset-import-v2-preview__scroll-ear--next"
						:title="scrollNextHint"
						@mouseenter="startAutoScroll(1)"
						@mouseleave="stopAutoScroll"
					>
						<span class="ui-icon-set --chevron-right"></span>
					</div>
				</div>
				<div
					ref="scroll"
					class="biconnector-dataset-import-v2-preview__scroll"
					tabindex="0"
					role="region"
					:aria-label="titleMessage"
					@scroll="onScroll"
				>
					<div
						class="biconnector-dataset-import-v2-preview__column-highlight"
						:class="{ 'biconnector-dataset-import-v2-preview__column-highlight--visible': activeVisibleColumnIndex >= 0 }"
						:style="{ left: highlight.left + 'px', top: highlight.top + 'px', width: highlight.width + 'px', height: highlight.height + 'px' }"
					></div>
					<table class="biconnector-dataset-import-v2-preview__table">
						<thead>
							<tr class="biconnector-dataset-import-v2-preview__head-row">
								<th
									v-for="column in visibleColumns"
									:key="column.field.id || column.index"
									class="biconnector-dataset-import-v2-preview__th"
									@click="onColumnClick(column.index)"
								>
									<div class="biconnector-dataset-import-v2-preview__th-content">
										<button
											type="button"
											class="biconnector-dataset-import-v2-preview__col-name ui-typography-text-sm"
											:aria-label="getColumnSetupLabel(column.field)"
											@click.stop="onColumnButtonClick(column.index, $event)"
										>{{ column.field.name }}</button>
										<span
											v-if="column.errorCount > 0"
											class="biconnector-dataset-import-v2-preview__col-badge"
										>
											<span aria-hidden="true">{{ column.errorCount }}</span>
											<span
												class="biconnector-dataset-import-v2-preview__sr-only"
											>{{ getColumnErrorsLabel(column.errorCount) }}</span>
										</span>
										<span
											v-if="column.field.description"
											class="biconnector-dataset-import-v2-preview__col-hint"
											tabindex="0"
											role="button"
											:data-hint="column.field.description"
											:data-hint-owner="getColumnTitle(column.field)"
											data-hint-outline
										></span>
									</div>
								</th>
							</tr>
						</thead>
						<tbody>
							<tr
								v-for="(row, rowIndex) in previewRows"
								:key="rowIndex"
								class="biconnector-dataset-import-v2-preview__tr"
							>
								<td
									v-for="column in visibleColumns"
									:key="column.field.id || column.index"
									class="biconnector-dataset-import-v2-preview__td ui-typography-text-sm"
									:class="{ 'biconnector-dataset-import-v2-preview__td--error': cellHasError(rowIndex, column.index) }"
									:title="cellHasError(rowIndex, column.index) ? invalidFormatMessage : null"
									@click="onColumnClick(column.index)"
								>{{ formatCell(row[column.index]) }}<span
									v-if="cellHasError(rowIndex, column.index)"
									class="biconnector-dataset-import-v2-preview__sr-only"
								> {{ invalidFormatMessage }}</span></td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		</section>
	`,
};
