import { Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';

import { unmountVueApp } from './utils/unmount-vue-app';
import { DocumentEditorComponent } from './components/note-editor';
import { NoteDocumentPageComponent } from './components/document/document-page';
import { createDocumentEmbedComponent, NoteDocumentEmbedComponent } from './components/document/document-embed';

export class NoteEditorApp
{
	#app: Object | null = null;
	#vm: Object | null = null;
	#target: HTMLElement | null = null;

	mount(target: string, props?: Object): NoteEditorApp
	{
		if (!Type.isStringFilled(target))
		{
			throw new Error('Target selector is required');
		}

		this.unmount();
		const element = document.querySelector(target);
		this.#target = element instanceof HTMLElement ? element : null;
		this.#app = BitrixVue.createApp(DocumentEditorComponent, props);
		this.#vm = this.#app.mount(target);

		return this;
	}

	getData(): Object | null
	{
		return this.#vm?.editor?.getJSON?.() ?? null;
	}

	unmount(): void
	{
		if (this.#app)
		{
			unmountVueApp(this.#app, this.#target);
			this.#app = null;
			this.#vm = null;
			this.#target = null;
		}
	}
}

export { DocumentEditorComponent, NoteDocumentPageComponent, NoteDocumentEmbedComponent, createDocumentEmbedComponent };
