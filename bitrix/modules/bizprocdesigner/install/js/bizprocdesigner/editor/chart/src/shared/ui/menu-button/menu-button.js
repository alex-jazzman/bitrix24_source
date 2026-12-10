import { Button as UiButton } from 'ui.vue3.components.button';
import { BMenu, type MenuOptions } from 'ui.vue3.components.menu';

// @vue/component
export const MenuButton = {
	name: 'ui-top-panel-menu-button',
	components: {
		UiButton,
		BMenu,
	},
	props: {
		text: {
			type: String,
			default: null,
		},
		icon: {
			type: String,
			default: null,
		},
		buttonStyle: {
			type: String,
			default: null,
		},
		// Left to the design system unless the caller says otherwise: a menu standing in a row of its
		// own height asks for the button of that height.
		size: {
			type: String,
			default: null,
		},
		/** @type MenuOptions */
		options: {
			type: {},
			default: () => ({}),
		},
		// Passed to the button as it is: the caller names the button of its own menu, the way it already
		// names the items of it.
		dataset: {
			type: Object,
			default: () => ({}),
		},
		/** The accessible name of an icon-only button, which has no text to be named by. */
		ariaLabel: {
			type: String,
			default: null,
		},
	},
	data(): Object
	{
		return {
			isMenuShown: false,
			menuOpening: 0,
		};
	},
	computed: {
		menuOptions(): MenuOptions
		{
			const opening = this.menuOpening;

			return {
				bindElement: this.$refs.button.button.button,
				autoHide: true,
				offsetLeft: (this.$refs.button.button.button.offsetWidth / 2 - 120),
				width: 240,
				// Replace the events BMenu sets by default: the button has to hear the destroy of the menu itself.
				events: {
					onClose: (): void => this.handleMenuClose(opening),
					onDestroy: (): void => this.handleMenuDestroy(opening),
				},
				...this.options,
			};
		},
		buttonAttributes(): { [string]: ?string }
		{
			return {
				'aria-haspopup': 'menu',
				'aria-expanded': this.isMenuShown ? 'true' : 'false',
				'aria-label': this.ariaLabel,
			};
		},
	},
	watch: {
		buttonAttributes(): void
		{
			this.syncButtonAttributes();
		},
	},
	mounted(): void
	{
		this.syncButtonAttributes();
	},
	methods: {
		openMenu(): void
		{
			if (this.isMenuShown)
			{
				return;
			}

			this.menuOpening++;
			this.isMenuShown = true;
		},
		// A menu of an earlier opening may still be fading out while the next one is shown.
		handleMenuClose(opening: number): void
		{
			if (opening === this.menuOpening)
			{
				this.isMenuShown = false;
			}
		},
		/**
		 * The menu is not cached, so it is destroyed after every closing, and on destroy it puts back the
		 * attributes the button had when the menu was shown - "expanded" among them. The button writes its
		 * own state again once the destroy is over.
		 */
		handleMenuDestroy(opening: number): void
		{
			this.handleMenuClose(opening);
			this.$nextTick(() => this.syncButtonAttributes());
		},
		/**
		 * UiButton builds its native button imperatively, so attributes bound in the template never
		 * reach it and have to be written to the button element on every change.
		 */
		syncButtonAttributes(): void
		{
			this.$refs.button?.button?.setProps(this.buttonAttributes);
		},
	},
	template: `
		<UiButton
			:text="text"
			:leftIcon="icon"
			:style="buttonStyle"
			:size="size"
			:dataset="dataset"
			ref="button"
			@click="openMenu"
		/>
		<BMenu
			v-if="isMenuShown"
			:options="menuOptions"
		/>
	`,
};
