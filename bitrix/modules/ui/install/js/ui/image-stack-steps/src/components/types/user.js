import { Text, Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.tooltip';

import { validateUserBadge } from '../../helpers/validate-helpers';

import '../../css/types/image.css';
import '../../css/types/user.css';

export const User = {
	name: 'ui-image-stack-steps-user',
	components: { BIcon },
	props: {
		src: {
			type: String,
			required: true,
		},
		userId: {
			type: Number,
			required: true,
			validator: (value) => {
				return value > 0;
			},
		},
		/** @var { ImageTypeUserBadge } badge */
		badge: {
			type: Object,
			required: false,
			default: null,
			validator: (value) => {
				return validateUserBadge(value);
			},
		},
	},
	data(): {}
	{
		return {
			style: {
				backgroundImage: Type.isStringFilled(this.src) ? this.getSafeSrc() : '',
			},
		};
	},
	computed: {
		badgeColor(): string
		{
			return Type.isStringFilled(this.badge?.color) ? this.badge.color : 'var(--ui-color-primary-alt)';
		},
	},
	methods: {
		getSafeSrc(): string
		{
			return `url('${encodeURI(Text.encode(this.src))}')`;
		},
	},
	template: `
		<div
			class="ui-image-stack-steps-image --user"
			:style="style"
			:bx-tooltip-user-id="userId"
		>
			<div
				v-if="badge"
				class="ui-image-stack-steps-user-badge"
				role="img"
				:title="badge.title"
				:aria-label="badge.title"
				data-testid="ui-image-stack-steps-user-badge"
			>
				<BIcon :name="badge.icon" :color="badgeColor" :size="12"/>
			</div>
		</div>
	`,
};
