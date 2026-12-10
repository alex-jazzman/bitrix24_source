/**
 * @module im/in-app-url/routes
 */
jn.define('im/in-app-url/routes', (require, exports, module) => {
	const { Type } = require('type');
	const { requireLazy } = require('require-lazy');
	const { NotifyManager } = require('notify-manager');
	const { Haptics } = require('haptics');
	const { openPortalPage } = require('in-app-url/portal-page');
	const { Loc } = require('im/messenger/loc');
	const { joinBySharingLink } = require('im/in-app-url/routes/src/sharing-link-handler');

	const {
		EventType,
		ComponentCode,
		DialogActionType,
		FileType,
		OpenDialogContextType,
	} = require('im/messenger/const');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { DialogOpener } = require('im/messenger/api/dialog-opener');

	const openlinesPrefix = 'imol|';

	const checkIsMessengerComponent = () => {
		return BX.componentParameters.get('COMPONENT_CODE', '') === ComponentCode.imMessenger;
	};

	/**
	 * VoteResult resolves its data only inside the messenger component, so a link from elsewhere
	 * goes to the portal page instead of hanging on a spinner.
	 *
	 * @param {?string} signedAttachId
	 * @param {?Object} context
	 * @param {?string} url
	 */
	const openVoteResult = (signedAttachId, context, url) => {
		if (!Type.isStringFilled(signedAttachId) || !checkIsMessengerComponent())
		{
			return openPortalPage(url, context);
		}

		MessengerEmitter.emit(EventType.messenger.openVoteResult, { signedAttachId });

		return null;
	};

	/**
	 * @param {string} dialogId
	 * @param {string|null} messageId
	 */
	const openDialog = async (dialogId, messageId = null) => {
		const openDialogEvent = {
			dialogId,
			context: OpenDialogContextType.link,
		};

		if (Type.isStringFilled(messageId) && Type.isNumber(parseInt(messageId, 10)))
		{
			openDialogEvent.messageId = parseInt(messageId, 10);
			openDialogEvent.withMessageHighlight = true;
		}

		MessengerEmitter.emit(EventType.messenger.openDialog, openDialogEvent);
	};

	/**
	 * LINK-01: the address names the parent chat that carries the thread and, in IM_MESSAGE, the root
	 * message the thread hangs on; the flag asks for the thread of that message to be opened over it.
	 *
	 * The screen of a thread is opened by the plate of its root message, and the plate belongs to the
	 * dialog of the parent chat - so the gesture is handed to that dialog. An open parent takes it
	 * straight away, a closed one right after it opens: reopening the chat the user is already in does
	 * nothing, and the action after opening would never run.
	 *
	 * @param {string} parentDialogId
	 * @param {string} messageId
	 */
	const openThread = async (parentDialogId, messageId) => {
		const rootMessageId = parseInt(messageId, 10);
		if (!Type.isNumber(rootMessageId) || rootMessageId <= 0)
		{
			return;
		}

		const openParentDialog = await getOpenDialog(parentDialogId);
		if (openParentDialog)
		{
			await openParentDialog.goToMessage({ messageId: rootMessageId });
			await openParentDialog.openDiscussionByPostId(rootMessageId);

			return;
		}

		MessengerEmitter.emit(EventType.messenger.openDialog, {
			dialogId: parentDialogId,
			context: OpenDialogContextType.link,
			messageId: rootMessageId,
			withMessageHighlight: true,
			actionsAfterOpen: [
				{
					type: DialogActionType.openComments,
					messageId: rootMessageId,
				},
			],
		});
	};

	/**
	 * @param {string} dialogId
	 * @return {Promise<?Dialog>} the dialog of the chat while it is the open one, null otherwise
	 */
	const getOpenDialog = async (dialogId) => {
		if (!checkIsMessengerComponent())
		{
			return null;
		}

		const { serviceLocator } = await requireLazy('im:messenger/lib/di/service-locator');
		const lastOpenDialog = serviceLocator.get('dialog-manager')?.getLastOpenDialog();

		return String(lastOpenDialog?.getDialogId()) === String(dialogId) ? lastOpenDialog : null;
	};

	/**
	 * @param {string} dialogId
	 * @param {string} context
	 */
	const openDialogWithBotContext = async (dialogId, context) => {
		const openDialogEvent = {
			dialogId,
			context: OpenDialogContextType.link,
		};

		if (Type.isStringFilled(context))
		{
			openDialogEvent.botContextData = context;
		}

		MessengerEmitter.emit(EventType.messenger.openDialog, openDialogEvent);
	};

	/**
	 * @param {string} dialogId
	 */
	const checkIsOpenLineSessionId = (dialogId) => {
		if (!Type.isStringFilled(dialogId))
		{
			return false;
		}

		if (!dialogId.startsWith(openlinesPrefix))
		{
			return false;
		}

		const sessionIdParts = dialogId.split(openlinesPrefix);
		if (sessionIdParts.length !== 2)
		{
			return false;
		}

		return Type.isNumber(Number(sessionIdParts[1]));
	};

	/**
	 * @param {string} dialogId
	 */
	const checkIsOpenLineUserCode = (dialogId) => {
		return !checkIsOpenLineSessionId(dialogId) && dialogId.startsWith(openlinesPrefix);
	};

	const openLineByDialogId = (dialogId, messageId = null) => {
		const openDialogEvent = {
			dialogId,
			dialogTitleParams: {
				chatType: 'lines',
			},
		};

		if (Type.isStringFilled(messageId) && Type.isNumber(parseInt(messageId, 10)))
		{
			openDialogEvent.messageId = parseInt(messageId, 10);
			openDialogEvent.withMessageHighlight = true;
		}

		MessengerEmitter.emit(EventType.messenger.openLine, openDialogEvent);
	};

	const openLineBySessionId = (sessionId, fallbackUrl) => {
		return openLineWithUnknownDialogId({
			sessionId,
			fallbackUrl,
		});
	};

	const openLineByUserCode = (userCode, fallbackUrl) => {
		return openLineWithUnknownDialogId({
			userCode,
			fallbackUrl,
		});
	};

	/**
	 * @param {object} options
	 */
	const openLineWithUnknownDialogId = async (options = {}) => {
		await NotifyManager.showLoadingIndicator();

		let openLinePromise = Promise.reject();
		if (options.userCode)
		{
			openLinePromise = DialogOpener.openLine({
				userCode: options.userCode,
			});
		}
		else if (options.sessionId)
		{
			openLinePromise = DialogOpener.openLine({
				sessionId: Number(options.sessionId),
			});
		}

		openLinePromise
			.catch((error) => {
				console.error(error);

				Haptics.notifyFailure();

				if (Type.isStringFilled(options.fallbackUrl))
				{
					Application.openUrl(options.fallbackUrl);
				}
			})
			.finally(() => {
				NotifyManager.hideLoadingIndicatorWithoutFallback();
			})
		;
	};

	const openMessageAttach = (messageId) => {
		const realUrl = `${currentDomain}/mobile/im/attach.php?messageId=${messageId}`;

		PageManager.openPage({
			url: realUrl,
			titleParams: {
				text: Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_ATTACH_TITLE'),
			},
			backdrop: {
				horizontalSwipeAllowed: false,
			},
		});
	};

	const openMessageGallery = async (messageId) => {
		if (!checkIsMessengerComponent())
		{
			return;
		}

		const { serviceLocator } = await requireLazy('im:messenger/lib/di/service-locator');
		/**
		 * @type MessengerCoreStore
		 */
		const store = serviceLocator.get('core').getStore();
		const fileList = store.getters['filesModel/getListByMessageId'](messageId);
		if (!Type.isArrayFilled(fileList))
		{
			return;
		}

		const isImageGallery = fileList.every((file) => file.type === FileType.image);
		if (isImageGallery)
		{
			const imageList = fileList.map((file, index) => {
				return {
					url: file.urlShow,
					previewUrl: file.urlPreview,
					name: file.name,
					default: index === 1,
				};
			});

			viewer.openImageCollection(imageList);
		}
	};

	const openFile = async (fileId) => {
		if (!checkIsMessengerComponent())
		{
			return;
		}

		const { serviceLocator } = await requireLazy('im:messenger/lib/di/service-locator');
		/**
		 * @type MessengerCoreStore
		 */
		const store = serviceLocator.get('core').getStore();
		const file = store.getters['filesModel/getById'](fileId);
		if (file)
		{
			viewer.openDocument(file.urlDownload, file.name);
		}
	};

	const openCopilotAgreement = async () => {
		try
		{
			const { CopilotUserAgreementWidget } = await requireLazy('im:messenger/controller/copilot-agreement');

			CopilotUserAgreementWidget.open({});
		}
		catch (error)
		{
			console.error(error);
		}
	};

	const openGoToWebWidget = async ({ title = null, hintText = null, redirectUrl = null }) => {
		try
		{
			const { qrauth } = await requireLazy('qrauth/utils');

			qrauth.open({
				title,
				hintText,
				redirectUrl,
				analyticsSection: 'chat',
			});
		}
		catch (error)
		{
			console.error(error);
		}
	};

	/**
	 * @param {InAppUrl} inAppUrl
	 */
	module.exports = (inAppUrl) => {
		// invite link (sharing link)
		inAppUrl.register(
			'/online/\\?IM_CODE=:code$',
			({ code }) => joinBySharingLink(code),
		).name('im:dialog:joinBySharingLink');

		// chat and channel
		inAppUrl.register(
			'/online/\\?IM_DIALOG=:dialogId$',
			({ dialogId }) => openDialog(dialogId),
		).name('im:dialog:openDialog');

		inAppUrl.register(
			'/online/\\?IM_DIALOG=:dialogId&IM_MESSAGE=:messageId$',
			({ dialogId, messageId }) => openDialog(dialogId, messageId),
		).name('im:dialog:goToMessageContext');

		inAppUrl.register(
			'/online/\\?IM_DIALOG=:dialogId&BOT_CONTEXT=',
			({ dialogId }, { queryParams }) => openDialogWithBotContext(
				dialogId,
				queryParams.BOT_CONTEXT,
			),
		).name('im:dialog:openDialogWithBotContext');

		// collab
		inAppUrl.register(
			'/online/\\?IM_COLLAB=:dialogId$',
			({ dialogId }) => openDialog(dialogId),
		).name('im:dialog:openByCollabLink');

		// CoPilot
		inAppUrl.register(
			'/online/\\?IM_COPILOT=:dialogId$',
			({ dialogId }) => openDialog(dialogId),
		).name('im:copilot:openDialog');

		inAppUrl.register(
			'/online/\\?IM_TASK=:dialogId$',
			({ dialogId }) => openDialog(dialogId),
		).name('im:task:openDialog');

		inAppUrl.register(
			'/online/\\?IM_TASK=:dialogId&IM_MESSAGE=:messageId$',
			({ dialogId, messageId }) => openDialog(dialogId, messageId),
		).name('im:task:goToMessageContext');

		inAppUrl.register(
			'/online/\\?IM_COPILOT=:dialogId&IM_MESSAGE=:messageId$',
			({ dialogId, messageId }) => openDialog(dialogId, messageId),
		).name('im:copilot:goToMessageContext');

		// thread (LINK-01)
		// Stands above the openlines route for IM_DIALOG: a route is picked by the first match, and the
		// message routes above end at IM_MESSAGE, so this very address would otherwise be read as an
		// openlines one and open nothing at all. The order of the parameters is part of the form - the
		// web writes the parent, the message and the flag exactly so - and the flag is only ever Y.
		inAppUrl
			.addRoute('/online/\\?IM_DIALOG=:dialogId&IM_MESSAGE=:messageId&IM_THREAD=Y$')
			.addRoute('/online/\\?IM_TASK=:dialogId&IM_MESSAGE=:messageId&IM_THREAD=Y$')
			.handler(({ dialogId, messageId }) => openThread(dialogId, messageId))
			.name('im:thread:openByLink');

		inAppUrl.register(
			'/online/\\?AI_UX_TRIGGER=box_agreement$',
			() => openCopilotAgreement(),
		).name('im:copilot:agreement');

		inAppUrl.register(
			'/online/\\?FEATURE_PROMOTER=limit_boost_copilot',
			() => openGoToWebWidget({
				title: Loc.getMessageWithCopilotBotName('IMMOBILE_ELEMENT_DIALOG_MESSAGE_COPILOT_BAAS_LIMIT_TITLE_MSGVER_1'),
				hintText: Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_COPILOT_BAAS_LIMIT_HINT'),
				redirectUrl: '/?feature_promoter=limit_boost_copilot',
			}),
		).name('im:copilot:openGoToWeb');

		inAppUrl.register(
			'/online/\\?FEATURE_PROMOTER=limit_subscription_market_access_buy_marketplus',
			() => openGoToWebWidget({
				title: Loc.getMessageWithCopilotBotName('IMMOBILE_ELEMENT_DIALOG_MESSAGE_SUBSCRIPTION_BAAS_LIMIT_TITLE_MSGVER_1'),
				hintText: Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_SUBSCRIPTION_BAAS_LIMIT_HINT'),
				redirectUrl: '/online/?FEATURE_PROMOTER=limit_subscription_market_access_buy_marketplus',
			}),
		).name('im:aiAssistant_openGoToWeb');

		// lines
		inAppUrl.register(
			'/online/\\?IM_LINES=:dialogId$',
			({ dialogId }) => openLineByDialogId(dialogId),
		).name('im:openline:openLine');

		inAppUrl.register(
			'/online/\\?IM_LINES=:dialogId&IM_MESSAGE=:messageId$',
			({ dialogId, messageId }) => openLineByDialogId(dialogId, messageId),
		).name('im:openline:goToMessageContext');

		inAppUrl.register(
			'/online/\\?IM_DIALOG=',
			(params, { queryParams = {}, url = '' }) => {
				const dialogId = queryParams.IM_DIALOG;
				if (checkIsOpenLineUserCode(dialogId))
				{
					void openLineByUserCode(dialogId, url);
				}
				else if (checkIsOpenLineSessionId(dialogId))
				{
					const sessionId = dialogId.replace(openlinesPrefix, '');
					void openLineBySessionId(sessionId, url);
				}
			},
		).name('im:openline:openDialog');

		inAppUrl.register(
			'/online/\\?IM_HISTORY=',
			(params, { queryParams = {}, url = '' }) => {
				const historyId = queryParams.IM_HISTORY;
				if (checkIsOpenLineSessionId(historyId))
				{
					const sessionId = historyId.replace(openlinesPrefix, '');
					void openLineBySessionId(sessionId, url);
				}
			},
		).name('im:openline:openHistory');

		// internal handlers
		inAppUrl.register(
			'/immobile/in-app/message-attach/:messageId',
			({ messageId }) => openMessageAttach(messageId),
		).name('im:message:attach:open');

		inAppUrl.register(
			'/immobile/in-app/message-gallery/:messageId',
			({ messageId }) => openMessageGallery(messageId),
		).name('im:message:gallery:open');

		inAppUrl.register(
			'/immobile/in-app/file-open/:fileId',
			({ fileId }) => openFile(fileId),
		).name('im:message:gallery:open');

		inAppUrl.register(
			'/immobile/in-app/helpdesk=:articleCode',
			({ articleCode }) => helpdesk.openHelpArticle(articleCode, 'helpdesk'),
		).name('im:helpdesk');

		inAppUrl
			.addRoute('/bitrix/components/bitrix/voting.attached.result/slider.php\\?signedAttachId=')
			.addRoute('/vote-result/:signedAttachId')
			.handler(({ signedAttachId }, { queryParams = {}, context, url }) => (
				openVoteResult(signedAttachId ?? queryParams.signedAttachId, context, url)
			))
			.name('im:vote:result:open');
	};
});
