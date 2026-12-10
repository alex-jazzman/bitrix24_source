const TitleItem = {
	props: {
		item: {
			type: Object,
			required: true,
		}
	},
	methods:
	{
		onTitleItem(item)
		{
			this.$emit('on-title-item', item);
		},
		onTitleItemKeydown(event)
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			this.onTitleItem(this.item);
		},
	},
	template: `
		<span
			class="salescenter-app-payment-by-sms-item-container-payment-title-item-text salescenter-a11y-focusable"
			role="button"
			tabindex="0"
			v-on:click.stop.prevent="onTitleItem(item)"
			v-on:keydown="onTitleItemKeydown"
		>{{ item.name }}</span>
	`
};

export {
	TitleItem
}