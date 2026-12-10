/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, ui_vue3, im_public, im_v2_application_core, im_v2_const, im_v2_lib_analytics, im_v2_lib_channel, im_v2_lib_utils, im_v2_provider_service_chat, im_v2_provider_service_message) {
	'use strict';

	const ParentOpener = {
		[im_v2_const.GetParameter.openChat]: (dialogId, messageId) => {
			return im_public.Messenger.openChat(dialogId, messageId);
		},
		[im_v2_const.GetParameter.openTaskComments]: (dialogId, messageId) => {
			return im_public.Messenger.openTaskComments(dialogId, messageId);
		}
	};

	// The address of a thread asks for a panel of the sidebar, and the panels of the sidebar are asked
	// for through the emitter of the application - which no static context has of itself. The root of the
	// messenger hands it over before anything can be routed.
	let emitter = null;
	const Router = {
		bindEvents(context) {
			emitter = context.emitter;
		},
		handleGetParams() {
			const urlParams = new URLSearchParams(window.location.search);
			if (urlParams.has(im_v2_const.GetParameter.openNotifications)) {
				void im_public.Messenger.openNotifications();
			} else if (urlParams.has(im_v2_const.GetParameter.openHistory)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openHistory);
				void im_public.Messenger.openLinesHistory(dialogId);
			} else if (urlParams.has(im_v2_const.GetParameter.openLines)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openLines);
				void im_public.Messenger.openLines(dialogId, extractMessageId(urlParams));
			} else if (urlParams.has(im_v2_const.GetParameter.botContext)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openChat);
				const rawContext = urlParams.get(im_v2_const.GetParameter.botContext);
				let context = {};
				try {
					context = JSON.parse(decodeURIComponent(rawContext));
				} catch {
					console.error('Router: incorrect bot context');
				}
				const cleanUrl = new URL(window.location.href);
				cleanUrl.searchParams.delete(im_v2_const.GetParameter.botContext);
				window.history.replaceState(null, '', cleanUrl);
				void im_public.Messenger.openChatWithBotContext(dialogId, context);
			}
			// LINK-01 stands before the plain chat and task branches: the flag rides on the very same
			// address, and without this branch it would be read as a link to the root message alone.
			else if (isThreadLink(urlParams)) {
				im_v2_lib_analytics.Analytics.getInstance().thread.onOpenFromLink();
				void Router.openThreadLink(urlParams);
			} else if (urlParams.has(im_v2_const.GetParameter.openChat)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openChat);
				void Router.openChatLink(dialogId, extractMessageId(urlParams));
			} else if (urlParams.has(im_v2_const.GetParameter.openSettings)) {
				const settingsSection = urlParams.get(im_v2_const.GetParameter.openSettings);
				void im_public.Messenger.openSettings({
					onlyPanel: settingsSection?.toLowerCase()
				});
			} else if (urlParams.has(im_v2_const.GetParameter.openCopilotChat)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openCopilotChat);
				void im_public.Messenger.openCopilot(dialogId);
			} else if (urlParams.has(im_v2_const.GetParameter.openChannel)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openChannel);
				void im_public.Messenger.openChannel(dialogId);
			} else if (urlParams.has(im_v2_const.GetParameter.openCollab)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openCollab) ?? '';
				const recentType = urlParams.get(im_v2_const.GetParameter.recentType) ?? im_v2_const.RecentType.collabDefault;
				void im_public.Messenger.openCollab(dialogId, {
					compactMode: false,
					recentType
				});
			} else if (urlParams.has(im_v2_const.GetParameter.openSharedLink)) {
				const code = urlParams.get(im_v2_const.GetParameter.openSharedLink);
				void im_public.Messenger.joinChatByCode(code);
			} else if (urlParams.has(im_v2_const.GetParameter.openTaskComments)) {
				const dialogId = urlParams.get(im_v2_const.GetParameter.openTaskComments);
				void im_public.Messenger.openTaskComments(dialogId ?? '', extractMessageId(urlParams));
			}
		},
		/**
		 * LINK-01: the address names the parent chat that carries the thread and, in `IM_MESSAGE`, the root
		 * message the thread hangs on. The parent of a thread can itself be the chat of a task, and then it
		 * is addressed by `IM_TASK` instead of `IM_DIALOG` - the flag applies over either addressing.
		 */
		async openThreadLink(urlParams) {
			const parentParameter = urlParams.has(im_v2_const.GetParameter.openTaskComments) ? im_v2_const.GetParameter.openTaskComments : im_v2_const.GetParameter.openChat;
			const parentDialogId = urlParams.get(parentParameter) ?? '';
			const rootMessageId = extractMessageId(urlParams);
			if (parentDialogId === '' || rootMessageId === 0) {
				return;
			}
			await openThread({
				parentDialogId,
				rootMessageId
			}, ParentOpener[parentParameter]);
		},
		/**
		 * A thread has no screen of its own - it is shown as a panel of the sidebar of its parent chat. The copy-id action
		 * of the message menu hands out the address of the thread itself (AC-031), so such an address is
		 * resolved to the canonical form of LINK-01. The resolution stands beside the open and not in front
		 * of it: the address of an ordinary chat must not wait for a probing request that finds nothing, and
		 * a resolved thread replaces what was opened - the panel needs its parent chat anyway.
		 */
		async openChatLink(dialogId, messageId) {
			const openedChat = im_public.Messenger.openChat(dialogId, messageId);
			const threadTarget = await resolveThreadTarget(dialogId, messageId);
			if (!threadTarget) {
				await openedChat;
				return;
			}

			// the parent chat is opened after the first open has set the layout, and a refusal of an address
			// that turned out to be a thread must not keep the thread itself from opening
			await openedChat.catch(() => {});
			await openThread(threadTarget, ParentOpener[im_v2_const.GetParameter.openChat]);
		}
	};
	const isThreadLink = urlParams => {
		return urlParams.get(im_v2_const.GetParameter.openThread) === im_v2_const.ThreadLinkFlag;
	};
	const extractMessageId = urlParams => {
		let messageId = urlParams.get(im_v2_const.GetParameter.openMessage);
		messageId = messageId ? Number(messageId) : 0;
		return messageId;
	};
	const openThread = async (target, openParent) => {
		const {
			parentDialogId,
			rootMessageId
		} = target;
		await openParent(parentDialogId, rootMessageId);

		// The sidebar of the parent chat has to be listening by then: the request is an event, and one sent
		// before the chat is on screen reaches nobody. The parent chat renders a tick after its layout is
		// set, and a chat that went to another tab instead leaves this one untouched.
		await ui_vue3.nextTick();
		if (!im_public.Messenger.isChatOpened(parentDialogId)) {
			return;
		}

		// the very request the plate under the message and the item of the menu make: the address names
		// the post, the panel discovers the rest
		emitter?.emit(im_v2_const.EventType.sidebar.open, {
			panel: im_v2_const.SidebarDetailBlock.threadDetail,
			dialogId: parentDialogId,
			entityId: String(rootMessageId)
		});
	};
	const resolveThreadTarget = async (dialogId, messageId) => {
		// Only the bare address of a group-shaped chat can be the one the copy-id action produced. A link that
		// already names a message is a link to that message, and a user, an external openlines id or an
		// empty address cannot be a discussion at all - none of them is worth a probing request.
		if (messageId !== 0 || !dialogId || !im_v2_lib_utils.Utils.dialog.isChatDialogId(dialogId)) {
			return null;
		}
		const store = im_v2_application_core.Core.getStore();
		if (!store.getters['chats/get'](dialogId)) {
			// silent on purpose: the open running beside this probe reports a refusal of the very same address
			// itself, and the probe must not touch the loading flag that open has raised
			await new im_v2_provider_service_chat.ChatService().loadChat(dialogId, {
				silent: true
			}).catch(() => {});
		}
		if (!im_v2_lib_channel.ThreadManager.isThread(dialogId)) {
			return null;
		}
		const {
			chatId: threadChatId
		} = store.getters['chats/get'](dialogId, true);
		const parentChat = store.getters['chats/getParent'](dialogId);
		const rootMessageId = await resolveRootMessageId(threadChatId, parentChat.chatId);
		if (!rootMessageId) {
			return null;
		}
		return {
			parentDialogId: parentChat.dialogId,
			rootMessageId
		};
	};
	const resolveRootMessageId = (threadChatId, parentChatId) => {
		const knownRootId = im_v2_application_core.Core.getStore().getters['messages/comments/getMessageIdByChatId'](threadChatId);
		if (knownRootId) {
			return Promise.resolve(knownRootId);
		}
		return new im_v2_provider_service_message.MessageService({
			chatId: parentChatId
		}).loadContextByChatId(threadChatId).catch(() => 0);
	};

	exports.Router = Router;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX.Vue3, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Service);
//# sourceMappingURL=router.bundle.js.map
