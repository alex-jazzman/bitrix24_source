/**
 * @module ui-system/form/buttons/floating-action-button
 */
jn.define('ui-system/form/buttons/floating-action-button', (require, exports, module) => {
	const { Icon } = require('assets/icons');
	const { FloatingActionButtonType } = require('ui-system/form/buttons/floating-action-button/src/type-enum');
	const { VoiceButtonAdapter } = require('ui-system/form/buttons/floating-action-button/src/voice-button-adapter');
	const { Type } = require('type');
	const { PropTypes } = require('utils/validation');

	const DEFAULT_TEST_ID = 'floating-action-button';

	/**
	 * The native floating slot belongs to the layout, while every list of a screen keeps a button of its own on it.
	 * A list is unmounted after the next one has already shown its button, so the slot remembers the button that
	 * wrote it last, and a disposed button clears only the slot it still holds.
	 */
	const slotOwners = new WeakMap();

	/**
	 * @class FloatingActionButton
	 * @param {string} testId
	 * @param {boolean} accentByDefault
	 * @param {boolean} showLoader
	 * @param {Icon} icon
	 * @param {FloatingActionButtonType} type
	 * @param {object} layout
	 * @param {Function} onClick
	 * @param {Function} onLongClick
	 * @param {Function} getVoiceContext
	 * @param {boolean} [withVoiceButton=true] pass false so this instance does not show the BitrixGPT button;
	 * other clients of the same layout may still show it
	 *
	 * @see mobile/install/mobileapp/mobile/extensions/bitrix/testing/tests/floating-action-button/extension.js
	 */
	class FloatingActionButton
	{
		#options = {};
		#appearanceUpdateTimeout = null;
		#disposed = false;
		#shown = false;
		#voiceOnly = false;
		#voiceButton = null;
		#onViewRemoved = () => this.dispose();

		constructor(props = {})
		{
			if (!props.layout)
			{
				throw new Error('FloatingActionButton: props.layout is required');
			}

			PropTypes.validate(FloatingActionButton.propTypes, props, 'FloatingActionButton');

			this.props = props;
			this.setOptions(props);
			if (props.withVoiceButton !== false)
			{
				this.#voiceButton = new VoiceButtonAdapter(this.#layout, () => this.getVoiceContext());
			}

			this.#subscribeEventListeners();
			this.#layout.on('onViewRemoved', this.#onViewRemoved);
		}

		get #layout()
		{
			return this.props.layout;
		}

		get #type()
		{
			return this.#options.type;
		}

		get #accentByDefault()
		{
			return this.#options.accentByDefault;
		}

		get #showLoader()
		{
			return this.#options.showLoader;
		}

		get #icon()
		{
			return this.#options.icon;
		}

		get #onClick()
		{
			return this.props.onClick ?? null;
		}

		get #onLongClick()
		{
			return this.props.onLongClick ?? null;
		}

		setOptions(props = {}, forceUpdate = false)
		{
			this.#options = {
				testId: props.testId || DEFAULT_TEST_ID,
				type: props.type ?? FloatingActionButtonType.COMMON,
				accentByDefault: props.accentByDefault ?? false,
				showLoader: props.showLoader ?? false,
				icon: props.icon ?? null,
				spotlightIds: props.spotlightIds ?? null,
			};

			if (forceUpdate)
			{
				this.update();
			}

			return this;
		}

		updateOption(key, value, forceUpdate = false)
		{
			this.#options[key] = value;

			if (forceUpdate)
			{
				this.update();
			}

			return this;
		}

		/**
		 * @public
		 * @param {boolean} accent
		 * @param {boolean} forceUpdate
		 * @return {FloatingActionButton}
		 */
		setAccentByDefault(accent = false, forceUpdate = false)
		{
			if (Type.isBoolean(accent) && this.#accentByDefault !== accent)
			{
				this.updateOption('accentByDefault', accent, forceUpdate);
			}

			return this;
		}

		/**
		 * @public
		 * @param {boolean} showLoader
		 * @param {boolean} forceUpdate
		 * @return {FloatingActionButton}
		 */
		setShowLoader(showLoader = false, forceUpdate = false)
		{
			if (Type.isBoolean(showLoader) && this.#showLoader !== showLoader)
			{
				this.updateOption('showLoader', showLoader, forceUpdate);
			}

			return this;
		}

		/**
		 * @public
		 * @param {Icon} newIcon
		 * @param {boolean} forceUpdate
		 * @return {FloatingActionButton}
		 */
		setIcon(newIcon, forceUpdate = false)
		{
			if (Icon.hasIcon(newIcon) && !newIcon.equal(this.#icon))
			{
				this.updateOption('icon', Icon.resolve(newIcon, Icon.PLUS), forceUpdate);
			}

			return this;
		}

		/**
		 * @public
		 * @param {FloatingActionButtonType} newType
		 * @param {boolean} forceUpdate
		 */
		setType(newType = FloatingActionButtonType.COMMON, forceUpdate = false)
		{
			if (FloatingActionButtonType.has(newType) && !newType.equal(this.#type))
			{
				this.updateOption('type', newType, forceUpdate);
			}

			return this;
		}

		#subscribeEventListeners()
		{
			this.#layout.removeAllListeners('floatingButtonTap');
			this.#layout.removeAllListeners('floatingButtonLongTap');

			if (this.#onClick)
			{
				this.#layout.on('floatingButtonTap', this.#onClick);
			}

			if (this.#onLongClick)
			{
				this.#layout.on('floatingButtonLongTap', this.#onLongClick);
			}
		}

		#setNativeButton(params)
		{
			slotOwners.set(this.#layout, this);
			this.#layout.setFloatingButton(params);
		}

		#isSlotOwner()
		{
			return slotOwners.get(this.#layout) === this;
		}

		#getNativeProps()
		{
			return {
				...this.#options,
				icon: this.#icon?.getIconName(),
				type: this.#type?.getValue(),
			};
		}

		getVoiceContext()
		{
			return { screen: this.props.testId || DEFAULT_TEST_ID, ...this.props.getVoiceContext?.() };
		}

		/**
		 * @public
		 */
		show()
		{
			this.#voiceOnly = false;
			this.update();
		}

		showVoiceOnly()
		{
			if (this.#disposed)
			{
				return;
			}

			this.#cancelAppearanceUpdate();
			if (!this.#voiceOnly || this.#shown)
			{
				this.#setNativeButton({});
			}
			this.#voiceOnly = true;
			this.#shown = false;
			this.#voiceButton?.show();
		}

		isVoiceOnly()
		{
			return this.#voiceOnly;
		}

		/**
		 * @public
		 */
		update()
		{
			if (this.#disposed)
			{
				return;
			}
			if (this.#voiceOnly)
			{
				this.showVoiceOnly();

				return;
			}
			this.#cancelAppearanceUpdate();
			this.#setNativeButton(this.#getNativeProps());
			this.#shown = true;
			this.#voiceButton?.show();
		}

		/** Updates the native button without clearing its floating slot. */
		updateAppearance(delayMs = 0)
		{
			if (this.#disposed)
			{
				return;
			}
			if (this.#voiceOnly)
			{
				return;
			}
			this.#cancelAppearanceUpdate();
			if (this.#shown)
			{
				this.#voiceButton?.show();
			}
			this.#appearanceUpdateTimeout = setTimeout(() => {
				this.#appearanceUpdateTimeout = null;
				this.#setNativeButton(this.#getNativeProps());
				this.#shown = true;
				this.#voiceButton?.show();
			}, delayMs);
		}

		#cancelAppearanceUpdate()
		{
			clearTimeout(this.#appearanceUpdateTimeout);
			this.#appearanceUpdateTimeout = null;
		}

		/**
		 * @public
		 */
		hide()
		{
			if (this.#disposed)
			{
				return;
			}
			this.#cancelAppearanceUpdate();
			this.#voiceOnly = false;
			this.#setNativeButton({});
			this.#shown = false;
			this.#voiceButton?.hide();
		}

		dispose()
		{
			if (this.#disposed)
			{
				return;
			}
			this.#cancelAppearanceUpdate();
			if (this.#isSlotOwner())
			{
				this.#setNativeButton({});
				slotOwners.delete(this.#layout);
			}
			this.#shown = false;
			this.#voiceButton?.dispose();
			this.#disposed = true;
			this.#layout.off('onViewRemoved', this.#onViewRemoved);
			if (this.#onClick)
			{
				this.#layout.off('floatingButtonTap', this.#onClick);
			}
			if (this.#onLongClick)
			{
				this.#layout.off('floatingButtonLongTap', this.#onLongClick);
			}
		}
	}

	FloatingActionButton.propTypes = {
		testId: PropTypes.string.isRequired,
		layout: PropTypes.object.isRequired,
		accentByDefault: PropTypes.bool,
		showLoader: PropTypes.bool,
		icon: PropTypes.instanceOf(Icon),
		type: PropTypes.instanceOf(FloatingActionButtonType),
		onClick: PropTypes.func,
		onLongClick: PropTypes.func,
		getVoiceContext: PropTypes.func,
		withVoiceButton: PropTypes.bool,
		spotlightIds: PropTypes.object,
	};

	module.exports = {
		FloatingActionButton,
		FloatingActionButtonType,
	};
});
