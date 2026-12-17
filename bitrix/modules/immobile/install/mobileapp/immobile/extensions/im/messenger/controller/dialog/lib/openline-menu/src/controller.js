/**
 * @module im/messenger/controller/dialog/lib/openline-menu/src/controller
 */
jn.define('im/messenger/controller/dialog/lib/openline-menu/src/controller', (require, exports, module) => {
	const { confirmDestructiveAction } = require('alert');
	const { isOnline: defaultIsOnline } = require('device/connection');
	const { UIMenu } = require('layout/ui/menu');
	const { requireLazy } = require('require-lazy');
	const { Loc } = require('im/messenger/loc');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { Feature } = require('im/messenger/lib/feature');
	const { OpenlineHelper } = require('im/messenger/lib/helper');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	require('im/messenger/provider/services/openline');
	const {
		OpenlineHeaderMenu,
		OpenlineHeaderMenuSections,
		OpenlineHeaderMenuIcon,
	} = require('im/messenger/controller/dialog/lib/openline-menu/src/items');
	const {
		OpenlineTransferLinesLoader,
		OPENLINE_TRANSFER_LINES_WAIT_MS,
	} = require('im/messenger/controller/dialog/lib/openline-menu/src/lines-loader');

	const logger = getLoggerWithContext('dialog--openline-menu', 'OpenlineHeaderMenuController');

	const DIALOG_LOCATOR_KEY = 'openline-header-menu';

	/**
	 * @desc The lines are awaited while the selector extension loads. A failed request leaves the employees only
	 * and is told to the operator; a refusal by rights has no lines tab.
	 * @param {OpenlineHeaderMenuTransferSelectorParams} params
	 * @param {(extension: string) => Promise<object>} [loadExtension]
	 * @return {Promise<void>}
	 */
	const openTransferSelectorLazily = async (
		{ dialogId, onSelect, getLinesResult, showErrorToast },
		loadExtension = requireLazy,
	) => {
		const [{ OpenlineTransferSelector }, result] = await Promise.all([
			loadExtension('im:messenger/controller/selector/openline-transfer'),
			getLinesResult(),
		]);

		if (result.status === 'failed')
		{
			showErrorToast(Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_TRANSFER_LINES_ERROR'));
		}

		await new OpenlineTransferSelector({
			dialogId,
			onSelect,
			getActiveLines: () => Promise.resolve(result.lines),
		}).open();
	};

	/**
	 * @desc The "more" menu of the openline chat header: the operator actions of the current model.
	 */
	class OpenlineHeaderMenuController
	{
		/**
		 * @desc One menu per dialog: the header and the bottom panel share it through the dialog locator.
		 * @param {{ dialogId: DialogId, dialogLocator: DialogLocator }} params
		 * @return {OpenlineHeaderMenuController}
		 */
		static getOrCreate({ dialogId, dialogLocator })
		{
			const menu = dialogLocator?.get(DIALOG_LOCATOR_KEY);
			if (menu)
			{
				return menu;
			}

			const createdMenu = new OpenlineHeaderMenuController({ dialogId });
			dialogLocator?.add(DIALOG_LOCATOR_KEY, createdMenu);

			return createdMenu;
		}

		/**
		 * @desc The operator actions of the menu: the actions of the current bottom panel are not repeated in it.
		 * @param {DialogId} dialogId
		 * @return {Array<OpenlineOperatorAction>}
		 */
		static getMenuActions(dialogId)
		{
			const actions = ChatPermission.getOpenlineActions(dialogId);
			const bottomActions = OpenlineHeaderMenuController.#getBottomActions(dialogId, actions);

			return actions.filter((action) => !bottomActions.includes(action));
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {Array<OpenlineOperatorAction>} actions
		 * @return {Array<OpenlineOperatorAction>}
		 */
		static #getBottomActions(dialogId, actions)
		{
			// A chat with the text field turned off hides the bottom panel and the button together with the input.
			const dialog = serviceLocator.get('core')?.getStore().getters['dialoguesModel/getById'](dialogId);
			if (dialog?.textFieldEnabled === false)
			{
				return [];
			}

			if (Feature.isChatBottomButtonsPanelSupported)
			{
				return OpenlineHelper.resolveBottomPanel(actions)?.buttons.map(({ id }) => id) ?? [];
			}

			const button = OpenlineHelper.resolveBottomButton(actions);

			return button ? [button.action] : [];
		}

		/**
		 * @param {OpenlineHeaderMenuControllerOptions} options
		 */
		constructor({
			dialogId,
			createMenu = (params) => new UIMenu(params),
			confirm = confirmDestructiveAction,
			isOnline = defaultIsOnline,
			openTransferSelector = openTransferSelectorLazily,
			linesLoader = new OpenlineTransferLinesLoader(),
			showErrorToast = (message) => Notification.showErrorToast({ message }),
		})
		{
			this.dialogId = dialogId;
			this.createMenu = createMenu;
			this.confirm = confirm;
			this.isOnline = isOnline;
			this.openTransferSelector = openTransferSelector;
			this.linesLoader = linesLoader;
			this.showErrorToast = showErrorToast;

			/** @type {IOpenlineHeaderMenu|null} */
			this.menu = null;

			/** @type {Array<PopupMenuActionItem>} */
			this.items = [];

			/** @type {boolean} */
			this.isTransferSelectorOpening = false;
		}

		/**
		 * @return {Array<PopupMenuActionItem>}
		 */
		getItems()
		{
			return OpenlineHeaderMenu.buildItems(OpenlineHeaderMenuController.getMenuActions(this.dialogId))
				.map(({ action, locKey, testId, sectionCode, isDestructive }) => ({
					id: action,
					title: Loc.getMessage(locKey),
					icon: OpenlineHeaderMenuIcon[action],
					testId,
					sectionCode,
					isDestructive,
					onItemSelected: () => this.handleAction(action),
				}));
		}

		/**
		 * @return {void}
		 */
		show()
		{
			// The reply window ends by the clock without a store mutation, so the items are rebuilt before each show.
			this.refresh();
			if (this.items.some(({ id }) => id === 'transfer'))
			{
				this.linesLoader.prefetch();
			}

			if (this.items.length === 0)
			{
				return;
			}

			this.menu ??= this.createMenu({
				items: this.items,
				sections: [...OpenlineHeaderMenuSections],
			});
			this.menu.show();
		}

		/**
		 * @return {void}
		 */
		refresh()
		{
			const items = this.getItems();
			this.items = items;
			this.menu?.setProvider(() => items);

			if (items.length === 0)
			{
				this.menu?.hide();
			}
		}

		/**
		 * @param {OpenlineOperatorAction} action
		 * @return {Promise<void>}
		 */
		async handleAction(action)
		{
			if (!this.isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			if (!ChatPermission.getOpenlineActions(this.dialogId).includes(action))
			{
				return;
			}

			try
			{
				await this.runAction(action);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.handleAction error:`, action, error);
			}
		}

		/**
		 * @private
		 * @param {OpenlineOperatorAction} action
		 * @return {Promise<void>}
		 */
		async runAction(action)
		{
			const service = serviceLocator.get('openline-service');

			switch (action)
			{
				case 'answer': {
					await service.answer(this.dialogId);

					return;
				}

				case 'finish': {
					const isFinished = await service.finish(this.dialogId);
					if (isFinished)
					{
						await service.finalizeClosedChat(this.dialogId);
					}

					return;
				}

				case 'skip': {
					const isSkipped = await service.skip(this.dialogId);
					if (isSkipped)
					{
						await service.finalizeClosedChat(this.dialogId);
					}

					return;
				}

				case 'spam': {
					const isConfirmed = await this.confirmSpam();
					if (!isConfirmed)
					{
						return;
					}

					const isMarked = await service.spam(this.dialogId);
					if (isMarked)
					{
						await service.finalizeClosedChat(this.dialogId);
					}

					return;
				}

				case 'transfer': {
					await this.openTransferSelectorOnce();

					break;
				}

				default: {
					break;
				}
			}
		}

		/**
		 * @desc The selector opens after the network answers, a repeated tap meanwhile would open a second one.
		 * @private
		 * @return {Promise<void>}
		 */
		async openTransferSelectorOnce()
		{
			if (this.isTransferSelectorOpening)
			{
				return;
			}

			this.isTransferSelectorOpening = true;
			try
			{
				await this.openTransferSelector({
					dialogId: this.dialogId,
					onSelect: (transferId) => this.transfer(transferId),
					getLinesResult: () => this.linesLoader.wait(OPENLINE_TRANSFER_LINES_WAIT_MS),
					showErrorToast: this.showErrorToast,
				});
			}
			finally
			{
				this.isTransferSelectorOpening = false;
			}
		}

		/**
		 * @private
		 * @param {number|string} transferId the user id or the `queue<N>` string
		 * @return {Promise<void>}
		 */
		async transfer(transferId)
		{
			// The selector stays open for a while: the session may have changed and the network may be lost meanwhile.
			if (!this.isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			if (!ChatPermission.getOpenlineActions(this.dialogId).includes('transfer'))
			{
				return;
			}

			try
			{
				const service = serviceLocator.get('openline-service');
				const isTransferred = await service.transfer(this.dialogId, transferId);
				if (isTransferred)
				{
					await service.finalizeClosedChat(this.dialogId);
				}
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.transfer error:`, transferId, error);
			}
		}

		/**
		 * @return {Promise<boolean>}
		 */
		confirmSpam()
		{
			return new Promise((resolve) => {
				this.confirm({
					title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_SPAM_CONFIRM_TITLE'),
					destructionText: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_SPAM_CONFIRM_YES'),
					onDestruct: () => resolve(true),
					onCancel: () => resolve(false),
				});
			});
		}
	}

	module.exports = { OpenlineHeaderMenuController };
});
