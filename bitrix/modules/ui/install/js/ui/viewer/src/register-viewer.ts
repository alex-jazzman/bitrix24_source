import { Event, Page, Reflection, type Uri, type loadExt } from 'main.core';
import 'ui.icon-set.actions';
import 'ui.icon-set.main';
import 'ui.icon-set.outline';
import 'ui.design-tokens';
import 'ui.fonts.opensans';

import { getInstance, type Controller, type DelegateFilter } from './controller';
import { type PrintService } from './document/print-service';
import { type InlineController } from './inline-controller';
import { type Item } from './item';
import { type Audio } from './item-audio';
import { type Document } from './item-document';
import { type HightlightCode } from './item-hightlight-code';
import { type Image, type ViewerImageElement } from './item-image';
import { type Markdown } from './item-markdown';
import { type PlainText } from './item-plain-text';
import { type Unknown } from './item-unknown';
import { type Video } from './item-video';
import { type SingleDocumentController } from './single-document-controller';

export interface ViewerApi
{
	Item: typeof Item;
	Image: typeof Image;
	PlainText: typeof PlainText;
	Audio: typeof Audio;
	HightlightCode: typeof HightlightCode;
	Markdown: typeof Markdown;
	Unknown: typeof Unknown;
	Video: typeof Video;
	Controller: typeof Controller;
	InlineController: typeof InlineController;
	Document: typeof Document;
	PrintService: typeof PrintService;
	SingleDocumentController: typeof SingleDocumentController;
	readonly Instance: Controller;
	buildItemByNode(node: HTMLElement): Item;
	buildItemByTypeAndNode(type: typeof Item, node: HTMLElement): Item;
	addType(type: string, className: string): void;
	triggerEventToFindTypeClass(type: string | undefined): void;
	bind(container: HTMLElement, filter?: DelegateFilter): void;
}
export type ViewerGlobal = {
	loadExt: typeof loadExt,
	clipboard?: { copy(value: string): boolean },
	PULL: {
		isConnected?: () => boolean,
		getDebugInfoArray(): { connected: boolean },
		extendWatch(tag?: string): void,
	},
	UI: {
		Viewer: ViewerApi,
	},
};
export type ViewerWindow = Omit<Window & typeof globalThis, 'Image' | 'open'> & {
	open(url?: string | URL | Uri, target?: string, features?: string): WindowProxy | null,
	BX: ViewerGlobal,
	top: ViewerWindow,
	clientHeight: number,
	Image: new(...args: ConstructorParameters<typeof globalThis.Image>) => ViewerImageElement,
};

declare const window: ViewerWindow;

function registerApi(namespace: object): void
{
	Object.defineProperty(namespace, 'Instance', {
		enumerable: false,
		get: getInstance,
	});
}

function bootstrap(): void
{
	Event.bind(window.document, 'click', (event: MouseEvent) => {
		if (event.button !== 0)
		{
			return;
		}

		const rootWindow = Page.getRootWindow() as ViewerWindow;
		if (rootWindow !== window && !rootWindow.BX?.UI?.Viewer?.Instance)
		{
			void rootWindow.BX.loadExt('ui.viewer').then(() => {
				rootWindow.BX.UI.Viewer.Instance.handleDocumentClick(event);
			});
		}
		else
		{
			rootWindow.BX.UI.Viewer.Instance.handleDocumentClick(event);
		}
	}, true);

	const rootWindow = Page.getRootWindow() as ViewerWindow;
	if (rootWindow !== window && !rootWindow.BX?.UI?.Viewer?.Instance)
	{
		rootWindow.BX.loadExt('ui.viewer');
	}
}

export function initializeViewer(): void
{
	const namespace: object = Reflection.namespace('BX.UI.Viewer');
	// The bundle was evaluated once more: the getter is not configurable and the click hook is already bound.
	// The exports still replace the classes after this, so the first Instance does not accept their items
	if (Object.getOwnPropertyDescriptor(namespace, 'Instance'))
	{
		return;
	}

	registerApi(namespace);
	bootstrap();
}
