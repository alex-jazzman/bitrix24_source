import { defineComponent, type PropType } from 'ui.vue3';

import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { type UserType, type UserValue } from '../../../model/grid/types';

import { openUserProfile } from './open-user-profile';

import './user-name.css';

/**
 * The name of a user in the colour of the type, cut short to the room it has. As a link it
 * opens the profile in the slider; hovering it shows the profile balloon, which names the user
 * whole, or else a hint of the name cut short.
 */
export const UserName = defineComponent({
	name: 'UiDataGridUserName',
	directives: {
		'overflow-hint': vOverflowHint,
	},
	props: {
		user: {
			type: Object as PropType<UserValue>,
			required: true,
		},
		/** A link to the profile, when the user has one. */
		link: {
			type: Boolean,
			default: true,
		},
		balloon: {
			type: Boolean,
			default: true,
		},
	},
	computed: {
		type(): UserType
		{
			return this.user.type ?? 'employee';
		},
		isLink(): boolean
		{
			return this.link && Boolean(this.user.url);
		},
	},
	methods: {
		handleClick(event: MouseEvent): void
		{
			if (this.isLink)
			{
				openUserProfile(event, this.user.url);
			}
		},
	},
	template: `
		<component
			:is="isLink ? 'a' : 'span'"
			v-overflow-hint="balloon ? false : ''"
			class="ui-text --sm --truncate ui-data-grid-user-name"
			:class="'--' + type"
			:href="isLink ? user.url : null"
			:bx-tooltip-user-id="balloon ? user.id : null"
			:bx-tooltip-context="balloon ? 'b24' : null"
			@click="handleClick"
		>{{ user.name }}</component>
	`,
});
