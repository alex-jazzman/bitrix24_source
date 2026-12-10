export type Size = { width: number, height: number };
export type MaxSize = { maxWidth: number, maxHeight: number };
export type MinSize = { minWidth: number, minHeight: number };

/**
 * Picks the box a preview tile gets for an image: the image is the content, the answer is the
 * frame around it. The two differ whenever the bounds cannot hold the shape of the image.
 */
export const calcPreviewSize = (image: Size, bounds: MinSize & MaxSize): Size => {
	const { width: imageWidth, height: imageHeight } = image;
	const { minWidth, minHeight, maxWidth, maxHeight } = bounds;

	const clampedWidth = clampSide(imageWidth, minWidth, maxWidth);
	const clampedHeight = clampSide(imageHeight, minHeight, maxHeight);

	const imageFitsAsIs = clampedWidth === imageWidth && clampedHeight === imageHeight;
	if (imageFitsAsIs)
	{
		return { width: imageWidth, height: imageHeight };
	}

	const scaleByWidth = clampedWidth / imageWidth;
	const scaleByHeight = clampedHeight / imageHeight;
	// the tighter axis sets the scale for both, so the image keeps its shape
	const scale = Math.min(scaleByWidth, scaleByHeight);

	return {
		width: clampScaledSide(imageWidth, scale, minWidth, maxWidth),
		height: clampScaledSide(imageHeight, scale, minHeight, maxHeight),
	};
};

const clampSide = (imageSide: number, min: number, max: number): number => {
	const sideAtLeastMin = Math.max(imageSide, min);

	return Math.min(sideAtLeastMin, max);
};

const clampScaledSide = (imageSide: number, scale: number, min: number, max: number): number => {
	const scaledSide = Math.min(imageSide * scale, max);

	return Math.max(scaledSide, min);
};
