import { Dom, Loc, Text } from 'main.core';
import { InteractivityChecker, LiveAnnouncer } from 'ui.a11y';
import { UI } from 'ui.notification';
import { type HintParams } from 'ui.vue3.directives.hint';
import { computed, ref, type VueRefValue } from 'ui.vue3';

import {
	diagramStore as useDiagramStore,
	BLOCK_TOAST_TYPES,
	TEMPLATE_PUBLISH_STATUSES,
} from '../../../entities/blocks';
import { PublishConfirmationDialog } from '../ui/publish-confirmation-dialog/publish-confirmation-dialog';
import {
	buildConsequencesText,
	getMissingConfirmations,
	notifyPilotFailure,
	pilotApi,
	PilotAudienceDialog,
	PILOT_AUDIENCE_ACTIONS,
	usePilotAudienceStore,
	type PilotAudienceAnswer,
} from '../../../features/pilot';
import { type ApiError } from '../../../shared/api';
import { useToastStore } from '../../../shared/stores';
import { getErrorCode, handleResponseError } from '../../../shared/utils';

// What the publisher is told before the scheme goes to the audience, one wording per consequence the
// server names. Which of them applies is decided by the server: whether the template has a common
// version and what its constants hold is known there, not here.
const MAIN_PUBLISH_BUTTON_SELECTOR = '[data-testid="bizprocdesigner-split-button-main"]';

const PILOT_CONFIRMATION_DIALOG = {
	titleMessageId: 'BIZPROCDESIGNER_EDITOR_PILOT_PUBLISH_CONFIRM_TITLE',
	messages: new Map([
		['emptyConstants', 'BIZPROCDESIGNER_EDITOR_PILOT_PUBLISH_CONFIRM_EMPTY_CONSTANTS'],
	]),
	fallbackMessageId: 'BIZPROCDESIGNER_EDITOR_PILOT_PUBLISH_CONFIRM',
};

// The same for the publication that stops the processes started before it. The stop of the running
// processes is what this format always does, so it is the heading of its window and its first line says
// what follows from it.
const CONFIRMATION_STOP_RUNNING_PROCESSES = 'stopRunningProcesses';
const CONFIRMATION_PILOT_STOP = 'pilotStop';
const CONFIRMATION_SETTINGS_FREEZE = 'settingsFreeze';

/**
 * Consequences the publisher is no longer asked about. The end of a publication for chosen employees is
 * one of them: it is brought about by choosing another way to publish, and that choice is the answer -
 * a window over it would ask the publisher to agree twice to one and the same click.
 *
 * The freeze of the settings is the other: it lasts exactly as long as the publication for chosen
 * employees does and ends with it, so it is a property of the way to publish rather than a separate
 * decision to take. Where the publisher meets the freeze is the settings themselves; a window at the
 * moment of publishing stood between them and the click without changing what either would do.
 *
 * Silent here means silent in the window and never in the request: the server publishes nothing without
 * the code, so the code travels with the very first request instead of with a second one.
 */
const SILENT_CONFIRMATIONS = new Set([CONFIRMATION_PILOT_STOP, CONFIRMATION_SETTINGS_FREEZE]);

/**
 * Of the codes the server asks for, the ones the publisher is told about. An empty answer means there is
 * nothing to open a window for: whatever the server asked has already been agreed to by the click.
 */
function tellableConsequences(codes: Array<string>): Array<string>
{
	return codes.filter((code: string) => !SILENT_CONFIRMATIONS.has(code));
}

// The scheme the publication of the common version promotes is gone: stopped or replaced in another
// tab. Only these two codes, and never the refusal of the right to publish: ACCESS_DENIED on this path
// means the publication was refused and not that the write access was lost.
const PILOT_GONE_ERROR_CODES = new Set(['PILOT_NOT_FOUND', 'PILOT_CHANGED']);

/**
 * The publication of the common version asks about nothing it knows of: its one foreseen consequence -
 * the end of a publication for chosen employees - is silent, so the click publishes straight away.
 *
 * The window is left for what the editor did NOT foresee. Agreeing silently to a consequence this
 * version cannot even name would be agreeing blind, and that is a different price from the one the
 * designer set on the foreseen end. So the map is empty - every code that reaches this window is
 * unknown by definition - and the publisher sees the wording of the server, or the line below it when
 * the server sent none.
 */
const MAIN_CONFIRMATION_DIALOG = {
	titleMessageId: 'BIZPROCDESIGNER_EDITOR_MAIN_PUBLISH_CONFIRM_TITLE',
	messages: new Map(),
	fallbackMessageId: 'BIZPROCDESIGNER_EDITOR_MAIN_PUBLISH_CONFIRM_PILOT_STOP',
};

const FULL_CONFIRMATION_DIALOG = {
	titleMessageId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_CONFIRM_TITLE',
	messages: new Map([
		[CONFIRMATION_STOP_RUNNING_PROCESSES, 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_CONFIRM_STOP_RUNNING'],
	]),
	fallbackMessageId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_CONFIRM',
};

type FullPublishOutcome = {
	messageId: string,
	politeness: 'polite' | 'assertive',
};

// How that publication ended, in the words the publisher hears. The wait of the button and the balloon
// of the success are a look and nothing more - neither of them reaches a screen reader - so the end of
// an operation agreed to as irreversible is named outright, and its refusal insistently.
const FULL_PUBLISH_OUTCOMES: { [string]: FullPublishOutcome } = {
	PUBLISHED: {
		messageId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_PUBLISHED_ANNOUNCE',
		politeness: 'polite',
	},
	FAILED: {
		messageId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_FAILED_ANNOUNCE',
		politeness: 'assertive',
	},
	CANCELLED: {
		messageId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_CANCELLED_ANNOUNCE',
		politeness: 'polite',
	},
	// Published, and the stop of the previous processes was not scheduled: a part of an irreversible
	// operation is missing, and the one who listens has to hear it as insistently as a failure.
	TERMINATION_NOT_SCHEDULED: {
		messageId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_TERMINATION_NOT_SCHEDULED_ANNOUNCE',
		politeness: 'assertive',
	},
};

function createPublicationState(props: { readonly: boolean }): Object
{
	const diagram = useDiagramStore();
	const toastStore = useToastStore();
	// A publication whose question stands open has begun, though nothing has been sent yet: the store
	// learns of it with the request. The formats that collect their graph themselves hold the flag of the
	// store over the whole scenario; the publication of the common version cannot - the store takes that
	// flag for the request itself - so its question is held here instead.
	const isAskingPublication = ref(false);
	// The flag lives in the store: every publish surface shares one, so the toolbar button and the
	// restore bar cannot each start their own publication of the same template.
	const isPublishing = computed((): boolean => diagram.isPublishing || isAskingPublication.value);
	const canPublish = computed((): boolean => diagram.canPublish);
	// Every way to publish - the button, the items of its menu, the bar of a restored version alike -
	// stays inert while the write is locked, instead of starting a publication the store refuses.
	//
	// The whole lock and not the deleted template alone. The store refuses the write on the view of a
	// version and on the transition into it too, and the bar of a restored version stays on screen
	// through that transition with a button of its own. A publication started there sent nothing and
	// changed nothing, yet announced its beginning and then, assertively, its failure - telling of an
	// irreversible operation that never happened, and telling it only to the one who listens.
	const isPublishInert = computed((): boolean => props.readonly || diagram.isWriteLocked);
	// The hint is the only explanation a disabled button has: its hidden description for a screen reader is
	// built out of this very text, so an empty hint leaves the keyboard and the screen reader with
	// "Publish, button, unavailable" and no reason. Both refusals are explained, and the right one wins:
	// a user who may not publish at all is told that first.
	const publishRefusalPhrase = computed((): ?string => {
		if (!diagram.canPublish)
		{
			return 'BIZPROCDESIGNER_EDITOR_PUBLISH_ACCESS_DENIED_HINT';
		}

		return isPublishInert.value ? 'BIZPROCDESIGNER_EDITOR_PUBLISH_WRITE_LOCKED_HINT' : null;
	});
	// Who started the publication. The dialogs of an irreversible operation must give the focus back to that
	// control, and the platform on its own gives it back to whatever document.activeElement held when the
	// dialog was shown - that is, to what the click or the key press happened to leave behind, and browsers
	// leave behind different things. So the target is named instead of remembered: a function, because it is
	// resolved when the dialog closes, and by then the node may have been re-created by a render.
	let publicationInitiator = null;
	const rememberPublicationInitiator = (): void => {
		publicationInitiator = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	};

	const publicationFocusOwner = (): ?HTMLElement => {
		// Focusable and not merely still in the document. A node that is there and cannot take the focus is
		// the common case rather than the exception: <body> is what document.activeElement holds where the
		// browser leaves nothing behind, and a lock that arrives while the dialog is open takes the disabled
		// attribute and the tab stop away from the very button the publication was started from. Either way
		// the reserve below must take over, and isConnected never lets it.
		if (publicationInitiator !== null && InteractivityChecker.isFocusable(publicationInitiator))
		{
			return publicationInitiator;
		}

		// The surface that started it is gone or refuses the focus - the bar of a restored version
		// disappears with the restore itself - so the focus goes to the button that is always there.
		return document.querySelector(MAIN_PUBLISH_BUTTON_SELECTOR);
	};

	// The platform gives the focus back to what it captured when the dialog was shown, and a key press or a
	// click does not everywhere leave the pressed control focused: in Firefox nothing is captured, the focus
	// ends up on <body>, and the publisher who has just answered an irreversible question with the keyboard
	// has nowhere to go on from. So the owner of the operation puts the focus back itself - the same rescue
	// the panels of the editor do when the application destroys a subtree under a focused node - and only
	// from <body>: taking the focus away from someone who has moved on elsewhere is never right.
	const rescuePublicationFocus = (): void => {
		const active = document.activeElement;

		if (active !== null && active !== document.body)
		{
			return;
		}

		publicationFocusOwner()?.focus({ preventScroll: true });
	};
	const publishHint = computed((): ?HintParams => {
		if (publishRefusalPhrase.value === null)
		{
			return null;
		}

		return {
			text: Loc.getMessage(publishRefusalPhrase.value) ?? '',
			popupOptions: {
				width: 339,
				offsetTop: 20,
				// WCAG 1.4.13: the hint must survive the pointer moving onto it and close on Escape.
				interactivity: true,
				closeByEsc: true,
			},
		};
	});

	return {
		diagram,
		toastStore,
		isAskingPublication,
		isPublishing,
		canPublish,
		isPublishInert,
		publishHint,
		rememberPublicationInitiator,
		publicationFocusOwner,
		rescuePublicationFocus,
	};
}

function createMainPublication(context): Object
{
	const {
		diagram,
		toastStore,
		isAskingPublication,
		forgetAudienceOfEndedPilot,
		askPublishConfirmation,
	} = context;
	/**
	 * What a refused publication of the common version leads to: the codes to repeat it with, or `null`
	 * when there is nothing left to ask for and the refusal has been told about. The refusals about the
	 * scheme being promoted - it was stopped or replaced in another tab - are read the way every other
	 * operation over it is read: a warning and a reload, instead of a raw server message under an editor
	 * that still shows a publication which is not there.
	 */
	const readMainPublicationRefusal = async (
		error: ApiError,
		confirmations: Array<string>,
	): Promise<?Array<string>> => {
		const required = getMissingConfirmations(error, confirmations);
		if (required.length > 0)
		{
			const tellable = tellableConsequences(required);
			if (tellable.length === 0)
			{
				return required;
			}

			return await askPublishConfirmation(tellable, error, MAIN_CONFIRMATION_DIALOG)
				? required
				: null
			;
		}

		if (PILOT_GONE_ERROR_CODES.has(getErrorCode(error)))
		{
			await diagram.handlePilotGone();

			return null;
		}

		showPublishError(error);

		return null;
	};

	/**
	 * The publication of the common version, with the confirmations the server asks for along the way.
	 *
	 * Nothing is asked before it: the end of a publication for chosen employees is a silent consequence,
	 * and the code for it goes with the first request. The server stays the one who decides - if it asks
	 * for a code the editor did not foresee, the loop below opens the window rather than signing the
	 * publisher up for a consequence this version cannot name.
	 */
	const sendMainPublication = async (): Promise<void> => {
		// The one consequence this format is known to have travels with the first request and is not
		// asked about: whether the code is needed is known here, and the answer to it is the click on the
		// card of another way to publish.
		let confirmations = diagram.pilot.hasPilot ? [CONFIRMATION_PILOT_STOP] : [];

		// The graph of the scheme is the heavy part of the request, and the rounds of confirmations publish
		// the very same one: it is collected once, before the first request.
		const scheme = diagram.buildPublicationData();

		for (;;)
		{
			try
			{
				// Nothing was published: the editor is locked, or the template got deleted mid-publish and
				// the store already surfaced its own toast. Either way there is no success to report.
				// eslint-disable-next-line no-await-in-loop
				if (await diagram.publicTemplate({ confirmations, scheme }) !== true)
				{
					return;
				}

				UI.Notification.Center.notify({
					content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_SAVE_SUCCESS') ?? '',
					autoHideDelay: 5000,
				});

				return;
			}
			catch (error)
			{
				// eslint-disable-next-line no-await-in-loop
				const agreed = await readMainPublicationRefusal(error, confirmations);
				if (agreed === null)
				{
					return;
				}

				confirmations = [...confirmations, ...agreed];
			}
		}
	};

	// The question and the sending are one publication, so the flag of the scenario covers both: between
	// the question and the answer of the server a dialog stands open, and a second start - wherever it
	// comes from - must not begin another one.
	const publishMainTemplate = async (): Promise<void> => {
		isAskingPublication.value = true;

		try
		{
			toastStore.clearAllOfType(BLOCK_TOAST_TYPES.ACTIVITY_PUBLIC_ERROR);

			await sendMainPublication();
		}
		catch (error)
		{
			// The publication itself reports every refusal of the server; what reaches this point is a
			// failure of the editor - the graph could not be collected, say - and it is told about the
			// same way, instead of being left as a rejection nobody reads.
			showPublishError(error);
		}
		finally
		{
			isAskingPublication.value = false;
			forgetAudienceOfEndedPilot();
		}
	};

	// A refusal of a publication as the user sees it: the blocks the server named are already marked
	// by the store, so what is left is the toast over the scheme and the server message.
	const showPublishError = (error: ApiError): void => {
		if (diagram.getPublicationActivityErrors(error).length > 0)
		{
			toastStore.addCustom(
				Loc.getMessage('BIZPROCDESIGNER_EDITOR_PUBLISH_ERROR_TOAST') ?? '',
				BLOCK_TOAST_TYPES.ACTIVITY_PUBLIC_ERROR,
			);
		}

		handleResponseError(error);
	};

	return { publishMainTemplate, showPublishError };
}

function createPublishConfirmation(publicationFocusOwner, rescuePublicationFocus): Function
{
	return (
		required: Array<string>,
		error: ?ApiError,
		dialog: {
			titleMessageId: string,
			messages: Map<string, string>,
			fallbackMessageId: string,
		},
	): Promise<boolean> => {
		// The consequences are the description of the dialog, and the platform names a description by
		// the id of its node: the text gets a node of its own instead of being poured into the container
		// of the popup, which carries no semantics to be named by.
		const consequences = Dom.create('div', {
			attrs: {
				id: `editor-chart-publish-consequences-${Text.getRandom()}`,
				'data-testid': 'bizprocdesigner-editor-publish-consequences',
			},
			html: buildConsequencesText({
				required,
				error,
				messages: dialog.messages,
				getMessage: Loc.getMessage.bind(Loc),
				fallbackMessageId: dialog.fallbackMessageId,
			}),
		});

		// The rescue is hung on the answer and not on the closing of the dialog on purpose: the focus trap
		// is let go of synchronously inside the closing, after its event, so a rescue done in that event
		// would be overwritten by the restore that follows it. A promise settles later than the stack that
		// settled it.
		return PublishConfirmationDialog.open({
			title: Loc.getMessage(dialog.titleMessageId),
			consequences,
			// See publicationFocusOwner(): the target of the return is named and not remembered.
			focusOwner: publicationFocusOwner,
		}).then((agreed: boolean): boolean => {
			rescuePublicationFocus();

			return agreed;
		});
	};
}

function createPilotSend({ diagram, askPublishConfirmation, showPublishError, refreshStoredAudience }): Function
{
	// The publication itself, with the confirmations the server asks for along the way. Every repeat
	// carries the audience that was chosen once and the scheme collected once: a confirmation only
	// adds codes to the same request, it never asks for the choice again.
	return async (audience: Array<string>): Promise<void> => {
		// A stale canvas must not replace the draft of the agent (see publicTemplate()). The store answers
		// this publication with no result of its own and the success below would be reported, so the
		// refusal is taken here, before anything goes out.
		if (diagram.hasSkippedAgentGraph)
		{
			await diagram.handleOutdatedDraft();

			return;
		}

		// The graph of the scheme is the heavy part of the request, and the rounds of confirmations
		// publish the very same one: it is collected here, before the first of them.
		const scheme = diagram.buildPublicationData();
		let confirmations = [];

		for (;;)
		{
			try
			{
				// eslint-disable-next-line no-await-in-loop
				await diagram.publicPilotTemplate({ audience, confirmations, scheme });

				// The template got deleted mid-publish: the store already surfaced the
				// "template deleted" toast and locked the editor, so skip the success note.
				if (diagram.isEditorReadonly)
				{
					return;
				}

				UI.Notification.Center.notify({
					content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_PUBLISH_SUCCESS') ?? '',
					autoHideDelay: 5000,
				});

				// eslint-disable-next-line no-await-in-loop
				await refreshStoredAudience();

				return;
			}
			catch (error)
			{
				const required = getMissingConfirmations(error, confirmations);
				if (required.length === 0)
				{
					// The pilot this publication renews may already be gone - stopped or replaced
					// elsewhere - and the template it belongs to may be deleted or closed for
					// writing: those refusals are read the same way as for every other operation over
					// the pilot, instead of reaching the publisher as a raw server message.
					// eslint-disable-next-line no-await-in-loop
					if (!await diagram.handlePilotOperationFailure(error))
					{
						showPublishError(error);
					}

					return;
				}

				// A round that asks about nothing still repeats the publication: the codes the server
				// waits for travel with it, and only the window over them is what the silence removes.
				const tellable = tellableConsequences(required);
				if (tellable.length > 0)
				{
					// eslint-disable-next-line no-await-in-loop
					const isConfirmed = await askPublishConfirmation(tellable, error, PILOT_CONFIRMATION_DIALOG);
					if (!isConfirmed)
					{
						return;
					}
				}

				confirmations = [...confirmations, ...required];
			}
		}
	};
}

function createPilotAudienceState(diagram, publicationFocusOwner): Object
{
	// The audience of the pilot lives in one place: the composition of a live pilot comes from the
	// server, the composition of an attempt that was refused stays there as well, so a refusal does
	// not cost the publisher the choice again.
	const pilotAudienceStore = usePilotAudienceStore();

	/**
	 * The composition in force, read back from the server once it has taken one. What the window answers
	 * with are bare access codes, and a code describes nothing: the name of an employee, the kind of an
	 * element and its availability are known to the server alone. Without this reading the card would go
	 * on showing the choice - codes instead of names - and would hide the difference between what was
	 * chosen and what the server actually took.
	 */
	const refreshStoredAudience = async (): Promise<void> => {
		try
		{
			await pilotAudienceStore.loadAudience(diagram.templateId);
		}
		catch
		{
			// The operation has already gone through, and its outcome has already been told: a
			// composition that could not be read back costs the card its stack and nothing else.
		}
	};

	/**
	 * An accepted publication that left no publication for chosen employees takes its composition with it.
	 *
	 * The composition outlives a refusal on purpose - a refused publication must not cost the publisher the
	 * choice again - but it must not outlive the publication itself: the window of the next choice would
	 * open with the very people whose publication has just been stopped, and publish to them.
	 */
	const forgetAudienceOfEndedPilot = (): void => {
		if (!diagram.pilot.hasPilot)
		{
			pilotAudienceStore.clearAudience();
		}
	};

	// The composition of a pilot that is already running is kept by the server, so the choice starts
	// from it and not from an empty list. `null` is a refusal of the choice. Only a live pilot has a
	// composition that can be saved without publishing the scheme, and the window is told so.
	const chooseAudience = async (): Promise<?PilotAudienceAnswer> => {
		if (diagram.pilot.hasPilot)
		{
			await pilotAudienceStore.loadAudience(diagram.templateId);
		}

		const answer = await PilotAudienceDialog.open(pilotAudienceStore.audience, {
			canSaveAudienceOnly: diagram.pilot.hasPilot,
			// See publicationFocusOwner(): the target of the return is named and not remembered.
			focusOwner: publicationFocusOwner,
		});
		// The composition of an attempt stays chosen: a refusal of the publication never costs the
		// publisher the choice again. A composition merely saved becomes the stored one later - once
		// the server has taken it.
		if (answer?.action === PILOT_AUDIENCE_ACTIONS.PUBLISH)
		{
			pilotAudienceStore.setAudience(answer.audience);
		}

		return answer;
	};

	// The audience of the live pilot as the server holds it: it may have been changed in another tab,
	// so the repeated publication goes to the composition in force and not to a stored one. Nothing is
	// asked of the publisher here, so the answer is the publication itself.
	const readLivePilotAudience = async (): Promise<PilotAudienceAnswer> => {
		await pilotAudienceStore.loadAudience(diagram.templateId);

		return {
			action: PILOT_AUDIENCE_ACTIONS.PUBLISH,
			audience: pilotAudienceStore.accessCodes,
		};
	};

	return {
		refreshStoredAudience,
		forgetAudienceOfEndedPilot,
		chooseAudience,
		readLivePilotAudience,
	};
}

function createPilotOperations(context): Object
{
	const {
		diagram,
		isPublishInert,
		isPublishing,
		rememberPublicationInitiator,
		refreshStoredAudience,
		toastStore,
		sendPilotPublication,
	} = context;

	/**
	 * The one gate every publication goes through, whatever mode it is in: the permission to publish, the
	 * write lock of the editor and the one publication at a time. The running publication is answered
	 * back, and `null` when there was nothing to start. The item of the menu reads that answer: the wait
	 * it shows and tells about belongs to a publication that really began.
	 */
	const startPublication = (run: () => Promise<void>): ?Promise<void> => {
		if (!diagram.canPublish || isPublishInert.value || isPublishing.value)
		{
			return null;
		}

		// Remembered before the scenario runs: the dialogs of an irreversible operation stand between the
		// click and the answer, and by the time the first of them opens the focus is elsewhere already.
		rememberPublicationInitiator();

		return run();
	};

	/**
	 * The start of a publication to an audience. Beside the common gate it has a refusal of its own: a
	 * pilot version is kept beside the row of the template, so a template that was never saved has
	 * nowhere to keep one.
	 */
	const startPilotPublication = (readAnswer: () => Promise<?PilotAudienceAnswer>): ?Promise<void> => {
		if (!diagram.canPublishToPilotAudience)
		{
			return null;
		}

		return startPublication(() => runPilotPublication(readAnswer));
	};

	/**
	 * The composition of a live pilot on its own: the scheme is not published again and the canvas is
	 * left as it is, so what the answer of the server renews is the state of the pilot and the
	 * composition it runs for. The refusals are read the same way as those of every other operation
	 * over the pilot, and only what is left over is told as a failure of this one.
	 */
	const saveChosenAudience = async (audience: Array<string>): Promise<void> => {
		try
		{
			diagram.setPilotState(
				await pilotApi.changeAudience(diagram.templateId, diagram.pilot.pilotId, audience),
			);
			// The server has accepted the composition, so it is what the editor shows from now on - read
			// back from it, because the codes just sent carry neither names nor kinds. A refusal leaves
			// the stored composition as it was.
			await refreshStoredAudience();

			UI.Notification.Center.notify({
				content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_CHANGE_SUCCESS') ?? '',
				autoHideDelay: 5000,
			});
		}
		catch (error)
		{
			if (!await diagram.handlePilotOperationFailure(error))
			{
				notifyPilotFailure(
					error,
					Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_CHANGE_ERROR'),
				);
			}
		}
	};

	/**
	 * The publication to an audience from the moment the composition is known to the answer of the
	 * server. The choice of the audience, the confirmations and the sending are one publication, so the
	 * waiting lock covers all of it: a second start, wherever it comes from, must not begin another one.
	 * The same window can ask for the composition to be saved alone, and that way out is under the very
	 * same lock: it is the one operation over the pilot the publisher started.
	 */
	const runPilotPublication = async (readAnswer: () => Promise<?PilotAudienceAnswer>): Promise<void> => {
		diagram.isPublishing = true;

		try
		{
			const answer = await readAnswer();
			if (answer === null)
			{
				return;
			}

			if (answer.action === PILOT_AUDIENCE_ACTIONS.SAVE)
			{
				await saveChosenAudience(answer.audience);

				return;
			}

			toastStore.clearAllOfType(BLOCK_TOAST_TYPES.ACTIVITY_PUBLIC_ERROR);

			await sendPilotPublication(answer.audience);
		}
		catch (error)
		{
			// The publication itself reports its own refusals; what reaches this point is the reading
			// of the composition, and without it the choice must not be asked for on an empty list.
			// The pilot whose composition is being read may already be gone - stopped or replaced
			// elsewhere - and the template it belongs to may be deleted or closed for writing: all of
			// them are read the same way as by the rest of the editor.
			if (!await diagram.handlePilotOperationFailure(error))
			{
				handleResponseError(error);
			}
		}
		finally
		{
			diagram.isPublishing = false;
		}
	};

	return { startPublication, startPilotPublication };
}

function createFullSend(context): Function
{
	const { diagram, askPublishConfirmation, showPublishError } = context;

	// The publication that stops the processes started before it, with the confirmations the server asks
	// for along the way. Every repeat carries the codes agreed to so far and the scheme collected once:
	// a confirmation only adds codes to the same request. How it ended is answered back: every end of the
	// publication is told about, and only the scenario as a whole knows there is nothing more to wait for.
	/**
	 * The consequences this format is known to have before the server is asked about them: the stop of the
	 * running processes is required by it unconditionally, and the end of a publication for chosen employees
	 * whenever one is in force - and that the editor knows from its own state.
	 */
	const foreseenConsequences = (): Array<string> => (
		diagram.pilot.hasPilot
			? [CONFIRMATION_STOP_RUNNING_PROCESSES, CONFIRMATION_PILOT_STOP]
			: [CONFIRMATION_STOP_RUNNING_PROCESSES]
	);

	return async (): Promise<FullPublishOutcome> => {
		// Asked before the first request and not after its refusal. The code of the stop is required by this
		// format always, so asking afterwards sends the whole graph twice on every publication, and a
		// refusal of the publisher throws away a heavy request that had no chance of going through. The
		// server stays the one who decides: if it asks for a code the editor did not foresee - the state of
		// the pilot is a tab old, say - the loop below shows the second dialog exactly as before.
		let confirmations = foreseenConsequences();

		// The window tells about the stop of the running processes and about nothing else: the end of a
		// publication for chosen employees is silent, though its code goes with the request all the same.
		// So this format asks one and the same question whether such a publication is in force or not.
		const isForeseenConfirmed = await askPublishConfirmation(
			tellableConsequences(confirmations),
			null,
			FULL_CONFIRMATION_DIALOG,
		);
		if (!isForeseenConfirmed)
		{
			return FULL_PUBLISH_OUTCOMES.CANCELLED;
		}

		// The graph of the scheme is the heavy part of the request, and the rounds of confirmations publish
		// the very same one: it is collected once, after the agreement and before the first request.
		const scheme = diagram.buildPublicationData();

		for (;;)
		{
			try
			{
				// eslint-disable-next-line no-await-in-loop
				const isPublished = await diagram.publicFullTemplate({ confirmations, scheme });

				// The outcome is the answer of the store and not the state of the editor read afterwards.
				// Reading the lock here would call a publication that went through a failure whenever
				// something else locked the editor while the request was in flight - opening a version
				// for viewing does exactly that, and it does not ask whether a publication is running.
				if (!isPublished)
				{
					return FULL_PUBLISH_OUTCOMES.FAILED;
				}

				// The scheme is published either way, and the stop of the processes is what may be missing:
				// the server answers whether it managed to schedule the background job. Reporting the
				// ordinary success then would send the author away believing the processes of the previous
				// scheme are being stopped, while they keep running and nothing else says so.
				if (!diagram.isTerminationScheduled)
				{
					UI.Notification.Center.notify({
						content: Loc.getMessage(
							'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_TERMINATION_NOT_SCHEDULED',
						) ?? '',
						autoHideDelay: 5000,
					});

					return FULL_PUBLISH_OUTCOMES.TERMINATION_NOT_SCHEDULED;
				}

				// The stop has only begun, so what is told about is the publication itself - the same
				// success every format reports.
				UI.Notification.Center.notify({
					content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_SAVE_SUCCESS') ?? '',
					autoHideDelay: 5000,
				});

				return FULL_PUBLISH_OUTCOMES.PUBLISHED;
			}
			catch (error)
			{
				const required = getMissingConfirmations(error, confirmations);
				if (required.length === 0)
				{
					// A refusal of this publication is read as a refusal of any other one: the mode
					// promotes no pilot version and meets none of the refusals of that path.
					showPublishError(error);

					return FULL_PUBLISH_OUTCOMES.FAILED;
				}

				const tellable = tellableConsequences(required);
				if (tellable.length > 0)
				{
					// eslint-disable-next-line no-await-in-loop
					const isConfirmed = await askPublishConfirmation(
						tellable,
						error,
						FULL_CONFIRMATION_DIALOG,
					);
					if (!isConfirmed)
					{
						return FULL_PUBLISH_OUTCOMES.CANCELLED;
					}
				}

				confirmations = [...confirmations, ...required];
			}
		}
	};
}

function createFullRun(context): Function
{
	const { diagram, toastStore, sendFullPublication, showPublishError, forgetAudienceOfEndedPilot } = context;

	/**
	 * The publication in that format from the click to the answer of the server. The confirmations and
	 * the sending are one publication, so the waiting lock covers all of it: between the rounds a dialog
	 * stands open, and a second start - wherever it comes from - must not begin another one.
	 */
	return async (): Promise<void> => {
		diagram.isPublishing = true;
		LiveAnnouncer.announce(
			Loc.getMessage('BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_STARTED_ANNOUNCE') ?? '',
		);

		// Whatever ends the publication - the answer of the server, the refusal of the publisher or a
		// failure of the editor itself - the wait it began must not be left hanging without a word.
		let outcome = FULL_PUBLISH_OUTCOMES.FAILED;

		try
		{
			toastStore.clearAllOfType(BLOCK_TOAST_TYPES.ACTIVITY_PUBLIC_ERROR);

			outcome = await sendFullPublication();
		}
		catch (error)
		{
			// The publication itself reports every refusal of the server; what reaches this point is a
			// failure of the editor, and the outcome stays the refusal announced below.
			showPublishError(error);
		}
		finally
		{
			diagram.isPublishing = false;
			forgetAudienceOfEndedPilot();
			LiveAnnouncer.announce(Loc.getMessage(outcome.messageId) ?? '', outcome.politeness);
		}
	};
}

export const usePublishTemplate = (props: { readonly: boolean } = { readonly: false }): {
	isPublishing: VueRefValue<boolean>,
	canPublish: VueRefValue<boolean>,
	isPublishInert: VueRefValue<boolean>,
	publishHint: VueRefValue<?HintParams>,
	publishMainVersion: () => ?Promise<void>,
	publishToChosenAudience: () => ?Promise<void>,
	publishStoppingRunning: () => ?Promise<void>,
	publishCurrentMode: () => ?Promise<void>,
	publishTemplate: () => ?Promise<void>,
} => {
	const {
		diagram,
		toastStore,
		isAskingPublication,
		isPublishing,
		canPublish,
		isPublishInert,
		publishHint,
		rememberPublicationInitiator,
		publicationFocusOwner,
		rescuePublicationFocus,
	} = createPublicationState(props);
	const askPublishConfirmation = createPublishConfirmation(publicationFocusOwner, rescuePublicationFocus);
	const { publishMainTemplate, showPublishError } = createMainPublication({
		diagram,
		toastStore,
		isAskingPublication,
		forgetAudienceOfEndedPilot: () => forgetAudienceOfEndedPilot(),
		askPublishConfirmation,
	});

	const sendPilotPublication = createPilotSend({
		diagram,
		askPublishConfirmation,
		showPublishError,
		refreshStoredAudience: () => refreshStoredAudience(),
	});

	const {
		refreshStoredAudience,
		forgetAudienceOfEndedPilot,
		chooseAudience,
		readLivePilotAudience,
	} = createPilotAudienceState(diagram, publicationFocusOwner);

	const { startPublication, startPilotPublication } = createPilotOperations({
		diagram,
		isPublishInert,
		isPublishing,
		rememberPublicationInitiator,
		refreshStoredAudience,
		toastStore,
		sendPilotPublication,
	});

	const publishToChosenAudience = (): ?Promise<void> => startPilotPublication(chooseAudience);

	// The main button repeats the publication of the pilot that is in force, and its audience is
	// already known: it is not asked for again. Without a live pilot there is nothing to repeat, so
	// the choice opens and the button does the same as the item of the menu.
	const publishUserTemplate = (): ?Promise<void> => (
		diagram.pilot.hasPilot
			? startPilotPublication(readLivePilotAudience)
			: publishToChosenAudience()
	);

	const sendFullPublication = createFullSend({ diagram, askPublishConfirmation, showPublishError });
	const runFullPublication = createFullRun({
		diagram,
		toastStore,
		sendFullPublication,
		showPublishError,
		forgetAudienceOfEndedPilot,
	});

	// The publication of the common version: the scheme goes to the new processes, and the ones started
	// before it keep running on the version they began with.
	const publishMainVersion = (): ?Promise<void> => startPublication(publishMainTemplate);

	// The publication that stops the processes started before it.
	const publishStoppingRunning = (): ?Promise<void> => startPublication(runFullPublication);

	// A running publication keeps the button waiting, and the waiting of the platform button is a
	// look and nothing more: the click of it still reaches here. The wait covers a whole scenario -
	// the choice of the audience and the confirmations included - so that click, in whatever mode
	// the button is, must neither begin a second publication nor end the wait of the running one.
	const publishCurrentMode = (): ?Promise<void> => ({
		[TEMPLATE_PUBLISH_STATUSES.MAIN]: publishMainVersion,
		[TEMPLATE_PUBLISH_STATUSES.USER]: publishUserTemplate,
		[TEMPLATE_PUBLISH_STATUSES.FULL]: publishStoppingRunning,
	})[diagram.templatePublishStatus]();

	return {
		isPublishing,
		canPublish,
		// Every surface that offers publication has to be able to show the refusal: the scenario answers a
		// click made under a write lock by doing nothing at all, and a live-looking button that does nothing
		// is worse than a disabled one.
		isPublishInert,
		publishHint,
		publishMainVersion,
		publishToChosenAudience,
		publishStoppingRunning,
		publishCurrentMode,
		// The former name of the same scenario: the surfaces that still call it - the main half of the split
		// button and the bar of a restored version - move to publishCurrentMode() together with the button.
		publishTemplate: publishCurrentMode,
	};
};
