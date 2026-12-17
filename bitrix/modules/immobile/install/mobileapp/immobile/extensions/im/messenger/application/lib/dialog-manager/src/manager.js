/**
 * @module im/messenger/application/lib/dialog-manager/src/manager
 */
jn.define('im/messenger/application/lib/dialog-manager/src/manager', (require, exports, module) => {
	const { Type } = require('type');
	const {
		DialogType,
		ErrorType,
		EventType,
	} = require('im/messenger/const');
	const { DialogHelper, OpenlineHelper } = require('im/messenger/lib/helper');
	const { VisibilityManager } = require('im/messenger/lib/visibility-manager');
	const { createOpenTaskCommentsOptions } = require('im/messenger/lib/integration/tasksmobile/comments/opener');
	const {
		Notification,
		ToastType,
	} = require('im/messenger/lib/ui/notification');
	const { ChatService } = require('im/messenger/provider/services/chat');
	const { normalizeOpenDialogOptions } = require('im/messenger/application/lib/dialog-manager/src/normalizer');
	const {
		createDialogByChatType,
		createDialogByModel,
	} = require('im/messenger/application/lib/dialog-manager/src/resolver');
	const { NestedNavigationStrategy } = require('im/messenger/application/lib/dialog-manager/src/nested-strategy/nested-navigation');
	const { ChannelCommentsNestedStrategy } = require('im/messenger/application/lib/dialog-manager/src/nested-strategy/channel-comments');
	const { DialogOpenContext } = require('im/messenger/application/lib/dialog-manager/src/open-context');
	const {
		ProjectsTariffRestrictionFilter,
	} = require('im/messenger/application/lib/dialog-manager/src/open-filter/projects-tariff-restriction');
	const { Feature } = require('im/messenger/lib/feature');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { PerfPoint } = require('debug/prism');
	const { openPlanLimitsWidgetByError } = require('im/messenger/lib/plan-limit');

	/**
	 * The open context loads a model only to derive the facts of the open, and the only model it
	 * loads is the parent of the chat being opened. A parent that refuses is no refusal of what
	 * the user asked for: the chat opens and only the chain above it degrades, so the standard
	 * presentation has nothing to say over it.
	 *
	 * @return {boolean}
	 */
	const keepParentRefusalSilent = () => true;

	const NESTED_STRATEGY_POINT_KEY = 'nested-strategy';

	/**
	 * @class DialogManager
	 */
	class DialogManager
	{
		/** @type {Array<Dialog>} */
		#dialogList = [];
		#chatService = new ChatService();
		/** @type {Map<string, Promise<{ chatId: number }>>} */
		#loadingPromises = new Map();
		/**
		 * Dialog ids whose open() is still in flight. VisibilityManager only starts
		 * reporting a dialog as visible after its widget is ready, so without this guard
		 * repeated taps (the recent throttle window is shorter than widget creation) open
		 * the same dialog several times.
		 * @type {Set<string>}
		 */
		#openingDialogIds = new Set();
		/**
		 * Conditions of the strategies are mutually exclusive over the facts of the open context,
		 * so the order here carries no meaning.
		 * @type {BaseNestedStrategy[]}
		 */
		#nestedStrategies = [
			new NestedNavigationStrategy(),
			new ChannelCommentsNestedStrategy(),
		];
		/** @type {BaseOpenDialogFilter[]} */
		#openFilters = [
			new ProjectsTariffRestrictionFilter(),
		];

		constructor()
		{
			this.logger = getLoggerWithContext('messenger--dialog-manager', this);
		}

		/**
		 * @return {Dialog|null}
		 */
		getFirstOpenDialog()
		{
			return this.getOpenDialogByIndex(0);
		}

		/**
		 * @return {Dialog|null}
		 */
		getLastOpenDialog()
		{
			return this.getOpenDialogByIndex(this.#dialogList.length - 1);
		}

		/**
		 * @return {Dialog|null}
		 */
		getOpenDialogByIndex(index)
		{
			return (Type.isArrayFilled(this.#dialogList) && this.#dialogList[index]) ? this.#dialogList[index] : null;
		}

		/**
		 * Answers whether the chat already has a screen in the chain, which the visibility
		 * check does not: it only tells whether the chat is on top. The first match is
		 * returned, not the last - activating the earliest screen is what collapses a chain
		 * of duplicates instead of adding to it.
		 *
		 * @param {DialogId} dialogId
		 * @return {Dialog|null}
		 */
		getOpenDialogByDialogId(dialogId)
		{
			return this.#findOpenDialogsByDialogId(dialogId)[0] ?? null;
		}

		/**
		 * The screen of the chat the user actually sees when several copies of it lie in the
		 * chain: the last one opened is the one on top. Callers that navigate inside a visible
		 * chat need this one, not the earliest.
		 *
		 * @param {DialogId} dialogId
		 * @return {Dialog|null}
		 */
		getLastOpenDialogByDialogId(dialogId)
		{
			return this.#findOpenDialogsByDialogId(dialogId).at(-1) ?? null;
		}

		/**
		 * Every screen of the chat at once, for callers that have to try them in turn:
		 * activation by widget code works inside one navigation context, so a chat opened
		 * from another section is in the registry but cannot be popped to.
		 *
		 * @param {DialogId} dialogId
		 * @return {Array<Dialog>} in the order of the registry, the earliest screen first
		 */
		getOpenDialogsByDialogId(dialogId)
		{
			return this.#findOpenDialogsByDialogId(dialogId);
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {Array<Dialog>} in the order of the registry, the earliest screen first
		 */
		#findOpenDialogsByDialogId(dialogId)
		{
			if (!Type.isStringFilled(dialogId))
			{
				return [];
			}

			// A dialog opened optimistically reaches the registry before it has an id of its
			// own, so an entry without one is skipped rather than compared.
			return this.#dialogList.filter((dialog) => {
				const openDialogId = dialog?.getDialogId();

				return openDialogId && String(openDialogId) === String(dialogId);
			});
		}

		/**
		 * @param {DialogOpenOptions} options
		 * @param {PageManager} parentWidget
		 * @return {Promise<boolean>}
		 */
		async openDialog(options, parentWidget = PageManager)
		{
			const normalizedOptions = normalizeOpenDialogOptions(options);
			const dialogId = normalizedOptions.dialogId;
			if (!Type.isStringFilled(dialogId))
			{
				return false;
			}

			// Claim the dialog id synchronously, before any await. The visibility check below
			// yields, so adding to the set only after it would let a second concurrent call
			// pass this guard before the first one claims the id (check-then-act race).
			if (this.#openingDialogIds.has(dialogId))
			{
				this.logger.log('openDialog: skip, dialog is already opening', dialogId);

				return false;
			}
			this.#openingDialogIds.add(dialogId);

			try
			{
				const isVisible = await this.#isDialogVisible(dialogId);
				if (isVisible)
				{
					return false;
				}

				return await this.#openDialogInternal(dialogId, normalizedOptions, options, parentWidget);
			}
			finally
			{
				this.#openingDialogIds.delete(dialogId);
			}
		}

		/**
		 * @param {string} dialogId
		 * @param {DialogOpenOptions} normalizedOptions
		 * @param {DialogOpenOptions} options
		 * @param {PageManager} parentWidget
		 * @return {Promise<boolean>}
		 */
		async #openDialogInternal(dialogId, normalizedOptions, options, parentWidget)
		{
			const openPerfPoint = new PerfPoint('open-dialog', `dialog ${dialogId}`).start();

			if (this.#isOpenCanceled(normalizedOptions, dialogId))
			{
				openPerfPoint.end();

				return false;
			}

			if (normalizedOptions.makeTabActive)
			{
				PageManager.getNavigator().makeTabActive();
			}

			const resolveResult = await this.#resolveDialog(normalizedOptions, options);
			if (!resolveResult)
			{
				openPerfPoint.end();

				return false;
			}

			const { dialog, dialogModel } = resolveResult;
			// eslint-disable-next-line no-param-reassign
			normalizedOptions = resolveResult.options;

			// The refusal of the model reaches the caller through onOpenError, and a caller that turns
			// it into a cancellation is answered here and not three steps later: a chat whose type came
			// with the options is resolved without a model of its own, so the open would otherwise raise
			// the nested chain and build the screen over a chat the user may not read.
			if (this.#isOpenCanceled(normalizedOptions, dialogId))
			{
				openPerfPoint.end();

				return false;
			}

			const context = new DialogOpenContext({
				dialogModel,
				options: normalizedOptions,
				parentWidget,
				loadDialogModel: (id) => this.#loadDialogModel(id, keepParentRefusalSilent),
			});

			if (!await this.#applyOpenFilters(context))
			{
				openPerfPoint.end();

				return false;
			}

			const dialogHelper = dialogModel ? DialogHelper.createByModel(dialogModel) : null;

			openPerfPoint.startPoint(NESTED_STRATEGY_POINT_KEY);
			const shouldApplyNestedStrategy = await this.#shouldApplyNestedStrategy(normalizedOptions, context);
			if (shouldApplyNestedStrategy)
			{
				await this.#applyNestedStrategy(dialogHelper, await this.#collectNestedStrategyFacts(context));
			}
			openPerfPoint.endPoint(NESTED_STRATEGY_POINT_KEY, { applied: shouldApplyNestedStrategy });

			// The last point before the open reaches the screen. A caller that has stopped waiting
			// for it - the nested strategy past its timeout - cancels here, so an open asked for
			// long ago never lands over whatever the user is looking at by now.
			if (this.#isOpenCanceled(normalizedOptions, dialogId))
			{
				openPerfPoint.end();

				return false;
			}

			if (this.#isOpenline(dialogHelper))
			{
				this.#openAsOpenline(dialog, dialogHelper);
				openPerfPoint.end();

				return true;
			}

			const trackedOptions = this.#trackDialog(dialog, normalizedOptions);

			this.logger.log('openDialog: options: ', trackedOptions);

			await dialog.open(trackedOptions, parentWidget, openPerfPoint);

			return true;
		}

		/**
		 * A caller may stop waiting for an open it started: the parent chat the nested strategy
		 * gave up on past its timeout is the case the option exists for. The answer is asked for
		 * only where the open would become visible, so a cancelled open costs nothing but the
		 * work already done.
		 *
		 * @param {DialogOpenOptions} normalizedOptions
		 * @param {string} dialogId
		 * @return {boolean}
		 */
		#isOpenCanceled(normalizedOptions, dialogId)
		{
			if (!Type.isFunction(normalizedOptions.shouldCancelOpen) || normalizedOptions.shouldCancelOpen() !== true)
			{
				return false;
			}

			this.logger.log('openDialog: cancelled by the caller before the dialog was shown', dialogId);

			return true;
		}

		/**
		 * @param {string} dialogId
		 * @return {Promise<boolean>}
		 */
		async #isDialogVisible(dialogId)
		{
			return VisibilityManager.getInstance().checkIsDialogVisible({
				dialogId,
				currentContextOnly: true,
			});
		}

		/**
		 * @param {DialogOpenOptions} normalizedOptions
		 * @param {DialogOpenOptions} originalOptions
		 * @return {Promise<{dialog: Dialog, dialogModel: DialoguesModelState|null, options: DialogOpenOptions}|null>}
		 */
		async #resolveDialog(normalizedOptions, originalOptions)
		{
			const dialogId = normalizedOptions.dialogId;
			const dialogModel = await this.#loadDialogModel(dialogId, normalizedOptions.onOpenError);

			let dialog = await createDialogByChatType(normalizedOptions.chatType);
			this.logger.log('resolveDialog: dialog by chatType', dialog);
			if (dialog)
			{
				return { dialog, dialogModel, options: normalizedOptions };
			}

			if (!Type.isPlainObject(dialogModel))
			{
				return null;
			}

			dialog = await createDialogByModel(dialogModel);

			// TODO: MessengerV2 generalize the processing of chat integrations
			let options = normalizedOptions;
			if (
				!Type.isPlainObject(originalOptions.integrationSettings)
				&& dialogModel.type === DialogType.tasksTask
				// the model read from the local database carries entityId as a number, the server one as a string
				&& (Type.isStringFilled(dialogModel.entityId) || Number(dialogModel.entityId) > 0)
			)
			{
				options = {
					...options,
					...createOpenTaskCommentsOptions(
						dialogModel.chatId,
						Number(dialogModel.entityId),
						normalizedOptions.messageId,
					),
				};
			}

			this.logger.log('resolveDialog: dialog by model', dialog);

			return { dialog, dialogModel, options };
		}

		/**
		 * @param {DialogOpenOptions} normalizedOptions
		 * @param {DialogOpenContext} context
		 * @return {Promise<boolean>}
		 */
		async #shouldApplyNestedStrategy(normalizedOptions, context)
		{
			if (normalizedOptions.skipNestedStrategy)
			{
				return false;
			}

			if (!Feature.isNestedChatAvailable)
			{
				return false;
			}

			if (await context.isProjectOrChildOfProject())
			{
				return true;
			}

			return context.isChannelComment();
		}

		/**
		 * The facts are read once here and handed to the strategies, so that a strategy asked
		 * about a case that is not its own never reaches for the context on its own.
		 *
		 * @param {DialogOpenContext} context
		 * @return {Promise<NestedStrategyFacts>}
		 */
		async #collectNestedStrategyFacts(context)
		{
			return {
				isProjectOrChildOfProject: await context.isProjectOrChildOfProject(),
				isChannelComment: await context.isChannelComment(),
				parentChatIdFromOptions: context.parentChatIdFromOptions(),
				parentDialogId: context.parentDialogId(),
			};
		}

		/**
		 * @param {DialogOpenContext} context
		 * @return {Promise<boolean>}
		 */
		async #applyOpenFilters(context)
		{
			// Sequential with early exit. Filters enforce business policy and may have
			// side effects, so subsequent filters never run after a block or a failure.
			// A filter that throws is treated as a block: state is unknown, policy could
			// be bypassed otherwise. Surface a generic error toast.
			for (const filter of this.#openFilters)
			{
				try
				{
					// eslint-disable-next-line no-await-in-loop
					const allowed = await filter.allow(context);
					if (!allowed)
					{
						return false;
					}
				}
				catch (error)
				{
					this.logger.error('applyOpenFilters: filter threw, blocking open', error);
					Notification.showErrorToast();

					return false;
				}
			}

			return true;
		}

		/**
		 * @param {string} dialogId
		 * @param {function(DialogOpenError): boolean} [onOpenError] - answering true means the
		 *        refusal is presented by the caller or deliberately not presented at all, so the
		 *        standard toast is skipped
		 * @return {Promise<DialoguesModelState|null>}
		 */
		async #loadDialogModel(dialogId, onOpenError)
		{
			try
			{
				return await this.#chatService.getDialogByDialogId(dialogId);
			}
			catch (error)
			{
				if (!(Type.isFunction(onOpenError) && onOpenError(error) === true))
				{
					DialogManager.showToastByOpenDialogError(error);
				}

				this.logger.error('loadDialogModel: failed to load dialog', dialogId, error);
				await openPlanLimitsWidgetByError(error?.[0] ?? error ?? {});

				return null;
			}
		}

		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @param {NestedStrategyFacts} facts
		 * @return {Promise<void>}
		 */
		async #applyNestedStrategy(dialogHelper, facts)
		{
			const strategy = this.#nestedStrategies.find((s) => s.shouldApply(dialogHelper, facts));
			if (!strategy)
			{
				return;
			}

			try
			{
				await strategy.execute(dialogHelper, facts);
			}
			catch (error)
			{
				this.logger.error('applyNestedStrategy: failed', error);
			}
		}

		/**
		 * @param {Dialog} dialog
		 * @param {DialogOpenOptions} normalizedOptions
		 * @return {DialogOpenOptions}
		 */
		#trackDialog(dialog, normalizedOptions)
		{
			this.#dialogList.push(dialog);

			const originalCloseHandler = Type.isFunction(normalizedOptions.onClose)
				? normalizedOptions.onClose
				: () => {}
			;

			return {
				...normalizedOptions,
				onClose: () => {
					this.#dialogList = this.#dialogList.filter((openDialog) => openDialog !== dialog);
					BX.postComponentEvent(EventType.messenger.dialogClosed, [{ dialogId: normalizedOptions.dialogId }]);
					originalCloseHandler();
				},
			};
		}

		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @return {boolean}
		 */
		#isOpenline(dialogHelper)
		{
			return OpenlineHelper.shouldUseWebDialog(dialogHelper?.dialogModel?.type);
		}

		/**
		 * @param {Dialog} dialog
		 * @param {DialogHelper} dialogHelper
		 */
		#openAsOpenline(dialog, dialogHelper)
		{
			dialog.openLine({
				dialogId: dialogHelper.dialogId,
				dialogTitleParams: {
					chatType: DialogType.lines,
				},
			});
		}

		/**
		 * @param {Object} options
		 * @param {() => Promise<{ chatId: number }>} options.dataLoader
		 * @param {string} options.chatType
		 * @return {Promise<boolean>}
		 */
		async openOptimisticDialog(options)
		{
			const chatType = options.chatType;
			const loadingPromise = this.#getOrStoreLoadingPromise(chatType, options.dataLoader);

			const dialog = await createDialogByChatType(chatType);
			this.#dialogList.push(dialog);

			const onClose = () => {
				this.#dialogList = this.#dialogList.filter((d) => d !== dialog);
			};

			await dialog.openOptimistic({
				onClose,
				loadingPromise,
				chatType,
			});

			return true;
		}

		/**
		 * @param {string} chatType
		 * @param {() => Promise<{ chatId: number }>} dataLoader
		 * @return {Promise<{ chatId: number }>}
		 */
		#getOrStoreLoadingPromise(chatType, dataLoader)
		{
			const existing = this.#loadingPromises.get(chatType);
			if (existing)
			{
				return existing;
			}

			const promise = dataLoader();
			this.#loadingPromises.set(chatType, promise);
			// eslint-disable-next-line promise/catch-or-return
			promise.finally(() => {
				this.#loadingPromises.delete(chatType);
			});

			return promise;
		}

		static showToastByOpenDialogError(error)
		{
			const errorCode = error[0]?.code;
			switch (errorCode)
			{
				case ErrorType.dialog.accessDenied:
					Notification.showToast(ToastType.chatAccessDenied);
					break;

				case ErrorType.dialog.chatNotFound:
					Notification.showToast(ToastType.chatAccessDenied);
					break;

				case ErrorType.networkError:
					Notification.showOfflineToast();
					break;

				default:
					break;
			}
		}
	}

	module.exports = {
		DialogManager,
	};
});
