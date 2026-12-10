import { Loc, Type } from 'main.core';
import { FocusNavigator, LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { Popup } from 'ui.vue3.components.popup';
import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore as useDiagramStore } from '../../../entities/blocks/stores/diagram';
import { type RunItem, type RunStatus, useRunDiagnosticsStore } from '../../../entities/run-diagnostics';
import { useFeature } from '../../../shared/composables/feature';
import { toSafeLinkUrl } from '../../../shared/utils/url';
import { buttonAriaLabel } from '../lib/button-aria-label';
import { formatRunTime } from '../lib/format-run-time';
import { journalNoticeAnnouncement, RunJournalNotice } from './run-journal-notice';

import './run-picker.css';

const PHRASE_PREFIX = 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_';
const OPTION_ID_PREFIX = 'bizprocdesigner-run-picker-option-';

const STATUS_PHRASES: { [RunStatus]: string } = Object.freeze({
	running: `${PHRASE_PREFIX}STATUS_RUNNING`,
	completed: `${PHRASE_PREFIX}STATUS_COMPLETED`,
	stopped: `${PHRASE_PREFIX}STATUS_STOPPED`,
	failed: `${PHRASE_PREFIX}STATUS_FAILED`,
});

function loc(code: string, replacements: ?Object = null): string
{
	return Loc.getMessage(`${PHRASE_PREFIX}${code}`, replacements) ?? '';
}

type RunRow = {
	workflowId: string,
	optionId: string,
	documentName: string,
	documentUrl: string,
	startedAt: string,
	status: RunStatus,
	statusText: string,
	statusTitle: string,
	author: string,
};

function rowOf(item: RunItem, index: number): RunRow
{
	return {
		workflowId: item.workflowId,
		optionId: `${OPTION_ID_PREFIX}${index}`,
		documentName: item.document?.name ?? '',
		documentUrl: toSafeLinkUrl(item.document?.url),
		startedAt: formatRunTime(item.startedAt),
		status: item.status,
		statusText: Loc.getMessage(STATUS_PHRASES[item.status]) ?? '',
		statusTitle: item.status === 'stopped' && Type.isStringFilled(item.statusTitle) ? item.statusTitle : '',
		author: item.startedBy?.name ?? '',
	};
}

/**
 * The button of the header choosing a production run of the template for the diagnostics on the canvas,
 * and the popover listing the runs.
 */
// @vue/component
export const RunPicker = {
	name: 'BizprocdesignerRunPicker',
	components: { Alert, BIcon, Popup, RunJournalNotice, UiButton },
	directives: { buttonAriaLabel },
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			store: useRunDiagnosticsStore(),
			diagram: useDiagramStore(),
			iconName: Outline.TIMELINE,
		};
	},
	data(): Object
	{
		return {
			isOpen: false,
			activeIndex: -1,
		};
	},
	computed: {
		isAvailable(): boolean
		{
			return !this.diagram.isViewMode && useFeature().isFeatureAvailable(FeatureCode.runDiagnostics);
		},
		rows(): RunRow[]
		{
			return this.store.runs.map((item, index) => rowOf(item, index));
		},
		selectedRow(): ?RunRow
		{
			return this.store.selected === null ? null : rowOf(this.store.selected.run, -1);
		},
		selectedWorkflowId(): ?string
		{
			return this.store.selected?.run.workflowId ?? null;
		},
		hasListError(): boolean
		{
			return this.store.listError !== null && !this.store.isLoadingList;
		},
		// Neither a failed read nor an empty page with more pages after it is an empty list.
		isEmpty(): boolean
		{
			return !this.store.isLoadingList
				&& this.store.runs.length === 0
				&& this.store.nextCursor === null
				&& this.store.listError === null
			;
		},
		// Without runs the list is shown only while they are read.
		isListShown(): boolean
		{
			return this.store.runs.length > 0 || this.store.isLoadingList;
		},
		activeOptionId(): ?string
		{
			return this.rows[this.activeIndex]?.optionId ?? null;
		},
		selectedDocumentLabel(): string
		{
			return loc('DOCUMENT_OPEN_ARIA', { '#NAME#': this.selectedRow?.documentName ?? '' });
		},
		// The buttons of the popover get locked or go away under the focus while the store works.
		focusAnchors(): string
		{
			return [
				this.store.isLoadingRun,
				this.store.isLoadingList,
				this.store.isEnablingJournal,
				this.store.nextCursor === null,
				this.selectedWorkflowId,
			].join('|');
		},
		popupOptions(): Object
		{
			return {
				bindElement: this.$refs.button ?? null,
				closeByEsc: true,
				autoHide: true,
				focusTrap: true,
				ariaLabel: loc('PICKER_BUTTON_ARIA'),
				autoHideHandler: ({ target }): boolean => {
					return !this.$refs.button?.contains(target) && !this.$refs.content?.contains(target);
				},
			};
		},
	},
	watch: {
		focusAnchors: {
			handler(): void
			{
				this.keepFocusInside();
			},
			flush: 'post',
		},
		'rows.length': {
			handler(): void
			{
				if (this.$refs.list && FocusNavigator.getActiveElement() === this.$refs.list)
				{
					this.onListFocus();
				}
			},
			flush: 'post',
		},
		hasListError(hasError: boolean): void
		{
			if (hasError && this.isOpen)
			{
				LiveAnnouncer.announce(loc('LIST_ERROR'));
			}
		},
		'store.isLoadingRun': function(isLoading: boolean): void {
			if (!isLoading && this.store.selected !== null)
			{
				const message = journalNoticeAnnouncement(this.store.selected, this.store.journal);
				if (message !== '')
				{
					LiveAnnouncer.announce(message);
				}
			}
		},
	},
	methods: {
		loc,
		keepFocusInside(): void
		{
			if (!this.isOpen || !FocusNavigator.isFocusLost())
			{
				return;
			}

			(this.$refs.list ?? this.$refs.content)?.focus();
		},
		toggle(): void
		{
			if (this.isOpen)
			{
				this.isOpen = false;

				return;
			}

			this.isOpen = true;
			this.activeIndex = -1;
			void this.store.loadRuns(this.diagram.templateId);
		},
		onPopupClose(): void
		{
			const returnFocus = FocusNavigator.isFocusLost()
				|| this.$refs.content?.contains(FocusNavigator.getActiveElement()) === true;
			this.isOpen = false;
			if (returnFocus)
			{
				this.$refs.button?.focus();
			}
		},
		select(row: RunRow): void
		{
			void this.store.select(this.diagram.templateId, row.workflowId);
		},
		onListKeydown(event: KeyboardEvent): void
		{
			const last = this.rows.length - 1;
			if (last < 0)
			{
				return;
			}

			if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
			{
				event.preventDefault();
				const step = event.key === 'ArrowDown' ? 1 : -1;
				this.activeIndex = Math.min(last, Math.max(0, this.activeIndex + step));
				this.scrollToActive();
			}
			else if (event.key === 'Home' || event.key === 'End')
			{
				event.preventDefault();
				this.activeIndex = event.key === 'Home' ? 0 : last;
				this.scrollToActive();
			}
			else if ((event.key === 'Enter' || event.key === ' ') && this.rows[this.activeIndex])
			{
				event.preventDefault();
				this.select(this.rows[this.activeIndex]);
			}
		},
		onListFocus(): void
		{
			if (this.activeIndex < 0 && this.rows.length > 0)
			{
				const selectedIndex = this.rows.findIndex((row) => row.workflowId === this.selectedWorkflowId);
				this.activeIndex = Math.max(0, selectedIndex);
			}
		},
		scrollToActive(): void
		{
			void this.$nextTick(() => {
				document.getElementById(this.activeOptionId ?? '')?.scrollIntoView?.({ block: 'nearest' });
			});
		},
		loadMore(): void
		{
			void this.store.loadMore();
		},
		retryList(): void
		{
			if (this.store.runs.length > 0 && this.store.nextCursor !== null)
			{
				this.loadMore();

				return;
			}

			void this.store.loadRuns(this.diagram.templateId);
		},
		refresh(): void
		{
			void this.store.refresh();
		},
		exit(): void
		{
			this.store.exit();
		},
	},
	template: `
		<div v-if="isAvailable" class="editor-chart-run-picker">
			<button
				ref="button"
				type="button"
				class="editor-chart-run-picker__button"
				:class="{ '--selected': selectedRow !== null }"
				:title="loc('PICKER_BUTTON_ARIA')"
				aria-haspopup="dialog"
				:aria-expanded="isOpen ? 'true' : 'false'"
				data-testid="bizprocdesigner-run-picker-button"
				@click="toggle"
			>
				<BIcon :name="iconName" :size="20"/>
				<span v-if="selectedRow === null">{{ loc('PICKER_BUTTON') }}</span>
				<span v-else class="editor-chart-run-picker__button-run">
					<span v-if="selectedRow.documentName" class="editor-chart-run-picker__document">
						{{ selectedRow.documentName }}
					</span>
					<span>{{ selectedRow.startedAt }}</span>
					<span class="editor-chart-run-picker__status" :class="'--' + selectedRow.status">
						{{ selectedRow.statusText }}
					</span>
				</span>
			</button>
			<div
				v-if="selectedRow !== null && !isOpen"
				class="editor-chart-run-picker__below"
				data-testid="bizprocdesigner-run-picker-notice"
			>
				<RunJournalNotice/>
			</div>
			<Popup v-if="isOpen" :options="popupOptions" @close="onPopupClose">
				<div
					ref="content"
					class="editor-chart-run-picker__popup"
					tabindex="-1"
					data-testid="bizprocdesigner-run-picker-popup"
				>
					<RunJournalNotice/>
					<div v-if="selectedRow !== null" class="editor-chart-run-picker__actions">
						<a
							v-if="selectedRow.documentName && selectedRow.documentUrl"
							class="editor-chart-run-picker__document-link"
							:href="selectedRow.documentUrl"
							target="_blank"
							:aria-label="selectedDocumentLabel"
							data-testid="bizprocdesigner-run-picker-document"
						>{{ loc('DOCUMENT_OPEN') }}</a>
						<span
							v-if="selectedRow.status === 'running'"
							v-button-aria-label="loc('REFRESH_ARIA')"
							class="editor-chart-run-picker__button-slot"
						>
							<UiButton
								:text="loc('REFRESH')"
								:style="AirButtonStyle.OUTLINE"
								:size="ButtonSize.EXTRA_SMALL"
								:disabled="store.isLoadingRun"
								:dataset="{ testid: 'bizprocdesigner-run-picker-refresh' }"
								@click="refresh"
							/>
						</span>
						<span v-button-aria-label="loc('EXIT_ARIA')" class="editor-chart-run-picker__button-slot">
							<UiButton
								:text="loc('EXIT')"
								:style="AirButtonStyle.PLAIN"
								:size="ButtonSize.EXTRA_SMALL"
								:dataset="{ testid: 'bizprocdesigner-run-picker-exit' }"
								@click="exit"
							/>
						</span>
					</div>
					<Alert
						v-if="hasListError"
						:design="AlertDesign.tintedAlert"
						data-testid="bizprocdesigner-run-picker-error"
					>
						<div class="editor-chart-run-picker__error">
							<p class="editor-chart-run-picker__error-message">{{ loc('LIST_ERROR') }}</p>
							<span
								v-button-aria-label="loc('LIST_RETRY_ARIA')"
								class="editor-chart-run-picker__button-slot"
							>
								<UiButton
									:text="loc('LIST_RETRY')"
									:style="AirButtonStyle.OUTLINE"
									:size="ButtonSize.EXTRA_SMALL"
									:dataset="{ testid: 'bizprocdesigner-run-picker-retry' }"
									@click="retryList"
								/>
							</span>
						</div>
					</Alert>
					<p
						v-if="isEmpty"
						class="editor-chart-run-picker__empty"
						data-testid="bizprocdesigner-run-picker-empty"
					>{{ loc('EMPTY') }}</p>
					<ul
						v-else-if="isListShown"
						ref="list"
						class="editor-chart-run-picker__list"
						role="listbox"
						tabindex="0"
						:aria-label="loc('RUN_LIST_ARIA')"
						:aria-activedescendant="activeOptionId"
						:aria-busy="store.isLoadingList ? 'true' : 'false'"
						data-autofocus
						data-testid="bizprocdesigner-run-picker-list"
						@focus="onListFocus"
						@keydown="onListKeydown"
					>
						<li
							v-for="(row, index) in rows"
							:id="row.optionId"
							:key="row.workflowId"
							role="option"
							class="editor-chart-run-picker__option"
							:class="{
								'--selected': row.workflowId === selectedWorkflowId,
								'--active': index === activeIndex,
							}"
							:aria-selected="row.workflowId === selectedWorkflowId ? 'true' : 'false'"
							data-testid="bizprocdesigner-run-picker-option"
							@click="select(row)"
						>
							<span
								v-if="row.documentName"
								class="editor-chart-run-picker__document"
							>{{ row.documentName }}</span>
							<span class="editor-chart-run-picker__meta">
								<span>{{ row.startedAt }}</span>
								<span class="editor-chart-run-picker__status" :class="'--' + row.status">
									{{ row.statusText }}
								</span>
								<span v-if="row.statusTitle">{{ row.statusTitle }}</span>
								<span v-if="row.author">{{ row.author }}</span>
							</span>
						</li>
					</ul>
					<UiButton
						v-if="store.nextCursor !== null"
						:text="loc('SHOW_MORE')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.EXTRA_SMALL"
						:disabled="store.isLoadingList"
						:dataset="{ testid: 'bizprocdesigner-run-picker-show-more' }"
						@click="loadMore"
					/>
				</div>
			</Popup>
		</div>
	`,
};
