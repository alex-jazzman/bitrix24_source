import { BitrixVue } from 'ui.vue3';
import { RagAppComponent } from './component/app';
export { RagAppComponent } from './component/app';

export function initRagDevApp(
	container: HTMLElement,
	isMultiple: boolean = false,
	existedKnowledgeBases: Array = [],
	templateId: number = 0,
): void
{
	const app = BitrixVue.createApp(RagAppComponent, {
		isMultiple,
		existedKnowledgeBases,
	});
	// the panel of an agent gets it from the setup form; here it stands in for that form
	app.provide('templateId', templateId);
	app.mount(container);
}
