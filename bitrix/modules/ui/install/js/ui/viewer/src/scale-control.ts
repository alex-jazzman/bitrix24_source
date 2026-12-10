import { Dom, Loc, Tag, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { DEFAULT_SCALE, SCALE_MAX, SCALE_MIN } from './item-document';

export class ScaleControl extends EventEmitter
{
	scale: number = DEFAULT_SCALE;
	container: HTMLElement | null = null;
	zoomInContainer: HTMLElement | null = null;
	zoomOutContainer: HTMLElement | null = null;
	zoomValueNode: HTMLElement | null = null;

	declare scaleClickHandler: (event: MouseEvent) => void;

	constructor()
	{
		super();
		this.scale = DEFAULT_SCALE;
		this.setEventNamespace('BX.UI.Viewer.SingleDocumentController.ScaleControl');
		this.scaleClickHandler = this.handleScaleClick.bind(this);
	}

	getScale(): number
	{
		return this.scale;
	}

	setDefaultScale(): void
	{
		this.update(DEFAULT_SCALE);
	}

	adjust()
	{
		if (this.scale <= SCALE_MIN)
		{
			Dom.hide(this.getZoomOutContainer());
		}
		else
		{
			Dom.show(this.getZoomOutContainer());
		}

		if (this.scale >= SCALE_MAX)
		{
			Dom.hide(this.getZoomInContainer());
		}
		else
		{
			Dom.show(this.getZoomInContainer());
		}

		this.getZoomValueNode().innerText = String(Math.round(this.scale * 100));
	}

	update(rawScale: number): void
	{
		let scale = Text.toNumber(rawScale);
		if (scale < SCALE_MIN)
		{
			scale = SCALE_MIN;
		}

		if (scale > SCALE_MAX)
		{
			scale = SCALE_MAX;
		}

		if (scale !== this.scale)
		{
			this.scale = scale;
			this.emit('scaleUpdated');
			this.adjust();
		}
	}

	render(): HTMLElement
	{
		if (!this.container)
		{
			this.container = Tag.render`
				<div class="ui-viewer__single-document--zoom">
					${this.getZoomOutContainer()}
					${this.getZoomValueNode()}
					${this.getZoomInContainer()}
				</div>
			`;

			this.adjust();
		}

		return this.container as HTMLElement;
	}

	getZoomInContainer(): HTMLElement
	{
		if (!this.zoomInContainer)
		{
			this.zoomInContainer = Tag.render`
				<div
					class="ui-viewer__single-document--zoom-control --zoom-in"
					onclick="${this.scaleClickHandler}"
				>
				<!--				${Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_IN')}-->
				</div>
			`;
		}

		return this.zoomInContainer as HTMLElement;
	}

	getZoomOutContainer(): HTMLElement
	{
		if (!this.zoomOutContainer)
		{
			this.zoomOutContainer = Tag.render`
				<div
					class="ui-viewer__single-document--zoom-control --zoom-out"
					onclick="${this.scaleClickHandler}"
				>
				<!--				${Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_OUT')}-->
				</div>
			`;
		}

		return this.zoomOutContainer as HTMLElement;
	}

	getZoomValueNode(): HTMLElement
	{
		if (!this.zoomValueNode)
		{
			this.zoomValueNode = Tag.render`<span class="ui-viewer__single-document--zoom-value">100</span>`;
		}

		return this.zoomValueNode as HTMLElement;
	}

	handleScaleClick(event: MouseEvent): void
	{
		let scale = this.scale;
		if (Dom.hasClass(event.target as HTMLElement, '--zoom-in'))
		{
			scale = this.scale * 1.1;
		}

		if (Dom.hasClass(event.target as HTMLElement, '--zoom-out'))
		{
			scale = this.scale * 0.9;
		}
		this.update(scale);
	}
}
