import { Dom } from 'main.core';

import { createCardView } from './card-view';
import { type ShareSnapshot } from '../model/share-snapshot';

export function createExportCard(snapshot: Pick<ShareSnapshot, 'card'>): HTMLElement
{
	const root = document.createElement('div');
	root.dataset.testid = 'intranet-annual-summary-export';
	Object.assign(root.style, {
		position: 'fixed',
		left: '0',
		top: '0',
		width: '1080px',
		height: '1920px',
		overflow: 'hidden',
		pointerEvents: 'none',
		zIndex: '-1',
		background: '#12112f',
	});
	root.setAttribute('aria-hidden', 'true');
	const frame = createCardView(snapshot.card, { reducedMotion: true });
	Object.assign(frame.style, {
		position: 'absolute',
		left: '0',
		top: '0',
		borderRadius: '0',
		background: 'transparent',
		transform: 'none',
		transformOrigin: '0 0',
	});
	const actions = frame.querySelector<HTMLElement>('.intranet-annual-summary-v1__actions');
	if (actions)
	{
		Dom.remove(actions);
	}
	frame.querySelectorAll('button').forEach((node) => node.remove());
	const background = frame.querySelector<HTMLElement>('.intranet-annual-summary-v1__background');
	const shade = frame.querySelector<HTMLElement>('.intranet-annual-summary-v1__shade');
	if (background)
	{
		Object.assign(background.style, { left: '0', top: '0', width: '100%', height: '100%' });
		root.append(background);
	}

	if (shade)
	{
		root.append(shade);
	}
	Dom.addClass(root, 'intranet-annual-summary-v1');
	root.append(frame);
	Dom.append(root, document.body);
	try
	{
		const nodes = [...frame.querySelectorAll<HTMLElement>('.intranet-annual-summary-v1__card, footer')];
		const rectangles = nodes.map((node) => node.getBoundingClientRect());
		const left = Math.min(...rectangles.map((rectangle) => rectangle.left));
		const right = Math.max(...rectangles.map((rectangle) => rectangle.right));
		const top = Math.min(...rectangles.map((rectangle) => rectangle.top));
		const bottom = Math.max(...rectangles.map((rectangle) => rectangle.bottom));
		const pixelMargin = 1;
		const safeLeft = 60 + pixelMargin;
		const safeRight = 1020 - pixelMargin;
		const safeTop = 165 + pixelMargin;
		const safeBottom = 1830 - pixelMargin;
		const scale = Math.min(
			(safeRight - safeLeft) / (right - left),
			(safeBottom - safeTop) / (bottom - top),
		);
		Object.assign(frame.style, {
			transform: `scale(${scale})`,
			left: `${(safeLeft + safeRight - (left + right) * scale) / 2}px`,
			top: `${(safeTop + safeBottom - (top + bottom) * scale) / 2}px`,
		});
	}
	finally
	{
		Dom.remove(root);
	}

	return root;
}
