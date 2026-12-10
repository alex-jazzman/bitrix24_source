/**
 * @module files/converter
 */
jn.define('files/converter', (require, exports, module) => {
	const { media } = require('native/media');
	const { feature } = require('native/feature');
	const { Type } = require('type');

	class FileConverter
	{
		/** @type {NonNullable<FileConverterOptions['converter']>} */
		#converter;
		/** @type {NonNullable<FileConverterOptions['feature']>} */
		#feature;
		/** @type {Map<string, FileConverterOperation>} */
		#operations = new Map();
		#progressListener = this.#handleProgress.bind(this);
		#isProgressSubscribed = false;

		/**
		 * @param {FileConverterOptions} [options]
		 */
		constructor({ converter = media.converter, feature: featureApi = feature } = {})
		{
			this.#converter = converter;
			this.#feature = featureApi;
			this.#converter.setListener((event, data) => {
				const operation = this.#removeOperation(data?.id);
				if (!operation)
				{
					return;
				}

				if (event === 'onSuccess')
				{
					const path = data.path;
					operation.resolve(path.includes('file://') ? path : `file://${path}`);
				}
				else
				{
					operation.reject();
				}
			});
		}

		/**
		 * @param {string} taskId
		 * @param {FileConverterResizeParams} params
		 * @param {(progress: FileConverterProgress) => void} [onProgress]
		 * @return {Promise<string>}
		 */
		resize(taskId, params, onProgress)
		{
			return new Promise((resolve, reject) => {
				const withProgress = params.isVideo && this.#feature.getVersion('media_converter_progress') >= 1;
				this.#operations.set(taskId, { withProgress, onProgress, resolve, reject });

				try
				{
					if (withProgress && !this.#isProgressSubscribed)
					{
						this.#isProgressSubscribed = true;
						this.#converter.on('CONVERTER_PROGRESS', this.#progressListener);
					}

					this.#converter.resize(taskId, params);
				}
				catch (error)
				{
					this.#removeOperation(taskId);
					reject(error);
				}
			});
		}

		/**
		 * @param {string} taskId
		 * @return {void}
		 */
		cancel(taskId)
		{
			this.#removeOperation(taskId);
			this.#converter.cancel(taskId);
		}

		/**
		 * @param {FileConverterProgress} progress
		 */
		#handleProgress(progress)
		{
			if (
				!Type.isStringFilled(progress?.id)
				|| !Type.isInteger(progress?.percent)
				|| progress.percent < 0
				|| progress.percent > 100
			)
			{
				return;
			}

			const operation = this.#operations.get(progress.id);
			if (operation?.withProgress)
			{
				operation.onProgress?.({ id: progress.id, percent: progress.percent });
			}
		}

		/**
		 * @param {string} taskId
		 * @return {FileConverterOperation | undefined}
		 */
		#removeOperation(taskId)
		{
			const operation = this.#operations.get(taskId);
			if (!operation)
			{
				return undefined;
			}

			this.#operations.delete(taskId);
			this.#unsubscribeFromProgressIfIdle();

			return operation;
		}

		#unsubscribeFromProgressIfIdle()
		{
			if (!this.#isProgressSubscribed)
			{
				return;
			}

			for (const operation of this.#operations.values())
			{
				if (operation.withProgress)
				{
					return;
				}
			}

			this.#isProgressSubscribed = false;
			this.#converter.off('CONVERTER_PROGRESS', this.#progressListener);
		}
	}

	module.exports = { FileConverter };
});
