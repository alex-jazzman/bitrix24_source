export type PageCanvasSize = {
	width: number,
	height: number,
	offsetWidth: number,
	offsetHeight: number,
};

export type PageLayerStyle = {
	margin: string,
	width: string,
	height: string,
	transform: string | null,
};

/**
 * Builds the style of a text/annotation layer placed right after the page canvas.
 * pdf.js lays out layer content in unrotated page coordinates, so for pages rotated by 90/270
 * the layer keeps unrotated dimensions, is bottom-aligned with the canvas (to occupy the same
 * vertical space in the flow) and is rotated around its center to cover the canvas.
 */
export function getPageLayerStyle(canvas: PageCanvasSize, rotation: number): PageLayerStyle
{
	const normalizedRotation = ((rotation % 360) + 360) % 360;
	if (normalizedRotation % 180 === 0)
	{
		return {
			margin: `-${canvas.offsetHeight}px auto 0 auto`,
			height: `${canvas.height}px`,
			width: `${canvas.width}px`,
			transform: normalizedRotation === 180 ? 'rotate(180deg)' : null,
		};
	}

	const layerWidth = canvas.height;
	const layerHeight = canvas.width;
	const verticalBorders = canvas.offsetHeight - canvas.height;
	const horizontalBorders = canvas.offsetWidth - canvas.width;
	const canvasLeft = `max(0px, 50% - ${canvas.offsetWidth / 2}px) + ${horizontalBorders / 2}px`;
	const marginLeft = `calc(${canvasLeft} + ${(canvas.width - layerWidth) / 2}px)`;

	return {
		margin: `-${layerHeight + verticalBorders}px 0 0 ${marginLeft}`,
		height: `${layerHeight}px`,
		width: `${layerWidth}px`,
		transform: `translateY(${(layerHeight - canvas.height) / 2}px) rotate(${normalizedRotation}deg)`,
	};
}
