import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type BitrixVueComponentProps } from 'ui.vue3';

import { VueUploaderAdapter } from './vue-uploader-adapter';

/**
 * @memberof BX.UI.Uploader
 */
export const VueUploaderComponent: BitrixVueComponentProps = {
	name: 'VueUploaderComponent',
	provide(): Record<string, any>
	{
		return {
			uploader: this.uploader,
			adapter: this.adapter,
			widgetOptions: this.widgetOptions,
			emitter: this.emitter,
		};
	},
	props: {
		uploaderOptions: {
			type: Object,
			default: () => ({}),
		},
		/** @type TileWidgetOptions */
		widgetOptions: {
			type: Object,
			default: () => ({}),
		},
		/** @type VueUploaderAdapter */
		uploaderAdapter: {
			type: Object,
			default: null,
		},
	},
	data: (): Record<string, any> => ({
		items: [],
		uploaderError: null,
	}),
	beforeCreate(): void
	{
		if (this.uploaderAdapter === null)
		{
			this.hasOwnAdapter = true;

			// customUploaderOptions is an extension point for subclasses (e.g. returned from setup()), not a prop
			const uploaderOptions = {
				...(Type.isPlainObject(this.customUploaderOptions) ? this.customUploaderOptions : {}),
				...this.uploaderOptions,
			};

			this.adapter = new VueUploaderAdapter(uploaderOptions);
		}
		else
		{
			this.hasOwnAdapter = false;
			this.adapter = this.uploaderAdapter;
		}

		this.uploader = this.adapter.getUploader();

		this.emitter = new EventEmitter(this, `BX.UI.Uploader.${this.$options.name}`);
		this.emitter.subscribeFromOptions(this.widgetOptions.events);
	},
	created(): void
	{
		this.items = this.adapter.getReactiveItems();
		this.uploaderError = this.adapter.getUploaderError();
	},
	unmounted(): void
	{
		if (this.hasOwnAdapter)
		{
			this.adapter.destroy();
			this.adapter = null;
			this.uploader = null;
		}
	},
};
