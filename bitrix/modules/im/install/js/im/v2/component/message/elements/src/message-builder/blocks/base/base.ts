import { defineComponent, type PropType } from 'ui.vue3';

import { type AnyBlockType, type FooterRow } from 'im.v2.const';
import { type ImModelMessage } from 'im.v2.model';

import { BlockFooter } from '../../footer/footer';

// @vue/component
export const BaseBlock = defineComponent({
	name: 'BaseBlock',
	components: { BlockFooter },
	props: {
		message: {
			type: Object as PropType<ImModelMessage>,
			required: true,
		},
		block: {
			type: Object as PropType<AnyBlockType>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	computed: {
		// The footer is attached here once for every block that wraps itself in BaseBlock. Blocks the
		// server refuses a footer to - Card and Form - simply get nothing to draw.
		footer(): FooterRow[]
		{
			return this.block.footer ?? [];
		},
		hasFooter(): boolean
		{
			return this.footer.length > 0;
		},
		blockId(): string
		{
			return String(this.block.id);
		},
		footerSpacing(): string | null
		{
			return this.block.footerSpacing ?? null;
		},
	},
	template: `
		<div class="bx-im-message-block-base__container" data-testid="im-message-block-base">
			<slot></slot>
			<BlockFooter
				v-if="hasFooter"
				:footer="footer"
				:spacing="footerSpacing"
				:messageId="message.id"
				:blockId="blockId"
			/>
		</div>
	`,
});
