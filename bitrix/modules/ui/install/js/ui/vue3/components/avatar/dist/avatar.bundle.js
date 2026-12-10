/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Vue3 = this.BX.UI.Vue3 || {};
(function (exports, main_core, ui_vue3, ui_avatar) {
	'use strict';

	const AvatarConcreteClassByType = Object.freeze({
		round: ui_avatar.AvatarRound,
		'round-guest': ui_avatar.AvatarRoundGuest,
		'round-extranet': ui_avatar.AvatarRoundExtranet,
		'round-accent': ui_avatar.AvatarRoundAccent,
		hexagon: ui_avatar.AvatarHexagon,
		'hexagon-guest': ui_avatar.AvatarHexagonGuest,
		'hexagon-extranet': ui_avatar.AvatarHexagonExtranet,
		'hexagon-accent': ui_avatar.AvatarHexagonAccent,
		square: ui_avatar.AvatarSquare,
		'square-guest': ui_avatar.AvatarSquareGuest,
		'square-extranet': ui_avatar.AvatarSquareExtranet,
		'square-accent': ui_avatar.AvatarSquareAccent
	});

	const snapshot = (value, copies = new WeakMap()) => {
		if (!Array.isArray(value) && !main_core.Type.isPlainObject(value)) {
			return value;
		}
		if (copies.has(value)) {
			return copies.get(value);
		}
		if (Array.isArray(value)) {
			const copy = [];
			copies.set(value, copy);
			value.forEach(item => copy.push(snapshot(item, copies)));
			return copy;
		}
		const copy = {};
		copies.set(value, copy);
		Object.entries(value).forEach(([key, item]) => {
			copy[key] = snapshot(item, copies);
		});
		return copy;
	};
	const isComparing = (value, other, compared) => {
		const others = compared.get(value) ?? new WeakSet();
		if (others.has(other)) {
			return true;
		}
		others.add(other);
		compared.set(value, others);
		return false;
	};
	const isEqualSnapshot = (value, other, compared = new WeakMap()) => {
		if (Object.is(value, other)) {
			return true;
		}
		if (Array.isArray(value) && Array.isArray(other)) {
			return isComparing(value, other, compared) || value.length === other.length && value.every((item, index) => isEqualSnapshot(item, other[index], compared));
		}
		if (main_core.Type.isPlainObject(value) && main_core.Type.isPlainObject(other)) {
			const keys = Object.keys(value);
			const isEqualEntry = key => {
				return Object.prototype.hasOwnProperty.call(other, key) && isEqualSnapshot(value[key], other[key], compared);
			};
			return isComparing(value, other, compared) || keys.length === Object.keys(other).length && keys.every(key => isEqualEntry(key));
		}
		return false;
	};

	const avatarOptionsOf = options => options ?? {};
	const createAvatar = ({
		type,
		options
	}) => {
		const ConcreteClass = AvatarConcreteClassByType[type] ?? AvatarConcreteClassByType.round;
		const avatarOptions = avatarOptionsOf(options);
		return {
			instance: new ConcreteClass(avatarOptions),
			rendered: {
				type,
				options: snapshot(avatarOptions)
			}
		};
	};
	const Avatar = ui_vue3.defineComponent({
		name: 'UiAvatar',
		props: {
			options: {
				type: Object,
				required: false,
				default: () => ({})
			},
			type: {
				type: String,
				required: false,
				default: 'round',
				validator(val) {
					return Object.keys(AvatarConcreteClassByType).includes(val);
				}
			}
		},
		setup(props) {
			return createAvatar(props);
		},
		computed: {
			containerStyle() {
				const {
					size
				} = avatarOptionsOf(this.options);
				return main_core.Type.isNumber(size) && size > 0 ? {
					width: `${size}px`,
					height: `${size}px`
				} : {};
			}
		},
		watch: {
			type() {
				this.updateAvatar();
			},
			options: {
				handler() {
					this.updateAvatar();
				},
				deep: true
			}
		},
		mounted() {
			this.instance.renderTo(this.$refs.container);
		},
		methods: {
			updateAvatar() {
				const {
					events,
					...look
				} = avatarOptionsOf(this.options);
				const {
					events: renderedEvents,
					...renderedLook
				} = this.rendered.options;
				if (this.type === this.rendered.type && isEqualSnapshot(look, renderedLook)) {
					if (!isEqualSnapshot(events, renderedEvents)) {
						this.instance.setEvents(events ?? {});
						this.rendered = {
							type: this.type,
							options: snapshot(avatarOptionsOf(this.options))
						};
					}
					return;
				}
				const previous = this.instance;
				const {
					instance,
					rendered
				} = createAvatar({
					type: this.type,
					options: this.options
				});
				this.instance = instance;
				this.rendered = rendered;
				main_core.Dom.replace(previous.getContainer(), instance.getContainer());
			}
		},
		template: `
		<div ref="container" :style="containerStyle"></div>
	`
	});

	exports.Avatar = Avatar;

})(this.BX.UI.Vue3.Components = this.BX.UI.Vue3.Components || {}, BX, BX.Vue3, BX.UI);
//# sourceMappingURL=avatar.bundle.js.map
