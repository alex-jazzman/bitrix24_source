/**
 * Hint Vue component
 *
 * @package bitrix
 * @subpackage ui
 * @copyright 2001-2026 Bitrix
 */

import { hint, type HintParams } from 'ui.vue3.directives.hint';
import { BIcon, Main, Outline } from 'ui.icon-set.api.vue';
import { Type } from 'main.core';
import { type PopupOptions } from 'main.popup';
import { defineComponent, type PropType } from 'ui.vue3';
import 'ui.icon-set.main';
import 'ui.icon-set.outline';

/*
	<Hint :text="$Bitrix.Loc.getMessage('HINT_PLAIN')"/>
	<Hint :html="$Bitrix.Loc.getMessage('HINT_PLAIN')"/>
	<Hint text="Custom position top and light mode" position="top" :popupOptions="{darkMode: false}"/>
*/

export const Hint = defineComponent({
	name: 'UiHint',
	directives: { hint } as { hint: typeof hint },
	components: { BIcon } as { BIcon: typeof BIcon },
	props: {
		text: { type: String, default: '' },
		html: { type: String, default: '' },
		position: { type: String as PropType<'top' | 'bottom'>, default: 'bottom' },
		size: { type: String as PropType<string | null>, default: null },
		outline: { type: Boolean, default: false },
		icon: { type: Boolean, default: true },
		iconName: { type: [String, Object] as PropType<string | Record<string, string> | null>, default: null },
		popupOptions: {
			type: Object as PropType<PopupOptions>,
			default(): PopupOptions
			{
				return {};
			},
		},
	},
	computed: {
		hintClasses(): string[]
		{
			const classes: string[] = [];
			if (this.size)
			{
				classes.push(`--ui-hint-size-${this.size.toLowerCase()}`);
			}

			return classes;
		},
		resolvedIcon(): string
		{
			if (this.iconName)
			{
				if (Type.isString(this.iconName))
				{
					return this.iconName;
				}

				if (Type.isObject(this.iconName) && Object.values(this.iconName).length > 0)
				{
					return Object.values(this.iconName)[0];
				}
			}

			return this.outline ? Outline.QUESTION : Main.HELP;
		},
		wrapperClasses(): string
		{
			return this.icon ? 'ui-hint' : '';
		},
		hintParams(): HintParams
		{
			const { text, html, position, popupOptions } = this;

			return { text, html, position, popupOptions };
		},
	},
	template: `
			<span
				:class="[wrapperClasses, ...hintClasses]"
				v-hint="hintParams"
				data-hint-init="vue"
				>
			<BIcon
				v-if="icon"
				class="ui-hint-icon"
				:name="resolvedIcon"
			/>
			<slot v-else></slot>
		</span>
	`,
});
