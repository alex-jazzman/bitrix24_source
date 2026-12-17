import { Loc } from 'main.core';

import { TargetTypeField } from './target-type-field';

import './remove-type-dialog.css';

// @vue/component
export const RemoveTypeDialog = {
	name: 'RemoveTypeDialog',
	components: {
		TargetTypeField,
	},
	props: {
		resourceType: {
			type: Object,
			required: true,
		},
		adsTypes: {
			type: Array,
			default: (): Object[] => [],
		},
		errorPhrase: {
			type: String,
			default: '',
		},
	},
	emits: ['confirm', 'cancel'],
	data(): Object
	{
		return {
			targetTypeId: null,
			isTargetDeleted: false,
		};
	},
	computed: {
		typeId(): number
		{
			return Number(this.resourceType.id);
		},
		// The only counter of a type holds its working resources: the hidden ones need no transfer
		// and give no second body to the dialog (AC-022).
		resourcesCnt(): number
		{
			return Number(this.resourceType.resourcesCnt ?? 0);
		},
		needsTarget(): boolean
		{
			return this.resourcesCnt > 0;
		},
		text(): string
		{
			if (!this.needsTarget)
			{
				return Loc.getMessage('BRCW_TYPE_REMOVE_TEXT', { '#NAME#': this.resourceType.name });
			}

			return Loc.getMessagePlural('BRCW_TYPE_REMOVE_WITH_RESOURCES_TEXT', this.resourcesCnt, {
				'#NAME#': this.resourceType.name,
				'#COUNT#': String(this.resourcesCnt),
			});
		},
		// `advertisingResourceTypes` carries no code of the type, so the card of the sphere is
		// matched by the identifier alone.
		adsWarning(): string
		{
			const adsType = this.adsTypes.find((type: Object) => {
				return Number(type.relatedResourceTypeId) === this.typeId;
			});

			if (!adsType)
			{
				return '';
			}

			return Loc.getMessage('BRCW_TYPE_REMOVE_ADS_WARNING', { '#NAME#': adsType.name });
		},
		canConfirm(): boolean
		{
			return !this.needsTarget || this.targetTypeId !== null;
		},
	},
	watch: {
		typeId(): void
		{
			this.targetTypeId = null;
		},
		targetTypeId(targetTypeId: number | null): void
		{
			if (targetTypeId !== null)
			{
				this.isTargetDeleted = false;
			}
		},
	},
	methods: {
		loc(phrase: string, replacements?: Object): string
		{
			return Loc.getMessage(phrase, replacements);
		},
		markTargetDeleted(): void
		{
			this.targetTypeId = null;
			this.isTargetDeleted = true;
		},
		confirm(): void
		{
			if (!this.canConfirm)
			{
				return;
			}

			this.$emit('confirm', this.targetTypeId);
		},
		cancel(): void
		{
			this.$emit('cancel');
		},
	},
	template: `
		<div class="booking--remove-type" data-element="brcw-type-remove-dialog">
			<div class="booking--remove-type__text" data-element="brcw-type-remove-text">
				{{ text }}
			</div>
			<div
				v-if="adsWarning !== ''"
				class="booking--remove-type__ads"
				data-element="brcw-type-remove-ads-warning"
			>
				{{ adsWarning }}
			</div>
			<TargetTypeField
				v-if="needsTarget"
				v-model="targetTypeId"
				:excludeTypeId="typeId"
				:deleted="isTargetDeleted"
			/>
			<div
				v-if="errorPhrase !== ''"
				class="booking--remove-type__error"
				data-element="brcw-type-remove-error"
			>
				{{ loc(errorPhrase) }}
			</div>
		</div>
	`,
};
