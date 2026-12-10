/**
 * @module note/kb/src/header
 */
jn.define('note/kb/src/header', (require, exports, module) => {
	const { Color } = require('tokens');
	const { resolveNoteIcon } = require('note/kb/src/icons');

	const MORE_ICON = 'more';
	// The iOS app takes an empty text of the title for no title given and keeps the one on the bar, so
	// a blank title is drawn by a character that is not shown and that no trimming of spaces removes.
	const BLANK_NATIVE_TITLE = '\u200B';

	/**
	 * Title and right buttons of the native header as the page set them. Kept in fields of the screen,
	 * not in its state: a new state remounts the web view.
	 */
	class NoteKbHeader
	{
		#defaultTitle = '';
		#title = null;
		#buttons = [];

		/**
		 * @param {{ defaultTitle?: string }} options title the shell opens with
		 */
		constructor({ defaultTitle = '' } = {})
		{
			this.#defaultTitle = typeof defaultTitle === 'string' ? defaultTitle : '';
		}

		/**
		 * Data of `note:header:set`, already checked by the bridge.
		 *
		 * @param {{ title?: string, buttons: Array<NoteKbHeaderButton> }} header
		 */
		apply({ title, buttons } = {})
		{
			this.#title = typeof title === 'string' ? title : null;
			this.#buttons = Array.isArray(buttons) ? [...buttons] : [];
		}

		reset()
		{
			this.#title = null;
			this.#buttons = [];
		}

		getTitle()
		{
			return this.#title ?? this.#defaultTitle;
		}

		/**
		 * @return {string} text for `setTitle` of the widget
		 */
		getNativeTitle()
		{
			const title = this.getTitle();

			return title === '' ? BLANK_NATIVE_TITLE : title;
		}

		/**
		 * @param {{ onPress: function(string): void, getTestId: function(string): string }} options
		 * @return {Array<Object>} buttons for `setRightButtons`
		 */
		toRightButtons({ onPress, getTestId })
		{
			return this.#buttons.map((button) => {
				const nativeButton = {
					...this.#toType(button),
					testId: getTestId(`header-button-${button.id}`),
				};

				if (button.active)
				{
					nativeButton.accent = true;
					// A word is painted by its color only: "Done" stands out as the accent word.
					if (nativeButton.type === 'text')
					{
						nativeButton.color = Color.accentMainPrimary.toHex();
					}
				}

				// The app has no disabled state of a header button: no callback keeps it silent and the
				// color of a disabled control greys it out, as other screens of the app do.
				if (button.disabled)
				{
					nativeButton.color = Color.base5.toHex();
				}
				else
				{
					nativeButton.callback = () => onPress(button.id);
				}

				return nativeButton;
			});
		}

		#toType({ icon, label })
		{
			if (icon === MORE_ICON)
			{
				return { type: 'more' };
			}

			const appIcon = resolveNoteIcon(icon);
			if (appIcon)
			{
				return { type: appIcon.getIconName() };
			}

			if (icon !== '')
			{
				console.error(`[note] kb: unknown header icon "${icon}", the button is shown as text`);
			}

			return { type: 'text', name: label };
		}
	}

	module.exports = {
		NoteKbHeader,
	};
});
