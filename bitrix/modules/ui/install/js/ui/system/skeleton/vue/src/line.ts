import { Line as skeleton } from 'ui.system.skeleton';

type BLineInstance = {
	width?: number;
	height?: number;
	radius?: number;
	isMounted: boolean;
	line?: HTMLElement;
	$refs: { line: HTMLElement };
	render(): HTMLElement;
};

// @vue/component
export const BLine = {
	props: {
		width: {
			type: Number,
			default: undefined,
		},
		height: {
			type: Number,
			default: undefined,
		},
		radius: {
			type: Number,
			default: undefined,
		},
	},
	data(): { isMounted: boolean }
	{
		return {
			isMounted: false,
		};
	},
	mounted(this: BLineInstance): void
	{
		this.$refs.line.after(this.render());

		this.isMounted = true;
	},
	updated(this: BLineInstance): void
	{
		this.render();
	},
	methods: {
		render(this: BLineInstance): HTMLElement
		{
			const line = skeleton(this.width, this.height, this.radius);
			this.line?.replaceWith(line);
			this.line = line;

			return line;
		},
	},
	// div wrapper is here for outer v-if support
	template: `
		<div>
			<div v-if="!isMounted" ref="line"></div>
		</div>
	`,
};
