import { Dom } from 'main.core';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

import { FooterElementKind, type AnyFooterElement } from 'im.v2.const';

import { FooterIconMap } from './icon-map';

const chipDesigns: Set<string> = new Set(Object.values(ChipDesign));

// The contract names two of the four sizes the design system draws and spells them the way the
// application does. The pair is written out rather than passed through: the spelling of the design
// system is its own business and may be changed without a word.
const chipSizes: Record<string, string> = { s: ChipSize.Sm, m: ChipSize.Md };

// @vue/component
export const FooterElement = defineComponent({
	name: 'FooterElement',
	components: { Chip, UiButton } as { Chip: typeof Chip, UiButton: typeof UiButton },
	inheritAttrs: false, // workaround for the :style prop in UiButton
	props: {
		element: {
			type: Object as PropType<AnyFooterElement>,
			required: true,
		},
		pending: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['click'],
	computed: {
		ButtonSize: () => ButtonSize,
		isChip(): boolean
		{
			return this.element.kind === FooterElementKind.chip;
		},
		buttonStyle(): $Values<typeof AirButtonStyle>
		{
			return AirButtonStyle[this.element.design as keyof typeof AirButtonStyle] ?? AirButtonStyle.FILLED;
		},
		// Typed as a plain string on purpose: exposing the design system enum here would inline its
		// type into the public .d.ts of every block that carries a footer (CHEF_DTS).
		chipDesign(): string
		{
			const design = (this.element.design ?? '').toLowerCase().replaceAll('_', '-');

			return chipDesigns.has(design) ? design : ChipDesign.Filled;
		},
		// The smaller of the two is what an element with no size of its own is drawn in: it is the size
		// the application has been drawing footer chips in all along, and the one the contract calls
		// its default. A size outside the pair is refused on send, so anything else reaching here was
		// stored before the field existed.
		chipSize(): string
		{
			const size = this.element.size as string;

			return Object.hasOwn(chipSizes, size) ? chipSizes[size] : ChipSize.Sm;
		},
		// Own keys only: a value like `constructor` would reach the prototype of the map and hand the
		// control a function instead of an icon, and the title would be hidden for the sake of it.
		iconName(): string | null
		{
			const icon = this.element.icon as string;

			return Object.hasOwn(FooterIconMap, icon) ? FooterIconMap[icon as keyof typeof FooterIconMap] : null;
		},
		// An icon the element cannot draw leaves the title as the only thing naming it, so it wins
		// over the hidden text.
		titleHidden(): boolean
		{
			return this.element.showTitle === false && this.iconName !== null;
		},
		elementText(): string
		{
			return this.titleHidden ? '' : this.element.title;
		},
		accessibleName(): string | null
		{
			return this.titleHidden ? this.element.title : null;
		},
	},
	async mounted(): Promise<void>
	{
		await this.writeAttributesOnNode();
	},
	// Every render gets the attributes written again, and not only the renders that change them: an
	// element keeping its id while changing its kind hands the wrapper a button node built anew,
	// and a name written on the node it replaced is gone with it.
	async updated(): Promise<void>
	{
		await this.writeAttributesOnNode();
	},
	methods: {
		onClick(): void
		{
			this.$emit('click');
		},
		// UiButton draws a placeholder of its own - a button node as well - and swaps it for the real
		// one on the render that follows, so the write always waits a tick: a node found right away
		// may be the placeholder, and what is written on it goes with it.
		async writeAttributesOnNode(): Promise<void>
		{
			await this.$nextTick();
			this.announceButtonWaiting();
			this.nameButtonWithoutTitle();
		},
		// UiButton builds its node imperatively and keeps an empty comment as its Vue root, so an
		// attribute written in the template would never reach the button. The node is a child of
		// this wrapper, so the attributes below are put on it by hand - found by its tag, because the
		// classes of the design system are its own business and may be renamed without a word.
		getButtonNode(): HTMLElement | null
		{
			return (this.$el as HTMLElement | null)?.querySelector<HTMLElement>('button') ?? null;
		},
		announceButtonWaiting(): void
		{
			const button = this.getButtonNode();
			if (!button)
			{
				return;
			}

			Dom.attr(button, 'aria-busy', this.pending ? 'true' : null);
		},
		nameButtonWithoutTitle(): void
		{
			const button = this.getButtonNode();
			if (!button)
			{
				return;
			}

			Dom.attr(button, 'aria-label', this.accessibleName);
		},
	},
	// The title is shown as text by the design-system control (markup inside it is not parsed,
	// AC-052) and is trimmed with an ellipsis by it; the full one stays in the wrapper's tooltip.
	// A control asked to hide its title is handed no text at all: the design system turns a text-less
	// air button into an icon one and drops the text of a chip by itself. The tooltip of the wrapper
	// stays either way, and for such a control it is the only place the title is read from by a
	// mouse.
	//
	// Waiting is shown by `--pending` and announced by `aria-busy` on the control itself - that is
	// where the focus of whoever pressed stays - and never by the `disabled`/`loading` props of the
	// button: both end up as the native `disabled` attribute, and the browser drops that focus to
	// `<body>` for the whole request. A second press is already refused by BlockFooter.onElementClick,
	// so nothing needs the attribute. At rest the announcement is not printed at all: `false` is the
	// default anyway, and an attribute on every element in the footer is noise for a screen reader.
	template: `
		<div
			class="bx-im-message-block-footer__element"
			:class="{ '--pending': pending }"
			:title="element.title"
			:data-testid="'im-message-block-footer-element-' + element.id"
		>
			<Chip
				v-if="isChip"
				:text="elementText"
				:icon="iconName"
				:design="chipDesign"
				:size="chipSize"
				:aria-label="accessibleName"
				:aria-busy="pending ? 'true' : null"
				role="button"
				trimmable
				@click="onClick"
				@keydown.space.prevent="onClick"
			/>
			<UiButton
				v-else
				:text="elementText"
				:left-icon="iconName"
				:style="buttonStyle"
				:size="ButtonSize.MEDIUM"
				@click="onClick"
			/>
		</div>
	`,
});
