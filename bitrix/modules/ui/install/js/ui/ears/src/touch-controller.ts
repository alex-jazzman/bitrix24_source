import { Dom, Event } from 'main.core';

type TouchControllerOptions = {
	target: HTMLElement | null | undefined;
};

type ScrollPosition = {
	top: number;
	left: number;
	x: number;
	y: number;
};

export class TouchController
{
	target: HTMLElement | null;
	pos: ScrollPosition;
	touchInit: boolean;

	constructor({ target }: TouchControllerOptions)
	{
		this.target = target || null;
		this.pos = { top: 0, left: 0, x: 0, y: 0 };
		this.touchInit = false;
		this.init();
	}

	init(): void
	{
		if (!this.target)
		{
			console.warn('BX.UI.Ears: TouchController not initialized');

			return;
		}

		this.mouseDownHandler = this.mouseDownHandler.bind(this);
		this.mouseMoveHandler = this.mouseMoveHandler.bind(this);
		this.mouseUpHandler = this.mouseUpHandler.bind(this);

		Event.bind(this.target, 'mousedown', this.mouseDownHandler);
		Event.bind(this.target, 'mousemove', this.mouseMoveHandler);
		Event.bind(this.target, 'mouseup', this.mouseUpHandler);
		Event.bind(this.target, 'mouseleave', this.mouseUpHandler);
	}

	destroy(): void
	{
		const target = this.target;
		if (!target)
		{
			return;
		}

		Event.unbind(target, 'mousedown', this.mouseDownHandler);
		Event.unbind(target, 'mousemove', this.mouseMoveHandler);
		Event.unbind(target, 'mouseup', this.mouseUpHandler);
		Event.unbind(target, 'mouseleave', this.mouseUpHandler);

		this.touchInit = false;
		Dom.style(target, 'cursor', null);
		Dom.style(target, 'userSelect', null);
		Dom.removeClass(target.parentNode as HTMLElement, '--grabbing');
	}

	mouseDownHandler(ev: MouseEvent): void
	{
		const target = this.target!;
		this.touchInit = true;
		Dom.style(target, 'cursor', 'grabbing');
		Dom.style(target, 'userSelect', 'none');
		Dom.addClass(target.parentNode as HTMLElement, '--grabbing');

		this.pos = {
			left: target.scrollLeft,
			top: target.scrollTop,
			x: ev.clientX,
			y: ev.clientY,
		};
	}

	mouseMoveHandler(ev: MouseEvent): void
	{
		if (!this.touchInit)
		{
			return;
		}

		const dx = ev.clientX - this.pos.x;
		const dy = ev.clientY - this.pos.y;

		this.target!.scrollLeft = this.pos.left - dx;
		this.target!.scrollTop = this.pos.top - dy;
	}

	mouseUpHandler(): void
	{
		const target = this.target!;
		this.touchInit = false;
		Dom.style(target, 'cursor', 'grab');
		Dom.style(target, 'userSelect', null);
		Dom.removeClass(target.parentNode as HTMLElement, '--grabbing');
	}
}
