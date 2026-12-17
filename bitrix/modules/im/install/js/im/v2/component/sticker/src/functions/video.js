/**
 * A player holds the decoder of the file it read even after its element is gone from the markup,
 * and a browser gives out a limited number of them: an element let go of without this keeps a
 * decoder the next sticker would have played with. Dropping the source is what gives it back.
 */
export const releaseVideoElement = (video: HTMLVideoElement): void => {
	video.pause();
	video.removeAttribute('src');
	video.load();
};
