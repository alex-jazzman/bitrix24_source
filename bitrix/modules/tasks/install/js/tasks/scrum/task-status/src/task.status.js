import { Dom, Event, Type, Loc, Runtime, Text } from 'main.core';

import { FocusNavigator, InteractivityChecker, LiveAnnouncer } from 'ui.a11y';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { UI } from 'ui.notification';

import { Dod, getMessageBoxPopupSize } from 'tasks.scrum.dod';

import { RequestSender } from './request.sender';

import './task.status.css';

type StableFocusRef = {
	ownerDocument: Document,
	scopeSelector: string,
	targetSelector: string,
	boundary?: HTMLElement | null,
}

type InitiatorSnapshot = {
	node: HTMLElement | null,
	stableRef: StableFocusRef | null,
	fallbackRef: StableFocusRef | null,
}

type FocusRefs = {
	stableRef: StableFocusRef | null,
	fallbackRef: StableFocusRef | null,
}

type State = {
	taskId: number,
	action: 'complete' | 'renew',
	groupId?: number,
	parentTaskId?: number,
	performActionOnParentTask?: boolean,
	completeWithChecklist?: boolean,
	initiator?: HTMLElement | null,
	initiatorPath?: Array<HTMLElement>,
}

type Task = {
	name: string,
	checkListCompletionSnapshot?: Object | null,
}

type DialogTestIds = {
	dialog: string,
	title: string,
	message: string,
	closeButton: string,
	okButton: string,
	cancelButton?: string,
}

// The outcome of one operation. `TaskStatus.actions` is a public contract shared with consumers,
// so its `skip` covers several outcomes at once and cannot say which of them has to be announced.
// `noChange` and `failed` are recorded and not announced: a server that refuses without errors says
// nothing to a screen reader today, and whether it should is an open product question.
const Outcome = Object.freeze({
	complete: 'complete',
	renew: 'renew',
	proceed: 'proceed',
	cancelled: 'cancelled',
	noChange: 'noChange',
	failed: 'failed',
});

// A focus reference is built from ids and stable surface, task and action attributes only.
const STABLE_ATTRIBUTE_VALUE = /^[\w.:-]+$/;

// main.ui.grid gives the action control of a row no identifier of its own, so the class it is
// rendered with is the only stable handle of the row action the grid contract offers. The legacy
// task list keeps a copy of this selector in an extension of its own (BX.Tasks.GridActions):
// a rename in main.ui.grid has to be answered in both places.
const GRID_ROW_ACTION_SELECTOR = '.main-grid-row-action-button';

// One task can be on the screen twice — a list under an open card, two grids side by side — and a
// selector alone answers with whichever of them comes first in the document. These are the surfaces
// an operation starts on, and the reference of the initiator is resolved inside its own one.
const SURFACE_BOUNDARY_SELECTOR = '.main-grid-container, [data-task-full][data-task-id]';

// main.popup builds the title bar and the close icon of a window on its own and names neither of
// them, so the classes they are rendered with are the only handles the popup contract offers.
const DIALOG_TITLE_SELECTOR = '.popup-window-titlebar';
const DIALOG_CLOSE_ICON_SELECTOR = '.popup-window-close-icon';

const TestId = Object.freeze({
	confirm: Object.freeze({
		dialog: 'tasks-scrum-task-status-confirm-dialog',
		title: 'tasks-scrum-task-status-confirm-title',
		message: 'tasks-scrum-task-status-confirm-message',
		closeButton: 'tasks-scrum-task-status-confirm-close-btn',
		okButton: 'tasks-scrum-task-status-confirm-ok-btn',
		cancelButton: 'tasks-scrum-task-status-confirm-cancel-btn',
	}),
	error: Object.freeze({
		dialog: 'tasks-scrum-task-status-error-dialog',
		title: 'tasks-scrum-task-status-error-title',
		message: 'tasks-scrum-task-status-error-message',
		closeButton: 'tasks-scrum-task-status-error-close-btn',
		okButton: 'tasks-scrum-task-status-error-ok-btn',
	}),
});

let errorDialogSequence = 0;
let confirmDialogSequence = 0;

function getStableAttribute(node: HTMLElement, name: string): ?string
{
	const value = node.getAttribute(name);

	return Type.isStringFilled(value) && STABLE_ATTRIBUTE_VALUE.test(value) ? value : null;
}

/**
 * The window is assembled by MessageBox and main.popup, so its own parts get their names here:
 * the container of the dialog, the title, the close icon and the buttons. A window without a
 * cancel button leaves that name unset.
 */
function markDialog(messageBox: MessageBox, testIds: DialogTestIds)
{
	const container = messageBox.getPopupWindow().getPopupContainer();
	const closeIcon = container.querySelector(DIALOG_CLOSE_ICON_SELECTOR);

	Dom.attr(container, 'data-testid', testIds.dialog);
	Dom.attr(container.querySelector(DIALOG_TITLE_SELECTOR), 'data-testid', testIds.title);
	Dom.attr(closeIcon, 'data-testid', testIds.closeButton);
	// main.popup names its close icon in English and only in English, so the window that owns the
	// icon gives it a name in the language of the interface.
	Dom.attr(closeIcon, 'aria-label', Loc.getMessage('TST_DIALOG_CLOSE_ARIA'));

	messageBox.getOkButton().setDataSet({ testid: testIds.okButton });

	if (testIds.cancelButton)
	{
		messageBox.getCancelButton().setDataSet({ testid: testIds.cancelButton });
	}
}

export class TaskStatus
{
	static actions = {
		complete: 'complete',
		renew: 'renew',
		proceed: 'proceed',
		skip: 'skip',
		alreadyCompleted: 'alreadyCompleted',
	};

	constructor(state: State)
	{
		this.setState(state);

		this.requestSender = new RequestSender();

		// One snapshot per operation, taken before the first asynchronous boundary and used by the
		// whole nested cycle. An explicit null delegates the external focus return to the caller.
		this.ownsFocusReturn = state.initiator !== null;
		this.initiatorSnapshot = this.captureInitiator(state.initiator, state.initiatorPath);

		this.outcome = null;
		this.announcedOutcomes = new Set();
		this.escapeWait = null;
	}

	setState(state: State)
	{
		this.taskId = parseInt(state.taskId, 10);
		this.action = (
			state.action === TaskStatus.actions.complete
				? TaskStatus.actions.complete
				: TaskStatus.actions.renew
		);
		this.groupId = Type.isUndefined(state.groupId) ? 0 : parseInt(state.groupId, 10);
		this.parentTaskId = Type.isUndefined(state.parentTaskId) ? 0 : parseInt(state.parentTaskId, 10);
		this.performActionOnParentTask = (
			Type.isUndefined(state.performActionOnParentTask)
				? false
				: state.performActionOnParentTask
		);
		this.completeWithChecklist = state.completeWithChecklist === true;
	}

	updateState(): Promise
	{
		return this.requestSender.getData({
			taskId: this.taskId,
		})
			.then((response) => {
				this.setState(
					{
						action: this.action,
						groupId: this.groupId,
						parentTaskId: this.parentTaskId,
						performActionOnParentTask: this.performActionOnParentTask,
						...response.data,
						completeWithChecklist: this.completeWithChecklist,
					},
				);
			})
		;
	}

	update(): Promise
	{
		return this.requestSender.needUpdateTask({
			taskId: this.parentTaskId,
			action: this.action,
		})
			.then((response) => response.data === true)
			.then((needUpdate: boolean) => {
				if (!needUpdate)
				{
					this.outcome = Outcome.noChange;

					return TaskStatus.actions.skip;
				}

				return this.#showParentTaskMessage();
			})
			.then((response) => {
				if (response === TaskStatus.actions.alreadyCompleted)
				{
					if (this.performActionOnParentTask)
					{
						UI.Notification.Center.notify({
							content: Loc.getMessage('TST_PARENT_COMPLETE_NOTIFY'),
							announce: false,
						});
					}

					return TaskStatus.actions.complete;
				}

				if (response === TaskStatus.actions.complete)
				{
					return this.completeParentTask(this.parentTaskId)
						.then((isCompleted) => {
							if (!isCompleted)
							{
								this.outcome = Outcome.noChange;

								return TaskStatus.actions.skip;
							}

							if (this.performActionOnParentTask)
							{
								UI.Notification.Center.notify({
									content: Loc.getMessage('TST_PARENT_COMPLETE_NOTIFY'),
									announce: false,
								});
							}

							return response;
						})
					;
				}

				if (this.performActionOnParentTask)
				{
					switch (response)
					{
						case TaskStatus.actions.renew:
							return this.renewTask(this.parentTaskId)
								.then(() => {
									UI.Notification.Center.notify({
										content: Loc.getMessage('TST_PARENT_RENEW_NOTIFY'),
										announce: false,
									});

									return response;
								})
							;
						case TaskStatus.actions.proceed:
							UI.Notification.Center.notify({
								content: Loc.getMessage('TST_PARENT_PROCEED_NOTIFY'),
								announce: false,
							});

							return response;
						case TaskStatus.actions.skip:
							return response;
						default:
							break;
					}
				}

				return this.performActionOnParentTask ? undefined : response;
			})
			.then((response) => {
				this.announceOutcome(response);

				return response;
			})
			.catch((response) => {
				this.outcome = Outcome.failed;

				return this.showErrorAlert(response);
			})
		;
	}

	#showParentTaskMessage(): Promise
	{
		const request = {
			groupId: this.groupId,
			taskIds: [this.parentTaskId, this.taskId],
		};
		if (this.action === TaskStatus.actions.complete)
		{
			request.checkListTaskId = this.parentTaskId;
		}

		return this.requestSender.getTasks(request)
			.then((response) => {
				const tasks = response.data;

				return this.showMessage(tasks[this.parentTaskId], tasks[this.taskId]);
			})
		;
	}

	isParentScrumTask(taskId?: number): Promise
	{
		const parentTaskId = Type.isUndefined(taskId) ? this.parentTaskId : taskId;
		if (!parentTaskId)
		{
			return new Promise((resolve) => {
				resolve(false);
			});
		}

		return this.requestSender.isParentScrumTask({
			groupId: this.groupId,
			taskId: parentTaskId,
		})
			.then((response) => response.data === true)
		;
	}

	showMessage(parentTask: Task, task: Task): Promise
	{
		const isCompleteAction = (this.action === TaskStatus.actions.complete);
		const hasCheckListCompletionSnapshot = (
			!Type.isUndefined(parentTask.checkListCompletionSnapshot)
			&& parentTask.checkListCompletionSnapshot !== null
		);
		if (isCompleteAction && hasCheckListCompletionSnapshot)
		{
			return this.showCheckListCompletionPrompt(parentTask);
		}

		return this.showConfirmMessage(parentTask, task);
	}

	showConfirmMessage(parentTask: Task, task: Task): Promise
	{
		return new Promise((resolve, reject) => {
			const isCompleteAction = (this.action === TaskStatus.actions.complete);
			const title = (
				isCompleteAction
					? Loc.getMessage('TST_PARENT_COMPLETE_TITLE')
					: Loc.getMessage('TST_PARENT_RENEW_TITLE')
			);

			// The question carries the whole context of the decision while the initial focus goes
			// straight to a button, so the window points at it as its own description.
			const description = this.#createConfirmDescription(parentTask, task);

			// Escape, the close icon and both button handlers end the operation, so the first of
			// them wins and the promise settles exactly once.
			let settled = false;
			const settleOnce = (settle: () => void) => {
				if (settled)
				{
					return;
				}

				settled = true;
				settle();
			};

			let messageBox = null;

			messageBox = new MessageBox({
				useAirDesign: true,
				title,
				message: description,
				buttons: MessageBoxButtons.OK_CANCEL,
				// The title adds a visible line and a close icon; the buttons keep their former size.
				mediumButtonSize: false,
				okCaption: isCompleteAction
					? Loc.getMessage('TST_PARENT_COMPLETE_OK_CAPTION')
					: Loc.getMessage('TST_PARENT_RENEW_OK_CAPTION'),
				cancelCaption: isCompleteAction
					? Loc.getMessage('TST_PARENT_PROCEED_CAPTION')
					: Loc.getMessage('TST_PARENT_RENEW_CANCEL_CAPTION'),
				popupOptions: {
					...this.getDialogPopupOptions(title, () => messageBox.getOkButton().getContainer()),
					ariaDescribedBy: description.id,
				},
				onOk: () => {
					if (!isCompleteAction)
					{
						settleOnce(() => {
							messageBox.close();

							resolve(TaskStatus.actions.renew);
						});

						return;
					}

					const okButton = messageBox.getOkButton();
					const unmuteEscape = this.muteEscape(messageBox.getPopupWindow());

					this.showDodConfirmation(this.parentTaskId, okButton.getContainer())
						.finally(unmuteEscape)
						.then((confirmed) => {
							if (!confirmed)
							{
								// The close icon of the window stays clickable while the panel is
								// open, and a window closed that way has already told the outcome of
								// the cycle. A refusal announced after it would contradict that and
								// would send the focus to a button gone with the window.
								if (!settled)
								{
									this.handleDodRefusal(okButton);
								}

								return;
							}

							settleOnce(() => {
								messageBox.close();

								resolve(TaskStatus.actions.complete);
							});
						})
						.catch((error) => {
							settleOnce(() => {
								messageBox.close();

								reject(error);
							});
						})
					;
				},
				onCancel: () => {
					settleOnce(() => {
						messageBox.close();

						if (isCompleteAction)
						{
							this.proceedParentTask(this.parentTaskId)
								.then(() => {
									resolve(TaskStatus.actions.proceed);
								})
								.catch((error) => {
									reject(error);
								})
							;

							return;
						}

						this.outcome = Outcome.cancelled;

						resolve(TaskStatus.actions.skip);
					});
				},
			});

			this.showDialog(messageBox, TestId.confirm, () => {
				settleOnce(() => {
					this.outcome = Outcome.cancelled;

					resolve(TaskStatus.actions.skip);
				});
			});
		});
	}

	#createConfirmDescription(parentTask: Task, task: Task): HTMLElement
	{
		confirmDialogSequence++;

		return Dom.create('div', {
			attrs: {
				class: 'tasks-scrum-task-status__description',
				id: `tasks-scrum-task-status-confirm-${confirmDialogSequence}`,
				'data-testid': TestId.confirm.message,
			},
			html: this.getConfirmMessage(parentTask, task),
		});
	}

	getConfirmMessage(parentTask: Task, task: Task): string
	{
		return this.action === TaskStatus.actions.complete
			? Loc.getMessage('TST_PARENT_COMPLETE_MESSAGE')
				.replaceAll('#name#', Text.encode(parentTask.name))
			: Loc.getMessage('TST_PARENT_RENEW_MESSAGE')
				.replace('#name#', Text.encode(parentTask.name))
				.replace('#sub-name#', Text.encode(task.name))
		;
	}

	/**
	 * While the nested Definition of Done is open, Escape belongs to the panel alone: the slider
	 * closes on keydown and the popup on keyup, so a single press would take both and the reader
	 * would hear two opposite outcomes of one gesture. The window stays deaf until the panel is
	 * done with it and hears Escape again from the next key press, never from the keyup of the
	 * press that closed the panel.
	 */
	muteEscape(popup: Object): () => void
	{
		const ownerDocument = popup.getPopupContainer().ownerDocument;
		const restore = () => {
			this.stopWaitingForEscape();
			if (!popup.isDestroyed())
			{
				popup.setClosingByEsc(true);
			}
		};

		// The window opens the panel as many times as the reader asks for it, and a wait left from
		// an earlier panel must not turn the key back on over the next one.
		this.stopWaitingForEscape();
		popup.setClosingByEsc(false);

		return () => {
			// The window can go before the panel does, and then there is no key left to give back.
			// The wait is armed, and its removal subscribed, only while the window is still there.
			if (!popup.isShown())
			{
				this.stopWaitingForEscape();

				return;
			}

			this.escapeWait = { ownerDocument, restore };
			Event.bind(ownerDocument, 'keydown', restore, true);
			popup.subscribeOnce('onAfterClose', () => this.stopWaitingForEscape());
		};
	}

	stopWaitingForEscape()
	{
		if (!this.escapeWait)
		{
			return;
		}

		Event.unbind(this.escapeWait.ownerDocument, 'keydown', this.escapeWait.restore, true);
		this.escapeWait = null;
	}

	handleDodRefusal(okButton: Object)
	{
		// The dialog stays open: unlock the button, focus it and only then announce the refusal.
		okButton.setDisabled(false);
		okButton.getContainer().focus();

		LiveAnnouncer.announce(Loc.getMessage('TST_PARENT_DOD_REJECT_ANNOUNCE'), 'assertive');
	}

	async showCheckListCompletionPrompt(parentTask: Task): Promise<string>
	{
		const { checkListCompletionPromptRunner, CompletionStates } = await Runtime.loadExtension(
			'tasks.v2.lib.check-list-completion-prompt',
		);
		const complete = () => this.completeTask(this.parentTaskId, true)
			.then((response) => (response.data === true ? null : response))
		;
		const completeAsIs = () => this.completeTask(this.parentTaskId, false)
			.then((response) => (response.data === true ? null : response))
		;
		const result = await checkListCompletionPromptRunner.run(
			parentTask.checkListCompletionSnapshot,
			{
				complete,
				completeWithChecklist: complete,
				completeAsIs,
			},
			{
				presentation: {
					title: Loc.getMessage(
						'TST_PARENT_CHECKLIST_COMPLETE_TITLE',
						{ '#name#': parentTask.name },
					),
					titleLink: {
						text: parentTask.name,
						onClick: () => {
							void this.openTaskCard(this.parentTaskId);
						},
					},
					subtitle: Loc.getMessage('TST_PARENT_CHECKLIST_COMPLETE_SUBTITLE'),
					returnButtonText: Loc.getMessage('TST_PARENT_CHECKLIST_CONTINUE_BUTTON'),
				},
				beforeComplete: () => this.showDodConfirmation(
					this.parentTaskId,
					FocusNavigator.getActiveElement(),
				),
			},
		);

		if (result.state === CompletionStates.Failed)
		{
			throw result.error;
		}

		if (
			result.state === CompletionStates.Cancelled
			|| result.state === CompletionStates.Returned
		)
		{
			this.outcome = Outcome.cancelled;

			return TaskStatus.actions.skip;
		}

		return TaskStatus.actions.alreadyCompleted;
	}

	async openTaskCard(taskId: number): Promise<void>
	{
		const { TaskCard } = await Runtime.loadExtension('tasks.v2.application.task-card');

		TaskCard.showFullCard({ taskId });
	}

	showDod(taskId: number): Promise
	{
		return this.showDodDialog(taskId);
	}

	showDodConfirmation(taskId: number, initiator?: HTMLElement): Promise<boolean>
	{
		return this.showDodDialog(taskId, true, initiator).then(
			() => true,
			(error) => {
				if (Type.isUndefined(error))
				{
					return false;
				}

				throw error;
			},
		);
	}

	showDodDialog(taskId: number, skipErrorAlert: boolean = false, initiator?: HTMLElement): Promise
	{
		return new Promise((resolve, reject) => {
			const dod = new Dod({
				taskId,
				groupId: this.groupId,
				skipErrorAlert,
				// The operation snapshot is the external initiator, the control that opened the
				// nested dialog is the direct one.
				initiator: this.resolveInitiator(),
			});

			dod.subscribe('resolve', () => resolve());
			dod.subscribe('reject', () => reject());

			dod.isNecessary()
				.then((isNecessary) => {
					if (isNecessary)
					{
						dod.showList(initiator);
					}
					else
					{
						resolve();
					}
				})
				.catch(reject)
			;
		});
	}

	async completeParentTask(taskId: number): Promise<boolean>
	{
		const response = await this.completeTask(taskId, true);

		return response.data === true;
	}

	completeTask(taskId: number, completeWithChecklist: boolean = false): Promise
	{
		const data = {
			groupId: this.groupId,
			taskId,
		};
		// The request is form-encoded: a false flag would arrive as the string "false" and read as true.
		if (completeWithChecklist)
		{
			data.completeWithChecklist = true;
		}

		return this.requestSender.completeTask(data);
	}

	renewTask(taskId: number): Promise
	{
		return this.requestSender.renewTask({
			groupId: this.groupId,
			taskId,
		});
	}

	proceedParentTask(taskId: number): Promise
	{
		return this.requestSender.proceedParentTask({
			groupId: this.groupId,
			taskId,
		});
	}

	showErrorAlert(response: Object, alertTitle?: string)
	{
		const error = this.requestSender.normalizeError(response, alertTitle);
		if (!error)
		{
			return;
		}

		this.showErrorMessage(error.message, error.title);
	}

	showErrorMessage(message: string, title: string)
	{
		errorDialogSequence++;

		const descriptionId = `tasks-scrum-task-status-error-${errorDialogSequence}`;
		// The alertdialog is the only owner of this text, so it is not repeated in the live region.
		const description = Dom.create('div', {
			attrs: {
				class: 'tasks-scrum-task-status__description',
				id: descriptionId,
				'data-testid': TestId.error.message,
			},
			text: message,
		});

		let messageBox = null;

		messageBox = new MessageBox({
			useAirDesign: true,
			title,
			message: description,
			buttons: MessageBoxButtons.OK,
			mediumButtonSize: false,
			popupOptions: {
				...this.getDialogPopupOptions(title, () => messageBox.getOkButton().getContainer()),
				role: 'alertdialog',
				ariaDescribedBy: descriptionId,
			},
		});

		this.showDialog(messageBox, TestId.error);
	}

	getDialogPopupOptions(ariaLabel: string, getInitialFocus: () => ?HTMLElement): Object
	{
		return {
			...getMessageBoxPopupSize(),
			closeByEsc: true,
			ariaLabel,
			focusTrap: {
				looped: true,
				// The built-in return is off: after the close the focus belongs to returnFocus().
				restoreFocus: false,
				initialFocus: getInitialFocus,
			},
		};
	}

	showDialog(messageBox: MessageBox, testIds: DialogTestIds, onAfterClose?: () => void)
	{
		const popup = messageBox.getPopupWindow();
		const dialogEntryFocus = FocusNavigator.getActiveElement();

		markDialog(messageBox, testIds);

		popup.subscribeOnce('onAfterClose', () => {
			this.returnFocus(popup.getPopupContainer(), dialogEntryFocus);

			onAfterClose?.();
		});

		messageBox.show();
	}

	returnFocus(dialog: HTMLElement, dialogEntryFocus: ?HTMLElement)
	{
		if (!this.ownsFocusReturn)
		{
			return;
		}

		// The dialogs disable the built-in return, so a live focus outside the closed dialog was
		// claimed by the user or by another owner and is not taken away.
		const activeElement = FocusNavigator.getActiveElement(dialog);
		if (!FocusNavigator.isFocusLost(dialog) && !dialog.contains(activeElement))
		{
			return;
		}

		// The fallback target of the surface goes before the element that held the focus when the
		// dialog opened: the first one is named by the contract, the second is whatever the entrance
		// happened to be, down to a foreign container of the surface around the operation.
		const target = this.getFocusTarget([
			this.initiatorSnapshot.node,
			this.resolveFocusRef(this.initiatorSnapshot.stableRef),
			this.resolveFocusRef(this.initiatorSnapshot.fallbackRef),
			dialogEntryFocus,
		]);

		target?.focus();
	}

	announceOutcome(action: ?string)
	{
		switch (action)
		{
			case TaskStatus.actions.complete:
				this.announceOnce(Outcome.complete, Loc.getMessage('TST_PARENT_COMPLETE_NOTIFY'));
				break;

			case TaskStatus.actions.renew:
				this.announceOnce(Outcome.renew, Loc.getMessage('TST_PARENT_RENEW_NOTIFY'));
				break;

			case TaskStatus.actions.proceed:
				this.announceOnce(Outcome.proceed, Loc.getMessage('TST_PARENT_PROCEED_NOTIFY'));
				break;

			case TaskStatus.actions.skip:
				// `skip` carries several outcomes: only an explicit refusal is announced.
				if (this.outcome === Outcome.cancelled)
				{
					this.announceOnce(
						Outcome.cancelled,
						Loc.getMessage('TST_PARENT_CANCEL_ANNOUNCE'),
						'assertive',
					);
				}
				break;

			default:
				break;
		}
	}

	announceOnce(outcome: string, message: string, politeness: string = 'polite')
	{
		if (this.announcedOutcomes.has(outcome))
		{
			return;
		}

		this.announcedOutcomes.add(outcome);

		LiveAnnouncer.announce(message, politeness);
	}

	/**
	 * The contract of initiatorPath, for every surface that passes it: the ancestors of the
	 * initiator ordered from its direct parent upwards, read synchronously with the initiator
	 * itself and before the first await of the operation. A surface that starts the operation
	 * before this extension is loaded has to pass it, because by the time the snapshot is taken
	 * its own node can already be detached, and a detached node has no ancestors left to walk.
	 * A surface that creates TaskStatus synchronously passes nothing.
	 */
	captureInitiator(initiator?: HTMLElement | null, initiatorPath?: Array<HTMLElement>): InitiatorSnapshot
	{
		const node = Type.isUndefined(initiator) ? FocusNavigator.getActiveElement() : initiator;
		if (!Type.isElementNode(node) || node === node.ownerDocument.body)
		{
			return { node: null, stableRef: null, fallbackRef: null };
		}

		const path = [node, ...(Type.isArray(initiatorPath) ? initiatorPath : [])];

		return {
			node,
			...this.captureFocusRefs(path),
		};
	}

	captureFocusRefs(path: Array<HTMLElement>): FocusRefs
	{
		const refs = (
			this.captureStageChipRefs(path)
			|| this.captureFullCardRefs(path)
			|| this.captureGridRowRefs(path)
			|| this.captureTaskLineRefs(path)
			|| { stableRef: null, fallbackRef: null }
		);
		const boundary = this.closestInPath(path, SURFACE_BOUNDARY_SELECTOR);

		return {
			stableRef: this.boundRef(refs.stableRef, boundary),
			fallbackRef: this.boundRef(refs.fallbackRef, boundary),
		};
	}

	boundRef(ref: ?StableFocusRef, boundary: ?HTMLElement): ?StableFocusRef
	{
		return ref ? { ...ref, boundary } : null;
	}

	captureStageChipRefs(path: Array<HTMLElement>): ?FocusRefs
	{
		const [node] = path;
		const chip = this.closestInPath(path, '[data-task-id][data-task-field-id="stageId"]');
		const taskId = chip ? getStableAttribute(chip, 'data-task-id') : null;
		if (!taskId)
		{
			return null;
		}

		// The chip is found again by its own attributes: the header menu is not its fallback.
		const selector = `[data-task-id="${taskId}"][data-task-field-id="stageId"]`;
		const ref = this.createFocusRef(node, selector, selector);

		return { stableRef: ref, fallbackRef: ref };
	}

	captureFullCardRefs(path: Array<HTMLElement>): ?FocusRefs
	{
		const [node] = path;
		const card = this.closestInPath(path, '[data-task-full][data-task-id]');
		const taskId = card ? getStableAttribute(card, 'data-task-id') : null;
		if (!taskId)
		{
			return null;
		}

		const scopeSelector = `[data-task-full][data-task-id="${taskId}"]`;
		const targetSelector = this.getActionSelector(path);

		return {
			stableRef: targetSelector ? this.createFocusRef(node, scopeSelector, targetSelector) : null,
			fallbackRef: this.createFocusRef(
				node,
				scopeSelector,
				'[data-testid="task-full-card-header-menu-btn"]',
			),
		};
	}

	captureGridRowRefs(path: Array<HTMLElement>): ?FocusRefs
	{
		const [node] = path;
		const row = this.closestInPath(path, 'tr[data-id]');
		const rowId = row ? getStableAttribute(row, 'data-id') : null;
		if (!rowId)
		{
			return null;
		}

		const scopeSelector = `tr[data-id="${rowId}"]`;
		// The action menu of the row is opened by a control the grid leaves nameless, so its own
		// selector answers first: the generic one would climb past it to an identifier of the
		// page around the grid.
		const targetSelector = this.closestInPath(path, GRID_ROW_ACTION_SELECTOR)
			? GRID_ROW_ACTION_SELECTOR
			: this.getActionSelector(path)
		;

		return {
			stableRef: targetSelector ? this.createFocusRef(node, scopeSelector, targetSelector) : null,
			// The row keeps its own policy: the nearest surviving control of the same row.
			fallbackRef: this.createFocusRef(node, scopeSelector, FocusNavigator.FOCUSABLE_SELECTOR),
		};
	}

	captureTaskLineRefs(path: Array<HTMLElement>): ?FocusRefs
	{
		const [node] = path;
		if (!this.taskId)
		{
			return null;
		}

		// A row menu item lives in a popup outside its row, so the trigger is linked by the task id
		// and serves as both the bounded scope and the target.
		const selector = `button[data-testid="task-line-menu-btn"][data-task-id="${this.taskId}"]`;
		if (!this.closestInPath(path, selector) && !node.ownerDocument.querySelector(selector))
		{
			return null;
		}

		const ref = this.createFocusRef(node, selector, selector);

		return { stableRef: ref, fallbackRef: ref };
	}

	getActionSelector(path: Array<HTMLElement>): ?string
	{
		const action = this.closestInPath(path, '[data-task-button-id], [data-testid], [id]');
		if (!action)
		{
			return null;
		}

		const buttonId = getStableAttribute(action, 'data-task-button-id');
		if (buttonId)
		{
			return `[data-task-button-id="${buttonId}"]`;
		}

		const testId = getStableAttribute(action, 'data-testid');
		if (testId)
		{
			return `[data-testid="${testId}"]`;
		}

		const id = getStableAttribute(action, 'id');

		return id ? `[id="${id}"]` : null;
	}

	// The live ancestors of a connected node are the truth; a node that has already left the
	// document is described by the path its own surface recorded.
	closestInPath(path: Array<HTMLElement>, selector: string): ?HTMLElement
	{
		const [node] = path;

		return (
			node.isConnected
				? node.closest(selector)
				: path.find((element) => Type.isElementNode(element) && element.matches(selector)) || null
		);
	}

	createFocusRef(node: HTMLElement, scopeSelector: string, targetSelector: string): StableFocusRef
	{
		return {
			ownerDocument: node.ownerDocument,
			scopeSelector,
			targetSelector,
		};
	}

	resolveFocusRef(ref: ?StableFocusRef): ?HTMLElement
	{
		if (!ref)
		{
			return null;
		}

		// A surface that has left the document answers nothing: the reference belongs to it, and
		// the same selector elsewhere on the page names another view of the same task.
		const root = ref.boundary ?? ref.ownerDocument;
		if (root !== ref.ownerDocument && !root.isConnected)
		{
			return null;
		}

		const scope = root.matches?.(ref.scopeSelector) ? root : root.querySelector(ref.scopeSelector);
		if (!scope)
		{
			return null;
		}

		return scope.matches(ref.targetSelector) ? scope : scope.querySelector(ref.targetSelector);
	}

	resolveInitiator(): ?HTMLElement
	{
		// The nested dialog opens while this one still isolates the outside, so the reference is
		// handed over by connection alone; its owner checks focusability when it focuses it.
		return [
			this.initiatorSnapshot.node,
			this.resolveFocusRef(this.initiatorSnapshot.stableRef),
			this.resolveFocusRef(this.initiatorSnapshot.fallbackRef),
		].find((candidate) => this.isReturnCandidate(candidate)) || null;
	}

	getFocusTarget(candidates: Array<?HTMLElement>): ?HTMLElement
	{
		return candidates.find((candidate) => this.isFocusTarget(candidate)) || null;
	}

	isFocusTarget(node: ?HTMLElement): boolean
	{
		return this.isReturnCandidate(node) && InteractivityChecker.isFocusable(node);
	}

	isReturnCandidate(node: ?HTMLElement): boolean
	{
		return Type.isElementNode(node) && node !== node.ownerDocument.body && node.isConnected;
	}
}
