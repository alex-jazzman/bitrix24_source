import { Dom, Type } from 'main.core';
import { type AvatarBase, type AvatarOptions } from 'ui.avatar';
import { defineComponent, type PropType } from 'ui.vue3';

import { AvatarConcreteClassByType } from './const';
import { isEqualSnapshot, snapshot } from './options-snapshot';
import { type AvatarType } from './type';

type RenderedAvatar = {
	type: AvatarType;
	options: AvatarOptions;
};

type AvatarState = {
	instance: AvatarBase;
	rendered: RenderedAvatar;
};

// Vue passes null through a prop of type Object without its default.
const avatarOptionsOf = (options: AvatarOptions | null): AvatarOptions => options ?? {};

const createAvatar = ({ type, options }: RenderedAvatar): AvatarState => {
	// The validator of the prop only warns, and not in production.
	const ConcreteClass = AvatarConcreteClassByType[type] ?? AvatarConcreteClassByType.round;
	const avatarOptions = avatarOptionsOf(options);

	return {
		instance: new ConcreteClass(avatarOptions),
		rendered: { type, options: snapshot(avatarOptions) },
	};
};

// @vue/component
export const Avatar = defineComponent({
	name: 'UiAvatar',
	props: {
		options: {
			type: Object as PropType<AvatarOptions>,
			required: false,
			default: (): AvatarOptions => ({}),
		},
		type: {
			type: String as PropType<AvatarType>,
			required: false,
			default: 'round',
			validator(val: string): boolean
			{
				return Object.keys(AvatarConcreteClassByType).includes(val);
			},
		},
	},
	setup(props): AvatarState
	{
		// The props of the first render only: the watchers re-create the avatar when they change.
		return createAvatar(props);
	},
	computed: {
		containerStyle(): Record<string, string>
		{
			// ui.avatar takes a size only as a positive number, so the container follows the same rule.
			const { size } = avatarOptionsOf(this.options);

			return Type.isNumber(size) && size > 0 ? { width: `${size}px`, height: `${size}px` } : {};
		},
	},
	watch: {
		type(): void
		{
			this.updateAvatar();
		},
		options: {
			handler(): void
			{
				this.updateAvatar();
			},
			deep: true,
		},
	},
	mounted(): void
	{
		this.instance.renderTo(this.$refs.container as HTMLElement);
	},
	methods: {
		updateAvatar(): void
		{
			// Templates create handlers anew on every render of the parent, so new handlers are rebound in place.
			const { events, ...look } = avatarOptionsOf(this.options);
			const { events: renderedEvents, ...renderedLook } = this.rendered.options;
			if (this.type === this.rendered.type && isEqualSnapshot(look, renderedLook))
			{
				if (!isEqualSnapshot(events, renderedEvents))
				{
					this.instance.setEvents(events ?? {});
					this.rendered = { type: this.type, options: snapshot(avatarOptionsOf(this.options)) };
				}

				return;
			}

			const previous = this.instance;
			const { instance, rendered } = createAvatar({ type: this.type, options: this.options });
			this.instance = instance;
			this.rendered = rendered;

			Dom.replace(previous.getContainer(), instance.getContainer());
		},
	},
	template: `
		<div ref="container" :style="containerStyle"></div>
	`,
});

export type { AvatarType };
