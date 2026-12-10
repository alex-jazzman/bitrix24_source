import { defineComponent, type PropType } from 'ui.vue3';

import { type UserValue } from '../../../model/grid/types';
import { AVATAR_CONSTANTS, getAvatarTemplate, getAvatarView, type AvatarView } from '../user-cell/user-avatar';

import './photo-stack.css';

/** As many photos as a stack shows; the rest are counted in «+N» beside it. */
export const MAX_PHOTOS = 3;

/**
 * The photos of people over each other, each in a ring of the background behind the stack, the row
 * or a pill. A photo is named by the name of its person; one without a name only shows a face.
 * A head of a group wears a crown.
 */
export const PhotoStack = defineComponent({
	name: 'UiDataGridPhotoStack',
	props: {
		users: {
			type: Array as PropType<UserValue[]>,
			required: true,
		},
		size: {
			type: Number,
			default: 22,
		},
		crowned: {
			type: Boolean,
			default: false,
		},
	},
	setup()
	{
		return { ...AVATAR_CONSTANTS };
	},
	computed: {
		/** The avatars are drawn by the stack itself (getAvatarTemplate), not by a component for each of them. */
		avatars(): AvatarView[]
		{
			return this.users.map((user: UserValue): AvatarView => getAvatarView(user, this.size));
		},
	},
	// People come keyed by their place: the photos of a source without ids all have the id 0.
	template: `
		<span class="ui-data-grid-photo-stack">
			<span
				v-for="(avatar, index) in avatars"
				:key="index + '-' + avatar.user.id"
				class="ui-data-grid-photo-stack__photo"
				:role="avatar.user.name ? 'img' : null"
				:aria-label="avatar.user.name || null"
				:aria-hidden="avatar.user.name ? null : 'true'"
			>
				${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				<span v-if="crowned" class="ui-icon-set ui-data-grid-photo-stack__crown" aria-hidden="true"/>
			</span>
		</span>
	`,
});
