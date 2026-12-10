/* eslint-disable */
this.BX = this.BX || {};
this.BX.Salescenter = this.BX.Salescenter || {};
this.BX.Salescenter.Component = this.BX.Salescenter.Component || {};
(function (exports, main_core) {
	'use strict';

	const Hint = {
		methods: {
			onMouseenter(e) {
				this.$emit('tile-hint-on-mouseenter', {
					data: {
						event: e
					}
				});
			},
			onMouseleave() {
				this.$emit('tile-hint-on-mouseleave');
			}
		},
		computed: {
			classes() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-info': true
				};
			}
		},
		template: `
		<div :class="classes" 
			v-on:mouseenter="onMouseenter($event)" 
			v-on:mouseleave="onMouseleave"
			/>
`
	};

	const Image = {
		props: {
			src: {
				type: String,
				required: true
			}
		},
		computed: {
			classes() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-img': true
				};
			}
		},
		template: `
			<img :class="classes" :src="src" alt="">
`
	};

	const Label = {
		props: {
			name: {
				type: String,
				required: true
			}
		},
		template: `
			<span>{{name}}</span>
`
	};

	/**
	 * Makes the root of a tile a keyboard-operable button named by the tile title
	 * and, for a service tile, by its connection state.
	 * The component must define onClick() and bind tileButtonAttributes and onTileKeydown to its root.
	 */
	const TileButtonMixin = {
		props: {
			name: {
				type: String,
				default: ''
			},
			connected: {
				type: Boolean,
				default: null
			}
		},
		computed: {
			tileAccessibleName() {
				if (this.connected === null) {
					return this.name;
				}
				const phraseCode = this.connected ? 'SALESCENTER_A11Y_TILE_CONNECTED_ARIA' : 'SALESCENTER_A11Y_TILE_NOT_CONNECTED_ARIA';
				return main_core.Loc.getMessage(phraseCode, {
					'#NAME#': this.name
				}) || this.name;
			},
			tileButtonAttributes() {
				return {
					role: 'button',
					tabindex: 0,
					'aria-label': this.tileAccessibleName
				};
			}
		},
		methods: {
			onTileKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}

				// prevents the page from scrolling on Space and a repeated activation of a parent form on Enter
				event.preventDefault();
				this.onClick();
			}
		}
	};

	const TileLabel = {
		mixins: [TileButtonMixin],
		props: {
			name: {
				type: String,
				required: true
			}
		},
		components: {
			'tile-label-block': Label
		},
		methods: {
			onClick() {
				this.$emit('tile-label-on-click');
			}
		},
		template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			class="salescenter-a11y-focusable"
		>
			<tile-label-block :name="name"/>
		</div>
	`
	};

	const Background = {
		props: {
			src: {
				type: String,
				required: true
			}
		},
		computed: {
			classes() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-img-del': true
				};
			}
		},
		methods: {
			getUrl() {
				return encodeURI(this.src);
			}
		},
		template: `
			<div :class="classes">
				<img :src="getUrl()" alt="">
			</div>
`
	};

	const TileHintImg = {
		mixins: [TileButtonMixin],
		props: {
			name: {
				type: String,
				required: true
			},
			src: {
				type: String,
				required: true
			}
		},
		components: {
			'tile-hint-block': Hint,
			'tile-img-block': Image
		},
		computed: {
			classConteiner() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item': true
				};
			},
			classContent() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-contet': true
				};
			}
		},
		methods: {
			onClick() {
				this.$emit('tile-hint-img-on-click');
			},
			showSmsMessagePopupHint(e) {
				this.$emit('tile-label-img-hint-on-mouseenter', e);
			},
			hidePopupHint() {
				this.$emit('tile-label-img-hint-on-mouseleave');
			}
		},
		template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			:class="classConteiner"
			class="salescenter-a11y-focusable"
		>
			<div :class="classContent">
				<tile-hint-block
					v-on:tile-hint-on-mouseenter="showSmsMessagePopupHint"
					v-on:tile-hint-on-mouseleave="hidePopupHint"
				/>
				<tile-img-block :src="src"/>
			</div>
		</div>
	`
	};

	const TileLabelPlus = {
		mixins: [TileButtonMixin],
		props: {
			name: {
				type: String,
				required: true
			}
		},
		components: {
			'tile-label-block': Label
		},
		computed: {
			// a control tile, not a service: named by its caption only
			tileAccessibleName() {
				return this.name;
			},
			classConteiner() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-added': true,
					'salescenter-app-payment-by-sms-item-container-payment-item': true
				};
			},
			classContent() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-contet': true
				};
			},
			classLabel() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-added-text': true
				};
			}
		},
		methods: {
			onClick() {
				this.$emit('tile-label-plus-on-click');
			}
		},
		template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			:class="classConteiner"
			class="salescenter-a11y-focusable"
		>
			<div :class="classContent"> 
				<tile-label-block 
					:class="classLabel" 
					:name="name"
				/>
			</div>
		</div>
	`
	};

	const TileHintImgCaption = {
		mixins: [TileButtonMixin],
		props: {
			name: {
				type: String,
				required: true
			},
			src: {
				type: String,
				required: true
			},
			caption: {
				type: String,
				required: true
			}
		},
		components: {
			'tile-hint-block': Hint,
			'tile-img-block': Image,
			'tile-label-block': Label
		},
		computed: {
			hasImg() {
				return this.src.length > 0;
			},
			classConteiner() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item': true
				};
			},
			classContent() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-contet': true
				};
			},
			classTileText() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-title-text': true
				};
			}
		},
		methods: {
			onClick() {
				this.$emit('tile-hint-img-label-on-click');
			},
			showSmsMessagePopupHint(e) {
				this.$emit('tile-hint-img-label-on-mouseenter', e);
			},
			hidePopupHint() {
				this.$emit('tile-hint-img-label-on-mouseleave');
			}
		},
		template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			:class="classConteiner"
			class="salescenter-a11y-focusable"
		>
			<div :class="classContent">
				<tile-hint-block
					v-on:tile-hint-on-mouseenter="showSmsMessagePopupHint"
					v-on:tile-hint-on-mouseleave="hidePopupHint"
				/>
				<tile-img-block :src="src"/>
				<tile-label-block :name="caption" :class="classTileText"/> 
			</div>
		</div>
	`
	};

	const TileHintBackground = {
		mixins: [TileButtonMixin],
		props: {
			name: {
				type: String,
				required: true
			},
			src: {
				type: String,
				required: true
			}
		},
		components: {
			'tile-hint-block': Hint,
			'tile-background-block': Background
		},
		computed: {
			classConteiner() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item': true
				};
			},
			classContent() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-contet': true
				};
			}
		},
		methods: {
			onClick() {
				this.$emit('tile-hint-bg-on-click');
			},
			showSmsMessagePopupHint(e) {
				this.$emit('tile-label-bg-hint-on-mouseenter', e);
			},
			hidePopupHint() {
				this.$emit('tile-label-bg-hint-on-mouseleave');
			}
		},
		template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			:class="classConteiner"
			class="salescenter-a11y-focusable"
		>
			<div :class="classContent">
				<tile-hint-block
					v-on:tile-hint-on-mouseenter="showSmsMessagePopupHint"
					v-on:tile-hint-on-mouseleave="hidePopupHint"
				/>
				<tile-background-block :src="src"/>
			</div>
		</div>
	`
	};

	const TileHintBackgroundCaption = {
		mixins: [TileButtonMixin],
		props: {
			name: {
				type: String,
				required: true
			},
			src: {
				type: String,
				required: true
			},
			caption: {
				type: String,
				required: true
			}
		},
		components: {
			'tile-hint-block': Hint,
			'tile-label-block': Label,
			'tile-background-block': Background
		},
		computed: {
			hasImg() {
				return this.src.length > 0;
			},
			classConteiner() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item': true
				};
			},
			classContent() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-contet': true
				};
			},
			classTileText() {
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-title-text': true
				};
			}
		},
		methods: {
			onClick() {
				this.$emit('tile-hint-bg-label-on-click');
			},
			showSmsMessagePopupHint(e) {
				this.$emit('tile-hint-bg-label-on-mouseenter', e);
			},
			hidePopupHint() {
				this.$emit('tile-hint-bg-label-on-mouseleave');
			}
		},
		template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			:class="classConteiner"
			class="salescenter-a11y-focusable"
		>
			<div :class="classContent">
				<tile-hint-block
					v-on:tile-hint-on-mouseenter="showSmsMessagePopupHint"
					v-on:tile-hint-on-mouseleave="hidePopupHint"
				/>
				<tile-background-block :src="src" class="salescenter-app-payment-by-sms-item-container-payment-item-img-del-title"/>
				<tile-label-block :name="caption" :class="classTileText"/> 
			</div>
		</div>
	`
	};

	exports.Background = Background;
	exports.Hint = Hint;
	exports.Image = Image;
	exports.Label = Label;
	exports.TileHintBackground = TileHintBackground;
	exports.TileHintBackgroundCaption = TileHintBackgroundCaption;
	exports.TileHintImg = TileHintImg;
	exports.TileHintImgCaption = TileHintImgCaption;
	exports.TileLabel = TileLabel;
	exports.TileLabelPlus = TileLabelPlus;

})(this.BX.Salescenter.Component.StageBlock = this.BX.Salescenter.Component.StageBlock || {}, BX);
//# sourceMappingURL=tile.bundle.js.map
