import './style.css';

// @vue/component
export const VoteHeader = {
	name: 'VoteHeader',
	props:
	{
		/** @type {HeaderLabel[]} */
		labels: {
			type: Array,
			required: true,
		},
	},
	template: `
		<div class="vote__header">
			<span
				v-for="label in labels"
				:key="label.key"
				class="vote__header-label"
			>
				<span aria-hidden="true">{{ label.text }}</span>
				<span class="vote__header-label-aria">{{ label.ariaLabel }}</span>
			</span>
		</div>
	`,
};
