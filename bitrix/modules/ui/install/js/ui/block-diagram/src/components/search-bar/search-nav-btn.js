import { BIcon } from 'ui.icon-set.api.vue';
import './search-nav-btn.css';

// @vue/component
export const SearchNavBtn = {
	name: 'search-nav-btn',
	components: {
		BIcon,
	},
	props: {
		iconName: {
			type: String,
			required: true,
		},
		// Without a name Vue leaves the attribute off rather than naming the button with nothing.
		label: {
			type: String,
			default: '',
		},
	},
	template: `
		<button
			type="button"
			class="ui-block-diagram-search-nav-btn"
			:aria-label="label || null"
		>
			<BIcon
				:name="iconName"
				:size="18"
				aria-hidden="true"
				class="ui-block-diagram-search-nav-btn__icon"
			/>
		</button>
	`,
};
