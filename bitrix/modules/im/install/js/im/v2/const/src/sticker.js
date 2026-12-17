export const StickerPackType = {
	vendor: 'vendor',
	custom: 'custom',
};

export const StickerType = {
	image: 'image',
	webm: 'webm',
};

// Single source of the sticker file limits: the client cuts off obvious violations with them,
// and the form describes them in its texts. Every value repeats the server-side check
// (StickerFileValidator), which weighs an animation and a picture by rules of their own; the
// server stays the final judge, so a limit that moves there has to move here as well.
export const StickerFileLimit = Object.freeze({
	webmMaxSize: 262_144,
	webmMaxResolution: 512,
	webmMaxDuration: 3000,
	// nothing on this side counts the frames, but a refusal has to name the limit the server counts by
	webmMaxFrameRate: 30,
	// every raster the form takes is held to these, whatever of webp, png and jpeg it is: the
	// server weighs and measures them all alike (StickerFileValidator::MAX_IMAGE_FILE_SIZE, MAX_SIDE)
	imageMaxSize: 512_000,
	imageMaxResolution: 512,
	// the frame of an animated sticker is judged by the upload channel alone
	// (StickerUploader::MAX_FILE_SIZE), the server leaves its weight to it
	previewMaxSize: 512_000,
});

/**
 * Where an animated sticker plays, by the order the surfaces stack on the screen. The players of
 * the page are shared by every surface at once, so the surface is what decides who gives a player
 * up: a sticker of the feed underneath yields to a cell of the picker drawn over it, and both yield
 * to the enlarged view opened over the picker. Surfaces that never cover one another - the picker
 * and the form of a pack - stand level, and among equals the oldest sticker yields as before.
 */
export const PlaybackSurface = Object.freeze({
	feed: 0,
	picker: 1,
	form: 1,
	preview: 2,
});

export type PlaybackSurfaceValue = $Values<typeof PlaybackSurface>;
