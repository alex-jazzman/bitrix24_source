import {Menu} from 'main.popup'
import { Loc } from 'main.core';
import { bindMenuButton, withMenuDefaults } from 'salescenter.a11y';

const OPEN_KEYS = new Set(['Enter', ' ', 'Spacebar', 'ArrowDown']);

export default {
	props: {
		name: {required: false},
		initValue: {required: false},
		options: {required: true, type: Array},
		disabled: { required: false, type: Boolean, default: false },
	},
	created()
	{
		this.value = this.initValue;
	},
	beforeDestroy()
	{
		this.popupMenu?.destroy();
	},
	data()
	{
		return {
			value: null
		}
	},
	methods: {
		getSelectedItemTitle()
		{
			let selectedItem = this.getSelectedItem();
			if (!selectedItem || selectedItem.id === 'null')
			{
				return this.name;
			}
			return selectedItem.title;
		},
		getButtonLabel()
		{
			const selectedItem = this.getSelectedItem();
			if (!this.name || !selectedItem || selectedItem.id === 'null')
			{
				return null;
			}

			return `${this.name}: ${selectedItem.title}`;
		},
		getSelectedItem()
		{
			for (let option of this.options)
			{
				if (option.id === this.value)
				{
					return option;
				}
			}

			return null;
		},
		onKeyDown(event: KeyboardEvent)
		{
			if (this.disabled || !OPEN_KEYS.has(event.key))
			{
				return;
			}

			event.preventDefault();
			this.showPopupMenu();
			this.popupMenu.getNavigation()?.focusFirst();
		},
		showPopupMenu()
		{
			if (this.disabled)
			{
				return;
			}

			let menuItems = [];
			for (let option of this.options)
			{
				menuItems.push(
					{
						'text': option.title,
						onclick: () => {
							this.value =  option.id;
							this.$emit('change', this.value);

							this.popupMenu.close();
						}
					}
				);
			}

			this.popupMenu?.destroy();
			this.popupMenu = new Menu(withMenuDefaults({
				bindElement: this.$el,
				items: menuItems,
				angle: true,
				closeByEsc: true,
				offsetLeft: 40,
			}, Loc.getMessage('SALESCENTER_A11Y_DELIVERY_SERVICE_MENU_ARIA')));
			bindMenuButton(this.$el, this.popupMenu);

			this.popupMenu.show();
		}
	},
	template: `
		<div
			@click="showPopupMenu"
			@keydown="onKeyDown"
			role="button"
			:tabindex="disabled ? -1 : 0"
			:aria-disabled="disabled ? 'true' : null"
			:aria-label="getButtonLabel()"
			aria-haspopup="menu"
			aria-expanded="false"
			class="salescenter-delivery-selector salescenter-delivery-selector--dropdown"
		>
			<span class="salescenter-delivery-selector-text">{{getSelectedItemTitle()}}</span>
		</div>
	`
};
