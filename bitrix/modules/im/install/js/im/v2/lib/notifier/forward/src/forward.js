import 'ui.notification';
// Only for the stylesheet of the messenger spinner shown while the messages are being sent.
import 'im.v2.component.elements.loader';
import { Dom, Event, Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import { showFailedRecipientsPopup } from './failed-recipients-popup';
import { getReasonText } from './reasons';

import './forward.css';

type Balloon = {
	getContainer: () => HTMLElement,
	deactivateAutoHide: () => void,
	activateAutoHide: () => void,
	setAutoHide: (autoHide: boolean) => void,
};

type ForwardRecipientResult = {
	dialogId: string,
	dialogTitle: string,
	state: string,
	displayReason?: string,
};

type ForwardOperationResult = {
	totalRecipients: number,
	successfulRecipients: number,
	hasRetryableDeliveries: boolean,
	recipients: ForwardRecipientResult[],
};

type ShowResultParams = {
	operationId: string,
	result: ForwardOperationResult,
	retry?: () => Promise<ForwardOperationResult>,
};

type ShowProgressParams = {
	operationId: string,
	recipientCount: number,
};

const AUTO_HIDE_DELAY = 8000;
// The auto hide of a balloon is decided in one place, so a retry asks it again once the result is in.
const autoHideUpdaters: WeakMap<HTMLElement, () => void> = new WeakMap();
// The toast stays clickable over the dialog overlay, so the toast that has its dialog open does not open one more.
const toastsWithOpenDialog: WeakSet<HTMLElement> = new WeakSet();
const latestResults: WeakMap<HTMLElement, ForwardOperationResult> = new WeakMap();
const popupResultUpdaters: WeakMap<HTMLElement, (result: ForwardOperationResult) => void> = new WeakMap();

const createElement = (tagName: string, className?: string, text?: string): HTMLElement => {
	const element = document.createElement(tagName);
	if (className)
	{
		element.className = className;
	}

	if (text)
	{
		element.textContent = text;
	}

	return element;
};

// The messenger spinner is drawn by its stylesheet alone, so the toast built of plain nodes reuses its markup.
const createSpinner = (): HTMLElement => {
	const spinner = createElement(
		'span',
		'bx-im-elements-spinner__container bx-im-elements-spinner__scope bx-im-notifier-forward-result__spinner',
	);
	spinner.setAttribute('aria-hidden', 'true');
	spinner.append(createElement('span', 'bx-im-elements-spinner__spinner --size-xxs --color-white'));

	return spinner;
};

const setProgressSummary = (summary: HTMLElement, text: string): void => {
	Dom.clean(summary);
	// The spinner follows the text, so the text keeps its place when the result replaces the progress.
	summary.append(document.createTextNode(text), createSpinner());
	Dom.addClass(summary, '--progress');
};

const getSummary = (result: ForwardOperationResult): string => {
	const phrase = result.successfulRecipients === result.totalRecipients
		? 'IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_SENT_ALL'
		: 'IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_SENT_PARTIAL';

	return Loc.getMessage(phrase, {
		'#SUCCESS_COUNT#': result.successfulRecipients,
		'#COUNT#': result.totalRecipients,
	});
};

const attachInteractionPause = (balloon: Balloon): void => {
	const container = balloon.getContainer();
	if (autoHideUpdaters.has(container))
	{
		return;
	}

	let isPointerInside = false;
	let isFocusInside = container.contains(document.activeElement);
	const updateAutoHide = () => {
		// A retry has no fixed duration, and a balloon hidden before its result would leave the user guessing.
		const isRetrying = Boolean(container.querySelector('[aria-busy="true"]'));
		if (isPointerInside || isFocusInside || isRetrying)
		{
			balloon.deactivateAutoHide();

			return;
		}

		balloon.activateAutoHide();
	};

	autoHideUpdaters.set(container, updateAutoHide);

	Event.bind(container, 'mouseenter', () => {
		isPointerInside = true;
		updateAutoHide();
	});
	Event.bind(container, 'mouseleave', () => {
		isPointerInside = false;
		updateAutoHide();
	});
	Event.bind(container, 'focusin', () => {
		isFocusInside = true;
		updateAutoHide();
	});
	Event.bind(container, 'focusout', (event) => {
		isFocusInside = container.contains(event.relatedTarget);
		updateAutoHide();
	});
};

const showProgress = (content: HTMLElement): void => {
	content.setAttribute('data-testid', 'im-forward-result-progress');
	content.setAttribute('aria-busy', 'true');
	const summary = content.querySelector('.bx-im-notifier-forward-result__summary');
	if (summary)
	{
		setProgressSummary(summary, Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_PROGRESS'));
	}
	content.querySelectorAll('button').forEach((button) => {
		const actionButton = button;
		actionButton.disabled = true;
	});
};

const renderFailureDetails = (
	content: HTMLElement,
	params: ShowResultParams,
	failedRecipients: ForwardRecipientResult[],
): void => {
	const { result, retry } = params;
	const reasons = new Set(failedRecipients.map(({ displayReason }) => displayReason));
	const isCommonTotalFailure = result.successfulRecipients === 0 && reasons.size === 1;
	if (isCommonTotalFailure)
	{
		content.append(createElement(
			'p',
			'bx-im-notifier-forward-result__reason',
			getReasonText(failedRecipients[0].displayReason),
		));
	}
	else
	{
		// The list of the undelivered recipients is a dialog of its own in the center of the screen: the
		// toast is too narrow for avatars and reasons, and it hides by itself while the user reads.
		const detailsButton = createElement(
			'button',
			'bx-im-notifier-forward-result__button --secondary',
			Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_DETAILS'),
		);
		detailsButton.setAttribute('type', 'button');
		detailsButton.setAttribute('data-testid', 'im-forward-result-details');
		detailsButton.setAttribute('aria-haspopup', 'dialog');
		Event.bind(detailsButton, 'click', () => {
			if (toastsWithOpenDialog.has(content))
			{
				return;
			}

			toastsWithOpenDialog.add(content);
			const releaseToast = (): void => {
				toastsWithOpenDialog.delete(content);
			};
			showFailedRecipientsPopup({
				result,
				retry,
				onReady: (updateResult: (nextResult: ForwardOperationResult) => void) => {
					popupResultUpdaters.set(content, updateResult);
					const latestResult = latestResults.get(content);
					if (latestResult && latestResult !== result)
					{
						updateResult(latestResult);
					}
				},
				onResult: (nextResult: ForwardOperationResult) => {
					renderResultContent(content, {
						...params,
						result: nextResult,
						retry: nextResult.hasRetryableDeliveries ? retry : undefined,
					});
					LiveAnnouncer.announce(getSummary(nextResult), 'polite');
				},
				onClose: () => {
					popupResultUpdaters.delete(content);
					releaseToast();
				},
			}).catch((error) => {
				releaseToast();
				throw error;
			});
		});
		const actions = createElement('div', 'bx-im-notifier-forward-result__actions');
		actions.append(detailsButton);
		content.append(actions);
	}
};

const getActionsContainer = (content: HTMLElement): HTMLElement => {
	const foundActions = content.querySelector('.bx-im-notifier-forward-result__actions');
	if (foundActions instanceof HTMLElement)
	{
		return foundActions;
	}

	const actions = createElement('div', 'bx-im-notifier-forward-result__actions');
	content.append(actions);

	return actions;
};

const retryDelivery = async (content: HTMLElement, params: ShowResultParams): Promise<void> => {
	const { operationId, retry } = params;
	const shouldRestoreFocus = content.contains(document.activeElement);
	if (shouldRestoreFocus)
	{
		content.focus();
	}
	const balloon = BX.UI.Notification.Center.getBalloonById(`im-forward-operation-${operationId}`);
	const updateAutoHide = balloon ? autoHideUpdaters.get(balloon.getContainer()) : null;
	balloon?.setAutoHide(false);
	showProgress(content);
	updateAutoHide?.();
	LiveAnnouncer.announce(Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_PROGRESS'), 'polite');

	const nextResult = await retry();
	const nextParams = {
		operationId,
		result: nextResult,
		retry: nextResult.hasRetryableDeliveries ? retry : undefined,
	};
	renderResultContent(content, nextParams);
	popupResultUpdaters.get(content)?.(nextResult);
	balloon?.setAutoHide(true);
	updateAutoHide?.();
	LiveAnnouncer.announce(getSummary(nextResult), 'polite');
	if (shouldRestoreFocus)
	{
		const nextAction = content.querySelector('button:not(:disabled)');
		if (nextAction instanceof HTMLElement)
		{
			nextAction.focus();
		}
		else
		{
			content.focus();
		}
	}
};

const renderRetryAction = (content: HTMLElement, params: ShowResultParams): void => {
	const retryButton = createElement(
		'button',
		'bx-im-notifier-forward-result__button --primary',
		Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY'),
	);
	retryButton.setAttribute('type', 'button');
	retryButton.setAttribute('data-testid', 'im-forward-result-retry');
	Event.bind(retryButton, 'click', () => {
		void retryDelivery(content, params);
	});
	// Retry is the main action of the toast, so it goes first.
	getActionsContainer(content).prepend(retryButton);
};

const renderResultContent = (content: HTMLElement, params: ShowResultParams): void => {
	latestResults.set(content, params.result);
	Dom.clean(content);
	content.setAttribute('data-testid', 'im-forward-result');
	content.removeAttribute('aria-busy');
	const { result, retry } = params;
	content.append(createElement('p', 'bx-im-notifier-forward-result__summary', getSummary(result)));

	const failedRecipients = result.recipients.filter(({ state }) => state !== 'success');
	if (failedRecipients.length === 0)
	{
		return;
	}

	renderFailureDetails(content, params, failedRecipients);
	if (retry)
	{
		renderRetryAction(content, params);
	}
};

const createContent = (): HTMLElement => {
	// The balloon is black whatever the theme of the portal, so its tokens are taken from the dark context.
	const content = createElement('div', 'bx-im-notifier-forward-result --ui-context-content-dark');
	content.tabIndex = -1;

	return content;
};

// The progress and the result of one operation share a balloon id, so the result replaces the progress in place.
const notifyOperation = (operationId: string, content: HTMLElement, autoHide: boolean): Balloon => {
	const notificationParams = {
		id: `im-forward-operation-${operationId}`,
		autoHide,
		autoHideDelay: AUTO_HIDE_DELAY,
		blinkOnUpdate: false,
	};

	return BX.UI.Notification.Center.notify({ content, ...notificationParams })
		?? BX.UI.Notification.Center.getBalloonById(notificationParams.id)
	;
};

export const ForwardNotifier = {
	showProgress(params: ShowProgressParams): Balloon
	{
		const text = Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_PROGRESS', {
			'#COUNT#': params.recipientCount,
		});
		const content = createContent();
		content.setAttribute('data-testid', 'im-forward-sending');
		content.setAttribute('aria-busy', 'true');
		const summary = createElement('p', 'bx-im-notifier-forward-result__summary');
		setProgressSummary(summary, text);
		content.append(summary);
		// The sending has no fixed duration, so the balloon stays until the result replaces it.
		const balloon = notifyOperation(params.operationId, content, false);
		LiveAnnouncer.announce(text, 'polite');

		return balloon;
	},

	showResult(params: ShowResultParams): Balloon
	{
		const content = createContent();
		renderResultContent(content, params);
		const summary = getSummary(params.result);
		const balloon = notifyOperation(params.operationId, content, true);
		attachInteractionPause(balloon);
		LiveAnnouncer.announce(summary, 'polite');

		return balloon;
	},

	onComplete(operationId: string, recipientCount: number): Balloon
	{
		return this.showResult({
			operationId,
			result: {
				totalRecipients: recipientCount,
				successfulRecipients: recipientCount,
				hasRetryableDeliveries: false,
				recipients: [],
			},
		});
	},
};
