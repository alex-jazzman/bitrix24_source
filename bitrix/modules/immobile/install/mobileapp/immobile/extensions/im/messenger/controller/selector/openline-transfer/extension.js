/**
 * @module im/messenger/controller/selector/openline-transfer
 */
jn.define('im/messenger/controller/selector/openline-transfer', (require, exports, module) => {
	const { Type } = require('type');
	const { EntitySelectorWidget } = require('selector/widget');
	const { Loc } = require('im/messenger/loc');
	const { OpenLinesRest } = require('im/messenger/provider/rest');
	const {
		OpenlineTransferProvider,
		OpenlineTransferScope,
	} = require('im/messenger/controller/selector/openline-transfer/src/provider');

	const QUEUE_TRANSFER_ID_PATTERN = /^queue\d+$/;

	/**
	 * @desc The recipient of the openline transfer: an employee or the queue of an active line.
	 */
	class OpenlineTransferSelector
	{
		/**
		 * @param {{ id?: string|number, type?: string }|null} params
		 * @return {number|string|null} the user id or the `queue<N>` string of the transfer
		 */
		static toTransferId(params)
		{
			if (!Type.isPlainObject(params))
			{
				return null;
			}

			if (params.type === 'queue')
			{
				const queueId = String(params.id ?? '');

				return QUEUE_TRANSFER_ID_PATTERN.test(queueId) ? queueId : null;
			}

			const userId = Number(params.id);

			return Number.isInteger(userId) && userId > 0 ? userId : null;
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {(transferId: number|string) => void} onSelect
		 * @param {() => Promise<Array<{ id: number, name: string }>>} [getActiveLines]
		 * @param {(params: object) => EntitySelectorWidget} [createWidget]
		 */
		constructor({
			dialogId,
			onSelect,
			getActiveLines = () => OpenLinesRest.getActiveLines(),
			createWidget = (params) => new EntitySelectorWidget(params),
		})
		{
			this.dialogId = dialogId;
			this.onSelect = onSelect;
			this.getActiveLines = getActiveLines;
			this.createWidget = createWidget;

			/** @type {EntitySelectorWidget|null} */
			this.widget = null;
		}

		/**
		 * @param {object} [parentWidget]
		 * @return {Promise<void>}
		 */
		async open(parentWidget)
		{
			const lines = await this.getActiveLines();

			this.widget = this.createWidget(this.getWidgetParams(Type.isArrayFilled(lines)));
			this.widget.provider.setQueues(lines);

			await this.widget.show({}, parentWidget);
		}

		/**
		 * @private
		 * @param {boolean} hasQueues
		 * @return {object}
		 */
		getWidgetParams(hasQueues)
		{
			const params = {
				widgetParams: {
					titleParams: {
						text: Loc.getMessage('IMMOBILE_MESSENGER_OPENLINE_TRANSFER_SELECTOR_TITLE'),
						type: 'dialog',
					},
					backdrop: {
						mediumPositionPercent: 85,
						horizontalSwipeAllowed: false,
						onlyMediumPosition: true,
					},
				},
				provider: {
					class: OpenlineTransferProvider,
					options: {},
				},
				entityIds: ['dialog'],
				allowMultipleSelection: false,
				closeOnSelect: true,
				events: {
					onItemSelected: this.onItemSelected,
					onScopeChanged: this.onScopeChanged,
				},
			};

			if (hasQueues)
			{
				params.scopes = [
					{
						id: OpenlineTransferScope.users,
						title: Loc.getMessage('IMMOBILE_MESSENGER_OPENLINE_TRANSFER_SELECTOR_SCOPE_USERS'),
					},
					{
						id: OpenlineTransferScope.lines,
						title: Loc.getMessage('IMMOBILE_MESSENGER_OPENLINE_TRANSFER_SELECTOR_SCOPE_LINES'),
					},
				];
			}

			return params;
		}

		/**
		 * @private
		 * @param {{ item: { params?: object } }} event
		 * @return {void}
		 */
		onItemSelected = ({ item }) => {
			const transferId = OpenlineTransferSelector.toTransferId(item?.params);
			if (transferId !== null)
			{
				this.onSelect(transferId);
			}
		};

		/**
		 * @private
		 * @param {{ scope: { id: string }, text?: string }} event
		 * @return {void}
		 */
		onScopeChanged = ({ scope, text }) => {
			this.widget?.provider?.setScope(scope?.id, text);
		};
	}

	module.exports = { OpenlineTransferSelector, OpenlineTransferProvider };
});
