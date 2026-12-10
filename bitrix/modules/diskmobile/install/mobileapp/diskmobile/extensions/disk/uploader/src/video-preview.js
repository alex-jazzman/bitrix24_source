/**
 * @module disk/uploader/src/video-preview
 */
jn.define('disk/uploader/src/video-preview', (require, exports, module) => {
	const { Filesystem, Reader } = require('native/filesystem');
	const { feature } = require('native/feature');

	/**
	 * @param {DiskUploadTask} task
	 * @return {Promise<DiskUploadVideoPreviewPart>}
	 */
	const createVideoPreviewMiddleware = async (task) => {
		if (isVideo(task) && task.previewUrl)
		{
			const content = await getFileContent(task.previewUrl);
			const previewName = `preview_${task.name}.jpg`;
			const boundary = `DiskUploaderFormBoundary${task.taskId}`;

			return {
				headers: {
					'Content-Type': `multipart/form-data; boundary=${boundary}`,
				},
				data: `--${boundary}\r\n`
					+ `Content-Disposition: form-data; name="previewFile"; filename="${previewName}"\r\n`
					+ `Content-Type: image/jpeg\r\n\r\n${content}\r\n\r\n`
					+ `--${boundary}--`,
			};
		}

		return {};
	};

	/**
	 * @param {DiskUploadTask} task
	 * @return {boolean}
	 */
	const isVideo = (task) => {
		const type = (task.type ? String(task.type) : '').toLowerCase();

		return type === 'mp4' || type === 'mov';
	};

	/**
	 * @param {string} localUrl
	 * @return {Promise<string>}
	 */
	const getFileContent = async (localUrl) => {
		const file = await Filesystem.getFile(localUrl);

		return new Promise((resolve, reject) => {
			const reader = new Reader();
			let releaseEnabled = false;
			try
			{
				releaseEnabled = feature?.isFeatureEnabled?.('filesystem_reader_release') === true;
			}
			catch (error)
			{
				console.warn('DiskUploader: Reader release feature check failed');
			}

			let released = false;
			const releaseReader = () => {
				if (!releaseEnabled || released)
				{
					return;
				}

				released = true;
				if (typeof reader.release !== 'function')
				{
					console.warn('DiskUploader: Reader.release unavailable');

					return;
				}

				try
				{
					reader.release();
				}
				catch (error)
				{
					console.warn('DiskUploader: Reader.release failed');
				}
			};

			try
			{
				reader.on('loadEnd', (event) => {
					const previewFile = event.result;
					resolve(previewFile);
					releaseReader();
				});

				reader.on('error', () => {
					reject(new Error('DiskUploader.prepareVideoPreview: file read error'));
				});

				if (releaseEnabled)
				{
					reader.on('abort', releaseReader);
				}

				reader.readAsBinaryString(file);
			}
			catch (error)
			{
				releaseReader();
				throw error;
			}
		});
	};

	module.exports = { createVideoPreviewMiddleware };
});
