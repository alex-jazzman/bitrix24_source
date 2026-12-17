import { Set as IconSet } from 'ui.icon-set.api.vue';
import { createNamespacedHelpers } from 'ui.vue3.vuex';

import { LimitFeatureId, Model } from 'booking.const';
import { Switcher } from 'booking.component.switcher';
import { limit } from 'booking.lib.limit';

import { TitleLayout } from '../title-layout/title-layout';

import './overbooking.css';

const { mapGetters: mapResourceGetters, mapActions } = createNamespacedHelpers(Model.ResourceCreationWizard);

// @vue/component
export const Overbooking = {
	name: 'ResourceSettingsCardOverbooking',
	components: {
		Switcher,
		TitleLayout,
	},
	computed: {
		...mapResourceGetters({
			resource: 'getResource',
		}),
		title(): string
		{
			return this.loc('BRCW_SETTINGS_CARD_OVERBOOKING_TITLE');
		},
		featureEnabled(): boolean
		{
			return this.$store.state[Model.Interface].enabledFeature.bookingOverbooking;
		},
		titleIconType(): string
		{
			return this.featureEnabled ? IconSet.CALENDAR_SLOTS : IconSet.LOCK;
		},
		titleIconColor(): string
		{
			return this.featureEnabled ? 'var(--ui-color-primary)' : 'var(--ui-color-gray-40)';
		},
		isEnabled: {
			get(): boolean
			{
				return this.featureEnabled && this.resource.isOverbookingAllowed;
			},
			set(isOverbookingAllowed: boolean)
			{
				this.updateResource({ isOverbookingAllowed });
			},
		},
	},
	methods: {
		...mapActions(['updateResource']),
		switcherClick(): void
		{
			if (!this.featureEnabled)
			{
				void limit.show(LimitFeatureId.Overbooking);
			}
		},
	},
	template: `
		<div
			class="ui-form resource-creation-wizard__form-settings booking--rcw--overbooking"
			:class="{'--disabled': !featureEnabled}"
			data-id="brcw-resource-settings-overbooking"
		>
			<div class="resource-creation-wizard__form-settings-header-row">
				<TitleLayout
					:title="title"
					:iconType="titleIconType"
					:iconColor="titleIconColor"
				/>
				<Switcher
					v-model="isEnabled"
					data-id="resource-creation-wizard__form-settings-switcher-overbooking"
					:hiddenText="true"
					:accessible="true"
					:ariaLabel="title"
					:disabled="!featureEnabled"
					@click="switcherClick"
				/>
			</div>
			<div class="resource-creation-wizard__form-settings-text">
				{{ loc('BRCW_SETTINGS_CARD_OVERBOOKING_TEXT') }}
			</div>
		</div>
	`,
};
