import { Dom, Text } from 'main.core';
import { UI } from 'ui.notification';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { diagramStore as useDiagramStore, usePublishMenuStore } from '../../../../entities/blocks';
// The dialog of an irreversible step, taken from the publication it belongs to: the question asked
// before the scheme goes to the audience and the question asked before it is taken away are two ends of
// one operation, and the publisher must meet the same window at both.
import { PublishConfirmationDialog } from '../../../blocks/ui/publish-confirmation-dialog/publish-confirmation-dialog';
import { useLoc } from '../../../../shared/composables';
import { type ApiError } from '../../../../shared/api';
import { handleResponseError } from '../../../../shared/utils';
import { pilotApi } from '../../api/pilot-api';
import { buildConsequencesText, getMissingConfirmations } from '../../lib/confirmations';
import { notifyPilotFailure } from '../../lib/failure';
import { usePilotAudienceStore } from '../../stores/pilot-audience';

// What the publisher is told before the pilot is stopped, one wording per consequence the server
// names. Both are asked for in a single answer, so a common warning would hide one of them.
const CONSEQUENCE_MESSAGES = new Map([
	['noCommonVersion', 'BIZPROCDESIGNER_EDITOR_PILOT_STOP_CONFIRM_NO_COMMON_VERSION'],
	['draftOverwrite', 'BIZPROCDESIGNER_EDITOR_PILOT_STOP_CONFIRM_DRAFT_OVERWRITE'],
]);

/**
 * NOT SHOWN ANY MORE, left for the developers to decide. The card of the publication for chosen
 * employees no longer carries this button: by the designer's decision the publication is ended by
 * choosing another way to publish - the cards "For new processes" and "with existing processes stopped" - and
 * the card of the running one only shows who it runs for and lets the composition be changed. The
 * component, its rounds of confirmations and its dialog are kept whole and still covered by tests; the
 * only thing taken away is the place it was rendered in (publish-user-dropdown-option.js). Whether to
 * delete it is your call: nothing else renders it, and the phrases of its dialog
 * (BIZPROCDESIGNER_EDITOR_PILOT_CARD_STOP, ..._PILOT_STOP_CONFIRM*, ..._PILOT_STOP_SUCCESS*,
 * ..._PILOT_STOP_ERROR) live only here.
 *
 * Stops the live pilot. Whether a consequence has to be confirmed is decided by the server: a guess
 * made here - say, about a draft - would be stale by the moment the publisher answers. Once the pilot
 * is over the common version is the scheme in force again, so the canvas is read anew.
 */
// @vue/component
export const StopPilot = {
	name: 'StopPilot',
	components: {
		UiButton,
	},
	setup(): Object
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			buttonSize: ButtonSize,
			buttonStyle: AirButtonStyle,
		};
	},
	data(): { isLoading: boolean }
	{
		return {
			isLoading: false,
		};
	},
	computed: {
		...mapState(useDiagramStore, ['templateId', 'canPublish', 'pilot']),
	},
	methods: {
		...mapActions(useDiagramStore, [
			'setPilotState',
			'refreshDiagramData',
			'handlePilotOperationFailure',
		]),
		...mapActions(usePilotAudienceStore, ['clearAudience']),
		...mapActions(usePublishMenuStore, {
			holdPublishMenu: 'hold',
			releasePublishMenu: 'release',
		}),
		async handleClick(): Promise<void>
		{
			// The confirmations and the sending are one operation, so a second click must not start
			// another one.
			if (this.isLoading)
			{
				return;
			}

			this.isLoading = true;
			// The confirmations open over the menu of the publication, and the answer of the server comes
			// back to the card inside it: the menu is held open so the waiting button and the outcome are
			// seen where the click was, and the focus has a button to return to.
			this.holdPublishMenu();

			try
			{
				await this.sendStop(this.pilot.pilotId);
			}
			finally
			{
				this.isLoading = false;
				this.releasePublishMenu();
			}
		},
		// Every repeat carries the codes confirmed so far: a confirmation only adds codes to the same
		// request, it never replaces the ones already given.
		async sendStop(pilotId: number): Promise<void>
		{
			let confirmations = [];

			for (;;)
			{
				try
				{
					// eslint-disable-next-line no-await-in-loop
					const { draftSaved } = await pilotApi.stop(this.templateId, pilotId, confirmations);

					// eslint-disable-next-line no-await-in-loop
					await this.applyStop(draftSaved);

					return;
				}
				catch (error)
				{
					const required = getMissingConfirmations(error, confirmations);
					if (required.length === 0)
					{
						// eslint-disable-next-line no-await-in-loop
						if (!await this.handlePilotOperationFailure(error))
						{
							notifyPilotFailure(
								error,
								this.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_STOP_ERROR'),
							);
						}

						return;
					}

					// eslint-disable-next-line no-await-in-loop
					const isConfirmed = await this.askConfirmation(required, error);
					if (!isConfirmed)
					{
						return;
					}

					confirmations = [...confirmations, ...required];
				}
			}
		},
		// The pilot is over the moment the server says so, and the state says it too even if the reload
		// below fails; the scheme in force is the common version again, so the canvas is read anew.
		async applyStop(draftSaved: boolean): Promise<void>
		{
			this.setPilotState(null);
			// The audience the stopped pilot ran for is over with it: the next publication chooses its
			// own. A stop the server refused never reaches this point, so a failed one costs nothing.
			this.clearAudience();

			UI.Notification.Center.notify({
				content: this.getMessage(
					draftSaved
						? 'BIZPROCDESIGNER_EDITOR_PILOT_STOP_SUCCESS_DRAFT_SAVED'
						: 'BIZPROCDESIGNER_EDITOR_PILOT_STOP_SUCCESS',
				) ?? '',
				autoHideDelay: 5000,
			});

			try
			{
				await this.refreshDiagramData({ templateId: this.templateId });
			}
			catch (error)
			{
				// The server has accepted the stop, so a failed reload is a failure of its own: it only
				// leaves the canvas as it was and is reported the way every other failed request is.
				// Passed on to the caller it would read as a refusal of the stop that already happened.
				handleResponseError(error);
			}
		},
		/**
		 * The question before the running scheme is taken away. Escape, the cross and the refusal all end
		 * the operation alike - that is the dialog of the design system, the same one the publication of
		 * the scheme asks its own question in.
		 */
		askConfirmation(required: Array<string>, error: ApiError): Promise<boolean>
		{
			// The consequences are the description of the dialog, and the platform names a description by
			// the id of its node: the text gets a node of its own instead of being poured into the
			// container of the popup, which carries no semantics to be named by.
			const consequences = Dom.create('div', {
				attrs: {
					id: `editor-chart-pilot-stop-consequences-${Text.getRandom()}`,
					'data-testid': 'bizprocdesigner-editor-publish-consequences',
				},
				html: buildConsequencesText({
					required,
					error,
					messages: CONSEQUENCE_MESSAGES,
					getMessage: this.getMessage,
					fallbackMessageId: 'BIZPROCDESIGNER_EDITOR_PILOT_STOP_CONFIRM',
				}),
			});

			return PublishConfirmationDialog.open({
				title: this.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_STOP_CONFIRM_TITLE'),
				consequences,
				confirmText: this.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_STOP_CONFIRM_CONTINUE'),
				cancelText: this.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_STOP_CONFIRM_CANCEL'),
				// Nothing is published here: the scheme in force is taken away, and the agreement is named
				// by the button of the design system that stands for a loss.
				isAlert: true,
				// Resolved at the moment of the return and not remembered: the menu is held open through
				// the operation, but its card is re-rendered while the state of the pilot changes.
				focusOwner: () => this.$el ?? null,
			});
		},
	},
	template: `
		<UiButton
			v-if="canPublish"
			:text="getMessage('BIZPROCDESIGNER_EDITOR_PILOT_CARD_STOP')"
			:size="buttonSize.SMALL"
			:style="buttonStyle.OUTLINE_ACCENT_2"
			:loading="isLoading"
			:dataset="{ testid: 'bizprocdesigner-pilot-stop' }"
			@click="handleClick"
		/>
	`,
};
