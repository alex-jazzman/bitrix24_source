/**
 * @module im/messenger/controller/dialog/lib/attach-preview/src/session
 */
jn.define('im/messenger/controller/dialog/lib/attach-preview/src/session', (require, exports, module) => {
	/**
	 * Keeps the life of one opening: the native picker or the system screen and then the preview they lead to.
	 * The session ends with `completed` of the preview, with `settle()` of the owner when the path ends without
	 * a preview, or with `dispose()` when the object is gone together with its context; the service signals
	 * of the preview never end it.
	 */
	class PreviewSession
	{
		/** @type {AttachPreviewMode} */
		#mode;
		/** @type {string} */
		#text;
		/** @type {AttachmentPicker | null} */
		#picker = null;
		/** @type {AttachmentPreview | null} */
		#preview = null;
		/** @type {AttachmentSystemSource | null} */
		#source = null;
		#isSettled = false;
		#isDisposed = false;
		#isCloseRequested = false;
		/** @type {Promise<PreviewResult | null>} */
		#promise;
		#resolve;

		/**
		 * @param {{ mode: AttachPreviewMode, text: string }} options
		 */
		constructor({ mode, text })
		{
			this.#mode = mode;
			this.#text = text;
			this.#promise = new Promise((resolve) => {
				this.#resolve = resolve;
			});
		}

		/**
		 * @return {Promise<PreviewResult | null>}
		 */
		get promise()
		{
			return this.#promise;
		}

		/**
		 * The preview object stays available after the end: a late `selected` still goes to `appendItems`.
		 *
		 * @return {AttachmentPreview | null}
		 */
		get preview()
		{
			return this.#preview;
		}

		/**
		 * The system screen that is open now, at the entry or over the preview.
		 *
		 * @return {AttachmentSystemSource | null}
		 */
		get source()
		{
			return this.#source;
		}

		/**
		 * @return {boolean}
		 */
		get isOpen()
		{
			return !this.#isSettled;
		}

		/**
		 * The owner is gone: nothing that comes later may open or fill a screen for it.
		 *
		 * @return {boolean}
		 */
		get isDisposed()
		{
			return this.#isDisposed;
		}

		/**
		 * The owner asked to close: a `selected` the native side sent before the request opens nothing.
		 *
		 * @return {boolean}
		 */
		get isCloseRequested()
		{
			return this.#isCloseRequested;
		}

		/**
		 * @param {AttachmentPicker} picker
		 */
		attachPicker(picker)
		{
			this.#picker = picker;
		}

		/**
		 * The owner listens to the screen and calls `detachSource()` on its `selected` or `cancelled`.
		 *
		 * @param {AttachmentSystemSource} source
		 */
		attachSource(source)
		{
			this.#source = source;
		}

		detachSource()
		{
			this.#source = null;
		}

		/**
		 * @param {AttachmentPreview} preview
		 */
		attachPreview(preview)
		{
			if (this.#isSettled || this.#preview)
			{
				return;
			}

			this.#preview = preview;
			preview.on('completed', this.#onCompleted);
		}

		/**
		 * Resolves the session once; later calls are ignored.
		 *
		 * @param {PreviewResult | null} result
		 */
		settle(result)
		{
			if (this.#isSettled)
			{
				return;
			}

			this.#isSettled = true;
			this.#preview?.off?.('completed', this.#onCompleted);
			this.#resolve(result);
		}

		/**
		 * Asks the live native object to close.
		 * - the preview: the end is its `completed`; in `edit` the native side may ask for confirmation
		 *   and keep the screen;
		 * - the system screen: the end is its `cancelled({ reason: 'user' })` handled by the owner, or its `selected`
		 *   already on its way, which the owner ends with `null`;
		 * - the picker before its preview closes without an event, so the session ends with `null` at once.
		 */
		close()
		{
			if (this.#isSettled)
			{
				return;
			}

			this.#isCloseRequested = true;
			if (this.#preview)
			{
				this.#preview.close();

				return;
			}

			if (this.#source)
			{
				this.#source.close();

				return;
			}

			if (this.#picker)
			{
				this.#picker.close();
				this.settle(null);
			}
		}

		/**
		 * The preview is gone together with the context of the chat and sends nothing more. The picker and
		 * the system screen belong to the `dialogs` global and outlive it, so the live ones are asked
		 * to close; the picker after its preview has nothing of its own to close.
		 */
		dispose()
		{
			if (this.#isDisposed)
			{
				return;
			}

			const isPickerLive = this.isOpen && Boolean(this.#picker) && !this.#preview;
			this.#isDisposed = true;
			this.settle({
				mode: this.#mode,
				reason: 'dismiss',
				items: [],
				text: this.#text,
				asFile: false,
				compositionChanged: false,
			});

			this.#source?.close();
			if (isPickerLive)
			{
				this.#picker.close();
			}
		}

		/**
		 * @param {Omit<PreviewResult, 'mode'>} event
		 */
		#onCompleted = (event) => {
			this.settle({ mode: this.#mode, ...event });
		};
	}

	module.exports = { PreviewSession };
});
