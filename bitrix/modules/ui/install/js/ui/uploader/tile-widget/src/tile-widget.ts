import { Type } from 'main.core';
import { type UploaderOptions } from 'ui.uploader.core';
import { VueUploaderWidget } from 'ui.uploader.vue';

import { TileWidgetComponent } from './components/tile-widget-component';
import { type TileWidgetOptions } from './tile-widget-options';

type QuietScopeHost = {
	enterQuietScope(): void;
	leaveQuietScope(): void;
};

/**
 * @memberof BX.UI.Uploader
 */
export default class TileWidget extends VueUploaderWidget
{
	constructor(uploaderOptions: UploaderOptions, tileWidgetOptions?: TileWidgetOptions)
	{
		const widgetOptions = Type.isPlainObject(tileWidgetOptions) ? { ...tileWidgetOptions } : {};
		super(uploaderOptions, widgetOptions);
	}

	defineComponent(): Function | null
	{
		// The Flow base class declares a function here, while createApp() actually takes a component object.
		return TileWidgetComponent as unknown as Function;
	}

	/**
	 * Runs a consumer action with files without announcing it to screen readers.
	 *
	 * The action runs synchronously once; its result is returned and its exception is rethrown.
	 * Only files added or removed before the action returns are kept quiet: anything that happens
	 * later (after a promise the action returned, for example) is announced as usual.
	 * File and uploader errors are announced inside the action too.
	 */
	runQuietly<T>(action: () => T): T
	{
		// The Flow base class gives no type to the mounted root, which is TileWidgetComponent.
		const root = this.getRootComponent() as QuietScopeHost | null;
		if (root === null)
		{
			return action();
		}

		root.enterQuietScope();

		try
		{
			return action();
		}
		finally
		{
			root.leaveQuietScope();
		}
	}
}
