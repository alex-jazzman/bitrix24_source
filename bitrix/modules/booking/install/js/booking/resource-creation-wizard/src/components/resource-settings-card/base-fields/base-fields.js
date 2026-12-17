import { Model } from 'booking.const';
import { BIcon, Set as IconSet } from 'ui.icon-set.api.vue';
import { Actions } from 'ui.icon-set.api.core';

import { AvatarField } from './components/avatar-field';
import { NameField } from './components/name-field';
import { TypeField } from './components/type-field';
import { DescriptionField } from './components/description-field';
import { TitleLayout } from '../title-layout/title-layout';
import { TextLayout } from '../text-layout/text-layout';

import './base-fields.css';

// @vue/component
export const BaseFields = {
	name: 'ResourceSettingsCardBaseFields',
	components: {
		TitleLayout,
		TextLayout,
		NameField,
		TypeField,
		DescriptionField,
		AvatarField,
		BIcon,
	},
	props: {
		initialResourceName: {
			type: String,
			default: '',
		},
		initialResourceDescription: {
			type: String,
			default: '',
		},
		initialResourceType: {
			type: Object,
			required: true,
		},
		initialResourceAvatarUrl: {
			type: String,
			default: '',
		},
	},
	emits: [
		'nameUpdate',
		'descriptionUpdate',
		'typeUpdate',
		'avatarFileUpdate',
	],
	setup(): Object
	{
		return {
			IconSet,
			Actions,
		};
	},
	data(): Object
	{
		return {
			additionalInfoExpanded: this.initialAdditionalInfoExpanded(),
			selectedTypeRemoved: false,
		};
	},
	computed: {
		invalidResourceName(): boolean
		{
			return this.$store.state[Model.ResourceCreationWizard].invalidResourceName;
		},
		invalidResourceType(): boolean
		{
			return this.$store.state[Model.ResourceCreationWizard].invalidResourceType;
		},
		selectedTypeId(): number | null
		{
			const typeId = Number(this.initialResourceType.typeId);

			// The category «none» of the first step leaves 0 for «no type chosen yet», as the rest of
			// the wizard reads it, and a type never chosen is not a removed one.
			return typeId > 0 ? typeId : null;
		},
		// The type chosen in the wizard can be removed while it is open — by this user, by another
		// one through a push, or the server can say so in answer to the saving — and the store is
		// the only place that knows about it.
		selectedTypeMissing(): boolean
		{
			if (this.selectedTypeId === null)
			{
				return false;
			}

			return !this.$store.getters[`${Model.ResourceTypes}/getById`](this.selectedTypeId);
		},
	},
	watch: {
		invalidResourceName(invalid: boolean): void
		{
			if (invalid)
			{
				this.scrollToBaseFieldsForm();
			}
		},
		invalidResourceType(invalid: boolean): void
		{
			if (invalid)
			{
				this.scrollToBaseFieldsForm();
			}
		},
		// `immediate`: only the current card of the wizard is mounted, so the step comes back to
		// the settings with the type already gone from the store.
		selectedTypeMissing: {
			immediate: true,
			handler(missing: boolean): void
			{
				if (missing)
				{
					this.followRemovedType();
				}
			},
		},
	},
	methods: {
		// A type is removed either with a transfer of its resources into another one or without
		// any. With a transfer the resource of the wizard has travelled together with the rest of
		// them, so the field shows the type they landed in — no error and nothing for the user to
		// do. A resource that has never been saved has no identifier to travel with, but the
		// intent «a resource of this type» moves into the merged type all the same, so it follows
		// the transfer too. Without a transfer there is nowhere to follow and the field is cleared
		// and marked (AC-082, AC-059, ERR-003).
		followRemovedType(): void
		{
			const movedToTypeId = this.$store.getters[`${Model.ResourceTypes}/getMovedToId`](this.selectedTypeId);

			if (movedToTypeId === null || movedToTypeId === undefined)
			{
				this.forgetRemovedType();

				return;
			}

			this.selectedTypeRemoved = false;

			// The mutation and not the action of the same name: the transfer repoints the resource
			// and leaves everything else of it alone, exactly as the server does, while the action
			// would re-seed the notification settings from the type the way a choice of the user
			// does and lose what the user has set in the wizard.
			this.$store.commit(`${Model.ResourceCreationWizard}/updateResource`, { typeId: movedToTypeId });
			void this.$store.dispatch(`${Model.ResourceCreationWizard}/setInvalidResourceType`, false);
		},
		forgetRemovedType(): void
		{
			this.selectedTypeRemoved = true;

			void this.$store.dispatch(`${Model.ResourceCreationWizard}/updateResource`, { typeId: null });
			void this.$store.dispatch(`${Model.ResourceCreationWizard}/setInvalidResourceType`, true);
		},
		onTypeUpdate(typeId: number | null): void
		{
			this.selectedTypeRemoved = false;

			this.$emit('typeUpdate', typeId);
		},
		scrollToBaseFieldsForm(): void
		{
			this.$refs.baseFieldsForm?.scrollIntoView(true, { behavior: 'smooth', block: 'center' });
		},
		initialAdditionalInfoExpanded(): boolean
		{
			return (this.initialResourceAvatarUrl.length > 0 || this.initialResourceDescription.length > 0);
		},
		toggleAdditionalInfo(): void
		{
			this.additionalInfoExpanded = !this.additionalInfoExpanded;
		},
	},
	template: `
		<div ref="baseFieldsForm" class="ui-form resource-creation-wizard__form-settings --base">
			<TitleLayout
				:title="loc('BRCW_SETTINGS_CARD_BASE_TITLE')"
				:icon-type="IconSet.INFO"
			/>
			<TextLayout
				type="BaseFields"
				:text="loc('BRCW_SETTINGS_CARD_BASE_DESCRIPTION')"
			/>
			<div class="ui-form-row-inline booking--rcw--form-row-align">
				<NameField
					:resourceName="initialResourceName"
					:invalid="invalidResourceName"
					@nameUpdate="$emit('nameUpdate', $event)"
				/>
				<TypeField
					:initialTypeId="initialResourceType.typeId"
					:initialTypeName="initialResourceType.typeName"
					:invalid="invalidResourceType"
					:deleted="selectedTypeRemoved"
					@typeUpdate="onTypeUpdate"
				/>
			</div>
			<div class="booking--rcw--additional-info">
				<div class="booking--rcw--additional-info-header" @click="toggleAdditionalInfo">
					<span class="booking--rcw--additional-info-title">
						{{ loc('BRCW_SETTINGS_CARD_ADDITIONAL_INFO_TITLE') }}
					</span>
					<BIcon :name="additionalInfoExpanded ? Actions.CHEVRON_UP : Actions.CHEVRON_DOWN" />
				</div>
				<Transition name="booking--rcw--additional-info">
					<div v-if="additionalInfoExpanded" class="booking--rcw--additional-info-content">
						<AvatarField
							:avatarUrl="initialResourceAvatarUrl"
							@avatarFileUpdate="$emit('avatarFileUpdate', $event)"
						/>
						<DescriptionField
							:description="initialResourceDescription"
							@descriptionUpdate="$emit('descriptionUpdate', $event)"
						/>
					</div>
				</Transition>
			</div>
		</div>
	`,
};
