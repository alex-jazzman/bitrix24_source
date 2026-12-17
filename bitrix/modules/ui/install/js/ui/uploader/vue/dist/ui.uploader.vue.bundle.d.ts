/* eslint-disable */
declare global {
	namespace BX.UI.Uploader {
		/**
		 * @memberof BX.UI.Uploader
		 */
		class VueUploaderAdapter extends BX.Event.EventEmitter {
			constructor(uploaderOptions: BX.UI.Uploader.UploaderOptions | BX.UI.Uploader.Uploader);
			getUploader(): BX.UI.Uploader.Uploader;
			getReactiveItems(): BX.Vue3.Ref<BX.UI.Uploader.UploaderFileInfo[]>;
			getUploaderError(): BX.Vue3.Ref<Record<string, any> | null>;
			getItems(): BX.UI.Uploader.UploaderFileInfo[];
			getItem(id: string): BX.UI.Uploader.UploaderFileInfo | null;
			setRemoveFilesFromServerWhenDestroy(value?: boolean): void;
			destroy(): void;
		}

		/**
		 * @memberof BX.UI.Uploader
		 */
		class VueUploaderWidget extends BX.Event.EventEmitter {
			constructor(uploaderOptions: BX.UI.Uploader.UploaderOptions, widgetOptions?: {
				[key: string]: any;
			});
			defineComponent(): BX.Vue3.Component | null | undefined;
			getAdapter(): VueUploaderAdapter;
			getUploader(): BX.UI.Uploader.Uploader;
			getVueApp(): BX.Vue3.VueCreateAppResult;
			getRootComponent(): BX.Vue3.ComponentPublicInstance | null;
			renderTo(node: HTMLElement): BX.Vue3.ComponentPublicInstance | null;
		}

		/**
		 * @memberof BX.UI.Uploader
		 */
		const VueUploaderComponent: BX.Vue3.BitrixVueComponentProps;
	}
}

export {};
