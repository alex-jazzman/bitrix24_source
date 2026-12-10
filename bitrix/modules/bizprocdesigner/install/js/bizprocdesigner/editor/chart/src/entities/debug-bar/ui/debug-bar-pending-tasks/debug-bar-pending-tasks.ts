import { Dom, Loc, Type } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { taskButtonAirAppearance, UserStatus } from 'bizproc.task';
import { Router } from 'bizproc.router';

import { useTestRunStore } from '../../../test-run';
import { focusProgrammatically } from '../../../../shared/utils';
import { announce } from '../../../../shared/a11y';

const LABELS = Object.freeze({
	TITLE: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASKS_TITLE',
	OPEN_FORM: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASK_OPEN_FORM',
	WAITING_FOR: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASK_WAITING_FOR',
	WAITING_FOR_MORE: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASK_WAITING_FOR_MORE',
	BUTTON_FALLBACK_APPROVE: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASK_BUTTON_FALLBACK_APPROVE',
	BUTTON_FALLBACK_REJECT: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASK_BUTTON_FALLBACK_REJECT',
	BUTTON_FALLBACK_ACKNOWLEDGE: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASK_BUTTON_FALLBACK_ACKNOWLEDGE',
	BUTTON_FALLBACK_ANSWER: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASK_BUTTON_FALLBACK_ANSWER',
	APPEARED_ARIA: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_PENDING_TASKS_APPEARED_ARIA',
});

const TITLE_ID = 'bizprocdesigner-debug-bar-pending-tasks-title';
const ROW_TITLE_ID_PREFIX = 'bizprocdesigner-debug-bar-pending-task-title-';
// The placeholder <button> of UiButton stays next to the real one until UiButton re-renders.
const ROW_CONTROL = 'button.ui-btn:not([disabled]), button.debug-bar-pending-task-open-form';
const CURRENT_USER_ID = 0;

/**
 * @typedef {{ key: string, text: string, style: string, icon: string | null, button: PendingTaskButton }} ButtonView
 * @typedef {{
 *     taskId: number,
 *     title: string,
 *     answerButtons: ButtonView[],
 *     opensForm: boolean,
 *     isForeign: boolean,
 *     waitingText: string,
 * }} TaskRowView
 */

const loc = (phraseCode, replacements = {}) => Loc.getMessage(phraseCode, replacements) ?? '';

const fallbackButtonTextOf = (targetUserStatus) => {
	const status = new UserStatus(targetUserStatus);
	if (status.isYes())
	{
		return loc(LABELS.BUTTON_FALLBACK_APPROVE);
	}

	if (status.isNo())
	{
		return loc(LABELS.BUTTON_FALLBACK_REJECT);
	}

	if (status.isOk())
	{
		return loc(LABELS.BUTTON_FALLBACK_ACKNOWLEDGE);
	}

	return loc(LABELS.BUTTON_FALLBACK_ANSWER);
};

const answerButtonText = (button) => (
	Type.isStringFilled(button.TEXT) ? button.TEXT : fallbackButtonTextOf(button.TARGET_USER_STATUS)
);

/** @returns {ButtonView} */
const buttonViewOf = (button) => {
	const { style, icon } = taskButtonAirAppearance(button);
	const text = answerButtonText(button);

	return { key: `${button.NAME}:${button.VALUE}`, text, style, icon: icon ?? null, button };
};

const waitingTextOf = (task) => {
	const waitingUserNames = Type.isArray(task.waitingUserNames) ? task.waitingUserNames : [];
	const names = waitingUserNames.join(', ');
	const rest = Type.isNumber(task.waitingUserCount) ? task.waitingUserCount - waitingUserNames.length : 0;
	if (rest > 0)
	{
		const replacements = { '#USERS#': names, '#COUNT#': String(rest) };

		return Loc.getMessagePlural(LABELS.WAITING_FOR_MORE, rest, replacements) ?? '';
	}

	return loc(LABELS.WAITING_FOR, { '#USERS#': names });
};

/** @returns {TaskRowView} */
const rowViewOf = (task) => {
	const buttons = Type.isArray(task.buttons) ? task.buttons : [];
	const isAnsweredByButtons = task.isOwnTask && task.isInline && buttons.length > 0;

	return {
		taskId: task.taskId,
		title: task.title,
		answerButtons: isAnsweredByButtons ? buttons.map((button) => buttonViewOf(button)) : [],
		opensForm: task.isOwnTask && !isAnsweredByButtons,
		isForeign: !task.isOwnTask,
		waitingText: task.isOwnTask ? '' : waitingTextOf(task),
	};
};

const describeButtons = (element, { value }) => {
	element.querySelectorAll('button').forEach((button) => Dom.attr(button, 'aria-describedby', value));
};

// UiButton puts only its id into the DOM, so the description is set on its <button> from outside.
const describedBy = {
	mounted: describeButtons,
	updated: describeButtons,
};

// @vue/component
export const DebugBarPendingTasks = defineComponent({
	name: 'DebugBarPendingTasks',
	components: { UiButton },
	directives: { describedBy },
	setup()
	{
		return {
			testRunStore: useTestRunStore(),
			rowElements: new Map(),
			removedRowOrders: new Map(),
			focusBeforeUpdate: null,
			titleId: TITLE_ID,
			rowTitleIdPrefix: ROW_TITLE_ID_PREFIX,
			buttonSize: ButtonSize.EXTRA_SMALL,
			labels: LABELS,
			loc,
		};
	},
	computed: {
		/** @returns {TaskRowView[]} */
		rows()
		{
			return this.testRunStore.pendingTasks.map((task) => rowViewOf(task));
		},
		/** @returns {number[]} */
		rowIds()
		{
			return this.rows.map((row) => row.taskId);
		},
		/** @returns {boolean} */
		hasRows()
		{
			return this.rows.length > 0;
		},
	},
	watch: {
		rowIds(rowIds, previousRowIds)
		{
			previousRowIds
				.filter((taskId) => !rowIds.includes(taskId))
				.forEach((taskId) => this.removedRowOrders.set(taskId, previousRowIds))
			;
			rowIds.forEach((taskId) => this.removedRowOrders.delete(taskId));
		},
		hasRows(hasRows)
		{
			if (hasRows)
			{
				announce(loc(LABELS.APPEARED_ARIA));
			}
		},
	},
	beforeUpdate()
	{
		this.focusBeforeUpdate = this.findFocusInList();
	},
	updated()
	{
		const focus = this.focusBeforeUpdate;
		this.focusBeforeUpdate = null;
		if (focus && !focus.element.isConnected)
		{
			this.focusTargetOf(focus.taskId);
		}
	},
	methods: {
		answer(taskId, button)
		{
			const sessionId = this.testRunStore.activeRun?.sessionId ?? null;
			if (sessionId !== null)
			{
				this.keepFocusInRowWhileAnswering(taskId);
				void this.testRunStore.answerTask(sessionId, taskId, button);
			}
		},
		// The answered button gets disabled and the browser drops a focus standing on it.
		keepFocusInRowWhileAnswering(taskId)
		{
			const row = this.rowElements.get(taskId);
			if (row?.contains(document.activeElement))
			{
				focusProgrammatically(row);
			}
		},
		findFocusInList()
		{
			const element = document.activeElement;
			if (!(this.$el instanceof HTMLElement) || !this.$el.contains(element))
			{
				return null;
			}

			const [taskId = null] = [...this.rowElements].find(([, row]) => row.contains(element)) ?? [];

			return { element, taskId };
		},
		focusTargetOf(taskId)
		{
			const control = this.controlOf(taskId) ?? this.neighbourControlOf(taskId);
			if (control)
			{
				control.focus({ preventScroll: true });

				return control;
			}

			const target = this.$refs.title ?? this.$el?.parentElement?.closest('.debug-bar-content') ?? null;
			focusProgrammatically(target);

			return target;
		},
		controlOf(taskId)
		{
			return this.rowElements.get(taskId)?.querySelector(ROW_CONTROL) ?? null;
		},
		neighbourControlOf(taskId)
		{
			const order = this.removedRowOrders.get(taskId) ?? this.rowIds;
			const index = order.indexOf(taskId);
			const below = order.slice(index + 1);
			const above = index > 0 ? order.slice(0, index).reverse() : [];

			for (const neighbourId of [...below, ...above])
			{
				const control = this.controlOf(neighbourId);
				if (control)
				{
					return control;
				}
			}

			return null;
		},
		setRowElement(taskId, element)
		{
			if (element)
			{
				this.rowElements.set(taskId, element);
			}
			else
			{
				this.rowElements.delete(taskId);
			}
		},
		openForm(taskId)
		{
			Router.openWorkflowTask(taskId, CURRENT_USER_ID, {
				focusTrap: { restoreFocus: () => this.focusTargetOf(taskId) },
			});
		},
	},
	template: `
		<div
			v-if="hasRows"
			class="debug-bar-pending-tasks"
			data-testid="bizprocdesigner-editor-test-run-pending-tasks"
		>
			<span ref="title" :id="titleId" class="debug-bar-pending-tasks-title">{{ loc(labels.TITLE) }}</span>
			<ul class="debug-bar-pending-tasks-list" :aria-labelledby="titleId">
				<li
					v-for="row in rows"
					:key="row.taskId"
					:ref="(element) => setRowElement(row.taskId, element)"
					class="debug-bar-pending-task"
					data-testid="bizprocdesigner-editor-test-run-pending-task"
					:data-task-id="row.taskId"
					v-described-by="rowTitleIdPrefix + row.taskId"
				>
					<span
						:id="rowTitleIdPrefix + row.taskId"
						class="debug-bar-pending-task-title"
					>{{ row.title }}</span>
					<span
						v-if="row.isForeign"
						class="debug-bar-pending-task-waiting"
						data-testid="bizprocdesigner-editor-test-run-pending-task-waiting"
					>{{ row.waitingText }}</span>
					<span v-if="row.answerButtons.length > 0" class="debug-bar-pending-task-buttons">
						<UiButton
							v-for="view in row.answerButtons"
							:key="view.key"
							:text="view.text"
							:style="view.style"
							:leftIcon="view.icon"
							:size="buttonSize"
							:disabled="testRunStore.isTaskAnswering(row.taskId)"
							:dataset="{ testid: 'bizprocdesigner-editor-test-run-pending-task-answer' }"
							@click="answer(row.taskId, view.button)"
						/>
					</span>
					<button
						v-if="row.opensForm"
						class="debug-bar-pending-task-open-form"
						type="button"
						data-testid="bizprocdesigner-editor-test-run-pending-task-open-form"
						@click="openForm(row.taskId)"
					>{{ loc(labels.OPEN_FORM) }}</button>
				</li>
			</ul>
		</div>
	`,
});
