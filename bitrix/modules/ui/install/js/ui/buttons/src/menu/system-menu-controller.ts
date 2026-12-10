import { Reflection, Runtime } from 'main.core';

import MenuController from './menu-controller';
import { type SystemMenuOptions, type SystemMenuInstance, type SystemMenuConstructor } from '../button/button-options';

// ui.system.menu depends on ui.buttons, so its class can be obtained only at runtime.
const EXTENSION_NAME = 'ui.system.menu';
const CLASS_NAME = 'BX.UI.System.Menu';
const LOADING_TIMEOUT = 30000;

/**
 * @namespace {BX.UI}
 */
export default class SystemMenuController extends MenuController<SystemMenuOptions, SystemMenuInstance>
{
	#menu: SystemMenuInstance | null = null;
	#loading: boolean = false;
	#destroyed: boolean = false;

	async show(): Promise<void>
	{
		if (this.isShown() || this.#loading)
		{
			return;
		}

		if (this.#menu)
		{
			this.#openMenu();

			return;
		}

		// Runtime resolves even an already loaded extension asynchronously,
		// so the class is taken directly to open the menu in the same task
		let MenuClass = Reflection.getClass(CLASS_NAME) as SystemMenuConstructor | null;
		if (!MenuClass)
		{
			MenuClass = await this.#loadMenuClass();

			if (this.#destroyed)
			{
				return;
			}
		}

		this.#menu = this.#createMenu(MenuClass);
		this.#openMenu();
	}

	close(): void
	{
		if (this.#menu?.getPopup())
		{
			this.#menu.close();
		}
	}

	isShown(): boolean
	{
		return this.#menu?.getPopup()?.isShown() === true;
	}

	destroy(): void
	{
		this.#destroyed = true;

		if (this.#menu?.getPopup())
		{
			this.#menu.destroy();
		}

		this.#menu = null;
	}

	getMenu(): SystemMenuInstance | null
	{
		return this.#menu;
	}

	#openMenu(): void
	{
		// the menu is always bound to the button, so the bindElement option is ignored
		this.#menu!.show(this.getBindElement());

		if (this.isShown())
		{
			this.notifyShow();
		}
	}

	// Runtime.loadExtension is not guaranteed to settle, so the timeout keeps the button clickable and reports a reason.
	// It is not a recovery: main.core retries the loading itself and keeps the extension promise forever,
	// so a load that has failed for the page stays failed until a reload.
	async #loadMenuClass(): Promise<SystemMenuConstructor>
	{
		let timer: ReturnType<typeof setTimeout> | null = null;
		const timeout = new Promise<never>((resolve, reject) => {
			timer = setTimeout(() => {
				reject(new Error('loading timed out'));
			}, LOADING_TIMEOUT);
		});

		this.#loading = true;

		try
		{
			const exports: unknown = await Promise.race([Runtime.loadExtension(EXTENSION_NAME), timeout]);
			if (!(exports as { Menu?: unknown })?.Menu)
			{
				throw new Error('the extension does not export Menu');
			}

			return (exports as { Menu: SystemMenuConstructor }).Menu;
		}
		catch (error)
		{
			// the show() caller reports the reason, so a loading failure names itself apart from an opening one
			throw new Error(`cannot load ${EXTENSION_NAME}: ${(error as Error).message}`, { cause: error });
		}
		finally
		{
			this.#loading = false;
			clearTimeout(timer as unknown as ReturnType<typeof setTimeout>);
		}
	}

	#createMenu(MenuClass: SystemMenuConstructor): SystemMenuInstance
	{
		const options: SystemMenuOptions = this.getOptions();
		const events = options.events ?? {};

		return new MenuClass({
			...options,
			events: {
				...events,
				// the own state is synchronized before a consumer handler: it may throw or replace the menu
				onClose: (): void => {
					this.notifyClose();
					events.onClose?.();
				},
				onDestroy: (): void => {
					// a popup destroyed from the outside (cacheable: false) is recreated on the next show
					this.#menu = null;
					this.notifyClose();
					events.onDestroy?.();
				},
			},
		});
	}
}
