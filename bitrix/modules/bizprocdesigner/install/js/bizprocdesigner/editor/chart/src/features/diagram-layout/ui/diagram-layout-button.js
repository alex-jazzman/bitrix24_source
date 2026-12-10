/** Toolbar surface of the automatic diagram layout feature (TPL-02). */

import './diagram-layout-button.css';

import { UI } from 'ui.notification';
import { defineComponent } from 'ui.vue3';
import { Outline } from 'ui.icon-set.api.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { useKeyboardShortcuts } from 'bizprocdesigner.block-diagram';

import { EDITOR_ACTION_ID } from '../../../entities/hotkeys';
import { useLoc } from '../../../shared/composables';
import { LAYOUT_REJECTED_REASON, LAYOUT_UNCHANGED_REASON } from '../model/types';
import { useDiagramLayout } from '../model/use-diagram-layout';
import type { LayoutNoticeReason, UseDiagramLayout } from '../model/use-diagram-layout';
import { runWithFailureNotice } from './run-with-failure-notice';

const BUTTON_TEST_ID = 'diagramLayoutButton';

const NOTIFICATION_DELAY_MS = 4000;

/**
 * Phrase of every outcome a run reports to the user. The editor builds a rigid group of each
 * container - a frame or a pool - so `rigid-group-overlap`, `single-rigid-group` and
 * `degenerate-input` speak about both, with one neutral phrase each.
 */
export const NOTICE_MESSAGE_IDS: { +[LayoutNoticeReason]: string } = Object.freeze({
	[LAYOUT_REJECTED_REASON.invalidGraph]: 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_ERROR_INVALID_GRAPH',
	[LAYOUT_REJECTED_REASON.unsafeGeometry]: 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_ERROR_GEOMETRY',
	[LAYOUT_REJECTED_REASON.rigidGroupOverlap]: 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_ERROR_CONTAINER',
	[LAYOUT_REJECTED_REASON.groupOverlap]: 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_ERROR_OVERLAP',
	[LAYOUT_REJECTED_REASON.modelChanged]: 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_ERROR_MODEL_CHANGED',
	[LAYOUT_UNCHANGED_REASON.singleRigidGroup]: 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_INFO_SINGLE_CONTAINER',
	[LAYOUT_UNCHANGED_REASON.degenerateInput]:
		'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_INFO_NOTHING_TO_ARRANGE_CONTAINERS',
});

type DiagramLayoutButtonSetup = {
	getMessage: (messageId: string) => string,
	layout: UseDiagramLayout,
	runLayout: () => Promise<void>,
	buttonIcon: string,
	buttonSize: string,
	buttonStyle: string,
};

// @vue/component
export const DiagramLayoutButton = defineComponent({
	name: 'BizprocdesignerDiagramLayoutButton',
	components: { UiButton },
	setup(): DiagramLayoutButtonSetup
	{
		const { getMessage } = useLoc();

		const notice = (messageId: string): void => {
			UI.Notification.Center.notify({
				content: getMessage(messageId),
				autoHideDelay: NOTIFICATION_DELAY_MS,
			});
		};

		const layout = useDiagramLayout({
			notify: (reason: LayoutNoticeReason): void => notice(NOTICE_MESSAGE_IDS[reason]),
		});

		/**
		 * The single way into the command: the click and the shortcut both run this, so a refusal of
		 * the editor and the report of a run that threw are stated once.
		 */
		const runLayout = async (): Promise<void> => {
			if (!layout.isAvailable())
			{
				return;
			}

			await runWithFailureNotice(layout.run, notice);
		};

		// Registered on mount and dropped on unmount, so the press works exactly while the button
		// itself stands: the editor keeps the toolbar out of the markup where the command has no place.
		//
		// A held combo keeps firing keydown at the OS repeat rate, and the run is a synchronous layout
		// pass plus a history snapshot - not an edge-triggered toggle like undo, where a repeat is the
		// whole point. event.repeat drops every repeat of an already-running hold, leaving the one
		// press that started it.
		useKeyboardShortcuts([
			{
				actionId: EDITOR_ACTION_ID.AUTO_LAYOUT,
				handler: (event: KeyboardEvent): void => {
					if (!event.repeat)
					{
						void runLayout();
					}
				},
			},
		]);

		return {
			getMessage,
			layout,
			runLayout,
			buttonIcon: Outline.GRAPHS_DIAGRAM,
			buttonSize: ButtonSize.SMALL,
			buttonStyle: AirButtonStyle.PLAIN_NO_ACCENT,
		};
	},
	computed: {
		// $testId of the extension emits data-test-id, and ui.buttons puts the dataset on its root.
		buttonDataset(): { testId: string }
		{
			return { testId: this.$testId(BUTTON_TEST_ID) };
		},
		isDisabled(): boolean
		{
			return !this.layout.isAvailable();
		},
	},
	// The wrapper carries no tooltip of its own: `title`, `data-hint` and `data-ui-tooltip` around
	// or inside the button are exactly what `canShowTooltip()` of `ui.buttons` steps aside for, and
	// any of them would replace the standard tooltip of a collapsed button instead of adding to it.
	// The text of the button is both its accessible name and the source of that tooltip.
	template: `
		<div class="editor-chart-diagram-layout-button">
			<UiButton
				:text="getMessage('BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_AUTO')"
				:size="buttonSize"
				:style="buttonStyle"
				:leftIcon="buttonIcon"
				:disabled="isDisabled"
				:dataset="buttonDataset"
				:collapsed="true"
				@click="runLayout"
			/>
		</div>
	`,
});
