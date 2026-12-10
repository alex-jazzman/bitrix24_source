import { ITEM_TYPES } from '../constants';
import { ConstantComponent } from './item/constant';
import { DelimiterComponent } from './item/delimiter';
import { DescriptionComponent } from './item/description';
import { TitleComponent } from './item/title';
import { TitleIconComponent } from './item/title-with-icon';

import '../css/style.css';

const componentMap = {
	[ITEM_TYPES.TITLE]: 'TitleComponent',
	[ITEM_TYPES.TITLE_WITH_ICON]: 'TitleIconComponent',
	[ITEM_TYPES.DESCRIPTION]: 'DescriptionComponent',
	[ITEM_TYPES.DELIMITER]: 'DelimiterComponent',
	[ITEM_TYPES.CONSTANT]: 'ConstantComponent',
};

// @vue/component
export const FormElement = {
	name: 'FormElement',
	components: {
		TitleComponent,
		TitleIconComponent,
		DelimiterComponent,
		DescriptionComponent,
		ConstantComponent,
	},
	props: {
		/** @type Item */
		item: {
			type: Object,
			required: true,
		},
		formData: {
			type: Object,
			required: true,
		},
		errors: {
			type: Object,
			required: true,
		},
		/**
		 * Warning lines by constant id, for the fields the form has something soft to say about.
		 * @type { [key: string]: Array<string> }
		 */
		warnings: {
			type: Object,
			default: () => ({}),
		},
	},
	emits: ['constantUpdate', 'constantDateMissing', 'constantProvisions', 'constantRecipients'],
	computed: {
		componentName(): ?string
		{
			return componentMap[this.item.itemType] || null;
		},
		constantFormData(): Object | undefined
		{
			if (this.item.itemType === ITEM_TYPES.CONSTANT)
			{
				return this.formData;
			}

			return undefined;
		},
	},
	methods: {
		constantUpdate(constantId: string, value: string): void
		{
			this.$emit('constantUpdate', constantId, value);
		},
		constantDateMissing(constantId: string, isDateMissing: boolean): void
		{
			this.$emit('constantDateMissing', constantId, isDateMissing);
		},
		constantProvisions(constantId: string, provided: ?Array<string>): void
		{
			this.$emit('constantProvisions', constantId, provided);
		},
		constantRecipients(
			constantId: string,
			recipients: Array<{ id: number, name: string }>,
			departments: Array<{ id: number, withSubdepartments: boolean, title: string }>,
		): void
		{
			this.$emit('constantRecipients', constantId, recipients, departments);
		},
	},
	template: `
		<component
			v-if="componentName"
			:is="componentName"
			:item="item"
			:formData="constantFormData"
			:error="errors[item.id]"
			:warnings="warnings[item.id]"
			@constantUpdate="constantUpdate"
			@constantDateMissing="constantDateMissing"
			@constantProvisions="constantProvisions"
			@constantRecipients="constantRecipients"
		/>
	`,
};
