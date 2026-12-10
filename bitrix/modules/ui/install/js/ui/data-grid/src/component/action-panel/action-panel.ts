import { Loc, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { type DatePicker } from 'ui.date-picker';
import { type Dialog as EntityDialog, type Item as EntityItem } from 'ui.entity-selector';
import { Outline } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { type ProgressBar } from 'ui.progressbar';
import { BMenu, MenuItemDesign } from 'ui.system.menu.vue';
import { TextSm } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';
import { defineComponent } from 'ui.vue3';

import { vButtonAria } from '../../lib/button-aria/v-button-aria';
import { vHint } from '../../lib/hint/v-hint';
import { vOverflowHint } from '../../lib/overflow-hint/overflow-hint';
import { ActionPanelPosition, GRID_CONTEXT_KEY, type ActionPanelPositionValue } from '../../const/const';
import { runGroupAction } from '../../feature/group-action/run-group-action';
import { fromWallClock } from '../../lib/date-format/date-format';
import { getFittingActions } from '../../lib/fit-actions/fit-actions';
import { hint, type HintValue } from '../../lib/hint/hint';
import {
	loadExtension,
	type DatePickerExports,
	type EntitySelectorExports,
	type MessageBoxExports,
	type ProgressBarExports,
} from '../../lib/load-extension/load-extension';
import { getButtonNode, type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import { formatCount } from '../../lib/number-format/number-format';
import { createPendingTracker, type PendingTracker } from '../../lib/pending/pending';
import { useGridStore } from '../../model/grid/grid';
import { type GridContext, type GroupAction, type GroupActionValue } from '../../model/grid/types';

import './action-panel.css';

/**
 * What a dangerous action asks before it runs: its own question or the common one. The message box takes
 * markup, and the question and the title may come from the server, so they go as text.
 */
export function getConfirmMessage(action: GroupAction, count: number): string
{
	const confirm = action.confirm ?? action.isDangerous;
	const text = Type.isStringFilled(confirm)
		? confirm as string
		: Loc.getMessage('UI_DATA_GRID_GROUP_CONFIRM', { '#TITLE#': action.title, '#COUNT#': formatCount(count) }) ?? '';

	return Text.encode(text);
}

/**
 * The panel of the selected rows. An action asks for its value first, when it has a control (a
 * list, a user, a date), and for a confirmation when it is dangerous; while it runs, the panel
 * shows its progress and can stop it, the selection let go by a new filter or page as well. Over the titles
 * of the columns the actions keep to one line, and the ones it does not hold go to the menu «More».
 * The actions locked by the host are disabled, and the panel says why in a status the screen reader reads.
 */
export const ActionPanel = defineComponent({
	name: 'UiDataGridActionPanel',
	components: {
		BIcon,
		BMenu,
		TextSm,
		UiButton,
	},
	directives: {
		buttonAria: vButtonAria,
		hint: vHint,
		'overflow-hint': vOverflowHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		/** Over the titles of the columns the panel takes their height, its actions in one line. */
		position: {
			type: String as () => ActionPanelPositionValue,
			default: ActionPanelPosition.Bottom,
		},
	},
	setup()
	{
		return {
			hint,
			grid: useGridStore(),
			AirButtonStyle,
			ButtonSize,
			ButtonState,
			Outline,
			popups: {
				dialog: null as EntityDialog | null,
				picker: null as DatePicker | null,
				bar: null as ProgressBar | null,
				tracker: null as PendingTracker | null,
				isUnmounted: false,
				fitObserver: null as ResizeObserver | null,
				/** The widths of the actions as last seen in the line, by their ids: the hidden ones keep them. */
				actionWidths: new Map<string, number>(),
				moreWidth: 0,
			},
		};
	},
	data()
	{
		return {
			menuAction: null as GroupAction | null,
			/** The actions whose popup loads long enough to show it: their buttons wait. */
			pendingActionIds: [] as string[],
			/** How many actions the line holds, null for all of them. */
			fitCount: null as number | null,
			isMoreShown: false,
		};
	},
	computed: {
		selectedText(): string
		{
			const code = this.grid.isAllSelected ? 'UI_DATA_GRID_ALL_SELECTED' : 'UI_DATA_GRID_SELECTED';

			return Loc.getMessage(code, { '#COUNT#': formatCount(this.grid.selectedCount) }) ?? '';
		},
		/** The count is the button that clears the selection: its name says both. */
		clearSelectionLabel(): string
		{
			const count = formatCount(this.grid.selectedCount);

			return Loc.getMessage('UI_DATA_GRID_CLEAR_SELECTION_COUNT', { '#COUNT#': count }) ?? '';
		},
		isLocked(): boolean
		{
			return this.grid.groupActionsLock !== null;
		},
		lockText(): string
		{
			const reason = this.grid.groupActionsLock?.reason ?? '';

			return reason || (Loc.getMessage('UI_DATA_GRID_GROUP_LOCKED') ?? '');
		},
		lockHint(): HintValue
		{
			return this.isLocked ? hint(this.lockText) : '';
		},
		isTop(): boolean
		{
			return this.position === ActionPanelPosition.Top;
		},
		actions(): GroupAction[]
		{
			return (this.context as GridContext).groupActions;
		},
		hiddenActions(): GroupAction[]
		{
			return this.fitCount === null ? [] : this.actions.slice(this.fitCount);
		},
		isHiddenPending(): boolean
		{
			return this.hiddenActions.some((action: GroupAction): boolean => this.isActionPending(action));
		},
		canSelectAll(): boolean
		{
			return !this.grid.isAllSelected && this.grid.isPageSelected && this.grid.totalCount > this.grid.rows.length;
		},
		selectAllText(): string
		{
			return Loc.getMessage('UI_DATA_GRID_SELECT_ALL', { '#COUNT#': formatCount(this.grid.totalCount) }) ?? '';
		},
		progressText(): string
		{
			const progress = this.grid.groupProgress;

			if (!progress)
			{
				return '';
			}

			return (progress.stoppable
				? Loc.getMessage('UI_DATA_GRID_GROUP_PROGRESS', {
					'#TITLE#': progress.title,
					'#DONE#': formatCount(progress.processed),
					'#TOTAL#': formatCount(progress.total),
				})
				: Loc.getMessage('UI_DATA_GRID_GROUP_RUNNING', { '#TITLE#': progress.title })) ?? '';
		},
		menuOptions(): GridMenuOptions
		{
			const action = this.menuAction as GroupAction;
			const options = action.control?.type === 'enum' ? action.control.options : [];

			return {
				bindElement: this.getActionNode(action),
				items: options.map((option: { id: string, text: string }): GridMenuItem => ({
					id: `ui-data-grid-group-option-${option.id}`,
					title: option.text,
					onClick: (): void => this.proceed(action, option.id),
				})),
			};
		},
	},
	watch: {
		/** A lock closes what an action has opened to ask for its value: the action would not run. */
		isLocked(isLocked: boolean): void
		{
			if (isLocked)
			{
				this.menuAction = null;
				this.isMoreShown = false;
			}
		},
		'grid.groupProgress': {
			flush: 'post',
			handler(): void
			{
				this.renderProgress();
			},
		},
	},
	created(): void
	{
		this.popups.tracker = createPendingTracker((actionId: string, isShown: boolean): void => {
			const rest = this.pendingActionIds.filter((id: string): boolean => id !== actionId);
			this.pendingActionIds = isShown ? [...rest, actionId] : rest;
		});
	},
	mounted(): void
	{
		if (this.isTop)
		{
			this.popups.fitObserver = new ResizeObserver((): void => this.fitActions());
			this.popups.fitObserver.observe(this.$el as HTMLElement);
			this.fitActions();
		}
	},
	/** The count of the selection, «Select all» and the end of a progress change the room the actions have. */
	updated(): void
	{
		this.fitActions();
	},
	beforeUnmount(): void
	{
		this.popups.fitObserver?.disconnect();
		this.popups.isUnmounted = true;
		this.popups.tracker?.stop();
		this.popups.dialog?.destroy();
		this.popups.picker?.destroy();
	},
	methods: {
		/** An action of the menu «More» opens what it asks for its value by the button of the menu. */
		getActionNode(action: GroupAction): HTMLElement
		{
			if (this.hiddenActions.includes(action))
			{
				return getButtonNode(this.$refs.moreButton);
			}

			const refs = this.$refs[`action-${action.id}`] as unknown[] | unknown;

			return getButtonNode(Array.isArray(refs) ? refs[0] : refs);
		},
		handleAction(action: GroupAction): void
		{
			if (this.isLocked)
			{
				return;
			}

			switch (action.control?.type)
			{
				case 'enum':
					this.menuAction = action;
					break;
				case 'user':
					this.openUserDialog(action);
					break;
				case 'date':
					this.openDatePicker(action, Boolean(action.control.withTime));
					break;
				default:
					this.proceed(action, null);
			}
		},
		/**
		 * Loads what a popup of the panel needs, and drops the popup when the panel is gone meanwhile.
		 * The button of the action waits for the popup it opens, and a click on it meanwhile starts nothing.
		 */
		load<T>(name: string, open: (extension: T) => void, action: GroupAction | null = null): void
		{
			const loading = action
				? this.popups.tracker?.run(action.id, (): Promise<T> => loadExtension<T>(name))
				: loadExtension<T>(name);
			loading
				?.then((extension: T): void => {
					if (!this.popups.isUnmounted)
					{
						open(extension);
					}
				})
				.catch((): void => {});
		},
		openUserDialog(action: GroupAction): void
		{
			this.load<EntitySelectorExports>('ui.entity-selector', ({ Dialog }): void => {
				this.showUserDialog(action, Dialog);
			}, action);
		},
		showUserDialog(action: GroupAction, EntityDialog: EntitySelectorExports['Dialog']): void
		{
			this.popups.dialog?.destroy();
			this.popups.dialog = new EntityDialog({
				targetNode: this.getActionNode(action),
				multiple: false,
				dropdownMode: true,
				hideOnSelect: true,
				enableSearch: true,
				width: 360,
				height: 380,
				entities: [{ id: 'user', options: { intranetUsersOnly: true, inviteEmployeeLink: false } }],
				events: {
					'Item:onSelect': (event: BaseEvent): void => {
						const item = event.getData().item as EntityItem;
						this.proceed(action, Number(item.getId()));
					},
				},
			});
			this.popups.dialog.show();
		},
		openDatePicker(action: GroupAction, withTime: boolean): void
		{
			this.load<DatePickerExports>('ui.date-picker', (extension: DatePickerExports): void => {
				this.showDatePicker(action, withTime, extension);
			}, action);
		},
		showDatePicker(action: GroupAction, withTime: boolean, { DatePicker, DatePickerEvent }: DatePickerExports): void
		{
			let picked: Date | null = null;
			const commit = (): void => {
				if (picked)
				{
					// The picker gives the wall clock read in UTC.
					this.proceed(action, Math.floor(fromWallClock(picked.getTime() / 1000, withTime)));
					picked = null;
				}
			};

			this.popups.picker?.destroy();
			this.popups.picker = new DatePicker({
				targetNode: this.getActionNode(action),
				selectionMode: 'single',
				enableTime: withTime,
				hideOnSelect: !withTime,
				autoHide: true,
				popupOptions: {
					events: {
						onClose: (): void => {
							if (withTime)
							{
								commit();
							}
						},
					},
				},
			});
			this.popups.picker.subscribe(DatePickerEvent.SELECT, (event: BaseEvent): void => {
				picked = event.getData().date as Date | null;
				if (!withTime)
				{
					commit();
				}
			});
			this.popups.picker.show();
		},
		/** A dangerous action, or one that asks to, is confirmed before it runs. */
		proceed(action: GroupAction, value: GroupActionValue): void
		{
			this.menuAction = null;
			const confirm = action.confirm ?? action.isDangerous;
			if (!confirm)
			{
				this.run(action, value);

				return;
			}

			// An action left unconfirmed, as when the dialog did not load, does not run.
			const message = getConfirmMessage(action, this.grid.selectedCount);
			this.load<MessageBoxExports>('ui.dialogs.messagebox', ({ MessageBox }): void => {
				MessageBox.confirm(message, action.title, (box: { close: () => void }): void => {
					box.close();
					this.run(action, value);
				}, action.title, null, null, true);
			}, action);
		},
		/** Read anew for each opening: the button of the menu comes again after a progress. */
		getMoreOptions(): GridMenuOptions
		{
			return {
				bindElement: getButtonNode(this.$refs.moreButton),
				items: this.hiddenActions.map((action: GroupAction): GridMenuItem => ({
					id: `ui-data-grid-group-more-${action.id}`,
					title: action.title,
					icon: action.icon,
					design: action.isDangerous ? MenuItemDesign.Alert : MenuItemDesign.Default,
					onClick: (): void => {
						this.isMoreShown = false;
						this.handleAction(action);
					},
				})),
			};
		},
		isActionShown(index: number): boolean
		{
			return this.fitCount === null || index < this.fitCount;
		},
		/**
		 * Shows as many actions as the line holds. The widths of the hidden ones are those they had when seen:
		 * the line shows them all again for an action never seen.
		 */
		fitActions(): void
		{
			const line = this.$refs.actions as HTMLElement | undefined;
			if (!this.isTop || !line)
			{
				return;
			}

			// The line is rendered as the state has it: the actions shown and «More» are seen.
			const widths = this.popups.actionWidths;
			const slots = [...line.querySelectorAll<HTMLElement>(':scope > [data-action-id]')];
			slots.forEach((slot: HTMLElement, index: number): void => {
				if (this.isActionShown(index))
				{
					widths.set(slot.dataset.actionId as string, slot.getBoundingClientRect().width);
				}
			});
			const more = this.$refs.more as HTMLElement | undefined;
			if (more && this.fitCount !== null)
			{
				this.popups.moreWidth = more.getBoundingClientRect().width;
			}

			if (this.actions.some((action: GroupAction): boolean => !widths.has(action.id)))
			{
				this.fitCount = null;

				return;
			}

			const gap = Number.parseFloat(getComputedStyle(line).columnGap) || 0;
			this.fitCount = getFittingActions(
				this.actions.map((action: GroupAction): number => widths.get(action.id) as number),
				line.clientWidth,
				gap,
				this.popups.moreWidth,
			);
			if (this.fitCount === null)
			{
				this.isMoreShown = false;
			}
		},
		isActionPending(action: GroupAction): boolean
		{
			return this.pendingActionIds.includes(action.id);
		},
		run(action: GroupAction, value: GroupActionValue): void
		{
			void runGroupAction(this.grid, (this.context as GridContext).dataSource, action, value);
		},
		/** The bar comes once its extension has loaded; the text of the progress says the same meanwhile. */
		renderProgress(): void
		{
			const progress = this.grid.groupProgress;
			const node = this.$refs.progress as HTMLElement | undefined;
			if (!progress?.stoppable || !node)
			{
				this.popups.bar = null;

				return;
			}

			this.load<ProgressBarExports>('ui.progressbar', ({ ProgressBar }): void => {
				this.updateProgress(ProgressBar);
			});
		},
		updateProgress(ProgressBar: ProgressBarExports['ProgressBar']): void
		{
			const progress = this.grid.groupProgress;
			const node = this.$refs.progress as HTMLElement | undefined;
			if (!progress?.stoppable || !node)
			{
				return;
			}

			if (!this.popups.bar)
			{
				// ui.progressbar paints in colours of its own that no theme changes: the grid gives it the tokens.
				this.popups.bar = new ProgressBar({
					maxValue: Math.max(1, progress.total),
					value: progress.processed,
					colorBar: 'var(--ui-color-accent-main-primary)',
					colorTrack: 'var(--ui-color-base-7)',
				});
				this.popups.bar.renderTo(node);
			}

			this.popups.bar.setMaxValue(Math.max(1, progress.total));
			this.popups.bar.update(progress.processed);
		},
	},
	template: `
		<div
			class="ui-data-grid-action-panel"
			:class="{ '--top': isTop }"
			role="region"
			:aria-label="loc('UI_DATA_GRID_ACTION_PANEL')"
		>
			<div v-if="grid.selectedCount > 0" class="ui-data-grid-action-panel__summary">
				<span
					v-hint="hint(loc('UI_DATA_GRID_CLEAR_SELECTION'))"
					v-button-aria="{ 'aria-label': clearSelectionLabel }"
					class="ui-data-grid-action-panel__count"
					data-ui-tooltip=""
					data-testid="ui-data-grid-action-panel-summary"
				>
					<UiButton
						:text="selectedText"
						:leftIcon="Outline.CROSS_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						:disabled="Boolean(grid.groupProgress)"
						:dataset="{ testid: 'ui-data-grid-clear-selection' }"
						@click="grid.clearSelection()"
					/>
				</span>
				<span v-if="canSelectAll && !grid.groupProgress" class="ui-data-grid-action-panel__select-all">
					<UiButton
						:text="selectAllText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="{ testid: 'ui-data-grid-select-all' }"
						@click="grid.selectAll()"
					/>
				</span>
				<span class="ui-data-grid-action-panel__divider" aria-hidden="true"/>
			</div>
			<div
				v-if="grid.groupProgress"
				class="ui-data-grid-action-panel__progress"
				role="status"
				aria-live="polite"
				data-testid="ui-data-grid-group-progress"
			>
				<TextSm>{{ progressText }}</TextSm>
				<template v-if="grid.groupProgress.stoppable">
					<span ref="progress" class="ui-data-grid-action-panel__bar"/>
					<span class="ui-data-grid-action-panel__action">
						<UiButton
							:text="loc('UI_DATA_GRID_GROUP_STOP')"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.PLAIN_NO_ACCENT"
							:disabled="grid.groupProgress.stopped"
							:dataset="{ testid: 'ui-data-grid-group-stop' }"
							@click="grid.stopGroupAction()"
						/>
					</span>
				</template>
			</div>
			<div v-else ref="actions" class="ui-data-grid-action-panel__actions">
				<span
					v-for="(action, index) in actions"
					v-show="isActionShown(index)"
					v-hint="lockHint"
					:key="action.id"
					class="ui-data-grid-action-panel__action"
					:data-action-id="action.id"
					:data-ui-tooltip="isLocked ? '' : null"
					:aria-busy="isActionPending(action) || null"
				>
					<UiButton
						:ref="'action-' + action.id"
						:text="action.title"
						:leftIcon="action.icon ?? null"
						:size="isTop ? ButtonSize.SMALL : ButtonSize.MEDIUM"
						:style="AirButtonStyle.PLAIN"
						:state="isActionPending(action) ? ButtonState.WAITING : null"
						:disabled="isLocked"
						:dropdown="Boolean(action.control)"
						:dataset="{ testid: 'ui-data-grid-group-action-' + action.id }"
						@click="handleAction(action)"
					/>
				</span>
				<span
					v-if="isTop"
					v-show="fitCount !== null"
					v-hint="lockHint"
					ref="more"
					class="ui-data-grid-action-panel__action"
					:data-ui-tooltip="isLocked ? '' : null"
				>
					<UiButton
						ref="moreButton"
						:text="loc('UI_DATA_GRID_GROUP_MORE')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						:state="isHiddenPending ? ButtonState.WAITING : null"
						:disabled="isLocked"
						:dropdown="true"
						:dataset="{ testid: 'ui-data-grid-group-more' }"
						@click="isMoreShown = !isMoreShown"
					/>
				</span>
				<BMenu v-if="isMoreShown" :options="getMoreOptions()" @close="isMoreShown = false"/>
				<BMenu v-if="menuAction" :options="menuOptions" @close="menuAction = null"/>
			</div>
			<div
				class="ui-data-grid-action-panel__lock"
				role="status"
				data-testid="ui-data-grid-group-lock"
			>
				<template v-if="isLocked">
					<BIcon
						class="ui-data-grid-action-panel__lock-icon"
						:name="Outline.LOCK_M"
						:size="20"
						color="currentColor"
						aria-hidden="true"
					/>
					<TextSm v-overflow-hint class="ui-data-grid-action-panel__lock-text">{{ lockText }}</TextSm>
				</template>
			</div>
		</div>
	`,
});
