import { Loc, Tag, Type } from 'main.core';
import { Menu, MenuItemDesign, type MenuItemOptions, type MenuOptions } from 'ui.system.menu';

import { CallCommonRecordState } from 'call.core';

import './record-menu-theme.css';

type CommonRecordMenuPopupType = 'kind' | 'control';

type CommonRecordKind = 'audio' | 'video';

type CommonRecordMenuPopupConfig = {
	bindElement?: HTMLElement;
	targetContainer?: HTMLElement;
	popupType?: CommonRecordMenuPopupType;
	state?: string;
	isDesktopRecord?: boolean;
	isServiceEnabled?: boolean;
	onStart?: (kind: CommonRecordKind) => void;
	onStop?: () => void;
	onPause?: () => void;
	onDestroy?: () => void;
	onClose?: () => void;
	onOpenStateChange?: (isOpen: boolean) => void;
};

type CommonRecordMenuPopupCallbacks = {
	onStart: (kind: CommonRecordKind) => void;
	onStop: () => void;
	onPause: () => void;
	onDestroy: () => void;
	onClose: () => void;
	onOpenStateChange: (isOpen: boolean) => void;
};

const POPUP_BACKGROUND = '#00428F';

function doNothing(): void
{}

// The menu puts the icon in a container of its own, next to the title and outside it, so the
// colour comes from the item and not from the title: it is set per item design in the theme.
const RecordMenuIcon = {
	destroy: () => Tag.render<SVGElement>`
		<svg width="24" height="24" viewBox="0 0 22 22" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
			<path fill-rule="evenodd" clip-rule="evenodd" d="M14.2892 5.04883H17.5775C17.9319 5.04883 18.2192 5.33611 18.2192 5.69049C18.2192 6.04488 17.9319 6.33216 17.5775 6.33216H4.4234C4.06902 6.33216 3.78174 6.04488 3.78174 5.69049C3.78174 5.33611 4.06902 5.04883 4.4234 5.04883H7.688L7.88867 4.10205C8.1221 3.00069 9.09438 2.21289 10.2202 2.21289H11.7383C12.8477 2.21289 13.8104 2.9784 14.0604 4.05931L14.2892 5.04883ZM9.14411 4.36814L9.02101 4.94893H12.9489L12.81 4.34842C12.6947 3.84954 12.2503 3.49622 11.7383 3.49622H10.2202C9.70059 3.49622 9.25185 3.85982 9.14411 4.36814Z"/>
			<path d="M10.1711 10.7295C10.1711 10.3751 9.88386 10.0878 9.52947 10.0878C9.17509 10.0878 8.88781 10.3751 8.88781 10.7295V14.7619C8.88781 15.1163 9.17509 15.4036 9.52947 15.4036C9.88386 15.4036 10.1711 15.1163 10.1711 14.7619V10.7295Z"/>
			<path d="M12.476 10.0878C12.8303 10.0878 13.1176 10.3751 13.1176 10.7295V14.7619C13.1176 15.1163 12.8303 15.4036 12.476 15.4036C12.1216 15.4036 11.8343 15.1163 11.8343 14.7619V10.7295C11.8343 10.3751 12.1216 10.0878 12.476 10.0878Z"/>
			<path fill-rule="evenodd" clip-rule="evenodd" d="M5.83532 7.45239C5.29522 7.45239 4.8722 7.91698 4.92266 8.4547L5.69489 16.6838C5.78329 17.6258 6.57404 18.3459 7.52021 18.3459H14.436C15.3776 18.3459 16.1661 17.6326 16.2602 16.6957L17.0871 8.46065C17.1413 7.92089 16.7175 7.45239 16.175 7.45239H5.83532ZM6.238 8.73573L6.97261 16.5639C6.99913 16.8465 7.23636 17.0625 7.52021 17.0625H14.436C14.7185 17.0625 14.955 16.8485 14.9832 16.5675L15.7697 8.73573H6.238Z"/>
		</svg>
	`,
	pause: () => Tag.render<SVGElement>`
		<svg width="24" height="24" viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
			<path fill-rule="evenodd" clip-rule="evenodd" d="M10.9667 5.83331H8.86667C7.83574 5.83331 7 6.66905 7 7.69998V20.3C7 21.3309 7.83574 22.1666 8.86667 22.1666H10.9667C11.9976 22.1666 12.8333 21.3309 12.8333 20.3V7.69998C12.8333 6.66905 11.9976 5.83331 10.9667 5.83331ZM8.86667 7.46665H10.9667C11.0955 7.46665 11.2 7.57111 11.2 7.69998V20.3C11.2 20.4288 11.0955 20.5333 10.9667 20.5333H8.86667C8.7378 20.5333 8.63333 20.4288 8.63333 20.3V7.69998C8.63333 7.57111 8.7378 7.46665 8.86667 7.46665Z"/>
			<path fill-rule="evenodd" clip-rule="evenodd" d="M19.1333 5.83331H17.0333C16.0024 5.83331 15.1667 6.66905 15.1667 7.69998V20.3C15.1667 21.3309 16.0024 22.1666 17.0333 22.1666H19.1333C20.1643 22.1666 21 21.3309 21 20.3V7.69998C21 6.66905 20.1643 5.83331 19.1333 5.83331ZM17.0333 7.46665H19.1333C19.2622 7.46665 19.3667 7.57111 19.3667 7.69998V20.3C19.3667 20.4288 19.2622 20.5333 19.1333 20.5333H17.0333C16.9045 20.5333 16.8 20.4288 16.8 20.3V7.69998C16.8 7.57111 16.9045 7.46665 17.0333 7.46665Z"/>
		</svg>
	`,
	resume: () => Tag.render<SVGElement>`
		<svg width="24" height="24" viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
			<path fill-rule="evenodd" clip-rule="evenodd" d="M22.0731 11.8956C23.6534 12.8481 23.6534 15.1396 22.0731 16.0921L10.8383 22.8643C9.12769 23.8955 6.94664 22.6635 6.94664 20.6661L6.94664 7.32162C6.94664 5.32422 9.12769 4.09227 10.8383 5.12343L22.0731 11.8956ZM21.2299 14.6933C21.7567 14.3758 21.7567 13.612 21.2299 13.2944L9.99514 6.52228C9.37308 6.14731 8.57997 6.59529 8.57997 7.32162L8.57997 20.6661C8.57997 21.3924 9.37308 21.8404 9.99514 21.4655L21.2299 14.6933Z"/>
		</svg>
	`,
	stop: () => Tag.render<SVGElement>`
		<svg width="24" height="24" viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
			<path fill-rule="evenodd" clip-rule="evenodd" d="M8.74984 6.41663C7.46117 6.41663 6.4165 7.46129 6.4165 8.74996V19.2522C6.4165 20.5409 7.46117 21.5856 8.74984 21.5856H19.2521C20.5408 21.5856 21.5854 20.5409 21.5854 19.2522V8.74996C21.5854 7.46129 20.5408 6.41663 19.2521 6.41663H8.74984ZM19.2521 8.04996H8.74984C8.36324 8.04996 8.04984 8.36336 8.04984 8.74996V19.2522C8.04984 19.6388 8.36324 19.9522 8.74984 19.9522H19.2521C19.6387 19.9522 19.9521 19.6388 19.9521 19.2522V8.74996C19.9521 8.36336 19.6387 8.04996 19.2521 8.04996Z"/>
		</svg>
	`,
};

export class CommonRecordMenuPopup
{
	bindElement: HTMLElement | undefined;
	targetContainer: HTMLElement;
	callbacks: CommonRecordMenuPopupCallbacks;
	#popupType: CommonRecordMenuPopupType;
	#state: string | undefined;
	#isDesktopRecord: boolean | undefined;
	#isServiceEnabled: boolean;
	#menu: Menu | null = null;

	constructor(config: CommonRecordMenuPopupConfig)
	{
		this.bindElement = config.bindElement;
		this.targetContainer = config.targetContainer || document.body;
		this.#popupType = config.popupType || 'kind';
		this.#state = config.state;
		this.#isDesktopRecord = config.isDesktopRecord;
		// the service is off: the item stays in the menu but is announced unavailable
		this.#isServiceEnabled = config.isServiceEnabled !== false;

		this.callbacks = {
			onStart: Type.isFunction(config.onStart) ? config.onStart : doNothing,
			onStop: Type.isFunction(config.onStop) ? config.onStop : doNothing,
			onPause: Type.isFunction(config.onPause) ? config.onPause : doNothing,
			onDestroy: Type.isFunction(config.onDestroy) ? config.onDestroy : doNothing,
			onClose: Type.isFunction(config.onClose) ? config.onClose : doNothing,
			onOpenStateChange: Type.isFunction(config.onOpenStateChange)
				? config.onOpenStateChange
				: doNothing,
		};
	}

	#getKindItems(): Partial<MenuItemOptions>[]
	{
		return [
			{
				id: 'call-record-menu-audio',
				title: Loc.getMessage('CALL_CLOUD_RECORD_MENU_RECORD_AUDIO')!,
				onClick: () => this.callbacks.onStart('audio'),
			},
			{
				id: 'call-record-menu-video',
				title: Loc.getMessage('CALL_CLOUD_RECORD_MENU_RECORD_VIDEO')!,
				onClick: () => this.callbacks.onStart('video'),
			},
		];
	}

	#getControlItems(): Partial<MenuItemOptions>[]
	{
		const items: Partial<MenuItemOptions>[] = [];

		if (!this.#isDesktopRecord)
		{
			items.push({
				id: 'call-record-menu-destroy',
				title: Loc.getMessage('CALL_CLOUD_RECORD_MENU_DESTROY_RECORD')!,
				design: MenuItemDesign.Alert,
				disabled: !this.#isServiceEnabled,
				svg: RecordMenuIcon.destroy(),
				onClick: () => this.callbacks.onDestroy(),
			});
		}

		const isPaused = this.#state === CallCommonRecordState.Paused;

		items.push(
			{
				id: isPaused ? 'call-record-menu-resume' : 'call-record-menu-pause',
				title: isPaused
					? Loc.getMessage('CALL_CLOUD_RECORD_MENU_RESUME_RECORD')!
					: Loc.getMessage('CALL_CLOUD_RECORD_MENU_PAUSE_RECORD')!,
				svg: isPaused ? RecordMenuIcon.resume() : RecordMenuIcon.pause(),
				onClick: () => this.callbacks.onPause(),
			},
			{
				id: 'call-record-menu-stop',
				title: Loc.getMessage('CALL_CLOUD_RECORD_MENU_STOP_RECORD')!,
				svg: RecordMenuIcon.stop(),
				onClick: () => this.callbacks.onStop(),
			},
		);

		return items;
	}

	#getItems(): Partial<MenuItemOptions>[]
	{
		if (this.#popupType === 'kind')
		{
			return this.#getKindItems();
		}

		return this.#getControlItems();
	}

	#create(): void
	{
		if (this.#menu || !this.bindElement)
		{
			return;
		}

		// The types of ui.system.menu require every option of the menu and of its items, and main.popup
		// requires the angle offset that it defaults itself: the menu reads only the options given here
		this.#menu = new Menu({
			className: 'call-record-menu',
			bindElement: this.bindElement,
			targetContainer: this.targetContainer,
			items: this.#getItems(),
			bindOptions: {
				position: 'top',
			},
			autoHide: true,
			closeByEsc: true,
			background: POPUP_BACKGROUND,
			contentBackground: POPUP_BACKGROUND,
			darkMode: true,
			contentNoPaddings: true,
			animation: 'fading',
			padding: 0,
			angle: {
				position: 'bottom',
			},
			// +7px against the former anchor: the icon background sits inside the button left padding
			offsetLeft: 27,
			contentBorderRadius: '6px',
			events: {
				onShow: () => this.callbacks.onOpenStateChange(true),
				onClose: () => this.callbacks.onClose(),
				onDestroy: () => this.#handleMenuDestroyed(),
			},
		} as unknown as MenuOptions);
	}

	// The menu tears itself down when its popup is destroyed past destroy() of this wrapper, and that
	// destruction emits no closing: the owner of the trigger would keep a layer that is already gone.
	#handleMenuDestroyed(): void
	{
		if (!this.#menu)
		{
			return;
		}

		this.#menu = null;
		this.callbacks.onOpenStateChange(false);
		this.callbacks.onClose();
	}

	getPopupContainer(): HTMLElement | null
	{
		return this.#menu?.getPopup()?.getPopupContainer() ?? null;
	}

	isShown(): boolean
	{
		return this.#menu?.getPopup()?.isShown() === true;
	}

	show(): void
	{
		this.#create();

		if (!this.#menu)
		{
			return;
		}

		this.#menu.show(this.bindElement!);
	}

	close(): void
	{
		this.#menu?.close();
	}

	// The menu owns the ARIA of the trigger while it lives and puts the snapshot back here, so the
	// owner of the trigger learns that the layer is gone only now, not when the menu merely closed.
	destroy(): void
	{
		const menu = this.#menu;
		// dropped before the menu goes down: destroying it emits the destruction handled above, and
		// the owner of the trigger must hear about the layer once
		this.#menu = null;

		if (!menu)
		{
			return;
		}

		menu.destroy();
		this.callbacks.onOpenStateChange(false);
	}

	toggle(): void
	{
		if (this.isShown())
		{
			this.close();

			return;
		}

		this.show();
	}
}
