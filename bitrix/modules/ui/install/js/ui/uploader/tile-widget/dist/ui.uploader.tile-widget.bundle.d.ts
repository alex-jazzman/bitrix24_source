/* eslint-disable */
declare global {
	namespace BX.UI.Uploader {
		type TileWidgetOptions = {
			slots?: Partial<Record<TileWidgetSlotValue, BX.Vue3.BitrixVueComponentProps>>;
			showSettingsButton?: boolean;
			showItemMenuButton?: boolean;
			autoCollapse?: boolean;
			enableDropzone?: boolean;
			insertIntoText?: boolean;
			events?: Record<string, (event: BX.Event.BaseEvent) => void>;
			hideDropArea?: boolean;
			compact?: boolean;
			readonly?: boolean;
			removeFromServer?: boolean;
			forceDisableSelection?: boolean;
			fieldLabel?: string;
			contextClass?: string;
		};

		type TileWidgetSlotValue = typeof TileWidgetSlot[keyof typeof TileWidgetSlot];

		type TileWidgetItem = BX.UI.Uploader.UploaderFileInfo;

		/**
		 * @memberof BX.UI.Uploader
		 */
		class TileWidget extends BX.UI.Uploader.VueUploaderWidget {
			constructor(uploaderOptions: BX.UI.Uploader.UploaderOptions, tileWidgetOptions?: TileWidgetOptions);
			defineComponent(): BX.Vue3.Component | null;
			/**
			 * Runs a consumer action with files without announcing it to screen readers.
			 *
			 * The action runs synchronously once; its result is returned and its exception is rethrown.
			 * Only files added or removed before the action returns are kept quiet: anything that happens
			 * later (after a promise the action returned, for example) is announced as usual.
			 * File and uploader errors are announced inside the action too.
			 */
			runQuietly<T>(action: () => T): T;
		}

		const TileWidgetSlot: {
			readonly BEFORE_TILE_LIST: 'beforeTileList';
			readonly AFTER_TILE_LIST: 'afterTileList';
			readonly BEFORE_DROP_AREA: 'beforeDropArea';
			readonly AFTER_DROP_AREA: 'afterDropArea';
			readonly ITEM_EXTRA_ACTION: 'Item:extraAction';
		};

		/**
		 * @memberof BX.UI.Uploader
		 * @vue/component
		 */
		const TileWidgetComponent: BX.Vue3.BitrixVueComponentProps;

		/**
		 * @memberof BX.UI.Uploader
		 */
		const TileList: BX.Vue3.BitrixVueComponentProps;

		const TileItem: BX.Vue3.BitrixVueComponentProps;

		/**
		 * @memberof BX.UI.Uploader
		 */
		const FileIcon: BX.Vue3.BitrixVueComponentProps;

		/**
		 * @memberof BX.UI.Uploader
		 */
		const ErrorPopup: BX.Vue3.BitrixVueComponentProps;

		/**
		 * @memberof BX.UI.Uploader
		 */
		const UploadLoader: BX.Vue3.BitrixVueComponentProps;

		/**
		 * @memberof BX.UI.Uploader
		 */
		const DragOverMixin: {
			directives: {
				drop: {
					beforeMount(el: HTMLElement, binding: DropBinding, vnode: unknown): void;
					unmounted(el: HTMLElement, binding: DropBinding, vnode: unknown): void;
				};
			};
			data(): {
				dragOver: boolean;
			};
		};
	}
}

type DropBinding = {
	value: unknown;
	instance: {
		dragOver: boolean;
	};
};

export {};
