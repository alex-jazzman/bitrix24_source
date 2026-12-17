/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {};
(function (exports, ui_notification, im_v2_component_elements_loader, main_core, ui_a11y, ui_buttons, ui_system_dialog, im_v2_application_core, im_v2_css_tokens, ui_iconSet_api_vue, ui_system_typography_vue, ui_system_illustration_vue, ui_vue3_components_button, ui_iconSet_outline, im_v2_component_elements_avatar, im_v2_component_elements_chatTitle) {
	'use strict';

	const PhraseByReason = {
		transientUnknown: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_SENDING_FAILED',
		storage: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_STORAGE',
		fileUnavailable: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_FILE_UNAVAILABLE',
		chatUnavailable: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_CHAT_UNAVAILABLE',
		notWritable: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_NOT_WRITABLE'
	};
	const getReasonText = reason => {
		return main_core.Loc.getMessage(PhraseByReason[reason] ?? PhraseByReason.transientUnknown);
	};

	const ILLUSTRATION_SIZE = 78;

	// The recipient is drawn by the same pair the recent list and the picker use, so a collab keeps its
	// colors, extranet and copilot keep their badges, and the own chat keeps the Notes title.
	// @vue/component
	const FailedRecipientsList = {
		name: 'ForwardFailedRecipientsList',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			recipients: {
				type: Array,
				required: true
			}
		},
		emits: ['retry'],
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			IllustrationName: () => ui_system_illustration_vue.IllustrationName,
			Outline: () => ui_iconSet_api_vue.Outline,
			illustrationSize: () => ILLUSTRATION_SIZE
		},
		mounted() {
			this.labelRetryButtons();
		},
		updated() {
			this.labelRetryButtons();
		},
		methods: {
			// UiButton has no label of its own for an icon-only button, so the real node gets one.
			labelRetryButtons() {
				const label = this.loc('IM_NOTIFIER_MESSAGE_FORWARD_RETRY');
				this.$refs.list?.querySelectorAll('.bx-im-forward-failed-recipients__action button').forEach(button => {
					button.setAttribute('aria-label', label);
				});
			},
			isSelfChat(dialogId) {
				return this.$store.getters['chats/isSelfChat'](dialogId);
			},
			avatarType(dialogId) {
				return this.isSelfChat(dialogId) ? im_v2_component_elements_avatar.ChatAvatarType.selfChat : '';
			},
			titleType(dialogId) {
				return this.isSelfChat(dialogId) ? im_v2_component_elements_chatTitle.ChatTitleType.selfChat : '';
			},
			reasonText(recipient) {
				return recipient.sending ? this.loc('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_PROGRESS') : getReasonText(recipient.displayReason);
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-forward-failed-recipients__header">
			<!-- The picture carries transparent margins of its own: a narrower box with the picture centered
				in it puts the visible plate flush with the left edge of the list below. -->
			<div class="bx-im-forward-failed-recipients__illustration">
				<UiIllustration :name="IllustrationName.WARNING_GENERIC" :size="illustrationSize" />
			</div>
			<HeadlineMd tag="h2" class="bx-im-forward-failed-recipients__title">
				{{ loc('IM_NOTIFIER_MESSAGE_FORWARD_FAILED_TITLE') }}
			</HeadlineMd>
		</div>
		<ul ref="list" class="bx-im-forward-failed-recipients__list" data-testid="im-forward-failed-recipients">
			<li
				v-for="recipient in recipients"
				:key="recipient.dialogId"
				class="bx-im-forward-failed-recipients__row"
			>
				<ChatAvatar
					aria-hidden="true"
					:avatarDialogId="recipient.dialogId"
					:contextDialogId="recipient.dialogId"
					:size="AvatarSize.L"
					:customType="avatarType(recipient.dialogId)"
					:withTooltip="false"
				/>
				<div class="bx-im-forward-failed-recipients__info">
					<!-- The text component declares the text tokens the title takes its style from. -->
					<TextMd accent class="bx-im-forward-failed-recipients__name">
						<ChatTitle
							:dialogId="recipient.dialogId"
							:customType="titleType(recipient.dialogId)"
							:showItsYou="false"
							:withLeftIcon="false"
						/>
					</TextMd>
					<TextXs
						class="bx-im-forward-failed-recipients__reason"
						:class="{ '--sending': recipient.sending }"
					>{{ reasonText(recipient) }}</TextXs>
				</div>
				<!-- The wrapper carries the class and the tooltip: UiButton renders the real button next to its
					own placeholder, so an attribute passed to it would go away with that node. Without a text
					the Air button is the square icon-only one. -->
				<div
					v-if="recipient.retryable"
					:title="loc('IM_NOTIFIER_MESSAGE_FORWARD_RETRY')"
					class="bx-im-forward-failed-recipients__action"
				>
					<UiButton
						:leftIcon="Outline.REFRESH"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						:loading="recipient.sending"
						:dataset="{ testid: 'im-forward-failed-recipient-retry' }"
						@click="$emit('retry', recipient.dialogId)"
					/>
				</div>
			</li>
		</ul>
	`
	};

	const POPUP_WIDTH = 480;
	// The alert look of the dialog: the design system dialog has no such background yet, so it is drawn by
	// this class on the dialog root.
	const ALERT_DIALOG_CLASS = 'bx-im-forward-failed-recipients-dialog';
	const getFailedRecipients = (result, sendingDialogIds) => {
		return result.recipients.filter(({
			state
		}) => state !== 'success').map(({
			dialogId,
			displayReason,
			messages
		}) => ({
			dialogId,
			displayReason,
			// The same rule the operation retries by: an unknown outcome or a failure worth another attempt.
			retryable: messages.some(({
				state,
				retryable
			}) => state === 'unknown' || retryable),
			sending: sendingDialogIds.has(dialogId)
		}));
	};
	const createCloseButton = onClick => {
		return new ui_buttons.Button({
			text: main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_FAILED_CLOSE'),
			size: ui_buttons.ButtonSize.LARGE,
			useAirDesign: true,
			style: ui_buttons.AirButtonStyle.PLAIN,
			onclick: onClick
		});
	};
	const showFailedRecipientsPopup = async params => {
		const {
			result,
			retry,
			onResult,
			onReady,
			onClose
		} = params;
		const content = main_core.Tag.render`<div class="bx-im-messenger__scope bx-im-forward-failed-recipients"></div>`;
		const sendingDialogIds = new Set();
		let lastResult = result;
		// Core.createVue takes data, not methods, so the row handler travels with the state.
		const state = {
			recipients: getFailedRecipients(lastResult, sendingDialogIds),
			onRetryOne: null
		};
		let dialog = null;
		let retryAllButton = null;
		let listInstance = null;
		const hasRetryable = () => {
			return listInstance.recipients.some(recipient => recipient.retryable && !recipient.sending);
		};
		const updateRetryAllButton = () => {
			if (!retryAllButton || retryAllButton.isWaiting()) {
				return;
			}
			retryAllButton.setDisabled(!retry || !hasRetryable());
		};
		const renderRecipients = (nextResult = lastResult) => {
			lastResult = nextResult;
			listInstance.recipients = getFailedRecipients(lastResult, sendingDialogIds);
			updateRetryAllButton();
			if (listInstance.recipients.length === 0) {
				dialog?.hide();
			}
		};
		const retryRecipients = async dialogIds => {
			dialogIds.forEach(dialogId => sendingDialogIds.add(dialogId));
			renderRecipients();
			const nextResult = await retry(dialogIds);
			dialogIds.forEach(dialogId => sendingDialogIds.delete(dialogId));
			onResult(nextResult);
			renderRecipients(nextResult);
		};
		const onRetryOne = dialogId => {
			if (!retry || sendingDialogIds.has(dialogId)) {
				return;
			}
			void retryRecipients([dialogId]);
		};
		state.onRetryOne = onRetryOne;
		const listApplication = {
			bitrixVue: null
		};
		listInstance = await im_v2_application_core.Core.createVue(listApplication, {
			name: 'ForwardFailedRecipients',
			el: content,
			components: {
				FailedRecipientsList
			},
			data: () => state,
			template: '<FailedRecipientsList :recipients="recipients" @retry="onRetryOne" />'
		});
		retryAllButton = new ui_buttons.Button({
			text: main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_ALL'),
			size: ui_buttons.ButtonSize.LARGE,
			useAirDesign: true,
			style: ui_buttons.AirButtonStyle.FILLED,
			dataset: {
				testid: 'im-forward-failed-recipients-retry'
			},
			onclick: async button => {
				if (!retry || button.isWaiting() || !hasRetryable()) {
					return;
				}
				const dialogIds = listInstance.recipients.filter(recipient => recipient.retryable && !recipient.sending).map(({
					dialogId
				}) => dialogId);
				button.setWaiting(true);
				await retryRecipients(dialogIds);
				button.setWaiting(false);
				updateRetryAllButton();
			}
		});

		// Nothing to retry (no rights, chat unavailable) - the button stays in place disabled, so the dialog
		// keeps its primary action.
		updateRetryAllButton();
		const closeButton = createCloseButton(() => dialog?.hide());
		dialog = new ui_system_dialog.Dialog({
			content,
			hasCloseButton: false,
			hasVerticalPadding: false,
			hasOverlay: true,
			// The toast that opened the dialog may already be gone, so a stray click on the overlay must not
			// throw the only copy of the list away.
			closeByClickOutside: false,
			closeByEsc: true,
			width: POPUP_WIDTH,
			rightButtons: [closeButton, retryAllButton],
			events: {
				onAfterHide: () => {
					listApplication.bitrixVue?.unmount();
					onClose?.();
				}
			}
		});
		dialog.show();
		onReady?.(renderRecipients);
		const dialogRoot = content.closest('.ui-system-dialog');
		if (dialogRoot) {
			main_core.Dom.addClass(dialogRoot, ALERT_DIALOG_CLASS);
		}
	};

	const AUTO_HIDE_DELAY = 8000;
	// The auto hide of a balloon is decided in one place, so a retry asks it again once the result is in.
	const autoHideUpdaters = new WeakMap();
	// The toast stays clickable over the dialog overlay, so the toast that has its dialog open does not open one more.
	const toastsWithOpenDialog = new WeakSet();
	const latestResults = new WeakMap();
	const popupResultUpdaters = new WeakMap();
	const createElement = (tagName, className, text) => {
		const element = document.createElement(tagName);
		if (className) {
			element.className = className;
		}
		if (text) {
			element.textContent = text;
		}
		return element;
	};

	// The messenger spinner is drawn by its stylesheet alone, so the toast built of plain nodes reuses its markup.
	const createSpinner = () => {
		const spinner = createElement('span', 'bx-im-elements-spinner__container bx-im-elements-spinner__scope bx-im-notifier-forward-result__spinner');
		spinner.setAttribute('aria-hidden', 'true');
		spinner.append(createElement('span', 'bx-im-elements-spinner__spinner --size-xxs --color-white'));
		return spinner;
	};
	const setProgressSummary = (summary, text) => {
		main_core.Dom.clean(summary);
		// The spinner follows the text, so the text keeps its place when the result replaces the progress.
		summary.append(document.createTextNode(text), createSpinner());
		main_core.Dom.addClass(summary, '--progress');
	};
	const getSummary = result => {
		const phrase = result.successfulRecipients === result.totalRecipients ? 'IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_SENT_ALL' : 'IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_SENT_PARTIAL';
		return main_core.Loc.getMessage(phrase, {
			'#SUCCESS_COUNT#': result.successfulRecipients,
			'#COUNT#': result.totalRecipients
		});
	};
	const attachInteractionPause = balloon => {
		const container = balloon.getContainer();
		if (autoHideUpdaters.has(container)) {
			return;
		}
		let isPointerInside = false;
		let isFocusInside = container.contains(document.activeElement);
		const updateAutoHide = () => {
			// A retry has no fixed duration, and a balloon hidden before its result would leave the user guessing.
			const isRetrying = Boolean(container.querySelector('[aria-busy="true"]'));
			if (isPointerInside || isFocusInside || isRetrying) {
				balloon.deactivateAutoHide();
				return;
			}
			balloon.activateAutoHide();
		};
		autoHideUpdaters.set(container, updateAutoHide);
		main_core.Event.bind(container, 'mouseenter', () => {
			isPointerInside = true;
			updateAutoHide();
		});
		main_core.Event.bind(container, 'mouseleave', () => {
			isPointerInside = false;
			updateAutoHide();
		});
		main_core.Event.bind(container, 'focusin', () => {
			isFocusInside = true;
			updateAutoHide();
		});
		main_core.Event.bind(container, 'focusout', event => {
			isFocusInside = container.contains(event.relatedTarget);
			updateAutoHide();
		});
	};
	const showProgress = content => {
		content.setAttribute('data-testid', 'im-forward-result-progress');
		content.setAttribute('aria-busy', 'true');
		const summary = content.querySelector('.bx-im-notifier-forward-result__summary');
		if (summary) {
			setProgressSummary(summary, main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_PROGRESS'));
		}
		content.querySelectorAll('button').forEach(button => {
			const actionButton = button;
			actionButton.disabled = true;
		});
	};
	const renderFailureDetails = (content, params, failedRecipients) => {
		const {
			result,
			retry
		} = params;
		const reasons = new Set(failedRecipients.map(({
			displayReason
		}) => displayReason));
		const isCommonTotalFailure = result.successfulRecipients === 0 && reasons.size === 1;
		if (isCommonTotalFailure) {
			content.append(createElement('p', 'bx-im-notifier-forward-result__reason', getReasonText(failedRecipients[0].displayReason)));
		} else {
			// The list of the undelivered recipients is a dialog of its own in the center of the screen: the
			// toast is too narrow for avatars and reasons, and it hides by itself while the user reads.
			const detailsButton = createElement('button', 'bx-im-notifier-forward-result__button --secondary', main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_DETAILS'));
			detailsButton.setAttribute('type', 'button');
			detailsButton.setAttribute('data-testid', 'im-forward-result-details');
			detailsButton.setAttribute('aria-haspopup', 'dialog');
			main_core.Event.bind(detailsButton, 'click', () => {
				if (toastsWithOpenDialog.has(content)) {
					return;
				}
				toastsWithOpenDialog.add(content);
				const releaseToast = () => {
					toastsWithOpenDialog.delete(content);
				};
				showFailedRecipientsPopup({
					result,
					retry,
					onReady: updateResult => {
						popupResultUpdaters.set(content, updateResult);
						const latestResult = latestResults.get(content);
						if (latestResult && latestResult !== result) {
							updateResult(latestResult);
						}
					},
					onResult: nextResult => {
						renderResultContent(content, {
							...params,
							result: nextResult,
							retry: nextResult.hasRetryableDeliveries ? retry : undefined
						});
						ui_a11y.LiveAnnouncer.announce(getSummary(nextResult), 'polite');
					},
					onClose: () => {
						popupResultUpdaters.delete(content);
						releaseToast();
					}
				}).catch(error => {
					releaseToast();
					throw error;
				});
			});
			const actions = createElement('div', 'bx-im-notifier-forward-result__actions');
			actions.append(detailsButton);
			content.append(actions);
		}
	};
	const getActionsContainer = content => {
		const foundActions = content.querySelector('.bx-im-notifier-forward-result__actions');
		if (foundActions instanceof HTMLElement) {
			return foundActions;
		}
		const actions = createElement('div', 'bx-im-notifier-forward-result__actions');
		content.append(actions);
		return actions;
	};
	const retryDelivery = async (content, params) => {
		const {
			operationId,
			retry
		} = params;
		const shouldRestoreFocus = content.contains(document.activeElement);
		if (shouldRestoreFocus) {
			content.focus();
		}
		const balloon = BX.UI.Notification.Center.getBalloonById(`im-forward-operation-${operationId}`);
		const updateAutoHide = balloon ? autoHideUpdaters.get(balloon.getContainer()) : null;
		balloon?.setAutoHide(false);
		showProgress(content);
		updateAutoHide?.();
		ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_PROGRESS'), 'polite');
		const nextResult = await retry();
		const nextParams = {
			operationId,
			result: nextResult,
			retry: nextResult.hasRetryableDeliveries ? retry : undefined
		};
		renderResultContent(content, nextParams);
		popupResultUpdaters.get(content)?.(nextResult);
		balloon?.setAutoHide(true);
		updateAutoHide?.();
		ui_a11y.LiveAnnouncer.announce(getSummary(nextResult), 'polite');
		if (shouldRestoreFocus) {
			const nextAction = content.querySelector('button:not(:disabled)');
			if (nextAction instanceof HTMLElement) {
				nextAction.focus();
			} else {
				content.focus();
			}
		}
	};
	const renderRetryAction = (content, params) => {
		const retryButton = createElement('button', 'bx-im-notifier-forward-result__button --primary', main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY'));
		retryButton.setAttribute('type', 'button');
		retryButton.setAttribute('data-testid', 'im-forward-result-retry');
		main_core.Event.bind(retryButton, 'click', () => {
			void retryDelivery(content, params);
		});
		// Retry is the main action of the toast, so it goes first.
		getActionsContainer(content).prepend(retryButton);
	};
	const renderResultContent = (content, params) => {
		latestResults.set(content, params.result);
		main_core.Dom.clean(content);
		content.setAttribute('data-testid', 'im-forward-result');
		content.removeAttribute('aria-busy');
		const {
			result,
			retry
		} = params;
		content.append(createElement('p', 'bx-im-notifier-forward-result__summary', getSummary(result)));
		const failedRecipients = result.recipients.filter(({
			state
		}) => state !== 'success');
		if (failedRecipients.length === 0) {
			return;
		}
		renderFailureDetails(content, params, failedRecipients);
		if (retry) {
			renderRetryAction(content, params);
		}
	};
	const createContent = () => {
		// The balloon is black whatever the theme of the portal, so its tokens are taken from the dark context.
		const content = createElement('div', 'bx-im-notifier-forward-result --ui-context-content-dark');
		content.tabIndex = -1;
		return content;
	};

	// The progress and the result of one operation share a balloon id, so the result replaces the progress in place.
	const notifyOperation = (operationId, content, autoHide) => {
		const notificationParams = {
			id: `im-forward-operation-${operationId}`,
			autoHide,
			autoHideDelay: AUTO_HIDE_DELAY,
			blinkOnUpdate: false
		};
		return BX.UI.Notification.Center.notify({
			content,
			...notificationParams
		}) ?? BX.UI.Notification.Center.getBalloonById(notificationParams.id);
	};
	const ForwardNotifier = {
		showProgress(params) {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_PROGRESS', {
				'#COUNT#': params.recipientCount
			});
			const content = createContent();
			content.setAttribute('data-testid', 'im-forward-sending');
			content.setAttribute('aria-busy', 'true');
			const summary = createElement('p', 'bx-im-notifier-forward-result__summary');
			setProgressSummary(summary, text);
			content.append(summary);
			// The sending has no fixed duration, so the balloon stays until the result replaces it.
			const balloon = notifyOperation(params.operationId, content, false);
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
			return balloon;
		},
		showResult(params) {
			const content = createContent();
			renderResultContent(content, params);
			const summary = getSummary(params.result);
			const balloon = notifyOperation(params.operationId, content, true);
			attachInteractionPause(balloon);
			ui_a11y.LiveAnnouncer.announce(summary, 'polite');
			return balloon;
		},
		onComplete(operationId, recipientCount) {
			return this.showResult({
				operationId,
				result: {
					totalRecipients: recipientCount,
					successfulRecipients: recipientCount,
					hasRetryableDeliveries: false,
					recipients: []
				}
			});
		}
	};

	exports.ForwardNotifier = ForwardNotifier;

})(this.BX.Messenger.v2.Lib.NotifierForward = this.BX.Messenger.v2.Lib.NotifierForward || {}, BX.UI.Notification, BX.Messenger.v2.Component.Elements, BX, BX.UI.Accessibility, BX.UI, BX.UI.System, BX.Messenger.v2.Application, BX.Messenger.v2.Css, BX.UI.IconSet, BX.UI.System.Typography.Vue, BX.UI.System.Illustration.Vue, BX.Vue3.Components, window, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements);
//# sourceMappingURL=forward.bundle.js.map
