import { defineComponent, markRaw } from 'ui.vue3';
import { Reaction as JsReaction, ReactionEvent } from './reaction';
import { ReactionName } from './enums/reaction-name';

// @vue/component
export const Reaction = defineComponent({
	props: {
		name: {
			required: true,
			type: String,
			validator: (value: string) => Object.values<string>(ReactionName).includes(value),
		},
		size: {
			type: Number,
			required: false,
			default: undefined,
		},
		useAlternativeImage: {
			type: Boolean,
			required: false,
			default: false,
		},
		animate: {
			type: Boolean,
			required: false,
			default: false,
		},
		infiniteAnimate: {
			type: Boolean,
			required: false,
			default: false,
		},
	},
	emits: ['animationFinish'],
	data(): { reaction: JsReaction | null }
	{
		return {
			reaction: null,
		};
	},
	watch: {
		animate(newValue: boolean): void
		{
			if (newValue)
			{
				this.reaction?.playAnimation();
			}
			else
			{
				this.reaction?.pauseAnimation();
			}
		},
		infiniteAnimate(newValue: boolean): void
		{
			this.reaction!.setInfiniteAnimate(newValue);
		},
		size(newSize: number | undefined): void
		{
			this.reaction?.setSize(newSize);
		},
	},
	mounted(): void
	{
		this.reaction = markRaw(
			new JsReaction({
				name: this.name,
				size: this.size,
				useAlternativeImage: this.useAlternativeImage,
				animation: {
					animate: this.animate,
					infinite: this.infiniteAnimate,
				},
			}),
		);

		this.reaction.subscribe(ReactionEvent.animationFinish, () => {
			this.$emit(ReactionEvent.animationFinish);
		});

		this.reaction.renderOnNode(this.$el);
	},
	unmounted(): void
	{
		if (this.reaction)
		{
			this.reaction.destroy();
			this.reaction = null;
		}
	},
	methods: {
		playAnimation(): void
		{
			this.reaction?.playAnimation();
		},
		pauseAnimation(): void
		{
			this.reaction?.pauseAnimation();
		},
	},
	template: `
		<span></span>
	`,
});
