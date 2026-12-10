const Title = {
	props: {
		collapsible: {
			type: Boolean,
			default: false,
		},
		expanded: {
			type: Boolean,
			default: true,
		},
	},
	methods: {
		onTitleClicked()
		{
			this.$emit('on-title-clicked');
		},
		onTitleKeydown(event)
		{
			if (!this.collapsible || (event.key !== 'Enter' && event.key !== ' '))
			{
				return;
			}

			event.preventDefault();
			this.onTitleClicked();
		},
	},
	template: `
		<div class="salescenter-app-payment-by-sms-item-title" :class="{ 'salescenter-app-payment-by-sms-item-title-collapsible': collapsible }" v-on:click="onTitleClicked">
			<div
				class="salescenter-app-payment-by-sms-item-title-text"
				:role="collapsible ? 'button' : null"
				:tabindex="collapsible ? 0 : null"
				:aria-expanded="collapsible ? String(expanded) : null"
				v-on:keydown="onTitleKeydown"
			>
				<slot></slot>
			</div>
			<slot name="item-hint"></slot>
			<slot name="title-items"></slot>
			<slot name="title-name"></slot>
		</div>
	`
};

export {
	Title
}