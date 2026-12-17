/* eslint-disable */
type ThumbnailReadyHandler = (event: ThumbnailReadyEvent) => void;

type ThumbnailReadyEvent = {
	objectId: number;
	realObjectId: number;
	previewUrl: string;
	kind?: ThumbnailKind;
};

type ThumbnailKind = 'video' | 'document' | 'svg';

declare namespace BX.Disk.Thumbnail {
	/**
	 * Sends the first frame of a just uploaded video, so the file gets its thumbnail without waiting for
	 * the background conversion. Never throws: a failed frame leaves the file to the server.
	 */
	class VideoFrameSender {
		static send(file: File | Blob, fileName: string, fileId: number): Promise<boolean>;
	}

	class UfThumbnailReadyListener {
		static observe(root: HTMLElement): void;
	}

	class ThumbnailReadyListener {
		constructor(tag: string, handler: ThumbnailReadyHandler);
		start(): void;
		stop(): void;
	}
}
