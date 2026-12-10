/** The side of the canvas a picture is drawn on to be read: its colours, not its details. */
const SIZE = 16;
/** A pixel more transparent than this is the room around the picture, not the picture. */
const MIN_ALPHA = 128;
/** A colour as grey as the plate of a person without a photo, or near white or black, gives no tone. */
const MIN_SATURATION = 0.25;
const MAX_LIGHTNESS = 0.92;
const MIN_LIGHTNESS = 0.08;
/** The tones of as many pictures are kept: the groups of a list have a few dozen of them. */
const MAX_KEPT_TONES = 200;

export type Rgb = [number, number, number];

const tones: Map<string, Promise<string | null>> = new Map();
let context: CanvasRenderingContext2D | null = null;

/**
 * The colour most of the pixels of a picture are, RGBA bytes as a canvas gives them: the pixels by sixteen steps
 * a channel, the mean of the most frequent of them. The transparent room around a picture does not count.
 */
export function getDominantColor(data: ArrayLike<number>): Rgb | null
{
	const bins: Map<number, { count: number, sum: Rgb }> = new Map();
	let best: { count: number, sum: Rgb } | null = null;
	for (let index = 0; index + 3 < data.length; index += 4)
	{
		if (data[index + 3] < MIN_ALPHA)
		{
			continue;
		}

		// eslint-disable-next-line no-bitwise
		const key = ((data[index] >> 4) << 8) | ((data[index + 1] >> 4) << 4) | (data[index + 2] >> 4);
		const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] };
		bin.count += 1;
		bin.sum[0] += data[index];
		bin.sum[1] += data[index + 1];
		bin.sum[2] += data[index + 2];
		bins.set(key, bin);
		if (!best || bin.count > best.count)
		{
			best = bin;
		}
	}

	const dominant = best;

	return dominant ? dominant.sum.map((channel: number): number => Math.round(channel / dominant.count)) as Rgb : null;
}

/** The channels of a CSS colour as the browser computes it: rgb(…) or rgba(…). */
export function parseColor(color: string): Rgb | null
{
	const channels = color.match(/\d+(\.\d+)?/g);

	return channels && channels.length >= 3 ? channels.slice(0, 3).map(Number) as Rgb : null;
}

/** The colour as a tone of a header, or none for a grey one, one near white or near black. */
export function toTone(rgb: Rgb | null): string | null
{
	if (!rgb)
	{
		return null;
	}

	const [red, green, blue] = rgb.map((channel: number): number => channel / 255);
	const max = Math.max(red, green, blue);
	const min = Math.min(red, green, blue);
	const lightness = (max + min) / 2;
	const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
	if (saturation < MIN_SATURATION || lightness > MAX_LIGHTNESS || lightness < MIN_LIGHTNESS)
	{
		return null;
	}

	return `rgb(${rgb.join(' ')})`;
}

/**
 * The tone of the picture of a value, for the light tint of the header of its group: the colour most of the picture
 * is. A letter on a coloured plate gives its plate, a photo the colour it has most of, the plate of the avatar of a
 * person without a photo its colour; a grey one gives none. A picture is read once, at idle time, drawn small on a
 * canvas of its own, and the tone is kept by its address. A picture of another site that does not allow its
 * reading gives none.
 */
export function readTone(root: Element | null): Promise<string | null>
{
	// A picture just drawn has no current source yet: the browser takes it a moment later, its address is there at once.
	const image = root?.querySelector('img');
	const src = image ? (image.currentSrc || image.src) : '';
	if (src)
	{
		return readImageTone(src);
	}

	const photo = root?.querySelector('svg image');
	const href = photo?.getAttribute('href') ?? photo?.getAttribute('xlink:href');
	if (href)
	{
		return readImageTone(href);
	}

	const plate = root?.querySelector('.ui-avatar-base');
	if (plate)
	{
		return Promise.resolve(toTone(parseColor(getComputedStyle(plate).fill)));
	}

	return Promise.resolve(null);
}

function readImageTone(src: string): Promise<string | null>
{
	let tone = tones.get(src);
	if (!tone)
	{
		tone = loadImage(src)
			.then((image: HTMLImageElement): Promise<string | null> => {
				return whenIdle().then((): string | null => toTone(readPixels(image)));
			})
			.catch((): null => null);
		if (tones.size >= MAX_KEPT_TONES)
		{
			tones.delete(tones.keys().next().value as string);
		}

		tones.set(src, tone);
	}

	return tone;
}

function loadImage(src: string): Promise<HTMLImageElement>
{
	const image = new Image();
	if (!src.startsWith('data:') && new URL(src, location.href).origin !== location.origin)
	{
		image.crossOrigin = 'anonymous';
	}

	image.src = src;

	return image.decode().then((): HTMLImageElement => image);
}

function whenIdle(): Promise<void>
{
	return new Promise((resolve: () => void): void => {
		if (typeof requestIdleCallback === 'function')
		{
			requestIdleCallback((): void => resolve());
		}
		else
		{
			setTimeout(resolve, 1);
		}
	});
}

function readPixels(image: HTMLImageElement): Rgb | null
{
	if (!context)
	{
		const canvas = document.createElement('canvas');
		canvas.width = SIZE;
		canvas.height = SIZE;
		context = canvas.getContext('2d', { willReadFrequently: true });
	}

	if (!context)
	{
		return null;
	}

	context.clearRect(0, 0, SIZE, SIZE);
	context.drawImage(image, 0, 0, SIZE, SIZE);

	return getDominantColor(context.getImageData(0, 0, SIZE, SIZE).data);
}
