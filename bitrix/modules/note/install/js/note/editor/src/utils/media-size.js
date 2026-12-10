import { Event } from 'main.core';

const READ_VIDEO_SIZE_TIMEOUT_MS = 1000;

// Dimensions of a local video from its metadata; null when the browser cannot tell in time.
export function readVideoSize(
	file: File,
	timeoutMs: number = READ_VIDEO_SIZE_TIMEOUT_MS,
): Promise<{ width: number, height: number } | null>
{
	if (!(file instanceof Blob) || !URL.createObjectURL)
	{
		return Promise.resolve(null);
	}

	return new Promise((resolve) => {
		let url = null;
		try
		{
			url = URL.createObjectURL(file);
		}
		catch
		{
			resolve(null);

			return;
		}

		const video = document.createElement('video');
		let settled = false;
		let timer = null;
		const finish = (size) => {
			if (settled)
			{
				return;
			}
			settled = true;
			clearTimeout(timer);
			video.removeAttribute('src');
			URL.revokeObjectURL(url);
			resolve(size);
		};

		Event.bind(video, 'loadedmetadata', () => {
			const { videoWidth: width, videoHeight: height } = video;
			finish(width > 0 && height > 0 ? { width, height } : null);
		});
		Event.bind(video, 'error', () => finish(null));
		timer = setTimeout(() => finish(null), timeoutMs);

		video.preload = 'metadata';
		video.muted = true;
		video.src = url;
	});
}
