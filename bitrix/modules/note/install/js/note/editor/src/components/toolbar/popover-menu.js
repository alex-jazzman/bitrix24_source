import { Event, Text } from 'main.core';
import { FocusZone, FocusKeys, FocusNavigator } from 'ui.a11y';

// Keyboard life cycle shared by the toolbar popovers. A group using it declares `menuIsOpen` (the
// popover is on screen) and, when the popover has modes, `menuHasItems` (the row of items is the
// mode on screen); it puts `ref="menuAnchor"` on the button that opens the popover,
// `ref="menuPopover"` on the popover root and `ref="menuItems"` on the row of items.
export const PopoverMenuMixin = {
	data(): Object
	{
		return {
			menuId: `note-editor-menu-${Text.getRandom()}`,
		};
	},
	computed: {
		menuHasItems(): boolean
		{
			return this.menuIsOpen;
		},
	},
	watch: {
		menuIsOpen(isOpen: boolean): void
		{
			if (!isOpen)
			{
				this.returnMenuFocus();
			}
		},
		menuHasItems(hasItems: boolean): void
		{
			if (hasItems)
			{
				void this.$nextTick(() => this.captureMenuItems());

				return;
			}

			this.releaseMenuItems();
		},
	},
	beforeUnmount(): void
	{
		this.releaseMenuItems();
	},
	methods: {
		captureMenuItems(): void
		{
			const items = this.$refs.menuItems;
			if (!items || this.menuZone)
			{
				return;
			}

			// A click on the button never lands the focus there - the toolbar cancels the mousedown to
			// keep the caret in the text - so the focus is only ours to move into the menu when it
			// already stands on the button (the keyboard opened the menu) or inside the popover (the
			// row of items came back after a sub-mode). Opened by mouse, the author keeps their
			// selection and goes on typing afterwards.
			const focusIsOurs = this.menuFocusIsOurs();

			this.menuZone = new FocusZone(items, {
				bindKeys: FocusKeys.ArrowAll | FocusKeys.HomeAndEnd,
				focusOutBehavior: 'stop',
			});
			this.menuZone.activate();

			// The popover fades in, and a faded item is not focusable, so the set collected at this
			// point is empty: an arrow pressed before the fade ends would be dropped. The set is
			// rebuilt at the end of the fade and, for the author who does not wait it out, right
			// before the key the zone is about to answer.
			this.menuZoneRefresh = () => this.menuZone?.refreshElements();
			Event.bind(this.$refs.menuPopover, 'keydown', this.menuZoneRefresh, true);
			void this.whenMenuShown().then(() => this.menuZoneRefresh?.());

			if (focusIsOurs)
			{
				FocusNavigator.focusTarget(items.querySelector(FocusNavigator.FOCUSABLE_SELECTOR));
			}
		},
		menuFocusIsOurs(): boolean
		{
			const anchor = this.$refs.menuAnchor;
			const popover = this.$refs.menuPopover;
			const active = FocusNavigator.getActiveElement(popover ?? anchor ?? null);

			return active !== null && (active === anchor || popover?.contains(active) === true);
		},
		whenMenuShown(): Promise
		{
			const animations = this.$refs.menuPopover?.getAnimations?.({ subtree: true }) ?? [];

			return Promise.allSettled(animations.map((animation) => animation.finished));
		},
		releaseMenuItems(): void
		{
			if (this.menuZoneRefresh)
			{
				Event.unbind(this.$refs.menuPopover, 'keydown', this.menuZoneRefresh, true);
				this.menuZoneRefresh = null;
			}

			this.menuZone?.deactivate();
			this.menuZone = null;
		},
		// The popover is leaving the DOM: a focus standing inside it would be dropped on <body>, so it
		// goes back to the button that opened the popover. A focus the author moved away themselves —
		// a click past the menu, an item that opened a card of its own — stays where they put it.
		returnMenuFocus(): void
		{
			const popover = this.$refs.menuPopover;
			const active = FocusNavigator.getActiveElement(popover);
			if (popover && active && popover.contains(active))
			{
				FocusNavigator.restoreFocus(this.$refs.menuAnchor);
			}

			this.releaseMenuItems();
		},
	},
};
