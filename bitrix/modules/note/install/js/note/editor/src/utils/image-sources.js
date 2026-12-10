import { Type } from 'main.core';

export type ImageSourceInput = {
	showUrl: string,
	previewUrl?: string,
	previewWidth?: number,
	width?: number,
	height?: number,
};

export type ImageSources = {
	src: string,
	srcset: string,
};

export type ImageSize = {
	width: number,
	height: number,
};

const RESERVATION_RATIO_TOLERANCE = 0.02;
// Whitespace or a comma would split one address into several srcset candidates.
const SRCSET_BREAKING_CHARS = /[\s,]/;

export function buildImageSources(input: ImageSourceInput): ?ImageSources
{
	const { showUrl, previewUrl, previewWidth, width, height } = input;
	if (!isSafeCandidate(previewUrl) || (Type.isStringFilled(showUrl) && !isSafeCandidate(showUrl)))
	{
		return null;
	}

	// w descriptors are widths. previewWidth is the largest side of the copy, so its width is scaled
	// from the original; b_file keeps the raw sizes, so an EXIF-rotated photo is described unrotated.
	const originalWidth = toPositive(width);
	const originalSide = Math.max(originalWidth, toPositive(height));
	if (originalWidth === 0 || toPositive(previewWidth) === 0 || !Type.isStringFilled(showUrl))
	{
		return { src: previewUrl, srcset: '' };
	}

	const copyWidth = Math.round(originalWidth * previewWidth / originalSide);

	return {
		src: previewUrl,
		srcset: `${previewUrl} ${copyWidth}w, ${showUrl} ${originalWidth}w`,
	};
}

export function buildSizes(renderedWidth: number): string
{
	const width = toPositive(renderedWidth);

	return width > 0 ? `${Math.ceil(width)}px` : '';
}

export function isReservationMismatch(reserved: ImageSize, natural: ImageSize): boolean
{
	const reservedRatio = ratioOf(reserved);
	const naturalRatio = ratioOf(natural);
	if (reservedRatio === 0 || naturalRatio === 0)
	{
		return false;
	}

	return Math.abs(reservedRatio - naturalRatio) / reservedRatio > RESERVATION_RATIO_TOLERANCE;
}

function isSafeCandidate(url: mixed): boolean
{
	return Type.isStringFilled(url) && !SRCSET_BREAKING_CHARS.test(url);
}

function ratioOf(size: ImageSize): number
{
	const width = toPositive(size?.width);
	const height = toPositive(size?.height);

	return width > 0 && height > 0 ? width / height : 0;
}

function toPositive(value: any): number
{
	return Type.isNumber(value) && Number.isFinite(value) && value > 0 ? value : 0;
}
