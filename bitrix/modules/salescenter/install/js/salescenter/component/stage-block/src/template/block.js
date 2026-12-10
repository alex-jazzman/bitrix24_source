import {Hint} from "../hint";
import {Title} from "../title";
import {TitleItem} from "../title-item";
import {TitleName} from "../title-name";
import {CounterNumber} from "../counter-number";
import {Counter} from "../counter";
import { StageA11yMixin } from '../stage-a11y-mixin';
import {AppSlider, EventTypes} from "salescenter.marketplace";

const Block = {
	props: {
		config: {
			type: Object,
			required: true,
		}
	},
	mixins: [StageA11yMixin],
	components: {
		'block-counter': Counter,
		'block-title': Title,
		'block-title-item': TitleItem,
		'block-title-name': TitleName,
		'block-counter-number': CounterNumber,
		'block-hint': Hint,
	},
	data: function ()
	{
		return {
			containerHeight: null,
			collapse: false,
			blockContainer: null,
		}
	},
	computed: {
		titleItems()
		{
			return this.config.items.slice(0, this.TITLE_ITEMS_LIMIT);
		},
		displayClass()
		{
			return {
				'salescenter-app-payment-by-sms-item-hide': this.collapse,
				'salescenter-app-payment-by-sms-item-show': !this.collapse,
			}
		},
		hintClassModifier()
		{
			return this.config.hintClassModifier || '';
		},
		bodyStyle()
		{
			return {
				maxHeight: this.containerHeight ? this.containerHeight + 'px' : null,
			}
		},
		isContentInert()
		{
			// the collapsed content stays in the layout for the animation, so it is excluded from the focus order
			return Boolean(this.config.collapsible && this.collapse);
		},
		hasTitleSlot() {
			return !!this.$slots['block-title-title']
		},
		numberId()
		{
			return `${this.blockId}-number`;
		},
		titleId()
		{
			return `${this.blockId}-title`;
		},
		labelledBy()
		{
			const ids = [];
			if (this.config.counter)
			{
				ids.push(this.numberId);
			}

			if (this.hasTitleSlot)
			{
				ids.push(this.titleId);
			}

			if (this.stageStatusText)
			{
				ids.push(this.statusId);
			}

			return ids.length > 0 ? ids.join(' ') : null;
		},
	},
	methods: {
		onHint(e)
		{
			this.$emit('on-item-hint', e);
		},
		onTitleClicked()
		{
			this.$emit('on-title-clicked');
			if (this.config.collapsible)
			{
				this.adjustCollapsed();
			}
		},
		adjustCollapsed()
		{
			if(this.collapse)
			{
				this.collapse = false;
			}
			else
			{
				this.collapse = true;
			}
			let collapseOption = this.collapse ? 'Y' : 'N';
			this.$emit('on-adjust-collapsed', collapseOption);
		},
		openSliderForTitleItem(titleItem)
		{
			let slider = new AppSlider();
			let link = titleItem.link;

			slider.openAppLocalLink(link);
			slider.subscribe(EventTypes.AppSliderSliderClose,
				(e) => this.$emit('on-tile-slider-close', {data: e.data})
			);
		}
	},
	mounted: function() {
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
	`,
}

export {
	Block
}