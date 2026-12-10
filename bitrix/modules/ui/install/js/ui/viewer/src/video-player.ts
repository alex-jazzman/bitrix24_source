import { Reflection, Runtime } from 'main.core';

import { type Player } from 'ui.video-player';

export type VideoPlayerExports = Omit<typeof import('ui.video-player'), 'Player'> & {
	Player: new(...args: ConstructorParameters<typeof Player>) => ViewerPlayer,
};
export type ViewerPlayer = Omit<Player, 'vjsPlayer' | 'width' | 'height'> & {
	vjsPlayer: VideoJsPlayer | null,
	width: number,
	height: number,
};
export type LoadedPlayer = ViewerPlayer & { vjsPlayer: VideoJsPlayer };
export type VideoJsPlayer = {
	videoWidth(): number,
	videoHeight(): number,
	fluid(value: boolean): void,
	width(value: string): void,
	height(value: string): void,
	el(): HTMLElement,
	error(): unknown,
	one(event: string, listener: () => void): void,
	isInPictureInPicture(): boolean,
	controlBar: { removeChild(name: string): void },
};

let videoPlayer: VideoPlayerExports | null = null;

export function loadVideoPlayer(): Promise<VideoPlayerExports>
{
	return (Runtime.loadExtension('ui.video-player') as unknown as Promise<VideoPlayerExports>).then((exports) => {
		videoPlayer = exports;

		return exports;
	});
}

// Audio and Video load the player in their loadData(), but a subclass may override it
// and rely on ui.video-player loaded by the page, as the late BX.UI.VideoPlayer lookup allowed
export function getVideoPlayer(): VideoPlayerExports
{
	return (videoPlayer ?? Reflection.getClass('BX.UI.VideoPlayer')) as VideoPlayerExports;
}
