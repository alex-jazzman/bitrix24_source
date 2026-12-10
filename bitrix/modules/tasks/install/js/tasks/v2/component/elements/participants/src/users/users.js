import { User } from '../user/user';

// @vue/component
export const Users = {
	name: 'TaskUsers',
	components: {
		User,
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
		isEdit: {
			type: Boolean,
			default: false,
		},
		userIds: {
			type: Array,
			required: true,
		},
		canAdd: {
			type: Boolean,
			default: false,
		},
		canRemove: {
			type: Boolean,
			default: false,
		},
		removableUserId: {
			type: Number,
			default: 0,
		},
		single: {
			type: Boolean,
			default: false,
		},
		inline: {
			type: Boolean,
			default: false,
		},
		showMenu: {
			type: Boolean,
			default: true,
		},
		forceEdit: {
			type: Boolean,
			default: false,
		},
		fromPopup: {
			type: Boolean,
			default: false,
		},
		ariaLabel: {
			type: String,
			default: '',
		},
		userAriaLabelTemplate: {
			type: String,
			default: '',
		},
		ariaHaspopup: {
			type: String,
			default: '',
		},
		ariaExpanded: {
			type: Boolean,
			default: null,
		},
		clearAriaLabel: {
			type: String,
			default: '',
		},
	},
	emits: ['edit', 'remove'],
	template: `
		<div class="tasks-field-users" :class="{ '--overflow': fromPopup }">
			<template v-for="(userId, index) in userIds" :key="userId">
				<User
					:taskId
					:userId
					:forceEdit
					:canAdd="canAdd && single"
					:withClear="!single && !inline && (canRemove || userId === removableUserId)"
					:clearAriaLabel
					:withMenu="showMenu && isEdit && (canRemove || removableUserId === userId)"
					:ariaLabel
					:userAriaLabelTemplate
					:ariaHaspopup
					:ariaExpanded
					@edit="$emit('edit')"
					@remove="$emit('remove', userId)"
				>
					<template v-slot="slotProps">
						<slot name="user" :userId="userId" :index="index" v-bind="slotProps"/>
					</template>
				</User>
			</template>
		</div>
	`,
};
