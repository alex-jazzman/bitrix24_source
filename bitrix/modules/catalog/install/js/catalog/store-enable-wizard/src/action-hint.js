import { Loc } from 'main.core';
import { Popup } from 'main.popup';

let hintCounter = 0;

const ActionHint = {
	props: {
		title: {
			type: String,
		},
	},
	data()
	{
		hintCounter++;

		return {
			timer: null,
			descriptionId: `inventory-management-action-hint-${hintCounter}`,
		};
	},
	created()
	{
		this.popup = new Popup({
			bindElement: null,
			darkMode: true,
			angle: {
				offset: 82,
			},
			content: this.title,
			maxWidth: 220,
			offsetLeft: 115 / 2 - 57.5,
			animation: 'fading-slide',
		});
	},
	beforeUnmount()
	{
		this.closePopup();
	},
	methods: {
		mouseenter(ev)
		{
			this.timer = setTimeout(() => {
				this.popup.setBindElement(ev.target);
				this.popup.show();
			}, 400);
		},
		mouseleave()
		{
			this.closePopup();
		},
		showNow(event)
		{
			clearTimeout(this.timer);
			this.popup.setBindElement(event.currentTarget);
			this.popup.show();
		},
		onClick(event)
		{
			if (event.detail !== 0)
			{
				// A pointer click on the hint area keeps picking the card, as before.
				return;
			}

			event.stopPropagation();
			this.toggle(event);
		},
		toggle(event)
		{
			if (this.popup.isShown())
			{
				this.closePopup();

				return;
			}

			this.showNow(event);
		},
		getAccessibleName(): string
		{
			return Loc.getMessage('CATALOG_STORE_ENABLE_WIZARD_HINT_ARIA');
		},
		closePopup()
		{
			clearTimeout(this.timer);
			this.popup.close();
		},
	},
	template: `
		<button
			type="button"
			class="inventory-management__action-hint"
			:aria-label="getAccessibleName()"
			:aria-describedby="descriptionId"
			@mouseenter="mouseenter"
			@mouseleave="mouseleave"
			@focus="showNow"
			@blur="closePopup"
			@click="onClick"
			@keydown.esc="closePopup"
		>
			<span :id="descriptionId" class="inventory-management__visually-hidden">{{ title }}</span>
		</button>
	`,
};

export {
	ActionHint,
};
