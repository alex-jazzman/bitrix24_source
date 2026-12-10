const Hint = {
	methods:
	{
		onHint(e)
		{
			this.$emit('on-hint', e);
		},
		onHintKeydown(event)
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			event.preventDefault();
			this.onHint(event);
		},
	},
	computed: {
		hasContentSlot() {
			try
			{
				return (this.$slots['default'][0].text !== '');
			}
			catch (err)
			{
				return false;
			}
		}
	},
	template: `
		<div
			v-if="hasContentSlot"
			@click="onHint"
			@keydown="onHintKeydown"
			class="salescenter-app-payment-by-sms-item-title-info salescenter-a11y-focusable"
			role="button"
			tabindex="0"
		>
			<slot></slot>
		</div>
	`
};

export {
	Hint
}