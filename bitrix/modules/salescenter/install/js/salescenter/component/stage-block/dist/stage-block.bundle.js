/* eslint-disable */
this.BX = this.BX || {};
this.BX.Salescenter = this.BX.Salescenter || {};
(function (exports, main_core, ui_a11y, salescenter_a11y, salescenter_marketplace) {
	'use strict';

	const StatusTypes = {
		current: 'current',
		disabled: 'disabled',
		complete: 'complete'
	};

	const Hint = {
		methods: {
			onHint(e) {
				this.$emit('on-hint', e);
			},
			onHintKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				event.preventDefault();
				this.onHint(event);
			}
		},
		computed: {
			hasContentSlot() {
				try {
					return this.$slots['default'][0].text !== '';
				} catch (err) {
					return false;
				}
			}
		},
		template: `
		<div
			v-if="hasContentSlot"
			@click="onHint"
			@keydown="onHintKeydown"
			class="salescenter-app-payment-by-sms-item-title-info salescenter-a11y-focusable"
			role="button"
			tabindex="0"
		>
			<slot></slot>
		</div>
	`
	};

	const Title = {
		props: {
			collapsible: {
				type: Boolean,
				default: false
			},
			expanded: {
				type: Boolean,
				default: true
			}
		},
		methods: {
			onTitleClicked() {
				this.$emit('on-title-clicked');
			},
			onTitleKeydown(event) {
				if (!this.collapsible || event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				event.preventDefault();
				this.onTitleClicked();
			}
		},
		template: `
		<div class="salescenter-app-payment-by-sms-item-title" :class="{ 'salescenter-app-payment-by-sms-item-title-collapsible': collapsible }" v-on:click="onTitleClicked">
			<div
				class="salescenter-app-payment-by-sms-item-title-text"
				:role="collapsible ? 'button' : null"
				:tabindex="collapsible ? 0 : null"
				:aria-expanded="collapsible ? String(expanded) : null"
				v-on:keydown="onTitleKeydown"
			>
				<slot></slot>
			</div>
			<slot name="item-hint"></slot>
			<slot name="title-items"></slot>
			<slot name="title-name"></slot>
		</div>
	`
	};

	const Counter = {
		template: `
		<div class="salescenter-app-payment-by-sms-item-counter">
			<div class="salescenter-app-payment-by-sms-item-counter-rounder"></div>
			<div class="salescenter-app-payment-by-sms-item-counter-line"></div>
			<div class="salescenter-app-payment-by-sms-item-counter-number">
				<slot name="block-counter-number"/>
			</div>
		</div>
	`
	};

	const CounterNumber = {
		props: {
			value: {
				type: Number,
				required: true
			},
			checked: {
				type: Boolean,
				required: true
			}
		},
		components: {
			'block-counter': Counter
		},
		computed: {
			counterClass() {
				return {
					'salescenter-app-payment-by-sms-item-counter-number-checker': this.checked
				};
			}
		},
		template: `
		<block-counter>
			<template v-slot:block-counter-number>
				<div :class="counterClass"></div>
				<div class="salescenter-app-payment-by-sms-item-counter-number-text">{{value}}</div>
			</template>
		</block-counter>
	`
	};

	const TitleItem = {
		props: {
			item: {
				type: Object,
				required: true
			}
		},
		methods: {
			onTitleItem(item) {
				this.$emit('on-title-item', item);
			},
			onTitleItemKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				this.onTitleItem(this.item);
			}
		},
		template: `
		<span
			class="salescenter-app-payment-by-sms-item-container-payment-title-item-text salescenter-a11y-focusable"
			role="button"
			tabindex="0"
			v-on:click.stop.prevent="onTitleItem(item)"
			v-on:keydown="onTitleItemKeydown"
		>{{ item.name }}</span>
	`
	};

	const TitleName = {
		props: {
			name: {
				type: String,
				required: true
			}
		},
		template: `
		<span class="salescenter-app-payment-by-sms-item-container-payment-title-item-text">{{ name }}</span>
	`
	};

	let stageIdCounter = 0;

	/**
	 * Exposes the status of a step to assistive technologies.
	 * The status comes from the injected getStageStatus(); a component may override the stageStatus computed.
	 */
	const StageA11yMixin = {
		inject: {
			getStageStatus: {
				default: () => () => null
			}
		},
		data() {
			return {
				blockId: `salescenter-stage-block-${++stageIdCounter}`
			};
		},
		computed: {
			stageStatus() {
				return this.getStageStatus();
			},
			isCurrentStage() {
				return this.stageStatus === StatusTypes.current;
			},
			stageStatusText() {
				if (this.stageStatus === StatusTypes.complete) {
					return main_core.Loc.getMessage('SALESCENTER_A11Y_STAGE_COMPLETE_ARIA');
				}
				if (this.stageStatus === StatusTypes.disabled) {
					return main_core.Loc.getMessage('SALESCENTER_A11Y_STAGE_DISABLED_ARIA');
				}
				return '';
			},
			statusId() {
				return `${this.blockId}-status`;
			}
		}
	};

	const Block = {
		props: {
			config: {
				type: Object,
				required: true
			}
		},
		mixins: [StageA11yMixin],
		components: {
			'block-counter': Counter,
			'block-title': Title,
			'block-title-item': TitleItem,
			'block-title-name': TitleName,
			'block-counter-number': CounterNumber,
			'block-hint': Hint
		},
		data: function () {
			return {
				containerHeight: null,
				collapse: false,
				blockContainer: null
			};
		},
		computed: {
			titleItems() {
				return this.config.items.slice(0, this.TITLE_ITEMS_LIMIT);
			},
			displayClass() {
				return {
					'salescenter-app-payment-by-sms-item-hide': this.collapse,
					'salescenter-app-payment-by-sms-item-show': !this.collapse
				};
			},
			hintClassModifier() {
				return this.config.hintClassModifier || '';
			},
			bodyStyle() {
				return {
					maxHeight: this.containerHeight ? this.containerHeight + 'px' : null
				};
			},
			isContentInert() {
				// the collapsed content stays in the layout for the animation, so it is excluded from the focus order
				return Boolean(this.config.collapsible && this.collapse);
			},
			hasTitleSlot() {
				return !!this.$slots['block-title-title'];
			},
			numberId() {
				return `${this.blockId}-number`;
			},
			titleId() {
				return `${this.blockId}-title`;
			},
			labelledBy() {
				const ids = [];
				if (this.config.counter) {
					ids.push(this.numberId);
				}
				if (this.hasTitleSlot) {
					ids.push(this.titleId);
				}
				if (this.stageStatusText) {
					ids.push(this.statusId);
				}
				return ids.length > 0 ? ids.join(' ') : null;
			}
		},
		methods: {
			onHint(e) {
				this.$emit('on-item-hint', e);
			},
			onTitleClicked() {
				this.$emit('on-title-clicked');
				if (this.config.collapsible) {
					this.adjustCollapsed();
				}
			},
			adjustCollapsed() {
				if (this.collapse) {
					this.collapse = false;
				} else {
					this.collapse = true;
				}
				let collapseOption = this.collapse ? 'Y' : 'N';
				this.$emit('on-adjust-collapsed', collapseOption);
			},
			openSliderForTitleItem(titleItem) {
				let slider = new salescenter_marketplace.AppSlider();
				let link = titleItem.link;
				slider.openAppLocalLink(link);
				slider.subscribe(salescenter_marketplace.EventTypes.AppSliderSliderClose, e => this.$emit('on-tile-slider-close', {
					data: e.data
				}));
			}
		},
		mounted: function () {
			this.collapse = this.config.initialCollapseState;
		},
		template: `
		<div
			:class="displayClass"
			role="group"
			:aria-labelledby="labelledBy"
			:aria-current="isCurrentStage ? 'step' : null"
		>
			<block-counter-number
				:id="numberId"
				:value="config.counter"
				:checked="config.checked"
				v-if="config.counter"
			/>
			<block-counter v-else />
			<block-title
				@on-title-clicked="onTitleClicked"
				:collapsible="config.collapsible"
				:expanded="!collapse"
				v-if="hasTitleSlot"
			>
				<template v-slot:default>
					<span :id="titleId"><slot name="block-title-title"></slot></span>
				</template>
				<template v-slot:item-hint v-if="config.showHint">
					<block-hint v-on:on-hint.stop.prevent="onHint" :class="hintClassModifier">
						<template v-slot:default>
							<slot name="block-hint-title"></slot>
						</template>
					</block-hint>
				</template>
				<template v-slot:title-items v-if="collapse">
					<div class="salescenter-app-payment-by-sms-item-container-payment-title-item-wrapper">
						<block-title-item
							v-for="(item, index) in config.titleItems"
							v-bind:key="index"
							v-on:on-title-item="openSliderForTitleItem(item)"
							:item="item">
						</block-title-item>
					</div>
				</template>
				<template v-slot:title-name v-if="collapse && config.titleName">
					<div class="salescenter-app-payment-by-sms-item-container-payment-title-item-wrapper">
						<block-title-name
							:name="config.titleName">
						</block-title-name>
					</div>
				</template>
			</block-title>
			<visually-hidden :id="statusId" v-if="stageStatusText">{{ stageStatusText }}</visually-hidden>
			<div :class="{'salescenter-app-payment-collapsible-block': config.collapsible, 'salescenter-app-payment-collapsible-block-collapsed': collapse}" v-bind:style="[config.collapsible ? bodyStyle : null]" ref="containerWrapper">
				<div class="salescenter-app-payment-collapsible-block__content" :inert="isContentInert">
					<slot name="block-container"></slot>
				</div>
			</div>
		</div>
	`
	};

	exports.Block = Block;
	exports.Counter = Counter;
	exports.CounterNumber = CounterNumber;
	exports.Hint = Hint;
	exports.StageA11yMixin = StageA11yMixin;
	exports.StatusTypes = StatusTypes;
	exports.Title = Title;

})(this.BX.Salescenter.Component = this.BX.Salescenter.Component || {}, BX, BX.UI.Accessibility, BX.Salescenter.A11y, BX.Salescenter);
//# sourceMappingURL=stage-block.bundle.js.map
