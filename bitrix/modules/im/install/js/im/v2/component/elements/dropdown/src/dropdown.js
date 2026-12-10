import { MenuManager, type Menu } from 'main.popup';

import 'ui.forms';

import './dropdown.css';

export type DropdownItem = {
	value: string,
	text: string,
	default?: boolean
};

// The keys a select answers with in the design system: the air field of the same rights opens on
// the same set.
const openingKeys = new Set(['Enter', ' ', 'ArrowDown', 'ArrowUp']);

// The id of the chosen value has to be unique on the page - callers reuse the same popup id for
// several fields. A counter keeps this off main.core: the extension deliberately skips it.
let instanceCounter = 0;

// @vue/component
export const Dropdown = {
	name: 'ChatDropdown',
	props:
	{
		items: {
			type: Object,
			required: true,
		},
		id: {
			type: String,
			required: true,
		},
		// Id of the caption that names the field. The markup of the caption belongs to the caller,
		// so the field can only be pointed at it.
		labelId: {
			type: String,
			default: '',
		},
	},
	emits: ['itemChange'],
	data()
	{
		return {
			selectedElement: '',
			menuOpened: false,
			valueId: `bx-im-dropdown-value-${++instanceCounter}`,
		};
	},
	computed:
	{
		formattedItems(): {[value: string]: DropdownItem}
		{
			const map = {};
			this.items.forEach((item) => {
				map[item.value] = item;
			});

			return map;
		},
		defaultItem(): DropdownItem
		{
			return this.items.find((item) => {
				return item.default === true;
			});
		},
		// The name of the field is the caption plus the chosen value: without the value the user
		// hears what the field is for but not what stands in it.
		nameIds(): string
		{
			return this.labelId ? `${this.labelId} ${this.valueId}` : this.valueId;
		},
	},
	created()
	{
		this.menuInstance = null;
		if (this.defaultItem)
		{
			this.selectedElement = this.defaultItem.value;
		}
	},
	beforeUnmount()
	{
		this.menuInstance?.destroy();
	},
	methods:
	{
		toggleMenu()
		{
			if (!this.menuInstance)
			{
				this.menuInstance = this.getMenuInstance();
			}

			if (this.menuOpened)
			{
				this.menuInstance.close();

				return;
			}

			this.menuInstance.show();
			const width = this.$refs.container.clientWidth;
			this.menuInstance.getPopupWindow().setWidth(width);
			this.menuOpened = true;
		},
		// The menu itself is navigated by main.popup - it keeps the arrows, Esc and the focus. The
		// field only has to be reachable and to open on the keys a select opens on.
		onKeyDown(event: KeyboardEvent)
		{
			if (this.menuOpened || !openingKeys.has(event.key))
			{
				return;
			}

			event.preventDefault();
			this.toggleMenu();
		},
		getMenuInstance(): Menu
		{
			return MenuManager.create({
				id: this.id,
				bindOptions: { forceBindPosition: true, position: 'bottom' },
				targetContainer: document.body,
				bindElement: this.$refs.container,
				items: this.getMenuItems(),
				events: {
					onClose: () => {
						this.menuOpened = false;
					},
				},
			});
		},
		getMenuItems(): Array<{ text: string, onclick: Function }>
		{
			return Object.values(this.formattedItems).map((item) => {
				return {
					text: item.text,
					onclick: () => {
						this.selectedElement = item.value;
						this.$emit('itemChange', item.value);
						this.menuInstance.close();
					},
				};
			});
		},
	},
	// The field keeps the markup of ui.forms - the design system owns those classes - so the role and
	// the keyboard live on it as attributes instead of a native button.
	template: `
		<div class="bx-im-dropdown__container bx-im-dropdown__scope">
			<div
				ref="container"
				class="bx-im-dropdown__field ui-ctl ui-ctl-xl ui-ctl-w100 ui-ctl-after-icon ui-ctl-dropdown"
				role="button"
				tabindex="0"
				aria-haspopup="menu"
				:aria-expanded="menuOpened ? 'true' : 'false'"
				:aria-labelledby="nameIds"
				data-testid="im-dropdown-field"
				@click="toggleMenu"
				@keydown="onKeyDown"
			>
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				<div :id="valueId" class="ui-ctl-element">{{ formattedItems[selectedElement].text }}</div>
			</div>
		</div>
	`,
};
