/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_core_events, ui_a11y, im_v2_const, ui_notification, im_v2_lib_collab, im_v2_lib_sticker, im_v2_lib_logger, im_v2_application_core, im_v2_lib_folder) {
	'use strict';

	// A transport failure - a timeout, a cancelled request - answers with no `ex` at all, and the caller
	// asking for the code is already inside its own error path: a throw here would replace the refusal it
	// was about to show with a rejection nobody handles. An unnamed reason falls to the default text.
	const extractRestErrorCode = error => {
		return error?.ex?.error;
	};

	const showNotification = (content, params = {}) => {
		const balloon = BX.UI.Notification.Center.notify({
			content,
			blinkOnUpdate: false,
			...params
		});
		return balloon ?? BX.UI.Notification.Center.getBalloonById(params.id);
	};

	const CHAT_ACCESS_ERROR_NOTIFICATION_ID = 'im-chat-access-error';

	// Refusals the general chat texts do not cover, told apart by the code the server sends (DTO-05).
	// Five of them arrive on opening a thread: `im.v2.Chat.load` resolves the chat by the post and names
	// the reason it could neither find one nor open a new one. The sixth, the refusal to write, is sent
	// by the message and file methods.
	const ThreadErrorPhraseCode = {
		[im_v2_const.ErrorCode.message.accessDenied]: 'IM_NOTIFIER_MESSAGE_ACCESS_ERROR',
		[im_v2_const.ErrorCode.thread.wrongParentChat]: 'IM_NOTIFIER_THREAD_UNAVAILABLE_ERROR',
		[im_v2_const.ErrorCode.thread.notAvailable]: 'IM_NOTIFIER_THREADS_FEATURE_OFF_ERROR',
		[im_v2_const.ErrorCode.thread.disabled]: 'IM_NOTIFIER_THREADS_DISABLED_ERROR',
		[im_v2_const.ErrorCode.thread.createAccessDenied]: 'IM_NOTIFIER_THREAD_CREATE_ACCESS_ERROR',
		[im_v2_const.ErrorCode.thread.postAccessDenied]: 'IM_NOTIFIER_THREAD_POST_ACCESS_ERROR'
	};

	// The first refusal of a discussion that has a text of its own; a response carries more than one
	// error, and only the named reason is worth showing.
	const showThreadRefusal = errors => {
		for (const error of errors) {
			const threadPhraseCode = ThreadErrorPhraseCode[error?.code];
			if (threadPhraseCode) {
				showNotification(main_core.Loc.getMessage(threadPhraseCode));
				return true;
			}
		}
		return false;
	};
	const PinLimitErrorCode = Object.freeze({
		common: 'PIN_LIMIT_REACHED',
		personal: 'PERSONAL_PIN_LIMIT_REACHED'
	});

	// A balloon stands outside the tree of whoever asked for it, so a locator of its own is the only
	// way a test reaches the notification.
	const PinToastTestId = Object.freeze({
		pinned: 'im-notifier-pin-added',
		unpinned: 'im-notifier-pin-removed',
		pinError: 'im-notifier-pin-error',
		unpinError: 'im-notifier-unpin-error',
		limit: 'im-notifier-pin-limit'
	});

	// The action of a balloon is rendered by `ui.notification` after the call, so its locator is an
	// option of the action and not markup of ours. Kept next to the phrase: one action, one name.
	const PinAction = Object.freeze({
		openList: {
			phraseCode: 'IM_NOTIFIER_PINS_LIMIT_OPEN_LIST',
			testId: 'im-notifier-pin-open-list'
		},
		restore: {
			phraseCode: 'IM_NOTIFIER_PIN_RESTORE',
			testId: 'im-notifier-pin-restore'
		},
		retry: {
			phraseCode: 'IM_NOTIFIER_PIN_RETRY',
			testId: 'im-notifier-pin-retry'
		}
	});

	// Pin services speak two transports: the shared pin goes through the rest client and gets
	// `{ ex: { error } }`, the personal one goes through runAction and gets a list of errors with
	// `customData`. Only the second one carries the reached ceiling.

	const readPinError = error => {
		if (main_core.Type.isArray(error)) {
			const [firstError] = error;
			return {
				code: firstError?.code ?? '',
				limit: firstError?.customData?.limit ?? null
			};
		}
		return {
			code: extractRestErrorCode(error) ?? '',
			limit: null
		};
	};
	const getPinLimitText$1 = (code, limit) => {
		if (!main_core.Type.isNumber(limit)) {
			return main_core.Loc.getMessage('IM_NOTIFIER_PINS_LIMIT_UNKNOWN_ERROR');
		}
		const phraseCode = code === PinLimitErrorCode.personal ? 'IM_NOTIFIER_PERSONAL_PINS_LIMIT_ERROR' : 'IM_NOTIFIER_MESSAGES_PIN_LIMIT_ERROR';
		return main_core.Loc.getMessage(phraseCode, {
			'#MAX_PINS#': limit
		});
	};
	const getActionParams = (action, handler) => {
		if (!main_core.Type.isFunction(handler)) {
			return {};
		}
		const title = main_core.Loc.getMessage(action.phraseCode);
		return {
			actions: [{
				title,
				testId: action.testId,
				events: {
					click: handler
				}
			}]
		};
	};

	// The refusal by the ceiling offers the list, where something gets unpinned. The notification knows
	// no chat, so it asks over the event bus and the chat the user is looking at answers.
	const getOpenPinnedListParams = () => getActionParams(PinAction.openList, () => main_core_events.EventEmitter.emit(im_v2_const.EventType.dialog.openPinnedList));
	const ChatNotifier = {
		handleLoadError(error) {
			if (showThreadRefusal([error])) {
				return;
			}

			// eslint-disable-next-line unicorn/prefer-switch
			if (error.code === im_v2_const.ErrorCode.chat.notFound) {
				this.onNotFoundError();
			} else if (error.code === im_v2_const.ErrorCode.chat.accessDenied) {
				this.onAccessDeniedError();
			} else if (error.code === im_v2_const.ErrorCode.message.notFound) {
				this.onContextMessageNotFoundError();
			}
		},
		/**
		 * The same reasons come back from the write path of a discussion, where the message used to get the
		 * error flag for a retry and the reason itself never reached anybody. Only a named refusal of a
		 * discussion is shown: every other failure of a send keeps the silent retry it has always had, and
		 * the flag on the message is set by the caller either way.
		 */
		handleSendError(errors) {
			showThreadRefusal(errors);
		},
		handleLeaveError(error) {
			const errorCode = extractRestErrorCode(error);
			const NotificationTextByErrorCode = {
				[im_v2_const.ErrorCode.user.invitedFromStructure]: main_core.Loc.getMessage('IM_NOTIFIER_LEAVE_CHAT_STRUCTURE_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_LEAVE_CHAT_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[errorCode] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		handleJoinError(isChannel = false) {
			const notificationText = isChannel ? main_core.Loc.getMessage('IM_NOTIFIER_CHANNEL_SUBSCRIBE_ERROR') : main_core.Loc.getMessage('IM_NOTIFIER_CHAT_JOIN_ERROR');
			showNotification(notificationText);
		},
		onChannelSubscribeComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CHANNEL_SUBSCRIBE_COMPLETE'));
		},
		onThreadSubscribeComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_THREAD_SUBSCRIBE_COMPLETE'));
		},
		handleUserKickError(error) {
			const errorCode = extractRestErrorCode(error);
			const NotificationTextByErrorCode = {
				[im_v2_const.ErrorCode.user.invitedFromStructure]: main_core.Loc.getMessage('IM_NOTIFIER_KICK_CHAT_STRUCTURE_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_KICK_CHAT_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[errorCode] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		onNotFoundError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CHAT_ACCESS_ERROR'));
		},
		onAccessDeniedError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CHAT_ACCESS_ERROR'), {
				id: CHAT_ACCESS_ERROR_NOTIFICATION_ID
			});
		},
		onContextMessageNotFoundError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CONTEXT_MESSAGE_NOT_FOUND_ERROR'));
		},
		handleCreateError(error) {
			const errorCode = extractRestErrorCode(error);
			const NotificationTextByErrorCode = {
				CALL_MODULE_NOT_INSTALLED: main_core.Loc.getMessage('IM_NOTIFIER_CONFERENCE_MODULE_NOT_INSTALLED_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_CHAT_CREATE_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[errorCode] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		onUpdateError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CHAT_UPDATE_ERROR'));
		},
		onDeleteError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CHAT_DELETE_ERROR'));
		},
		// The editor is already closed by the time the server answers, so the failure has to reach both
		// channels: the balloon and the screen reader, which the balloon never reaches - it is no live
		// region. Nothing here touches the focus: the user has moved on, and the announcement follows them.
		onRenameError() {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_CHAT_RENAME_ERROR');
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		// The messenger is often opened as a slider over an unrelated page, so the recovery restores
		// the chat data instead of reloading the whole page under it. The notification hides by itself,
		// so onClose tells the caller that the offer is over and its button can no longer be pressed.
		onClearError(onRestore, onClose) {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CHAT_CLEAR_ERROR'), {
				actions: [{
					title: main_core.Loc.getMessage('IM_NOTIFIER_CHAT_CLEAR_ERROR_RELOAD'),
					events: {
						click: onRestore
					}
				}],
				events: {
					onClose
				}
			});
		},
		onMessagesPinLimitError(pinLimit) {
			const text = getPinLimitText$1(PinLimitErrorCode.common, pinLimit);
			showNotification(text, {
				testId: PinToastTestId.limit,
				...getOpenPinnedListParams()
			});
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		onPersonalPinsLimitError(pinLimit) {
			const text = getPinLimitText$1(PinLimitErrorCode.personal, pinLimit);
			showNotification(text, {
				testId: PinToastTestId.limit,
				...getOpenPinnedListParams()
			});
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		handleMessagePinError(error, actions = {}) {
			const {
				code,
				limit
			} = readPinError(error);
			const isLimitReached = code === PinLimitErrorCode.common || code === PinLimitErrorCode.personal;
			if (isLimitReached) {
				const limitText = getPinLimitText$1(code, limit);
				showNotification(limitText, {
					testId: PinToastTestId.limit,
					...getOpenPinnedListParams()
				});
				ui_a11y.LiveAnnouncer.announce(limitText, 'assertive');
				return;
			}
			const text = main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_PIN_ERROR');
			showNotification(text, {
				testId: PinToastTestId.pinError,
				...getActionParams(PinAction.retry, actions.retry)
			});
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		// The bar shows the message right away, so the notification only names which kind of mark it was.
		onMessagePinned(isPersonal) {
			const phraseCode = isPersonal ? 'IM_NOTIFIER_PERSONAL_PIN_ADDED' : 'IM_NOTIFIER_MESSAGE_PINNED';
			const text = main_core.Loc.getMessage(phraseCode);
			showNotification(text, {
				testId: PinToastTestId.pinned
			});
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		},
		/**
		 * The record is gone from the list and the bar at once, so the way back is offered here and
		 * nowhere else - for six seconds, as every notification that carries an action.
		 */
		onMessageUnpinned(isPersonal, onRestore) {
			const phraseCode = isPersonal ? 'IM_NOTIFIER_PERSONAL_PIN_REMOVED' : 'IM_NOTIFIER_MESSAGE_UNPINNED';
			const restore = main_core.Type.isFunction(onRestore)
			// The way back is offered once: the notification leaves with the press.
			? (event, balloon) => {
				balloon?.close();
				onRestore();
			} : null;
			const text = main_core.Loc.getMessage(phraseCode);
			showNotification(text, {
				testId: PinToastTestId.unpinned,
				...getActionParams(PinAction.restore, restore)
			});
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		},
		handleMessageUnpinError(actions = {}) {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_UNPIN_ERROR');
			showNotification(text, {
				testId: PinToastTestId.unpinError,
				...getActionParams(PinAction.retry, actions.retry)
			});
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		handleUserAddComplete(chatType) {
			const NotificationTextByChatType = {
				[im_v2_const.ChatType.taskComments]: main_core.Loc.getMessage('IM_NOTIFIER_TASK_COMMENTS_USER_ADD_COMPLETE'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_CHAT_USER_ADD_COMPLETE')
			};
			const notificationText = NotificationTextByChatType[chatType] ?? NotificationTextByChatType.default;
			showNotification(notificationText);
		},
		handleUserAddError(chatType) {
			const NotificationTextByChatType = {
				[im_v2_const.ChatType.taskComments]: main_core.Loc.getMessage('IM_NOTIFIER_TASK_COMMENTS_USER_ADD_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_CHAT_USER_ADD_ERROR')
			};
			const notificationText = NotificationTextByChatType[chatType] ?? NotificationTextByChatType.default;
			showNotification(notificationText);
		},
		handleSelectionAddError(usersError, nodesError) {
			if (usersError && nodesError) {
				showNotification(main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_USERS_AND_NODES_ERROR'));
				return;
			}
			if (usersError) {
				showNotification(main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_USERS_ERROR'));
				return;
			}
			const NotificationTextByErrorCode = {
				[im_v2_const.ErrorCode.chat.accessDenied]: main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_ACCESS_ERROR'),
				[im_v2_const.ErrorCode.structureLink.chatTypeNotSupported]: main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_CHAT_TYPE_ERROR'),
				[im_v2_const.ErrorCode.structureLink.tooManyNodes]: main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_LIMIT_ERROR'),
				[im_v2_const.ErrorCode.structureLink.nodeNotAvailable]: main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_UNAVAILABLE_ERROR'),
				[im_v2_const.ErrorCode.structureLink.structureNotAvailable]: main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_STRUCTURE_UNAVAILABLE_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[nodesError.code] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		onCopyIdComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CHAT_COPY_ID_COMPLETE'));
		}
	};

	const CopilotNotifier = {
		// the server refuses the whole set at once, so the phrase speaks of the set and not of a single
		// connection the user has just added
		onMcpLimitExceeded() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_COPILOT_MCP_LIMIT_ERROR'));
		},
		// the name comes from the connection of the user: the balloon renders its content as html, so the
		// composed phrase is encoded
		onMcpAuthUnavailable({
			name
		}) {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_COPILOT_MCP_AUTH_UNAVAILABLE_ERROR', {
				'#NAME#': name
			});
			showNotification(main_core.Text.encode(text));
		}
	};

	const EDIT_ERROR_NOTIFICATION_ID = 'im-message-edit-error';
	const AI_TASK_REFUSAL_NOTIFICATION_ID = 'im-message-ai-task-refusal';
	const DATE_NAVIGATION_ERROR_NOTIFICATION_ID = 'im-date-navigation-error';
	// Stable id: every row clicked past the limit updates the balloon on screen instead of adding one more.
	const FORWARD_RECIPIENTS_LIMIT_NOTIFICATION_ID = 'im-forward-recipients-limit';

	// a balloon stands outside the tree of whoever asked for it, so a test reaches it by this locator
	const DATE_NAVIGATION_ERROR_TEST_ID = 'im-notifier-date-navigation-error';
	/**
	 * Refusals of the creation request that name a cause the user can do something about, and therefore
	 * get a phrase of their own instead of the general failure. A busy slot is a state of the chat and
	 * not a fault of the request, so it is announced politely; an unusable source is the answer to what
	 * was asked for and keeps the assertive tone of a failure.
	 */
	const AI_TASK_REFUSALS = new Map([[im_v2_const.ErrorCode.aiTask.creationInProgress, {
		single: 'IM_NOTIFIER_MESSAGE_AI_TASK_ALREADY_CREATING',
		multiple: 'IM_NOTIFIER_MESSAGE_AI_TASK_ALREADY_CREATING_MULTIPLE',
		politeness: 'polite'
	}], [im_v2_const.ErrorCode.aiTask.sourceNotSupported, {
		single: 'IM_NOTIFIER_MESSAGE_AI_TASK_SOURCE_NOT_SUPPORTED',
		multiple: 'IM_NOTIFIER_MESSAGE_AI_TASK_SOURCE_NOT_SUPPORTED_MULTIPLE',
		politeness: 'assertive'
	}]]);

	// every failure of the jump takes the same place on screen, a later one replacing the previous
	const showDateNavigationError = text => {
		showNotification(text, {
			id: DATE_NAVIGATION_ERROR_NOTIFICATION_ID,
			testId: DATE_NAVIGATION_ERROR_TEST_ID,
			announce: false
		});
		ui_a11y.LiveAnnouncer.announce(text, 'assertive');
	};
	const MessageNotifier = {
		onCopyComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_COPY_COMPLETE'));
		},
		onCopyLinkComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_LINK_COPY_COMPLETE'));
		},
		onAddToFavoriteComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FAVORITE_ADD_COMPLETE'));
		},
		onForwardRecipientsLimit(limit) {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_LIMIT', {
				'#LIMIT#': limit
			}), {
				id: FORWARD_RECIPIENTS_LIMIT_NOTIFICATION_ID
			});
		},
		onForwardComplete(messagesIds, openChat) {
			const text = messagesIds.length > 1 ? main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_NOTES_SEVERAL_MESSAGES_COMPLETE') : main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_NOTES_COMPLETE');
			const openChatAction = {
				title: main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_NOTES_OPEN_COMPLETE'),
				events: {
					click: openChat
				}
			};
			showNotification(text, {
				actions: [openChatAction]
			});
		},
		onSelectMainReaction() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_SELECT_MAIN_REACTION_COMPLETE'));
		},
		/**
		 * A jump that could not bring its message in leaves the user where they were, so the failure is said
		 * out loud: without it the bar of the loading blinks and nothing else happens. The refusal of the
		 * history window of the tariff never reaches here - it is answered with the upsell of that window.
		 */
		handleLoadContextError(error) {
			if (error.code === im_v2_const.ErrorCode.message.notFound) {
				this.onNotFoundError();
				return;
			}
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
		},
		onNotFoundError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CONTEXT_MESSAGE_NOT_FOUND_ERROR'));
		},
		onSelectLimitError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_SELECT_LIMIT_ERROR'));
		},
		onAiTaskCreateError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_AI_TASK_CREATE_ERROR'));
		},
		/**
		 * The creation request itself was refused, so no indication was ever raised: this balloon is the
		 * whole outcome of the attempt, and the two refusals that name a cause say it instead of the
		 * general failure. A code this client does not know keeps that general failure untouched.
		 *
		 * The slot of a chat stays busy for hours, so the stable id replaces the balloon on a repeated
		 * attempt instead of stacking a copy of it.
		 */
		onAiTaskCreateRefusal(refusal) {
			const presentation = AI_TASK_REFUSALS.get(refusal?.code);
			if (!presentation) {
				this.onAiTaskCreateError();
				return;
			}
			const text = main_core.Loc.getMessage(refusal.messageCount > 1 ? presentation.multiple : presentation.single);
			showNotification(text, {
				id: AI_TASK_REFUSAL_NOTIFICATION_ID,
				announce: false
			});
			ui_a11y.LiveAnnouncer.announce(text, presentation.politeness);
		},
		onEditError(reason) {
			const text = reason?.code === 'NETWORK_ERROR' ? main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_EDIT_NETWORK_ERROR') : main_core.Type.isStringFilled(reason?.message) ? reason.message : main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR');

			// the reason comes from the response and reaches the balloon as raw html, so it is encoded;
			// the stable id keeps repeated failures from stacking up as identical notifications
			showNotification(main_core.Text.encode(text), {
				id: EDIT_ERROR_NOTIFICATION_ID,
				announce: false
			});
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		// only the refusal the user can act on names its cause; anything else keeps the general failure
		onDateNavigationError(errorCode) {
			const phraseCode = errorCode === im_v2_const.ErrorCode.dateNavigation.messageNotFound ? 'IM_NOTIFIER_DATE_NAVIGATION_EMPTY_ERROR' : 'IM_NOTIFIER_DATE_NAVIGATION_REQUEST_ERROR';
			showDateNavigationError(main_core.Loc.getMessage(phraseCode));
		}
	};

	const CollabErrorCode = {
		emptyName: 'name',
		duplicateName: 'ERROR_GROUP_NAME_EXISTS',
		urlInName: 'ERROR_NAME_CONTAINS_URL',
		tasksNotEmpty: 'TASKS_NOT_EMPTY',
		diskNotEmpty: 'DISK_NOT_EMPTY',
		calendarNotEmpty: 'CALENDAR_NOT_EMPTY'
	};
	const NotEmptyCollabErrorCodes = new Set([CollabErrorCode.tasksNotEmpty, CollabErrorCode.diskNotEmpty, CollabErrorCode.calendarNotEmpty]);
	const InvitationErrorCodes = new Set(['COLLAB_INVITE_PORTAL_DISABLED', 'COLLAB_INVITE_ACCESS_DENIED', 'COLLAB_INVITE_MODULES_UNAVAILABLE', 'COLLAB_INVITE_TECHNICAL_DISABLED', 'COLLAB_INVITE_FEATURE_UNAVAILABLE', 'COLLAB_INVITE_EXTRANET_NOT_CONFIGURED', 'COLLAB_INVITE_GROUP_DISABLED']);
	const getInvitationErrorMessage = error => {
		if (InvitationErrorCodes.has(error?.code) && main_core.Type.isStringFilled(error?.message) && error.message.trim().length > 0) {
			return main_core.Text.encode(error.message);
		}
		return main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR');
	};
	const CollabNotifier = {
		onBeforeDelete() {
			showNotification(im_v2_lib_collab.CollabManager.getBeforeDeleteText());
		},
		onUpdateLinkComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_LINK_UPDATE_COMPLETE'));
		},
		handleDeleteError(error) {
			if (NotEmptyCollabErrorCodes.has(error.code)) {
				showNotification(im_v2_lib_collab.CollabManager.getNotEmptyDeleteErrorText());
				return;
			}
			showNotification(im_v2_lib_collab.CollabManager.getDeleteErrorText());
		},
		onLeaveError(error) {
			const NotificationTextByErrorCode = {
				[im_v2_const.ErrorCode.collab.leaveFromStructure]: im_v2_lib_collab.CollabManager.getLeaveFromStructureErrorText(),
				default: im_v2_lib_collab.CollabManager.getLeaveErrorText()
			};
			const notificationText = NotificationTextByErrorCode[error?.code] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		onKickUserError(error) {
			const NotificationTextByErrorCode = {
				[im_v2_const.ErrorCode.collab.excludeFromStructure]: main_core.Loc.getMessage('IM_NOTIFIER_KICK_CHAT_STRUCTURE_ERROR'),
				default: im_v2_lib_collab.CollabManager.getKickErrorText()
			};
			const notificationText = NotificationTextByErrorCode[error?.code] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		onCollaberNotAcceptInvitation() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_COLLAB_COLLABER_NOT_ACCEPT_INVITATION'));
		},
		onCopyLinkError(error) {
			if (main_core.Type.isNil(error?.code) || error.code === 0) {
				showNotification(im_v2_lib_collab.CollabManager.getCopyLinkError());
				return;
			}
			showNotification(getInvitationErrorMessage(error));
		},
		onUpdateLinkError(error) {
			showNotification(getInvitationErrorMessage(error));
		},
		handleCreateError(error) {
			const NotificationTextByErrorCode = {
				[CollabErrorCode.emptyName]: main_core.Loc.getMessage('IM_NOTIFIER_COLLAB_EMPTY_NAME_ERROR'),
				[CollabErrorCode.duplicateName]: main_core.Loc.getMessage('IM_NOTIFIER_COLLAB_DUPLICATE_NAME_ERROR'),
				[CollabErrorCode.urlInName]: main_core.Loc.getMessage('IM_NOTIFIER_COLLAB_URL_IN_NAME_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_CHAT_CREATE_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[error.code] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		handleUpdateError(error) {
			const NotificationTextByErrorCode = {
				[CollabErrorCode.emptyName]: main_core.Loc.getMessage('IM_NOTIFIER_COLLAB_EMPTY_NAME_ERROR'),
				[CollabErrorCode.duplicateName]: main_core.Loc.getMessage('IM_NOTIFIER_COLLAB_DUPLICATE_NAME_ERROR'),
				[CollabErrorCode.urlInName]: main_core.Loc.getMessage('IM_NOTIFIER_COLLAB_URL_IN_NAME_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_CHAT_UPDATE_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[error.code] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		}
	};

	const DISK_SAVE_TEST_ID = 'im-notifier-file-disk-save-complete';
	const DOWNLOAD_RESTRICTED_TEST_ID = 'im-notifier-file-video-note-download-restricted';
	const markBalloon = (balloon, testId) => {
		if (!balloon) {
			return;
		}
		main_core.Dom.attr(balloon.getContainer(), 'data-testid', testId);
	};
	const FileNotifier = {
		onDiskSaveComplete(isSingleFile = true) {
			const text = isSingleFile ? main_core.Loc.getMessage('IM_NOTIFIER_FILE_DISK_SAVE_COMPLETE') : main_core.Loc.getMessage('IM_NOTIFIER_FILES_DISK_SAVE_COMPLETE');
			markBalloon(showNotification(text), DISK_SAVE_TEST_ID);
		},
		onCopyComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FILE_COPY_COMPLETE'));
		},
		// The menu is closed and the focus is back on its button by the time the server refuses, so the
		// refusal has to reach both channels: the balloon and the screen reader, which the balloon never
		// reaches - it is no live region. Nothing here touches the focus: the user has moved on.
		onVideoNoteDownloadRestricted() {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_FILE_VIDEO_NOTE_DOWNLOAD_RESTRICTED_ERROR');
			markBalloon(showNotification(text), DOWNLOAD_RESTRICTED_TEST_ID);
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		handleUploadError(error) {
			if (error.getCode() === im_v2_const.ErrorCode.file.maxFileSize) {
				showNotification(`${error.getMessage()}<br>${error.getDescription()}`);
			}
		},
		showValidationError(text) {
			if (!text) {
				return;
			}
			showNotification(text);
		}
	};

	const InviteNotifier = {
		onResendComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_INVITE_RESEND_COMPLETE'), {
				autoHideDelay: 2000
			});
		},
		onCancelComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_INVITE_CANCEL_COMPLETE'), {
				autoHideDelay: 2000
			});
		},
		onPartialError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_INVITE_PARTIAL_ERROR'));
		}
	};

	const ConferenceNotifier = {
		onCopyLinkComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CONFERENCE_LINK_COPY_COMPLETE'));
		},
		onPasswordError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_CONFERENCE_PASSWORD_ERROR'));
		}
	};

	const UPLOAD_ERROR_NOTIFICATION_ID = 'im-sticker-upload-error';
	const getLimitMessage = errorCode => {
		if (errorCode === im_v2_const.ErrorCode.sticker.maxStickers) {
			return main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKERS_LIMIT_ERROR');
		}
		if (errorCode === im_v2_const.ErrorCode.sticker.maxPacks) {
			return main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_LIMIT_ERROR');
		}
		return null;
	};
	const StickerNotifier = {
		handleLimits(error) {
			const message = getLimitMessage(error.code);
			if (message) {
				showNotification(message);
			}
		},
		/**
		 * A file refused while it is being uploaded comes with a reason of its own. Several files
		 * refused for the same reason share a notification: its identifier keeps them from stacking.
		 *
		 * The reason is the only text here that is not a phrase of ours - it comes from the uploader -
		 * and the notification draws what it is given as markup, so it is encoded on the way in.
		 */
		onUploadError(message) {
			showNotification(main_core.Text.encode(message), {
				id: `${UPLOAD_ERROR_NOTIFICATION_ID}:${message}`
			});
		},
		/**
		 * The server refuses uploaded files one by one, so a single answer can carry several
		 * reasons at once; every reason is shown once, no matter how many files it hit. A refusal
		 * this side cannot name (a lost connection, an unforeseen answer) is still told about.
		 */
		onUploadErrors(errors) {
			const messages = new Set();
			errors.forEach(({
				code
			}) => {
				const message = getLimitMessage(code) ?? im_v2_lib_sticker.getUploadErrorMessage(code);
				if (message) {
					messages.add(message);
				}
			});
			if (messages.size === 0 && errors.length > 0) {
				messages.add(main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
			}
			messages.forEach(message => showNotification(message));
		},
		onLinkPackComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_LINK_COMPLETE'));
		},
		onLinkPackError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_LINK_ERROR'));
		},
		onCreatePackComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_CREATE_COMPLETE'));
		},
		onUpdatePackComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_UPDATE_COMPLETE'));
		},
		onRemovePackComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_REMOVE_COMPLETE'));
		}
	};

	const SupportNotifier = {
		onVoteClosedError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_VOTE_CLOSED_ERROR'));
		}
	};

	const AI_ERROR_HANDLER_EXTENSION = 'ai.ajax-error-handler';
	const INFO_HELPER_EXTENSION = 'ui.info-helper';

	// the dictation of the agent chat goes to the AI under a context of its own (`DictationManager`)
	const DICTATION_CONTEXT_ID = 'chat_dictation';

	// the baas limit is not a tariff of the portal but a service of the ai module, and the offer of it is
	// the module's own: it alone knows what to show and where
	const BAAS_LIMIT_ERROR_CODE = 'LIMIT_IS_EXCEEDED_BAAS';

	// the slider of spent AI requests - the offer the portal showed for a limit of the copilot before
	// there was a dictation. The server names a slider only when it has one to name: without a promo the
	// engine spells the limit as the bare `LIMIT_IS_EXCEEDED` and sends no data with it at all, and the
	// way out of the balloon has to lead somewhere all the same
	const DEFAULT_LIMIT_SLIDER_CODE = 'limit_copilot_requests';

	// the data the engine puts into a refusal by limit: what of it is filled depends on the tariff and
	// on the zone of the portal

	// the state the engine of the ai module names for a portal on the top Vibe+ tariff
	const VIBE_PLUS_TECHNICAL_LIMIT_STATE = 'TechnicalLimit';
	const isTechnicalLimit = customData => {
		return customData?.vibePlusLimitState === VIBE_PLUS_TECHNICAL_LIMIT_STATE;
	};

	/**
	 * Which slider a spent limit leads to is named by the server: it differs by tariff and by zone
	 * (ERR-005). The baas limit is the one refusal the ai module answers by an offer of its own, and it
	 * alone brings the extension of that module over: an ordinary limit is a slider of the portal and
	 * nothing else.
	 */
	const showLimitOffer = async (errorCode, customData) => {
		try {
			if (errorCode === BAAS_LIMIT_ERROR_CODE) {
				const {
					AjaxErrorHandler
				} = await main_core.Runtime.loadExtension(AI_ERROR_HANDLER_EXTENSION);
				AjaxErrorHandler.handleTextGenerateError({
					errorCode,
					sliderCode: customData?.sliderCode,
					showSliderWithMsg: customData?.showSliderWithMsg,
					vibePlusLimitState: customData?.vibePlusLimitState,
					// the balloon has no element of its own to hang a widget on, so the baas limit is
					// offered by a slider as well
					baasOptions: {
						context: DICTATION_CONTEXT_ID,
						useSlider: true
					}
				});
				return;
			}
			const {
				FeaturePromotersRegistry
			} = await main_core.Runtime.loadExtension(INFO_HELPER_EXTENSION);
			FeaturePromotersRegistry.getPromoter({
				code: customData?.sliderCode ?? DEFAULT_LIMIT_SLIDER_CODE
			}).show();
		} catch (error) {
			im_v2_lib_logger.Logger.error('SpeechNotifier: the offer of the subscription did not load', error);
		}
	};

	/**
	 * A portal on the top Vibe+ tariff has nothing left to buy: the limit of it is technical, and both the
	 * subscription and the text about spent free requests would be about something else. Which of the two
	 * a refusal is, its own data says, so the balloon is shown at once: the panel of the input has already
	 * gone back to its usual look, and a dictation that was dropped without a word is all the user sees
	 * until it appears.
	 */
	const showLimitNotification = (errorCode, customData) => {
		if (isTechnicalLimit(customData)) {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DICTATION_LIMIT_TECHNICAL'));
			return;
		}
		showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DICTATION_LIMIT'), {
			actions: [{
				title: main_core.Loc.getMessage('IM_NOTIFIER_DICTATION_LIMIT_ACTION'),
				events: {
					click: () => showLimitOffer(errorCode, customData)
				}
			}]
		});
	};
	const SpeechNotifier = {
		onRecognitionError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_AUDIO_INPUT_ERROR'));
		},
		// The dictation of the agent chat tells its refusals apart: a voice that was not made out is
		// dictated again, a recognition that never came back is repeated, and a service that is down is
		// waited out or typed around. The failure of the browser dictation above is left alone - it
		// belongs to the other chats, which recognize speech in the browser itself.
		onDictationEmpty() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DICTATION_EMPTY'));
		},
		onDictationUnavailable() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DICTATION_UNAVAILABLE'));
		},
		onDictationMicrophoneDenied(recordingCode) {
			const phrase = recordingCode === 'accessDeniedBySystem' ? 'IM_NOTIFIER_DICTATION_MICROPHONE_DENIED_BY_SYSTEM' : 'IM_NOTIFIER_DICTATION_MICROPHONE_DENIED';
			showNotification(main_core.Loc.getMessage(phrase));
		},
		onDictationFailed() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DICTATION_FAILED'));
		},
		onDictationTimeout() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DICTATION_TIMEOUT'));
		},
		// the only refusal the messenger cannot lift by itself, so the balloon carries the way out with it -
		// unless there is none to carry, and then it says what the refusal really is. The extension of the
		// ai module is loaded behind the way out and not before the balloon
		onDictationLimitExceeded(errorCode, customData) {
			showLimitNotification(errorCode, customData);
		}
	};

	const CallNotifier = {
		onBackgroundFileSizeError(payload) {
			const {
				fileName,
				fileSizeLimit
			} = payload;
			const phrase = main_core.Loc.getMessage('IM_NOTIFIER_CALL_BACKGROUND_FILE_SIZE_ERROR', {
				'#LIMIT#': fileSizeLimit,
				'#FILE_NAME#': fileName
			});
			showNotification(phrase);
		},
		onBackgroundUnsupportedError(fileName) {
			const phrase = main_core.Loc.getMessage('IM_NOTIFIER_CALL_BACKGROUND_FILE_UNSUPPORTED_ERROR', {
				'#FILE_NAME#': fileName
			});
			showNotification(phrase);
		}
	};

	// Scope values of the refusal, as named by PinService::PIN_LIMIT_SCOPE_*
	const PinLimitScope = {
		folder: 'folder',
		project: 'project'
	};
	const PIN_LIMIT_TEST_ID = 'im-recent-pin-limit-error';
	const LimitPhraseByScope = {
		[PinLimitScope.folder]: 'IM_NOTIFIER_RECENT_PIN_LIMIT_FOLDER_ERROR',
		[PinLimitScope.project]: 'IM_NOTIFIER_RECENT_PIN_LIMIT_PROJECT_ERROR'
	};
	const getFolderName = scopeData => {
		if (!main_core.Type.isNumber(scopeData.folderId)) {
			return null;
		}
		const folder = im_v2_application_core.Core.getStore().getters['recent/folders/getById'](scopeData.folderId);
		return main_core.Type.isStringFilled(folder?.title) ? folder.title : null;
	};

	// The project is named by its own chat, and the error carries its chatId - not the dialogId the
	// chats collection is keyed by.
	const getProjectName = scopeData => {
		if (!main_core.Type.isNumber(scopeData.parentChatId)) {
			return null;
		}
		const chat = im_v2_application_core.Core.getStore().getters['chats/getByChatId'](scopeData.parentChatId);
		return main_core.Type.isStringFilled(chat?.name) ? chat.name : null;
	};
	const getScopeName = scopeData => {
		if (scopeData.scope === PinLimitScope.folder) {
			return getFolderName(scopeData);
		}
		if (scopeData.scope === PinLimitScope.project) {
			return getProjectName(scopeData);
		}
		return null;
	};

	// The message names the scope the server counted in, and the client resolves that name itself: the
	// error carries ids only. Two states share the general phrase - an error with no scope at all (the
	// folders feature is off, or the chat sits in no project, and the limit is the overall one of the
	// messenger) and a scope whose name the store cannot name yet. The number stays true in both, while
	// an empty pair of quotes would say nothing.
	const getPinLimitText = error => {
		const scopeData = main_core.Type.isPlainObject(error.customData) ? error.customData : {};
		const scopeName = getScopeName(scopeData);
		if (main_core.Type.isStringFilled(scopeName) && main_core.Type.isNumber(scopeData.limit)) {
			return main_core.Loc.getMessage(LimitPhraseByScope[scopeData.scope], {
				'#NAME#': scopeName,
				'#LIMIT#': scopeData.limit
			});
		}
		return main_core.Loc.getMessage('IM_NOTIFIER_RECENT_PIN_LIMIT_ERROR', {
			'#MAX_PINS#': main_core.Type.isNumber(scopeData.limit) ? scopeData.limit : im_v2_lib_folder.FolderManager.getMaxPinnedChats()
		});
	};
	const RecentNotifier = {
		handlePinError(error) {
			if (error.code === im_v2_const.ErrorCode.folder.pinsLimitExceeded) {
				const text = getPinLimitText(error);

				// the phrase can carry a name a user gave the scope: the balloon renders its content as
				// html and is fed the encoded text, the live region below reads plain text
				showNotification(main_core.Text.encode(text), {
					testId: PIN_LIMIT_TEST_ID
				});
				// the balloon is no live region, and the refusal is the only answer to the gesture
				ui_a11y.LiveAnnouncer.announce(text, 'assertive');
				return;
			}
			const text = main_core.Loc.getMessage('IM_NOTIFIER_RECENT_PIN_DEFAULT_ERROR');
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		},
		onUnpinError() {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_RECENT_UNPIN_DEFAULT_ERROR');
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		}
	};

	const NotificationNotifier = {
		onSubscribeComplete(type) {
			const phrase = main_core.Loc.getMessage('IM_NOTIFIER_SUBSCRIBE_COMPLETE', {
				'#TYPE#': type
			});
			showNotification(phrase);
		},
		onUnsubscribeComplete(type, callback) {
			const params = {
				autoHideDelay: 5000,
				actions: [{
					title: main_core.Loc.getMessage('IM_NOTIFICATIONS_ITEM_MENU_UNSUBSCRIBE_CANCEL'),
					events: {
						click: callback
					}
				}]
			};
			const phrase = main_core.Loc.getMessage('IM_NOTIFIER_UNSUBSCRIBE_COMPLETE', {
				'#TYPE#': type
			});
			showNotification(phrase, params);
		}
	};

	const SharedLinkNotifier = {
		onCopyIndividualLinkComplete(chatType) {
			const NotificationTextByChatType = {
				[im_v2_const.ChatType.collab]: main_core.Loc.getMessage('IM_NOTIFIER_SHARED_LINK_COPY_INDIVIDUAL_COMPLETE_COLLAB'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_SHARED_LINK_COPY_INDIVIDUAL_COMPLETE')
			};
			const notificationText = NotificationTextByChatType[chatType] ?? NotificationTextByChatType.default;
			showNotification(notificationText);
		},
		onClickInvalidLinkError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_SHARED_LINK_CLICK_INVALID_ERROR'));
		},
		onChangeLinkComplete(chatType) {
			const NotificationTextByChatType = {
				[im_v2_const.ChatType.collab]: main_core.Loc.getMessage('IM_NOTIFIER_SHARED_LINK_CHANGE_COMPLETE_COLLAB'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_SHARED_LINK_CHANGE_COMPLETE')
			};
			const notificationText = NotificationTextByChatType[chatType] ?? NotificationTextByChatType.default;
			showNotification(notificationText);
		},
		onChangeLinkError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_SHARED_LINK_CHANGE_ERROR'));
		}
	};

	// `ui.notification` draws the action itself, so the locator of the way back is an option of the action
	// and not markup of ours: a balloon stands outside the tree of whoever asked for it.
	const HIDE_UNDO_TEST_ID = 'im-folder-hide-undo';

	// One name for every notice of a hide, the one offering a way back and the one promising nothing
	// alike: `ui.notification` keeps a single balloon per name and rewrites it, text and actions
	// together, so the next hide replaces the notice of the previous one instead of standing beside it.
	// Two of them read the same word for word and neither names its folder, and a balloon carrying a
	// way back lives at least twenty seconds - long enough for the second hide to land next to it.
	const HIDE_NOTIFICATION_ID = 'im-folder-hide';
	const FolderNotifier = {
		handleCompositionError(error) {
			const NotificationTextByErrorCode = {
				[im_v2_const.ErrorCode.folder.chatNotEligible]: main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_CHAT_NOT_ELIGIBLE_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[error.code] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		// The ways out of the three refusals differ, so they are told apart. An unknown code keeps the
		// general phrase.
		handleSaveListError(error) {
			const NotificationTextByErrorCode = {
				[im_v2_const.ErrorCode.folder.sortStaleScreen]: main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_LIST_STALE_SCREEN_ERROR'),
				[im_v2_const.ErrorCode.folder.hideNotAllowed]: main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_NOT_ALLOWED_ERROR'),
				[im_v2_const.ErrorCode.folder.sortInvalid]: main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_LIST_SAVE_ERROR'),
				default: main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR')
			};
			const notificationText = NotificationTextByErrorCode[error?.code] ?? NotificationTextByErrorCode.default;
			showNotification(notificationText);
		},
		// Every refusal of the composition save reads the same for the user: the server tells apart a
		// missing, a foreign and a non-composite folder, but none of that is his to fix.
		onSourcesSaveError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_SOURCES_SAVE_ERROR'));
		},
		// A refused read leaves the screen with an empty card, which reads as a folder without sources -
		// the notification is the only thing telling the two apart.
		onSourcesLoadError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_SOURCES_LOAD_ERROR'));
		},
		onReadAllError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_READ_ALL_ERROR'));
		},
		onFolderLimitError(maxFolders) {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_LIMIT_ERROR', {
				'#LIMIT#': maxFolders
			}));
		},
		onChatLimitError(maxChats) {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_CHAT_LIMIT_ERROR', {
				'#LIMIT#': maxChats
			}));
		},
		onAddChatComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_CHAT_ADD_COMPLETE'));
		},
		// The promise follows a property of the folder and not the change this hide made: a folder whose
		// chats were in "All" already reads the very same phrase.
		onHideComplete(folderCode, onUndo) {
			if (!im_v2_lib_folder.FolderManager.hasOwnSourceInAll(folderCode)) {
				showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_COMPLETE'), {
					id: HIDE_NOTIFICATION_ID,
					// The rewrite of a balloon drops what the previous hide offered, so a notice that has
					// no way back of its own says so instead of leaving the one standing there.
					actions: []
				});
				return;
			}
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_COMPLETE_CHATS_IN_ALL'), {
				id: HIDE_NOTIFICATION_ID,
				actions: [{
					title: main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_UNDO'),
					testId: HIDE_UNDO_TEST_ID,
					events: {
						click: onUndo
					}
				}]
			});
		},
		onShowComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_FOLDER_SHOW_COMPLETE'));
		}
	};

	const ErrorPhraseByCode = {
		[im_v2_const.ErrorCode.scheduledMessage.sendAtOutOfRange]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE_ERROR',
		[im_v2_const.ErrorCode.scheduledMessage.invalidSendAt]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE_ERROR',
		[im_v2_const.ErrorCode.scheduledMessage.chatNotFound]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_CHAT_NOT_FOUND_ERROR',
		[im_v2_const.ErrorCode.scheduledMessage.accessDenied]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_ACCESS_DENIED_ERROR',
		[im_v2_const.ErrorCode.scheduledMessage.perChatLimitExceeded]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_CHAT_LIMIT_ERROR',
		[im_v2_const.ErrorCode.scheduledMessage.notFound]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_NOT_FOUND_ERROR',
		[im_v2_const.ErrorCode.scheduledMessage.sendingFailed]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SENDING_FAILED_ERROR'
	};
	const ErrorPhraseByValidationField = {
		[im_v2_const.ScheduledMessageField.message]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_TEXT_ERROR',
		[im_v2_const.ScheduledMessageField.sendAt]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE_ERROR'
	};
	const ScheduledMessageNotifier = {
		onCreateComplete() {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_CREATE_COMPLETE');
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		},
		onSendNowComplete() {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_NOW_COMPLETE');
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		},
		onRescheduleComplete(sendAtText) {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_RESCHEDULE_COMPLETE', {
				'#DATE#': sendAtText
			});
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		},
		onDeleteComplete() {
			const text = main_core.Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_DELETE_COMPLETE');
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		},
		onError(code) {
			const phraseCode = ErrorPhraseByCode[code] ?? ErrorPhraseByValidationField[code];
			const text = main_core.Loc.getMessage(phraseCode ?? 'IM_NOTIFIER_DEFAULT_ERROR');
			showNotification(text);
			ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		}
	};

	const EXTENSION_NAME = 'im.v2.lib.notifier.forward';
	let loadingPromise = null;
	const loadForwardNotifier = async () => {
		if (!loadingPromise) {
			loadingPromise = main_core.Runtime.loadExtension(EXTENSION_NAME).then(({
				ForwardNotifier
			}) => ForwardNotifier).catch(error => {
				loadingPromise = null;
				throw error;
			});
		}
		return loadingPromise;
	};
	const ForwardNotifier = {
		async showProgress(params) {
			const notifier = await loadForwardNotifier();
			return notifier.showProgress(params);
		},
		async showResult(params) {
			const notifier = await loadForwardNotifier();
			return notifier.showResult(params);
		},
		async onComplete(operationId, recipientCount) {
			const notifier = await loadForwardNotifier();
			return notifier.onComplete(operationId, recipientCount);
		}
	};

	const Notifier = {
		chat: ChatNotifier,
		message: MessageNotifier,
		collab: CollabNotifier,
		file: FileNotifier,
		invite: InviteNotifier,
		conference: ConferenceNotifier,
		support: SupportNotifier,
		speech: SpeechNotifier,
		call: CallNotifier,
		recent: RecentNotifier,
		sharedLink: SharedLinkNotifier,
		notification: NotificationNotifier,
		sticker: StickerNotifier,
		folder: FolderNotifier,
		scheduledMessage: ScheduledMessageNotifier,
		forward: ForwardNotifier,
		copilot: CopilotNotifier,
		onCopyTextComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_TEXT_COPY_COMPLETE'));
		},
		onCopyLinkComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_LINK_COPY_COMPLETE'));
		},
		onDefaultError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
		},
		/**
		 * The phrase belongs to aiassistant and arrives already translated, so it is not localized here.
		 * It is foreign text and the balloon renders its content as markup, hence the encoding.
		 */
		onCopilotRegenerateError(text) {
			if (!main_core.Type.isStringFilled(text)) {
				this.onDefaultError();
				return;
			}
			showNotification(main_core.Text.encode(text));
		},
		onCopyLinkError() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_LINK_COPY_ERROR'));
		},
		onUpdateLinkComplete() {
			showNotification(main_core.Loc.getMessage('IM_NOTIFIER_LINK_UPDATE_COMPLETE'));
		}
	};

	exports.Notifier = Notifier;
	exports.extractRestErrorCode = extractRestErrorCode;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Event, BX.UI.Accessibility, BX.Messenger.v2.Const, BX.UI.Notification, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Lib);
//# sourceMappingURL=notifier.bundle.js.map
