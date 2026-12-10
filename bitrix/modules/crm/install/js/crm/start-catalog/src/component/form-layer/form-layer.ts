import { Dom, Event, Loc, Tag, Text, Type, ZIndexManager } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Loader } from 'main.loader';
import { FocusTrap } from 'ui.a11y';
import { AirButtonStyle, Button, type ButtonOptions, ButtonSize } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.design-tokens';
import 'ui.design-tokens.air';

import './form-layer.css';

const LOADER_SIZE = 60;

/**
 * The form of a smart process over the catalog of processes. The layer lies in the flow of the page
 * and has neither a height of its own nor a scroll of its own: it starts as tall as the page and
 * grows with the form, so the page scrolls and the submit button is reachable at any height of the
 * window.
 */
export class FormLayer extends EventEmitter
{
	#layer: HTMLElement | null = null;
	#content: HTMLElement | null = null;
	#opener: HTMLElement | null = null;
	#loader: Loader | null = null;
	#focusTrap: FocusTrap | null = null;

	constructor()
	{
		super();
		this.setEventNamespace('BX.Crm.StartCatalog.FormLayer');
	}

	isOpen(): boolean
	{
		return this.#layer !== null;
	}

	open(opener: HTMLElement | null = null): void
	{
		if (this.#layer !== null)
		{
			return;
		}

		const content: HTMLElement = Tag.render`<div class="crm-start-catalog-layer__content --waiting"></div>`;
		const layer = this.#render(content);

		this.#opener = opener ?? FormLayer.#getFocusedElement();
		this.#content = content;
		this.#layer = layer;

		// the page keeps its own height under the layer and grows with the form above it
		Dom.style(layer, 'minHeight', `${document.documentElement.scrollHeight}px`);
		Dom.style(layer, 'paddingTop', `calc(var(--ui-space-inset-3xl) + ${window.scrollY}px)`);
		Dom.append(layer, document.body);
		ZIndexManager.register(layer);
		this.#focusTrap = new FocusTrap(layer, {
			initialFocus: '.crm-start-catalog-layer__close',
			preventScroll: true,
			isolateOutside: true,
			restoreFocus: false,
		});
		this.#focusTrap.activate();
		this.#focusTrap.setPreventScroll(false);
		Event.bind(document, 'keydown', this.#handleKeyDown);

		this.#showLoader(content);
	}

	/**
	 * The form draws itself next to its own script node, so the node has to stay in the markup and
	 * still run: a snippet taken apart leaves the form nowhere to appear.
	 */
	renderEmbed(html: string): Promise<void>
	{
		const content = this.#prepareContent();
		if (content === null)
		{
			return Promise.resolve();
		}

		content.append(document.createRange().createContextualFragment(html));

		return Promise.resolve();
	}

	renderError(message: string, url: string | null = null): void
	{
		const content = this.#prepareContent();
		if (content === null)
		{
			return;
		}

		Dom.append(FormLayer.#renderError(message, url), content);
	}

	close(): void
	{
		const layer = this.#layer;
		if (layer === null)
		{
			return;
		}

		Event.unbind(document, 'keydown', this.#handleKeyDown);
		this.#destroyLoader();
		this.#focusTrap?.destroy();
		this.#focusTrap = null;
		ZIndexManager.unregister(layer);
		Dom.remove(layer);

		const opener = this.#opener;
		this.#layer = null;
		this.#content = null;
		this.#opener = null;

		opener?.focus();

		this.emit('onClose');
	}

	#render(content: HTMLElement): HTMLElement
	{
		const layer = Tag.render`
			<div
				class="crm-start-catalog-layer --ui-context-content-light"
				role="dialog"
				aria-modal="true"
				aria-label="${Text.encode(Loc.getMessage('CRM_START_CATALOG_LAYER_TITLE') ?? '')}"
				data-testid="crm-start-catalog-layer"
			>
				<div class="crm-start-catalog-layer__frame">
					${this.#renderCloseButton()}
					${content}
				</div>
			</div>
		`;

		Event.bind(layer, 'click', (event: MouseEvent) => {
			if (event.target === layer)
			{
				this.close();
			}
		});

		return layer;
	}

	#renderCloseButton(): HTMLElement
	{
		const closeText = Loc.getMessage('CRM_START_CATALOG_LAYER_CLOSE') ?? '';

		return new Button({
			useAirDesign: true,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			size: ButtonSize.MEDIUM,
			icon: Outline.CROSS_L,
			className: 'crm-start-catalog-layer__close',
			props: {
				'aria-label': closeText,
				title: closeText,
				'data-testid': 'crm-start-catalog-layer-close',
			},
			onclick: () => {
				this.close();
			},
		} as unknown as ButtonOptions).render();
	}

	static #renderError(message: string, url: string | null): HTMLElement
	{
		return Tag.render`
			<div class="crm-start-catalog-layer__error" data-testid="crm-start-catalog-layer-error">
				<div class="crm-start-catalog-layer__error-text">${Text.encode(message)}</div>
				${Type.isStringFilled(url) ? FormLayer.#renderErrorLink(url) : ''}
			</div>
		`;
	}

	static #renderErrorLink(url: string): HTMLElement
	{
		return new Button({
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE_NO_ACCENT,
			size: ButtonSize.MEDIUM,
			text: Loc.getMessage('CRM_START_CATALOG_LAYER_ERROR_LINK') ?? '',
			link: url,
		} as unknown as ButtonOptions).render();
	}

	static #getFocusedElement(): HTMLElement | null
	{
		const focused = document.activeElement;

		return Type.isElementNode(focused) ? focused as HTMLElement : null;
	}

	#prepareContent(): HTMLElement | null
	{
		const content = this.#content;
		if (content === null)
		{
			return null;
		}

		this.#destroyLoader();
		Dom.removeClass(content, '--waiting');
		Dom.clean(content);

		return content;
	}

	#showLoader(content: HTMLElement): void
	{
		this.#loader = new Loader({ size: LOADER_SIZE, target: content });
		void this.#loader.show();
	}

	#destroyLoader(): void
	{
		this.#loader?.destroy();
		this.#loader = null;
	}

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape')
		{
			this.close();
		}
	};
}
