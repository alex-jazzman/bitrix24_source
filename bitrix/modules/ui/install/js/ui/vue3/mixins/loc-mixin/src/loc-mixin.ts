import { Loc } from 'main.core';

export const locMixin = {
	methods: {
		loc(name: string, replacements?: { [key: string]: string }): string
		{
			return Loc.getMessage(name, replacements) as string;
		},
	},
};

// An application that applies the mixin globally (`app.mixin(locMixin)`) gives `loc` to every component,
// so the method is declared for all of them once a program imports this extension.
declare module 'vue'
{
	interface ComponentCustomProperties
	{
		loc(name: string, replacements?: { [key: string]: string }): string;
	}
}
