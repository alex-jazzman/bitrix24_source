/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vue3 = this.BX.Vue3 || {};
(function (exports, main_core, ui_buttons, ui_iconSet_api_core, ui_vue3) {
	'use strict';

	const allIcons = new Set([ui_buttons.ButtonIcon, ui_iconSet_api_core.Set, ui_iconSet_api_core.Outline].flatMap(it => Object.values(it)));
	const iconValidator = val => main_core.Type.isNil(val) || allIcons.has(val);
	const applyState = (button, {
		loading,
		disabled,
		state
	}) => {
		if (loading) {
			button.setWaiting(true);
			return;
		}
		button.setWaiting(false);
		button.setDisabled(Boolean(disabled));
		if (!disabled) {
			button.setState(state ?? null);
		}
	};
	const applyIcons = (button, {
		leftIcon,
		rightIcon,
		collapsedIcon
	}) => {
		button.setCollapsedIcon(null);
		button.setIcon(null, ui_buttons.ButtonIconPosition.LEFT);
		button.setIcon(null, ui_buttons.ButtonIconPosition.RIGHT);
		if (collapsedIcon) {
			button.setCollapsedIcon(collapsedIcon);
		}
		if (leftIcon) {
			button.setIcon(leftIcon, ui_buttons.ButtonIconPosition.LEFT);
		}
		if (rightIcon) {
			button.setIcon(rightIcon, ui_buttons.ButtonIconPosition.RIGHT);
		}
	};
	const Button = ui_vue3.defineComponent({
		name: 'UiButton',
		props: {
			id: {
				type: String,
				default: ''
			},
			idKey: {
				type: String,
				default: ''
			},
			class: {
				type: String,
				default: undefined
			},
			text: {
				type: String,
				default: ''
			},
			link: {
				type: String,
				default: ''
			},
			tag: {
				type: [String, Number],
				default: '',
				validator(val) {
					return val === '' || Object.values(ui_buttons.ButtonTag).includes(val);
				}
			},
			size: {
				type: String,
				default: undefined,
				validator(val) {
					return main_core.Type.isNil(val) || Object.values(ui_buttons.ButtonSize).includes(val);
				}
			},
			state: {
				type: String,
				default: undefined,
				validator(val) {
					return main_core.Type.isNil(val) || Object.values(ui_buttons.ButtonState).includes(val);
				}
			},
			style: {
				type: String,
				required: false,
				default: null,
				validator(val) {
					return main_core.Type.isNil(val) || Object.values(ui_buttons.AirButtonStyle).includes(val);
				}
			},
			noCaps: {
				type: Boolean,
				default: true
			},
			disabled: Boolean,
			loading: Boolean,
			dropdown: Boolean,
			wide: Boolean,
			collapsed: Boolean,
			type: {
				type: String,
				required: false,
				default: 'button',
				validator: type => ['button', 'submit', 'reset'].includes(type)
			},
			dataset: {
				type: Object,
				default: () => ({})
			},
			leftIcon: {
				type: String,
				default: null,
				validator: iconValidator
			},
			rightIcon: {
				type: String,
				default: null,
				validator: iconValidator
			},
			collapsedIcon: {
				type: String,
				default: null,
				validator: iconValidator
			},
			leftCounterColor: {
				type: String,
				required: false,
				default: null
			},
			rightCounterColor: {
				type: String,
				required: false,
				default: null
			},
			leftCounterValue: {
				type: Number,
				default: 0
			},
			rightCounterValue: {
				type: Number,
				default: 0
			},
			removeLeftCorners: {
				type: Boolean,
				default: false
			},
			removeRightCorners: {
				type: Boolean,
				default: false
			},
			shimmer: {
				type: Boolean,
				default: false
			}
		},
		emits: ['click', 'clickSecondary'],
		setup(props, {
			emit
		}) {
			const button = new ui_buttons.Button({
				id: props.idKey || props.id,
				className: props.class,
				props: {
					id: props.id
				},
				text: props.text,
				link: props.link,
				tag: props.tag === '' ? null : props.tag,
				size: props.size,
				useAirDesign: true,
				noCaps: props.noCaps,
				onclick: () => {
					emit('click');
				},
				dataset: props.dataset,
				dropdown: props.dropdown,
				disabled: props.disabled,
				style: props.style ?? undefined,
				wide: props.wide,
				removeLeftCorners: props.removeLeftCorners,
				removeRightCorners: props.removeRightCorners,
				state: props.disabled ? undefined : props.state
			});
			if (props.collapsed) {
				button.setCollapsed(true);
			}
			applyIcons(button, props);
			if (props.leftCounterValue > 0) {
				button.setLeftCounter({
					value: props.leftCounterValue,
					style: props.leftCounterColor
				});
			}
			if (props.rightCounterValue > 0) {
				button.setRightCounter({
					value: props.rightCounterValue,
					style: props.rightCounterColor
				});
			}
			if (props.shimmer) {
				button.startShimmer();
			}
			if (props.loading) {
				button.setWaiting(true);
			}
			return {
				button: ui_vue3.markRaw(button)
			};
		},
		data() {
			return {
				isMounted: false
			};
		},
		watch: {
			text(text) {
				this.button.setText(text);
				if (this.collapsed) {
					this.button.setCollapsed(true);
				}
			},
			size(size) {
				this.button.setSize(size ?? null);
			},
			state() {
				applyState(this.button, this);
			},
			collapsedIcon() {
				applyIcons(this.button, this);
			},
			disabled() {
				applyState(this.button, this);
			},
			loading() {
				applyState(this.button, this);
			},
			leftIcon() {
				applyIcons(this.button, this);
			},
			rightIcon() {
				applyIcons(this.button, this);
			},
			leftCounterColor(color) {
				this.button.getLeftCounter()?.setStyle(color ?? ui_buttons.ButtonCounterStyle.FILLED_ALERT);
			},
			rightCounterColor(color) {
				this.button.getRightCounter()?.setStyle(color ?? ui_buttons.ButtonCounterStyle.FILLED_ALERT);
			},
			leftCounterValue(value) {
				const counter = this.button.getLeftCounter();
				if (value > 0 && counter) {
					counter.setValue(value);
				} else if (value > 0) {
					this.button.setLeftCounter({
						value,
						style: this.leftCounterColor
					});
				} else {
					this.button.setLeftCounter(null);
				}
			},
			rightCounterValue(value) {
				const counter = this.button.getRightCounter();
				if (value > 0 && counter) {
					counter.setValue(value);
				} else if (value > 0) {
					this.button.setRightCounter({
						value,
						style: this.rightCounterColor
					});
				} else {
					this.button.setRightCounter(null);
				}
			},
			wide(wide) {
				this.button.setWide(wide);
			},
			style(style) {
				this.button.setStyle(style ?? ui_buttons.AirButtonStyle.FILLED);
			},
			dropdown(dropdown) {
				this.button.setDropdown(dropdown);
			},
			noCaps(noCaps) {
				this.button.setNoCaps(noCaps);
			},
			collapsed(collapsed) {
				this.button.setCollapsed(collapsed);
			},
			removeLeftCorners(remove) {
				this.button.setLeftCorners(remove === false);
			},
			removeRightCorners(remove) {
				this.button.setRightCorners(remove === false);
			},
			shimmer(shimmer) {
				if (shimmer) {
					this.button.startShimmer();
				} else {
					this.button.stopShimmer();
				}
			},
			type(type) {
				const container = this.button.getContainer();
				if (container.tagName === 'BUTTON') {
					main_core.Dom.attr(container, 'type', type);
				}
			}
		},
		mounted() {
			const button = this.button.render();
			if (button.tagName === 'BUTTON') {
				main_core.Dom.attr(button, 'type', this.type);
			}
			this.$refs.placeholder.after(button);
			this.isMounted = true;
		},
		unmounted() {
			this.button.getContainer().remove();
		},
		template: `
		<button v-if="!isMounted" ref="placeholder"/>
	`
	});

	exports.AirButtonStyle = ui_buttons.AirButtonStyle;
	exports.ButtonColor = ui_buttons.ButtonColor;
	exports.ButtonCounterColor = ui_buttons.ButtonCounterColor;
	exports.ButtonCounterStyle = ui_buttons.ButtonCounterStyle;
	exports.ButtonIcon = ui_buttons.ButtonIcon;
	exports.ButtonSize = ui_buttons.ButtonSize;
	exports.ButtonState = ui_buttons.ButtonState;
	exports.ButtonTag = ui_buttons.ButtonTag;
	exports.Button = Button;

})(this.BX.Vue3.Components = this.BX.Vue3.Components || {}, BX, BX.UI, BX.UI.IconSet, BX.Vue3);
//# sourceMappingURL=button.bundle.js.map
