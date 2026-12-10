import { Dom } from 'main.core';

import { Label as JSLabel, LabelSize, LabelStyle, LabelIcon } from './index';

// @vue/component
export const Label = {
	name: 'UiLabel',
	props: {
		size: {
			type: String,
			required: false,
			default: LabelSize.MD,
			validator: (value: string): boolean => {
				return (Object.values(LabelSize) as string[]).includes(value);
			},
		},
		style: {
			type: String,
			required: false,
			default: LabelStyle.FILLED,
			validator: (value: string): boolean => {
				return (Object.values(LabelStyle) as string[]).includes(value);
			},
		},
		bordered: {
			type: Boolean,
			required: false,
			default: false,
		},
		value: {
			type: String,
			default: '',
		},
		icon: {
			type: String,
			required: false,
			default: '',
			validator: (value: string): boolean => (Object.values(LabelIcon) as string[]).includes(value),
		},
	},
	computed: {
		// The classes of the label are bound here as well, so Vue merges them with a class given by the parent
		// instead of overwriting either of them on the next patch.
		labelClasses(this: any): string[]
		{
			const size = (Object.values(LabelSize) as string[]).includes(this.size) ? this.size : LabelSize.MD;
			const style = (Object.values(LabelStyle) as string[]).includes(this.style) ? this.style : LabelStyle.FILLED;
			const classes = ['ui-system-label', `--size-${size}`, `--style-${style}`];

			if (this.bordered)
			{
				classes.push('--bordered');
			}

			if (this.icon)
			{
				classes.push('--icon-mode', `--icon-${this.icon}`);
			}

			return classes;
		},
	},
	watch: {
		value(this: any, newValue: string): void
		{
			this.label?.setValue(newValue);
		},
		size(this: any, newSize: string): void
		{
			this.label?.setSize(newSize);
		},
		style(this: any, newStyle: string): void
		{
			this.label?.setStyle(newStyle);
		},
		bordered(this: any, flag: boolean): void
		{
			this.label?.setBordered(flag);
		},
		icon(this: any, iconName: string): void
		{
			this.label?.setIcon(iconName);
		},
	},
	beforeMount(this: any): void
	{
		this.label = new JSLabel({
			size: this.size,
			style: this.style,
			border: this.bordered,
			value: this.value,
			icon: this.icon,
		});
	},
	unmounted(this: any): void
	{
		this.label.destroy();
		this.label = null;
	},
	mounted(this: any): void
	{
		const container: HTMLElement = this.$refs.container;
		const classesByVue = [...container.classList];

		this.label.renderOnNode(container);
		Dom.addClass(container, classesByVue);
	},
	template: `
		<div ref="container" :class="labelClasses"></div>
	`,
};

export { Label as UiLabel };
