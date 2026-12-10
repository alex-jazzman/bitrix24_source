/**
 * @module files/entry
 */
jn.define('files/entry', (require, exports, module) => {
	const { Filesystem, Reader } = require('native/filesystem');
	const { feature } = require('native/feature');

	const FileError = function(code, mess) {
		this.code = code;
		this.mess = mess;
	};

	class FileEntry
	{
		constructor(nativeFile)
		{
			this.readOffset = 0;
			this.file = nativeFile;
			this.chunk = nativeFile.size;
			this.readMode = 'readAsBinaryString';
		}

		static toBXUrl(path)
		{
			return `bx${path}`;
		}

		getChunkSize()
		{
			return this.chunk && this.chunk < this.file.size
				? Math.round(this.chunk)
				: this.file.size;
		}

		getSize()
		{
			return this.file.size;
		}

		getType()
		{
			return this.file.type || this.getMimeType();
		}

		getMimeType()
		{
			return this.file.mimeType;
		}

		getName()
		{
			let name = this.file.name;
			let extension = '';
			if (this.file.extension)
			{
				return this.file.name;
			}

			extension = (this.file.localURL.match(/\.(\w+)$/gi) || []).pop();
			if (extension)
			{
				name = name.replaceAll(/\.(\w+)$/gi, extension);
			}

			return name;
		}

		getExtension()
		{
			if (this.file.extension)
			{
				return this.file.extension;
			}

			return (this.file.localURL.match(/\.(\w+)$/gi) || []).pop();
		}

		readNext()
		{
			return new Promise((resolve, reject) => {
				if (this.isEOF())
				{
					reject(new FileError(101));
				}
				else
				{
					const nextOffset = this.readOffset + this.chunk;
					const file = this.file.slice(this.readOffset, nextOffset);
					const mode = this.readMode || 'readAsText';

					if (file instanceof File)
					{
						const reader = new FileReader();
						reader.onloadend = (_) => {
							const content = reader.result;
							this.readOffset = nextOffset;
							resolve({ content, start: file.start, end: file.end });
						};

						reader.onerror = () => reject(new FileError(103, 'Error reading file'));
						reader[mode](file);

						return;
					}

					if (typeof Reader !== 'undefined')
					{
						const reader = new Reader();
						let releaseEnabled = false;
						try
						{
							releaseEnabled = feature?.isFeatureEnabled?.('filesystem_reader_release') === true;
						}
						catch
						{
							releaseEnabled = false;
						}

						let releaseReader;
						if (releaseEnabled)
						{
							let released = false;
							releaseReader = () => {
								if (released)
								{
									return;
								}

								released = true;
								if (typeof reader.release !== 'function')
								{
									console.warn('files/entry: Reader.release() unavailable');

									return;
								}

								try
								{
									reader.release();
								}
								catch
								{
									console.warn('files/entry: Reader.release() failed');
								}
							};
						}

						try
						{
							reader.on('load', (event) => {
								const content = event.result;
								this.readOffset = nextOffset;
								resolve({ content, start: file.start, end: file.end });
							});
							reader.on('error', () => {
								// eslint-disable-next-line prefer-promise-reject-errors -- Retain Reader for iOS GC.
								reject({ 'Error reading': reader });
							});
							if (releaseReader)
							{
								reader.on('loadEnd', releaseReader);
								reader.on('abort', releaseReader);
							}

							reader[mode](file);
						}
						catch (error)
						{
							releaseReader?.();

							throw error;
						}

						return;
					}

					reject(new FileError(102, 'Parameter \'file\' is not instance of \'File\''));
				}
			});
		}

		isEOF()
		{
			return (this.readOffset >= this.file.size);
		}

		reset()
		{
			this.readOffset = 0;
		}
	}

	/**
	 * @return {Promise}
	 */
	function getFile(path)
	{
		const filePath = path.includes('file://') ? path : `file://${path}`;

		return new Promise((resolve, reject) => {
			const fileHandler = (file) => {
				const fileEntry = new FileEntry(file);
				fileEntry.originalPath = filePath;
				resolve(fileEntry);
			};

			if (typeof Filesystem === 'object')
			{
				Filesystem.getFile(filePath)
					.then(fileHandler)
					.catch(() => reject(new FileError(100)));

				return;
			}

			window.resolveLocalFileSystemURL(filePath, (entry) => {
				if (entry.isFile)
				{
					entry.file(fileHandler);
				}
				else
				{
					reject(new FileError(100));
				}
			}, (err) => reject(err));
		});
	}

	module.exports = { getFile };
});
