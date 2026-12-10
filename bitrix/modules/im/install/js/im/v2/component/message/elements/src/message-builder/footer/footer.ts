import { defineComponent, type PropType } from 'ui.vue3';

import { type AnyFooterElement, type FooterRow, FooterSpacing } from 'im.v2.const';

import { FooterElement } from './footer-element';
import { handleFooterElementClick } from './helpers/run-action';
import { supportedRows } from './helpers/supported-rows';

import './footer.css';

const spacingSteps: Set<string> = new Set(Object.values(FooterSpacing));

// @vue/component
export const BlockFooter = defineComponent({
	name: 'BlockFooter',
	components: { FooterElement },
	props: {
		footer: {
			type: Array as PropType<FooterRow[]>,
			default: () => [],
		},
		messageId: {
			type: Number,
			required: true,
		},
		blockId: {
			type: String,
			required: true,
		},
		spacing: {
			type: String as PropType<string | null>,
			default: null,
		},
	},
	emits: ['elementClick'],
	data(): { pendingElementIds: string[] }
	{
		// The only state of this component: which elements are waiting for an answer. The block data
		// belongs to the store and is never copied here.
		return { pendingElementIds: [] };
	},
	computed: {
		rows(): FooterRow[]
		{
			return supportedRows(this.footer);
		},
		hasFooter(): boolean
		{
			return this.rows.length > 0;
		},
		// The gap is a look and not what the element is recognized by, so a step the web does not know
		// quietly becomes the default instead of refusing the footer. Sending one is refused anyway;
		// what reaches here is a message stored before the field existed, or a step added to the
		// contract after this build went out.
		spacingClass(): string
		{
			const step = spacingSteps.has(this.spacing ?? '') ? this.spacing : FooterSpacing.sm;

			return `--spacing-${step}`;
		},
	},
	methods: {
		isPending(element: AnyFooterElement): boolean
		{
			return this.pendingElementIds.includes(element.id);
		},
		// The element stays locked until the server answers, so a second press cannot raise a second
		// event (AC-017). A failure only releases the lock: the block and the message stay as they
		// are and the user sees no notification (AC-026, AC-027).
		async onElementClick(element: AnyFooterElement): Promise<void>
		{
			if (this.isPending(element))
			{
				return;
			}

			this.$emit('elementClick', {
				blockId: this.blockId,
				elementId: element.id,
				type: element.type,
			});

			this.pendingElementIds.push(element.id);
			try
			{
				await handleFooterElementClick({
					element,
					messageId: this.messageId,
					blockId: this.blockId,
				});
			}
			finally
			{
				this.pendingElementIds = this.pendingElementIds.filter((id: string) => id !== element.id);
			}
		},
	},
	template: `
		<div
			v-if="hasFooter"
			class="bx-im-message-block-footer"
			:class="spacingClass"
			data-testid="im-message-block-footer"
		>
			<div
				v-for="(row, rowIndex) in rows"
				:key="rowIndex"
				class="bx-im-message-block-footer__row"
			>
				<FooterElement
					v-for="element in row"
					:key="element.id"
					:element="element"
					:pending="isPending(element)"
					@click="onElementClick(element)"
				/>
			</div>
		</div>
	`,
});
