import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type UploaderOptions, type Uploader } from 'ui.uploader.core';
import { BitrixVue, type VueCreateAppResult, type ComponentPublicInstance, type Component } from 'ui.vue3';

import { VueUploaderAdapter } from './vue-uploader-adapter';

/**
 * @memberof BX.UI.Uploader
 */
export class VueUploaderWidget extends EventEmitter
{
	#vueAdapter: VueUploaderAdapter | null = null;
	#uploaderOptions: UploaderOptions | null = null;
	#widgetOptions: Record<string, any> = {};
	#vueApp: VueCreateAppResult | null = null;
	#rootComponent: ComponentPublicInstance | null = null;

	constructor(uploaderOptions: UploaderOptions, widgetOptions: { [key: string]: any } = {})
	{
		super();
		this.setEventNamespace('BX.UI.Uploader.Vue.Widget');

		this.#uploaderOptions = uploaderOptions;
		this.#widgetOptions = widgetOptions;
	}

	defineComponent(): Component | null | undefined
	{
		return null;
	}

	getAdapter(): VueUploaderAdapter
	{
		if (this.#vueAdapter === null)
		{
			this.#vueAdapter = new VueUploaderAdapter(this.#uploaderOptions!);
		}

		return this.#vueAdapter;
	}

	getUploader(): Uploader
	{
		return this.getAdapter().getUploader();
	}

	getVueApp(): VueCreateAppResult
	{
		if (this.#vueApp !== null)
		{
			return this.#vueApp;
		}

		this.#vueApp = BitrixVue.createApp(this.defineComponent()!, {
			uploaderOptions: this.#uploaderOptions,
			widgetOptions: this.#widgetOptions,
			uploaderAdapter: this.getAdapter(),
		});

		return this.#vueApp;
	}

	getRootComponent(): ComponentPublicInstance | null
	{
		return this.#rootComponent;
	}

	renderTo(node: HTMLElement)
	{
		if (Type.isDomNode(node) && this.#rootComponent === null)
		{
			this.#rootComponent = this.getVueApp().mount(node);
		}

		return this.#rootComponent;
	}
}
