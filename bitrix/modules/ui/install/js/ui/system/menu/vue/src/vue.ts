import { Text, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { Menu, type MenuOptions, type MenuItemOptions, type MenuEvents } from 'ui.system.menu';

export { Menu, MenuItemDesign, MenuSectionDesign, MenuRichHeaderDesign } from 'ui.system.menu';
export type * from 'ui.system.menu';

const toEventSets = (events: MenuOptions['events']): MenuEvents[] => {
	if (!events)
	{
		return [];
	}

	return Type.isArray(events) ? events : [events];
};

// @vue/component
export const BMenu = defineComponent({
	name: 'BMenu',
	props: {
		id: {
			type: String,
			default: () => `ui-vue3-menu-${Text.getRandom()}`,
		},
		options: {
			type: Object as PropType<MenuOptions>,
			required: true,
		},
	},
	emits: ['close'],
	setup(): { menu: Menu | null; closeReported: boolean }
	{
		// The menu lives outside the reactive data: a reactive proxy would hide its private fields.
		return { menu: null, closeReported: false };
	},
	computed: {
		menuOptions(): MenuOptions
		{
			return {
				id: this.id,
				cacheable: false,
				animation: 'fading',
				...this.options,
				// The component's own handlers go as a set of their own, first: consumer events are
				// added after them instead of replacing them.
				events: [
					{
						// A cacheable menu can be shown again through the component ref:
						// every show starts a close of its own to report.
						onShow: () => {
							this.closeReported = false;
						},
						onClose: this.handleClose,
						onDestroy: this.handleClose,
					},
					...toEventSets(this.options.events),
				],
			};
		},
	},
	watch: {
		'options.items': {
			deep: true,
			handler(items: Array<MenuItemOptions | null> | undefined): void
			{
				// The rest of the options belongs to the instance and is read once, but the
				// items are the menu's content: a consumer keeps them in its own state, so
				// they follow it — in place, with the open submenu and the focus preserved.
				this.menu?.updateItems(items ?? []);
			},
		},
	},
	mounted(): void
	{
		this.menu = new Menu(this.menuOptions);
		this.menu.show();
	},
	unmounted(): void
	{
		// Removing the component closes the menu, and the close is reported: a parent whose
		// v-if has more than one condition must not keep its "open" flag for a gone menu.
		const popup = this.menu?.getPopup();
		if (popup?.isShown())
		{
			// The menu goes with the component whatever the options, after its own close
			// animation; a close already in flight is not repeated.
			popup.setCacheable(false);
			if (!this.closeReported)
			{
				this.menu?.close();
			}
		}
		else
		{
			this.menu?.destroy();
		}
	},
	methods: {
		handleClose(): void
		{
			// A popup that destroys itself on close reports both onClose and onDestroy.
			if (this.closeReported)
			{
				return;
			}

			this.closeReported = true;
			this.$emit('close');
		},
	},
	template: `
		<div v-if="false"></div>
	`,
});
