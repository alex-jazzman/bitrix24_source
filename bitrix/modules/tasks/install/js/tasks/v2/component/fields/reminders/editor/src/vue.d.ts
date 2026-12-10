import 'vue';

declare module 'vue'
{
	interface ComponentCustomProperties
	{
		loc(messageId: string, replacements?: Record<string, string | number>): string;
	}
}
