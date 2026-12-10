/**
 * @module selector/widget/entity/im/chat/src/result
 */
jn.define('selector/widget/entity/im/chat/src/result', (require, exports, module) => {
	const { Type } = require('type');

	const ChatSelectorResultStatus = Object.freeze({
		SELECTED: 'selected',
		UNSELECTED: 'unselected',
		CANCELLED: 'cancelled',
	});

	const EntityType = Object.freeze({
		CHAT: 'im-chat',
		USER: 'im-user',
	});

	/**
	 * @param {Object} widgetItem
	 * @return {{dialogId: string, title: string, avatar: string|null, entityType: string, customData: Object}}
	 */
	const toChatSelectorItem = (widgetItem) => {
		const params = widgetItem?.params ?? widgetItem ?? {};
		const sourceCustomData = params.customData ?? {};
		const customData = {};

		if (sourceCustomData.chat)
		{
			customData.chat = sourceCustomData.chat;
		}

		if (sourceCustomData.user)
		{
			customData.user = sourceCustomData.user;
		}

		return {
			dialogId: String(params.id),
			title: params.title ?? widgetItem?.title ?? '',
			avatar: Type.isStringFilled(widgetItem?.imageUrl) ? widgetItem.imageUrl : null,
			entityType: params.entityType ?? (customData.user ? EntityType.USER : EntityType.CHAT),
			customData,
		};
	};

	class ResultEmitter
	{
		/**
		 * @param {Object} options
		 * @param {boolean} [options.multiple]
		 * @param {boolean} [options.closeOnSelect]
		 * @param {boolean} [options.unselectOnRepeatTap]
		 * @param {Function} [options.onResult]
		 */
		constructor({ multiple = false, closeOnSelect = true, unselectOnRepeatTap = false, onResult } = {})
		{
			this.multiple = multiple === true;
			this.keepsOpenOnSelect = !this.multiple && closeOnSelect === false;
			this.unselectOnRepeatTap = !this.multiple && unselectOnRepeatTap === true;
			this.onResult = onResult;
			this.emitted = false;
			this.pendingResult = null;
		}

		reset()
		{
			this.emitted = false;
			this.pendingResult = null;
		}

		/**
		 * @param {{item: Object, selected: boolean}} event
		 */
		onItemSelected({ item, selected })
		{
			if (this.multiple || !item)
			{
				return;
			}

			const result = selected && this.unselectOnRepeatTap
				? { status: ChatSelectorResultStatus.UNSELECTED, items: [] }
				: { status: ChatSelectorResultStatus.SELECTED, items: [toChatSelectorItem(item)] };

			if (this.keepsOpenOnSelect)
			{
				this.pendingResult = result;

				return;
			}

			this.emit(result.status, result.items);
		}

		/**
		 * @param {Object[]} items
		 */
		onClose(items)
		{
			const selectedItems = Type.isArray(items) ? items : [];

			if (this.pendingResult)
			{
				this.emitPending();

				return;
			}

			if (this.multiple)
			{
				this.emit(ChatSelectorResultStatus.SELECTED, selectedItems.map((item) => toChatSelectorItem(item)));

				return;
			}

			if (selectedItems.length > 0)
			{
				this.emit(ChatSelectorResultStatus.SELECTED, [toChatSelectorItem(selectedItems[0])]);

				return;
			}

			this.emit(
				this.unselectOnRepeatTap ? ChatSelectorResultStatus.UNSELECTED : ChatSelectorResultStatus.CANCELLED,
				[],
			);
		}

		onViewHidden()
		{
			if (this.pendingResult)
			{
				this.emitPending();

				return;
			}

			this.emit(ChatSelectorResultStatus.CANCELLED, []);
		}

		emitPending()
		{
			const { status, items } = this.pendingResult;
			this.pendingResult = null;
			this.emit(status, items);
		}

		/**
		 * @param {string} status
		 * @param {Object[]} items
		 */
		emit(status, items)
		{
			if (this.emitted)
			{
				return;
			}

			this.emitted = true;
			this.onResult?.({ status, items });
		}
	}

	module.exports = { ResultEmitter, ChatSelectorResultStatus, toChatSelectorItem };
});
