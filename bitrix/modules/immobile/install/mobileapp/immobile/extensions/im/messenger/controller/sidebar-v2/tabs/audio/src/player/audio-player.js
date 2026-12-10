/**
 * @module im/messenger/controller/sidebar-v2/tabs/audio/src/player/audio-player
 */
jn.define('im/messenger/controller/sidebar-v2/tabs/audio/src/player/audio-player', (require, exports, module) => {
	const { AudioPlayer: NativeAudioPlayer } = require('native/media');
	const { Type } = require('type');
	const { getLogger } = require('im/messenger/lib/logger');
	const { AudioEvents } = require('im/messenger/const');
	const { BaseAudioPlayer } = require('im/messenger/controller/sidebar-v2/tabs/audio/src/player/base-player');
	const { isPlayableAudioRow } = require('im/messenger/controller/sidebar-v2/tabs/audio/src/row-state');
	const {
		prepareAudioName,
		roundAudioTime,
		mergeDefinedFields,
	} = require('im/messenger/controller/dialog/lib/audio-panel/audio-helper');

	const logger = getLogger('sidebar-v2-audio-controller');

	/**
	 * @returns {SidebarAudioPlayingState}
	 */
	const createEmptyPlayingState = () => ({
		fileId: 0,
		messageId: 0,
		currentTime: 0,
		duration: 0,
	});

	/**
	 * This player emits pause as a bare number (the playback position), while
	 * timeupdate and ready send objects. Normalizing here keeps a single payload
	 * shape for the tab.
	 *
	 * @param {TimeUpdateState|number} [payload]
	 * @returns {TimeUpdateState|{}}
	 */
	const toPayloadObject = (payload) => {
		if (Type.isNumber(payload))
		{
			return { currentTime: payload };
		}

		return Type.isPlainObject(payload) ? payload : {};
	};

	class AudioPlayer extends BaseAudioPlayer
	{
		/**
		 * The playback state of the loaded audio. The native player reports it in pieces - only
		 * `ready` carries the duration, `play` carries nothing at all and a tick brings the
		 * position alone - so a row built out of a single payload would lose the rest.
		 *
		 * @type {SidebarAudioPlayingState}
		 */
		#playingState = createEmptyPlayingState();

		/**
		 * @param {AudioFile} audioFile
		 */
		start(audioFile)
		{
			const { fileId } = audioFile;
			const file = this.getFileModel(fileId);

			if (!file?.urlDownload)
			{
				logger.error('Audio file not found', file);

				return;
			}

			// Drops the previous player with its subscriptions: without this, switching
			// files leaves the old native player alive and still emitting.
			this.destructor();

			this.#playingState = {
				...createEmptyPlayingState(),
				fileId: file.id,
				messageId: audioFile.messageId ?? this.findItem(fileId)?.data?.messageId,
			};
			this.player = this.createPlayer(file);
		}

		/**
		 * @param {FilesModelState} fileModel
		 * @returns {NativeAudioPlayer|null}
		 */
		createPlayer(fileModel)
		{
			if (!fileModel.urlDownload)
			{
				logger.error('Audio file not found', fileModel);

				return null;
			}

			const player = this.createNativePlayer({
				uri: fileModel.urlDownload,
				// Without a title the media session of the OS names the track by the last
				// segment of the uri, and for a portal file that segment is ajax.php.
				title: this.#resolveTitle(fileModel),
			});

			const handlers = {
				[AudioEvents.ready]: this.#onReady,
				[AudioEvents.pause]: this.#onPlaybackEvent(AudioEvents.pause),
				[AudioEvents.error]: this.#onPlaybackEvent(AudioEvents.error),
				[AudioEvents.play]: this.#onPlaybackEvent(AudioEvents.play),
				[AudioEvents.stop]: this.#onPlaybackEvent(AudioEvents.stop),
				[AudioEvents.finish]: this.#onPlaybackEvent(AudioEvents.finish),
				[AudioEvents.timeUpdate]: this.#onTimeUpdate,
			};

			this.playerHandlers = handlers;

			Object.entries(handlers).forEach(([event, handler]) => {
				player.on(event, handler);
			});

			return player;
		}

		/**
		 * @param {{ uri: string, title: string }} params
		 * @returns {NativeAudioPlayer}
		 */
		createNativePlayer(params)
		{
			return new NativeAudioPlayer(params);
		}

		removePlayerEvents()
		{
			if (this.player && this.playerHandlers)
			{
				Object.entries(this.playerHandlers).forEach(([event, handler]) => {
					this.player.off?.(event, handler);
				});

				this.playerHandlers = null;
			}
		}

		/**
		 * The name is resolved through the store, and a store that cannot answer must not stop the
		 * playback: the file name is the fallback of the helper itself.
		 *
		 * @param {FilesModelState} fileModel
		 * @returns {string}
		 */
		#resolveTitle(fileModel)
		{
			try
			{
				return prepareAudioName({
					fileName: fileModel.name,
					messageId: this.#playingState.messageId,
					store: this.store,
				});
			}
			catch (e)
			{
				logger.warn('resolveTitle: the audio name is not resolved', e);

				return fileModel.name;
			}
		}

		#onReady = (payload) => {
			this.#updatePlayingState(toPayloadObject(payload));
			this.onChange({ event: AudioEvents.ready });
			this.play(this.#playingState.fileId);
		};

		/**
		 * @param {string} event
		 * @returns {function(TimeUpdateState|number=): void}
		 */
		#onPlaybackEvent = (event) => (payload) => {
			this.#updatePlayingState(toPayloadObject(payload));
			this.onChange({ event });
		};

		/**
		 * The row shows whole seconds while the player ticks ten times a second, and a native
		 * list rebuilds a row on every update: a tick that changes nothing on screen is dropped
		 * instead of making the row blink.
		 *
		 * @param {TimeUpdateState|number} [payload]
		 */
		#onTimeUpdate = (payload) => {
			const { currentTime } = toPayloadObject(payload);
			const roundedTime = roundAudioTime(currentTime);
			if (roundedTime === this.#playingState.currentTime)
			{
				return;
			}

			this.#updatePlayingState({ currentTime: roundedTime });
			this.onChange({ event: AudioEvents.timeUpdate });
		};

		/**
		 * @param {Partial<SidebarAudioPlayingState>} patch
		 */
		#updatePlayingState(patch)
		{
			const { currentTime, duration, ...rest } = patch;

			this.#playingState = mergeDefinedFields(this.#playingState, {
				...rest,
				currentTime: currentTime === undefined ? undefined : roundAudioTime(currentTime),
				duration: duration === undefined ? undefined : roundAudioTime(duration),
			});
		}

		/**
		 * Every payload carries the whole state of the playback: the tab writes what it gets
		 * into the row, so a missing field would blank the indicator of a playing record.
		 *
		 * @param {SidebarAudioChangePayload} payload
		 */
		onChange(payload)
		{
			super.onChange({ ...this.#playingState, ...payload });
		}

		/**
		 * @returns {string|number|null}
		 */
		getCurrentFileId()
		{
			return this.#playingState.fileId || null;
		}

		/**
		 * The native player reports nothing back on stop, so the end of the playback is announced
		 * here: a row left waiting for a native event keeps its progress and its pause icon while
		 * nothing plays.
		 */
		stop()
		{
			const { fileId } = this.#playingState;

			super.stop();

			if (!fileId)
			{
				return;
			}

			this.onChange({ event: AudioEvents.stop });
			this.#playingState = createEmptyPlayingState();
		}

		/**
		 * @param {string|number} fileId
		 */
		onFinish(fileId)
		{
			if (this.player)
			{
				this.stop();
				this.destructor();
			}

			const nextItem = this.#findNextPlayableItem(this.findItemIndex(fileId));

			if (nextItem)
			{
				this.start(nextItem.data);
			}
		}

		/**
		 * The item list holds every row of the tab, video notes among them: they have no
		 * playback here, so the run walks past them to the next audio.
		 *
		 * @param {number} currentIndex
		 * @returns {SidebarTabListItemModel|undefined}
		 */
		#findNextPlayableItem(currentIndex)
		{
			return this.getItems()
				.slice(currentIndex + 1)
				.find((item) => isPlayableAudioRow(this.getFileModel(item?.data?.fileId)));
		}

		/**
		 * Stops the sound, not only the subscriptions: this player owns its native
		 * instance, and closing the sidebar used to stop it through the row component.
		 * Unsubscribing first keeps the switch between files silent - the events of the
		 * player being dropped would otherwise reset the row of the new file.
		 */
		destructor()
		{
			this.removePlayerEvents();
			this.player?.stop();
			this.player = null;
		}
	}

	module.exports = {
		AudioPlayer,
	};
});
