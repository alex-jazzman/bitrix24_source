/**
 * @module im/messenger/controller/sidebar-v2/tabs/audio/src/player/base-player
 */
jn.define('im/messenger/controller/sidebar-v2/tabs/audio/src/player/base-player', (require, exports, module) => {
	const { getLogger } = require('im/messenger/lib/logger');
	const { AudioEvents } = require('im/messenger/const');
	const logger = getLogger('sidebar-v2-audio-controller');

	class BaseAudioPlayer
	{
		/**
		 * @param {SidebarAudioPlayerProps} props
		 */
		constructor(props)
		{
			this.items = [];
			this.listeners = new Map();
			this.player = null;
			this.store = props.store;
			this.chatId = props.chatId;
			this.props = props;
		}

		/**
		 * @abstract
		 */
		start()
		{}

		/**
		 * @abstract
		 */
		createPlayer()
		{}

		/**
		 * @param {Array<SidebarTabListItemModel>} items
		 */
		setItems(items)
		{
			this.items = items;
		}

		/**
		 * Both players drive a single native player, so play and pause reach whatever file is
		 * loaded in it. A row asks for its own file: a call for another one is refused here
		 * instead of being applied to the audio the listener did not touch.
		 *
		 * @param {string|number} [fileId]
		 */
		play(fileId = null)
		{
			if (!this.isFileLoaded(fileId))
			{
				logger.warn('play: the file is not the one loaded in the player', fileId);

				return;
			}

			this.player?.play();
		}

		/**
		 * @param {string|number} [fileId]
		 */
		pause(fileId = null)
		{
			if (!this.isFileLoaded(fileId))
			{
				logger.warn('pause: the file is not the one loaded in the player', fileId);

				return;
			}

			this.player?.pause();
		}

		/**
		 * A call without a file id addresses the loaded audio, whichever it is: so does a call
		 * made while the player holds nothing.
		 *
		 * @param {string|number} [fileId]
		 * @returns {boolean}
		 */
		isFileLoaded(fileId = null)
		{
			const currentFileId = this.getCurrentFileId();
			if (fileId === null || fileId === undefined || currentFileId === null || currentFileId === undefined)
			{
				return true;
			}

			return Number(fileId) === Number(currentFileId);
		}

		/**
		 * @abstract
		 * @returns {string|number|null} file loaded in the native player, null when there is none
		 */
		getCurrentFileId()
		{
			return null;
		}

		stop()
		{
			this.player?.stop();
		}

		/**
		 * @abstract
		 */
		destructor()
		{}

		/**
		 * The list keeps file ids as they arrive from the store, so string and number
		 * ids mix: compare them as numbers, otherwise the item is silently not found.
		 *
		 * @param {string|number} fileId
		 * @returns {SidebarTabListItemModel|undefined}
		 */
		findItem(fileId)
		{
			return this.items.find((item) => Number(fileId) === Number(item?.data?.fileId));
		}

		/**
		 * @param {string|number} fileId
		 * @returns {number}
		 */
		findItemIndex(fileId)
		{
			return this.items.findIndex((item) => Number(fileId) === Number(item?.data?.fileId));
		}

		/**
		 * @param {string|number} fileId
		 * @returns {FilesModelState}
		 */
		getFileModel(fileId)
		{
			return this.store.getters['filesModel/getById'](fileId);
		}

		/**
		 * @returns {Array<SidebarTabListItemModel>}
		 */
		getItems()
		{
			return this.items;
		}

		/**
		 * @abstract
		 * @param {number} fileId
		 */
		onFinish(fileId)
		{}

		/**
		 * @param {SidebarAudioChangePayload} payload
		 */
		onChange(payload)
		{
			const { event, fileId } = payload;

			if (AudioEvents.finish === event)
			{
				this.onFinish(fileId);
			}

			this.emit('onChange', payload);
		}

		/**
		 * @abstract
		 * @param {Array<SidebarTabListItemModel>} items
		 */
		onViewableItemsChanged(items)
		{}

		/**
		 * @param {string} eventName
		 * @param {SidebarAudioChangePayload} payload
		 */
		emit(eventName, payload)
		{
			const handlers = this.listeners.get(eventName);

			if (!handlers || handlers.size === 0)
			{
				return;
			}

			handlers.forEach((handler) => {
				try
				{
					handler(payload);
				}
				catch (e)
				{
					logger.warn('listener error', e);
				}
			});
		}

		/**
		 * @param {string} eventName
		 * @param {function} handler
		 */
		on(eventName, handler)
		{
			if (!this.listeners.has(eventName))
			{
				this.listeners.set(eventName, new Set());
			}

			this.listeners.get(eventName).add(handler);
		}

		/**
		 * @param {string} eventName
		 * @param {function} handler
		 */
		off(eventName, handler)
		{
			const handlers = this.listeners.get(eventName);
			if (!handlers)
			{
				return;
			}

			handlers.delete(handler);

			if (handlers.size === 0)
			{
				this.listeners.delete(eventName);
			}
		}
	}

	module.exports = {
		BaseAudioPlayer,
	};
});
