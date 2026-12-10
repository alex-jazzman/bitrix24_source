/**
 * @module im/messenger/controller/dialog/lib/text-selection
 */
jn.define('im/messenger/controller/dialog/lib/text-selection', (require, exports, module) => {
	const { Type } = require('type');

	const { Loc } = require('im/messenger/loc');
	const { EventType } = require('im/messenger/const');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { prepareTranscriptTextForClipboard } = require('im/messenger/lib/transcript-text');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');

	const logger = getLoggerWithContext('dialog--text-selection', 'TextSelectionManager');

	const TRANSCRIPT_SOURCE = 'transcript';
	const COPY_ACTION = 'copy';
	const QUOTE_ACTION = 'quote';

	// The native side does not guarantee a single delivery per tap (JS-ERR-006), so an event repeating
	// itself within this window is taken for the echo of the same tap and not for a second one.
	const DUPLICATE_EVENT_WINDOW = 1000;

	/**
	 * @class TextSelectionManager
	 */
	class TextSelectionManager
	{
		/** @type {{key: string, time: number}|null} */
		#lastHandledEvent = null;

		/**
		 * @param {{dialogLocator: DialogLocator}} params
		 */
		constructor({ dialogLocator })
		{
			/** @type {DialogLocator} */
			this.dialogLocator = dialogLocator;
		}

		/**
		 * @private
		 * @return {DialogView}
		 */
		get view()
		{
			return this.dialogLocator.get('view');
		}

		/**
		 * @private
		 * @return {ReplyManager}
		 */
		get replyManager()
		{
			return this.dialogLocator.get('reply-manager');
		}

		/**
		 * @private
		 * @return {DraftManager}
		 */
		get draftManager()
		{
			return this.dialogLocator.get('draft-manager');
		}

		subscribeEvents()
		{
			this.view
				.on(EventType.dialog.copyFragment, this.copyFragmentHandler)
				.on(EventType.dialog.quoteFragment, this.quoteFragmentHandler)
			;
		}

		unsubscribeEvents()
		{
			this.view
				.off(EventType.dialog.copyFragment, this.copyFragmentHandler)
				.off(EventType.dialog.quoteFragment, this.quoteFragmentHandler)
			;
		}

		/**
		 * @param {DialogWidgetItem} message
		 * @param {MessageTextSelection} selection
		 * @return {Promise<void>}
		 */
		copyFragmentHandler = (message, selection) => this.copyFragment(message, selection);

		/**
		 * @param {DialogWidgetItem} message
		 * @param {MessageTextSelection} selection
		 * @return {Promise<void>}
		 */
		async copyFragment(message, selection)
		{
			if (!this.#isValidSelection(selection))
			{
				logger.error('copyFragment: malformed selection', message, selection);

				return;
			}

			const text = this.#prepareFragmentText(selection);
			if (!Type.isStringFilled(text))
			{
				return;
			}

			if (this.#isDuplicateEvent(COPY_ACTION, message, selection))
			{
				return;
			}

			await DialogTextHelper.copyDisplayedTextToClipboard(text, { parentWidget: this.view.ui });

			this.view.hideMenuForMessage();
		}

		/**
		 * @param {DialogWidgetItem} message
		 * @param {MessageTextSelection} selection
		 */
		quoteFragmentHandler = (message, selection) => this.quoteFragment(message, selection);

		/**
		 * @param {DialogWidgetItem} message
		 * @param {MessageTextSelection} selection
		 */
		quoteFragment(message, selection)
		{
			if (!this.#isValidSelection(selection))
			{
				logger.error('quoteFragment: malformed selection', message, selection);

				return;
			}

			const body = this.#prepareFragmentText(selection);
			if (!Type.isStringFilled(body))
			{
				return;
			}

			if (this.#isDuplicateEvent(QUOTE_ACTION, message, selection))
			{
				return;
			}

			const quoteBlock = this.replyManager.getQuoteText(message, body, this.#getAttributionNote(selection));
			if (!Type.isStringFilled(quoteBlock))
			{
				return;
			}

			this.#appendQuoteBlockToInput(quoteBlock);

			this.view.hideMenuForMessage();
		}

		/**
		 * @private
		 * @param {MessageTextSelection} selection
		 * @return {?string}
		 */
		#getAttributionNote({ source })
		{
			return source === TRANSCRIPT_SOURCE
				? Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_TEXT_SELECTION_QUOTE_TRANSCRIPT_NOTE')
				: null
			;
		}

		/**
		 * @desc The block goes to the very end of the field, so the draft the user has typed stays whole.
		 * @private
		 * @param {string} quoteBlock
		 */
		#appendQuoteBlockToInput(quoteBlock)
		{
			const { textField } = this.view;
			const text = this.#joinWithDraft(textField.getText() ?? '', quoteBlock);

			textField.setText(text);
			textField.setSelectionRange(text.length, text.length);
			// a programmatic write raises no change event of the field, so the draft is reported by hand
			this.draftManager.changeTextHandler(text);
		}

		/**
		 * @private
		 * @param {string} draft
		 * @param {string} quoteBlock
		 * @return {string}
		 */
		#joinWithDraft(draft, quoteBlock)
		{
			if (draft === '')
			{
				return quoteBlock;
			}

			return draft.endsWith('\n') ? `${draft}${quoteBlock}` : `${draft}\n${quoteBlock}`;
		}

		/**
		 * @private
		 * @param {MessageTextSelection} selection
		 * @return {boolean}
		 */
		#isValidSelection(selection)
		{
			return Type.isPlainObject(selection) && Type.isString(selection.text);
		}

		/**
		 * @desc The transcript is the only source with a rule of its own: every other one, link, quote,
		 * code, an unknown value and a missing field alike, goes to the clipboard as it came.
		 * @private
		 * @param {MessageTextSelection} selection
		 * @return {string}
		 */
		#prepareFragmentText({ text, source })
		{
			return source === TRANSCRIPT_SOURCE ? prepareTranscriptTextForClipboard(text) : text;
		}

		/**
		 * @private
		 * @param {string} action
		 * @param {DialogWidgetItem} message
		 * @param {MessageTextSelection} selection
		 * @return {boolean}
		 */
		#isDuplicateEvent(action, message, selection)
		{
			const key = [action, message?.id, selection.source, selection.text].join('|');
			const time = Date.now();
			const isDuplicate = (
				this.#lastHandledEvent?.key === key
				&& time - this.#lastHandledEvent.time < DUPLICATE_EVENT_WINDOW
			);

			this.#lastHandledEvent = { key, time };

			return isDuplicate;
		}
	}

	module.exports = { TextSelectionManager };
});
