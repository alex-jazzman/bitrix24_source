import { mapGetters } from 'ui.vue3.vuex';

export const ResourceCreationWizardHeader = {
	name: 'ResourceCreationWizardHeader',
	computed: {
		...mapGetters('resource-creation-wizard', ['isCopyMode']),
		title(): string
		{
			if (this.isCopyMode)
			{
				return this.loc('BRCW_TITLE_COPY');
			}

			return this.$store.state['resource-creation-wizard'].resourceName;
		},
	},
	template: `
		<span
			class="resource-creation-wizard__header-title"
			data-testid="booking-resource-wizard-header-title"
		>
			{{ title }}
		</span>
	`,
};
