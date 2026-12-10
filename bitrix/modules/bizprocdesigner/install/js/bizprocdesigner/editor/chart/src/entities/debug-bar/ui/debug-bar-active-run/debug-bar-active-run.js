import { Loc, Text } from 'main.core';
import { MessageBox } from 'ui.dialogs.messagebox';
import { UI } from 'ui.notification';
import { computed, inject, onBeforeUnmount, ref, type Ref, watch } from 'ui.vue3';

import { flushNodeSettingsBeforeLaunch, NODE_SETTINGS_SESSION_KEY } from '../../../../features/test-run';
import { formatActiveRunStartTime, TestRunSummary, useTestRunStore } from '../../../test-run';
import { focusProgrammatically, toSafeLinkUrl } from '../../../../shared/utils';
import { DebugBarPendingTasks } from '../debug-bar-pending-tasks/debug-bar-pending-tasks.ts';

const LABELS = Object.freeze({
	ACTIVE_RUN_TITLE: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_ACTIVE_RUN_TITLE',
	ACTIVE_RUN_DESCRIPTION: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_ACTIVE_RUN_DESCRIPTION',
	BUTTON_FINISH: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_BUTTON_FINISH',
	BUTTON_CANCEL: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_BUTTON_CANCEL',
	BUTTON_SKIP_WAIT: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_BUTTON_SKIP_WAIT',
	BUTTON_REPEAT: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_BUTTON_REPEAT',
	DOCUMENT: 'BIZPROCDESIGNER_EDITOR_TEMPLATE_DOCUMENT',
	ACTIVE_RUN_CHANGED: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_ACTIVE_RUN_CHANGED',
	SUMMARY_TITLE: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_SUMMARY_TITLE',
});

const NOTIFICATION_DELAY = 4000;
const SUMMARY_ID = 'bizprocdesigner-debug-bar-run-summary';

function loc(phraseCode: string, replacements: { [key: string]: string } = {}): string
{
	return Loc.getMessage(phraseCode, replacements) ?? '';
}

function useRepeatSavedRun(testRunStore, root: Ref<?HTMLElement>): Object
{
	const nodeSettingsSession = inject(NODE_SETTINGS_SESSION_KEY, null);
	const isRepeating = ref(false);
	let stopWaitingForDialog = null;
	onBeforeUnmount(() => stopWaitingForDialog?.());

	function focusPanelOnceDialogStartsRun(container: ?HTMLElement): void
	{
		stopWaitingForDialog?.();
		stopWaitingForDialog = watch(
			() => testRunStore.dialogBlockId,
			(blockId) => {
				if (blockId !== null)
				{
					return;
				}

				stopWaitingForDialog();
				stopWaitingForDialog = null;
				if (testRunStore.activeRun !== null)
				{
					focusProgrammatically(container);
				}
			},
			{ flush: 'post' },
		);
	}

	async function handleRepeat(): Promise<void>
	{
		const container = root.value?.parentElement ?? null;
		isRepeating.value = true;
		try
		{
			if (!await flushNodeSettingsBeforeLaunch(nodeSettingsSession))
			{
				return;
			}

			const { started, reopenBlockId } = await testRunStore.repeat();
			if (reopenBlockId !== null)
			{
				testRunStore.openDialog(reopenBlockId);
				focusPanelOnceDialogStartsRun(container);
			}
			else if (started)
			{
				focusProgrammatically(container);
			}
		}
		finally
		{
			isRepeating.value = false;
		}
	}

	return { isRepeating, handleRepeat };
}

// @vue/component
export const DebugBarActiveRun = {
	name: 'DebugBarActiveRun',
	components: { TestRunSummary, DebugBarPendingTasks },
	setup(): Object
	{
		const testRunStore = useTestRunStore();
		const root = ref(null);

		const activeRun = computed(() => testRunStore.activeRun);
		const savedRun = computed(() => testRunStore.savedRun);
		const canSkipWait = computed((): boolean => testRunStore.canSkipWait);
		const startTime = computed((): string => formatActiveRunStartTime(testRunStore.activeRun));
		const documentLink = computed((): string => toSafeLinkUrl(testRunStore.activeRun?.documentUrl));
		const summary = computed(() => (
			testRunStore.activeRun === null
				? testRunStore.lastRun?.summary ?? null
				: testRunStore.activeRun.summary ?? null
		));
		const summaryTriggerBlockId = computed((): string => (
			(testRunStore.activeRun ?? testRunStore.lastRun)?.blockId ?? ''
		));
		const isSummaryExpanded = ref(false);
		const { isRepeating, handleRepeat } = useRepeatSavedRun(testRunStore, root);

		async function finish(expectedSessionId: number): Promise<void>
		{
			if (testRunStore.activeRun?.sessionId !== expectedSessionId)
			{
				UI.Notification.Center.notify({
					content: Text.encode(loc(LABELS.ACTIVE_RUN_CHANGED)),
					autoHideDelay: NOTIFICATION_DELAY,
				});

				return;
			}

			// the row disappears with the run, so the focus stays in the container it was in
			const container = root.value?.parentElement ?? null;
			if (await testRunStore.finish(expectedSessionId))
			{
				focusProgrammatically(container);
			}
		}

		function handleFinish(): void
		{
			const expectedSessionId = testRunStore.activeRun?.sessionId ?? null;
			if (expectedSessionId === null)
			{
				return;
			}

			MessageBox.confirm(
				loc(LABELS.ACTIVE_RUN_DESCRIPTION, { '#TIME#': startTime.value }),
				loc(LABELS.ACTIVE_RUN_TITLE),
				async (messageBox) => {
					messageBox.close();
					await finish(expectedSessionId);
				},
				loc(LABELS.BUTTON_FINISH),
				(messageBox) => {
					messageBox.close();
				},
				loc(LABELS.BUTTON_CANCEL),
			);
		}

		function handleSkipWait(): void
		{
			const sessionId = testRunStore.activeRun?.sessionId ?? null;
			if (sessionId !== null)
			{
				void testRunStore.skipWait(sessionId);
			}
		}

		return {
			root,
			activeRun,
			savedRun,
			canSkipWait,
			isRepeating,
			startTime,
			documentLink,
			summary,
			summaryTriggerBlockId,
			isSummaryExpanded,
			summaryId: SUMMARY_ID,
			labels: LABELS,
			loc,
			handleFinish,
			handleSkipWait,
			handleRepeat,
		};
	},
	template: `
		<div v-if="activeRun !== null" ref="root" class="debug-bar-active-run">
			<span class="debug-bar-active-run-title">{{ loc(labels.ACTIVE_RUN_TITLE) }}</span>
			<span class="debug-bar-active-run-time">{{ startTime }}</span>
			<a
				v-if="documentLink"
				class="debug-bar-active-run-document"
				:href="documentLink"
				target="_blank"
			>{{ loc(labels.DOCUMENT) }}</a>
			<button
				class="debug-bar-active-run-finish"
				type="button"
				data-testid="bizprocdesigner-editor-test-run-skip-wait"
				:disabled="!canSkipWait"
				@click="handleSkipWait"
			>{{ loc(labels.BUTTON_SKIP_WAIT) }}</button>
			<button
				class="debug-bar-active-run-finish"
				type="button"
				data-testid="bizprocdesigner-editor-test-run-finish"
				@click="handleFinish"
			>{{ loc(labels.BUTTON_FINISH) }}</button>
		</div>
		<div v-else-if="savedRun !== null" ref="root" class="debug-bar-repeat-run">
			<button
				class="debug-bar-active-run-finish"
				type="button"
				data-testid="bizprocdesigner-editor-test-run-repeat"
				:disabled="isRepeating"
				@click="handleRepeat"
			>{{ loc(labels.BUTTON_REPEAT) }}</button>
		</div>
		<DebugBarPendingTasks/>
		<div v-if="summary !== null" class="debug-bar-run-summary">
			<button
				class="debug-bar-run-summary-toggle"
				type="button"
				data-testid="bizprocdesigner-editor-test-run-summary-toggle"
				:aria-expanded="isSummaryExpanded ? 'true' : 'false'"
				:aria-controls="summaryId"
				@click="isSummaryExpanded = !isSummaryExpanded"
			>{{ loc(labels.SUMMARY_TITLE) }}</button>
			<TestRunSummary
				v-show="isSummaryExpanded"
				:id="summaryId"
				:summary="summary"
				:triggerBlockId="summaryTriggerBlockId"
			/>
		</div>
	`,
};
