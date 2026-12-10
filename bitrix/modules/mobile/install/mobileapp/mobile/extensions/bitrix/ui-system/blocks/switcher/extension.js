/**
 * @module ui-system/blocks/switcher
 */
jn.define('ui-system/blocks/switcher', (require, exports, module) => {
	const { transition, parallel } = require('animation');
	const { PropTypes } = require('utils/validation');
	const { SwitcherMode } = require('ui-system/blocks/switcher/src/enums/mode-enum');
	const { SwitcherSize } = require('ui-system/blocks/switcher/src/enums/size-enum');
	const { TestIdWrapper } = require('ui-system/blocks/switcher/src/test-id-wrapper');

	/**
	 * Keys of a track style that the border layer draws instead of the track: every border key
	 * except the radius ones, which shape the fill of the track and which the layer repeats.
	 * Android lays out a border of the track and shifts the absolute thumb by its width, iOS does not,
	 * so no border key may stay on the track.
	 *
	 * @param {string} key
	 * @returns {boolean}
	 */
	const isTrackBorderKey = (key) => key.startsWith('border') && !key.endsWith('Radius');

	const isTrackRadiusKey = (key) => key.startsWith('border') && key.endsWith('Radius');

	const isDrawnBorder = (border) => Object.entries(border).some(([key, value]) => key.endsWith('Width') && value > 0);

	/**
	 * Splits a track style into the fill that stays on the track, the border of its layer
	 * (see isTrackBorderKey) and the corners of the fill, which the layer repeats to keep its outline.
	 *
	 * @param {Object} [style]
	 * @returns {{ fill: Object, border: Object | null, radii: Object }} border is null when the style draws no border
	 */
	const splitTrackStyle = (style) => {
		const fill = {};
		const border = {};
		const radii = {};

		Object.entries(style ?? {}).forEach(([key, value]) => {
			if (isTrackBorderKey(key))
			{
				border[key] = value;

				return;
			}

			fill[key] = value;
			if (isTrackRadiusKey(key))
			{
				radii[key] = value;
			}
		});

		return { fill, border: isDrawnBorder(border) ? border : null, radii };
	};

	/**
	 * @extends {LayoutComponent<SwitcherProps, SwitcherState>}
	 */
	class Switcher extends LayoutComponent
	{
		/**
		 * @param {SwitcherProps} props
		 */
		constructor(props)
		{
			super(props);

			this.thumbRef = null;
			this.trackRef = null;
			this.animateInProgress = false;

			this.#initializeState(props);
		}

		shouldComponentUpdate(nextProps)
		{
			const { checked, disabled } = this.props;

			if (disabled !== nextProps.disabled)
			{
				return true;
			}

			return !this.#isUseState() && nextProps.checked === checked;
		}

		componentWillReceiveProps(props)
		{
			this.#initializeState(props);
			void this.#animateToggle();
		}

		#initializeState(props = {})
		{
			const { checked } = props;

			this.state = {
				checked: Boolean(checked),
			};
		}

		#animateToggle()
		{
			return new Promise((resolve) => {
				const animate = parallel(
					transition(this.thumbRef, {
						duration: 200,
						left: this.#getThumbPosition(),
						...this.getThumbColor(this.isChecked()),
					}),
					// the style of the state only: a switch does not change the size of the track
					transition(this.trackRef, {
						duration: 200,
						...splitTrackStyle(this.getTrackColor(this.isChecked())).fill,
					}),
				);

				this.animateInProgress = true;
				animate()
					.then(() => {
						this.animateInProgress = false;
						resolve();
					})
					.catch((err) => {
						console.error(err);
						this.animateInProgress = false;
						resolve();
					});
			});
		}

		render()
		{
			const { fill, border, radii } = splitTrackStyle(this.#getFullTrackStyle());

			return View(
				{
					ref: (ref) => {
						this.trackRef = ref;
					},
					style: fill,
					clickable: this.#hasOnClick(),
					onClick: this.handleOnClick,
				},
				View(
					{
						clickable: false,
						ref: (ref) => {
							this.thumbRef = ref;
						},
						style: this.getThumbStyle(),
					},
				),
				this.#renderTrackBorder(border, radii),
			);
		}

		/**
		 * The track border is drawn by a separate absolute view over the track (see isTrackBorderKey),
		 * with the border of the state the track is rendered in and the corners of the rendered track.
		 * A switch does not re-render the track (shouldComponentUpdate) and native animate() ignores
		 * border keys, so a border that differs between the states stays from the previous state until
		 * the next render, as it did in the style of the track.
		 *
		 * @param {Object | null} border see splitTrackStyle
		 * @param {Object} radii see splitTrackStyle
		 */
		#renderTrackBorder(border, radii)
		{
			if (!border)
			{
				return null;
			}

			const { width, height } = this.#getSize().getTrackStyle();

			return View({
				clickable: false,
				style: {
					position: 'absolute',
					top: 0,
					left: 0,
					width,
					height,
					...radii,
					...border,
				},
			});
		}

		handleOnClick = async () => {
			const { onClick } = this.props;

			if (this.animateInProgress)
			{
				return;
			}

			if (!this.isDisabled() && this.#isUseState())
			{
				await this.toggleChecked();
			}

			onClick?.(this.isChecked());
		};

		toggleChecked()
		{
			return new Promise((resolve) => {
				this.setState(
					{ checked: !this.isChecked() },
					() => {
						this.#animateToggle()
							.then(resolve)
							.catch(resolve);
					},
				);
			});
		}

		getThumbColor(checked)
		{
			const { thumbColor = {} } = this.props;

			const color = {
				...this.#getMode().getThumbColor(),
				...thumbColor,
			};

			return color[checked];
		}

		getTrackColor(checked)
		{
			const { trackColor = {} } = this.props;

			const color = {
				...this.#getMode().getTrackStyle(),
				...trackColor,
			};

			return color[checked];
		}

		/**
		 * The style of the track without its border, which the layer draws (see splitTrackStyle).
		 *
		 * @returns {Object}
		 */
		getTrackStyle()
		{
			return splitTrackStyle(this.#getFullTrackStyle()).fill;
		}

		/**
		 * The style of the track in the current state, the border included.
		 *
		 * @returns {Object}
		 */
		#getFullTrackStyle()
		{
			return {
				position: 'relative',
				...this.getTrackColor(this.isChecked()),
				...this.#getSize().getTrackStyle(this.isDisabled()),
			};
		}

		getThumbStyle()
		{
			return {
				position: 'absolute',
				left: this.#getThumbPosition(),
				...this.getThumbColor(this.isChecked()),
				...this.#getSize().getThumbStyle({
					checked: this.isChecked(),
					disabled: this.isDisabled(),
				}),
			};
		}

		#getSize()
		{
			const { compact = false, size } = this.props;

			/** @deprecated use @param {size} */
			if (compact)
			{
				return SwitcherSize.S;
			}

			return SwitcherSize.resolve(size, SwitcherSize.M);
		}

		/**
		 * @returns {SwitcherMode}
		 */
		#getMode()
		{
			const mode = this.props?.mode || SwitcherMode.SOLID;

			return this.isDisabled() ? mode.getDisabled() : mode;
		}

		#getThumbPosition()
		{
			return this.#getSize().getThumbPosition(this.isChecked());
		}

		#isUseState()
		{
			const { useState } = this.props;

			return Boolean(useState);
		}

		isChecked()
		{
			const { checked } = this.state;

			return Boolean(checked);
		}

		isDisabled()
		{
			const { disabled } = this.props;

			return Boolean(disabled);
		}

		#hasOnClick()
		{
			const { onClick } = this.props;

			return Boolean(onClick);
		}
	}

	Switcher.defaultProps = {
		checked: false,
		useState: true,
		trackColor: {},
		thumbColor: {},
	};

	Switcher.propTypes = {
		checked: PropTypes.bool,
		useState: PropTypes.bool,
		mode: PropTypes.instanceOf(SwitcherMode),
		size: PropTypes.instanceOf(SwitcherSize),
		trackColor: PropTypes.shape({
			true: PropTypes.shape({
				backgroundColor: PropTypes.string,
			}),
			false: PropTypes.shape({
				backgroundColor: PropTypes.string,
			}),
		}),
		thumbColor: PropTypes.shape({
			true: PropTypes.shape({
				backgroundColor: PropTypes.string,
			}),
			false: PropTypes.shape({
				backgroundColor: PropTypes.string,
			}),
		}),
		onClick: PropTypes.oneOfType([PropTypes.func, PropTypes.bool]),
	};

	module.exports = {
		/**
		 * @param {SwitcherProps} props
		 * @returns {Switcher}
		 */
		Switcher: (props) => TestIdWrapper(props, Switcher),
		SwitcherMode,
		SwitcherSize,
	};
});
