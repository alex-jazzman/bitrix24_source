/**
 * `locMixin` adds `loc()` to every component of the application, but `ui.vue3` does not declare it.
 */
declare module 'ui.vue3' {
	interface ComponentCustomProperties {
		loc(name: string, replacements?: Record<string, string>): string;
	}
}

export {};
