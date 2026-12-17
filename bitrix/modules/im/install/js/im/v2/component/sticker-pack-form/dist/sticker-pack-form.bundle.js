/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, main_sidepanel, ui_sidepanel_layout, ui_system_input_vue, ui_vue3_components_button, im_v2_const, im_v2_lib_feature, im_v2_lib_logger, im_v2_lib_notifier, im_v2_lib_sticker, im_v2_provider_service_sticker, ui_vue3, ui_uploader_tileWidget, im_v2_component_sticker, main_core_events, ui_uploader_core, ui_vue3_components_richLoc, ui_iconSet_api_core, im_v2_lib_helpdesk) {
	'use strict';

	const StickerPackFormHeader = {
		name: 'StickerPackFormHeader',
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sticker-pack-form-header__container">
			<div class="bx-im-sticker-pack-form-header__image"></div>
			<div class="bx-im-sticker-pack-form-header__content">
				<div class="bx-im-sticker-pack-form-header__title">
					{{ loc('IM_STICKER_PACK_FORM_WELCOME_TITLE') }}
				</div>
				<div class="bx-im-sticker-pack-form-header__description">
					{{ loc('IM_STICKER_PACK_FORM_WELCOME_BODY') }}
				</div>
			</div>
		</div>
	`
	};

	const MIME_TYPES = {
		[im_v2_const.StickerType.image]: ['image/jpg', 'image/jpeg', 'image/png', 'image/webp'],
		[im_v2_const.StickerType.webm]: ['video/webm']
	};
	const WEBM_EXTENSION = '.webm';
	// EBML signature, the head of every webm container
	const EBML_SIGNATURE = [0x1A, 0x45, 0xDF, 0xA3];
	// the heads of the pictures the form takes: png, jpeg and webp. A byte of no value is a byte of any value
	const RASTER_SIGNATURES = [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], [0xFF, 0xD8, 0xFF], [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50]];
	// bytes of a kind the form does not take at all: neither a webm container nor a picture of the form
	const NO_KIND = 'none';
	// the kind a file was settled as, kept on the file the verdict belongs to
	const STICKER_FORMAT_PROPERTY = 'stickerFormat';

	// what is read of a file to name its kind, whatever the file weighs: the longest of the heads above
	const FILE_HEAD_LENGTH = 12;
	const WEBM_MIME_TYPE = 'video/webm';
	const WEBP_MIME_TYPE$1 = 'image/webp';

	/**
	 * What the form takes. The extension of an animation stands beside its MIME type: a system file picker
	 * hands a .webm over with a type of its own - an empty one, or the generic type of any bytes at all -
	 * and by the type alone such a file would be refused before the server ever saw it.
	 */
	const getStickerMimeTypes = withAnimatedStickers => {
		if (withAnimatedStickers) {
			return [...MIME_TYPES[im_v2_const.StickerType.image], ...MIME_TYPES[im_v2_const.StickerType.webm], WEBM_EXTENSION];
		}
		return [...MIME_TYPES[im_v2_const.StickerType.image]];
	};

	/**
	 * @return {?string} kind of sticker the file makes by its MIME type, null for a file that cannot be a sticker
	 */
	const getStickerFormat = mimeType => {
		const format = Object.keys(MIME_TYPES).find(stickerType => {
			return MIME_TYPES[stickerType].includes(mimeType);
		});
		return format ?? null;
	};

	/**
	 * The kind of a picked file: its MIME type decides while it names a kind, and the extension answers only
	 * for a type that names none. A file taken for an animation this way is not trusted for it - the frame
	 * drawn out of it is what tells a WEBM from a file merely named like one, and a file that gives no frame
	 * is refused the way an unreadable file is.
	 *
	 * @return {?string} kind of sticker the file makes, null for a file that cannot be a sticker
	 */
	const getFileStickerFormat = (mimeType, fileName) => {
		const formatByMimeType = getStickerFormat(mimeType);
		if (formatByMimeType !== null) {
			return formatByMimeType;
		}
		return hasWebmExtension(fileName) ? im_v2_const.StickerType.webm : null;
	};

	/**
	 * The kind of a picked file, settled for good. The type a picker gives a file and the extension of
	 * its name are one guess and not two: a browser reads the type off the extension, so a file renamed
	 * from one kind to the other is named the wrong kind by both at once - an animation uploaded with no
	 * frame and refused by the server for it, a picture handed to a player that cannot decode it and
	 * refused here as unreadable. So the file itself is asked: the head of a webm container names it
	 * outright, and every picture the form takes begins with a head of its own. Bytes of neither kind
	 * make no sticker whatever the name says - a video of another container under the name of a webm
	 * would be uploaded without a frame for a certain refusal of the server. The name answers only for
	 * bytes that were not read, and the server, which reads the whole of it, has the last word on that.
	 *
	 * The verdict is left on the file: the places that cannot wait for bytes take it from there instead
	 * of guessing anew.
	 *
	 * @return {Promise<?string>} kind of sticker the file makes, null for a file that cannot be a sticker
	 */
	const resolveFileStickerFormat = async file => {
		const namedFormat = getFileStickerFormat(file.getType(), file.getName());
		if (namedFormat === null) {
			return null;
		}
		const contentFormat = await getContentStickerFormat(file.getBinary());
		if (contentFormat === NO_KIND) {
			return null;
		}

		// bytes that never came name no kind, and a file is not sent down the wrong path for a few unread ones
		const format = contentFormat ?? namedFormat;
		file.setCustomData(STICKER_FORMAT_PROPERTY, format);
		return format;
	};

	/**
	 * The kind of a file the form already holds, told without opening it. A file that went through the
	 * filter carries the verdict of its read, and a file whose bytes never came is named by its type
	 * and extension - the only word left about it.
	 *
	 * @return {?string} kind of sticker the file makes, null for a file that cannot be a sticker
	 */
	const getKnownFileStickerFormat = file => {
		return file?.getCustomData(STICKER_FORMAT_PROPERTY) ?? getFileStickerFormat(file?.getType(), file?.getName());
	};
	const hasWebmExtension = fileName => {
		return main_core.Type.isStringFilled(fileName) && fileName.toLowerCase().endsWith(WEBM_EXTENSION);
	};
	const beginsWith = (head, signature) => {
		return signature.every((byte, index) => byte === null || head[index] === byte);
	};

	/**
	 * The kind the bytes of the file name: a webm container names itself in the four bytes it begins
	 * with, and every picture the form takes in a head of its own. Only the head is read, whatever the
	 * file weighs.
	 *
	 * @return {Promise<?string>} kind the content names, NO_KIND for bytes of a kind the form does not
	 *   take, null for content that was not read at all
	 */
	const getContentStickerFormat = async file => {
		if (!file) {
			return null;
		}
		try {
			const head = new Uint8Array(await file.slice(0, FILE_HEAD_LENGTH).arrayBuffer());
			if (beginsWith(head, EBML_SIGNATURE)) {
				return im_v2_const.StickerType.webm;
			}
			const isRaster = RASTER_SIGNATURES.some(signature => {
				return beginsWith(head, signature);
			});
			return isRaster ? im_v2_const.StickerType.image : NO_KIND;
		} catch {
			return null;
		}
	};

	const PreviewFrameErrorCode = Object.freeze({
		brokenFile: 'BROKEN_FILE',
		fileLimitExceeded: 'FILE_LIMIT_EXCEEDED',
		previewFailed: 'PREVIEW_FAILED',
		// the answer to nobody: the preparation was broken off, and the file it was for is gone with the form
		cancelled: 'CANCELLED'
	});
	class PreviewFrameError extends Error {
		constructor(code, reason = '') {
			const details = reason === '' ? '' : ` (${reason})`;
			super(`Animated sticker is rejected: ${code}${details}`);
			this.code = code;
		}
	}
	// A video element gives neither a ready nor an error event in some browsers,
	// so every wait on it is bounded: a stuck file must not stall the upload queue.
	const PREVIEW_TIMEOUT = 5000;
	// The visible stickers hold their players for as long as they are on screen, and nothing takes one
	// back on a timer: a preparation left behind every one of them has to give up rather than wait for
	// a scroll that may never come.
	const PLAYER_WAIT_TIMEOUT = 10000;
	/**
	 * The frame is a picture of a drawn sticker. Encoded in webp at a quality of 0.92 it keeps
	 * the drawing and its transparency while weighing about a tenth of a lossless one, and a
	 * lossless frame of such a sticker costs half a megabyte - as much as the whole upload
	 * channel takes.
	 *
	 * Two sides have to agree on webp for the frame to be sent in it. The portal proves a raster
	 * by decoding it, so a portal whose GD carries no webp decoder refuses such a frame whatever
	 * it holds - it says beforehand whether it reads the format, and a portal that does not is
	 * sent png. The browser is the other side: one that cannot encode webp answers png of its own
	 * accord, and the frame is named after the type it came back as rather than the type asked for.
	 *
	 * The weight decides the size of the frame: a frame in webp stays at the full size, a png one
	 * steps down the ladder until it fits the channel. The full ladder costs about 40 ms, so an
	 * unused step is cheaper than a frame the uploader refuses.
	 */
	const WEBP_MIME_TYPE = 'image/webp';
	const PNG_MIME_TYPE = 'image/png';
	const PREVIEW_QUALITY = 0.92;
	const PREVIEW_SCALES = [1, 0.75, 0.625, 0.5];

	/**
	 * Prepares an animated sticker for upload: checks the file against the limits and
	 * extracts its first frame, which becomes the static representation of the sticker.
	 *
	 * The signal breaks the preparation off where it stands: a closed form leaves behind files that
	 * would otherwise go on decoding video and encoding canvases with nobody left to take the frame.
	 *
	 * @throws PreviewFrameError with a code from PreviewFrameErrorCode
	 */
	const prepareAnimatedSticker = async (file, signal = null) => {
		if (signal?.aborted === true) {
			throw new PreviewFrameError(PreviewFrameErrorCode.cancelled, 'before the file was opened');
		}

		// weight alone rejects a file without opening it: an oversize video is never worth decoding
		if (file.size > im_v2_const.StickerFileLimit.webmMaxSize) {
			throw new PreviewFrameError(PreviewFrameErrorCode.fileLimitExceeded, `size ${file.size}`);
		}
		const frame = await readFirstFrame(asPlayableWebm(file), signal);
		return {
			file,
			previewFile: ui_uploader_core.createFileFromBlob(frame, buildPreviewName(file, frame))
		};
	};

	/**
	 * A player takes the kind of the media from the object url, and the url takes it from the blob: a file
	 * a system picker handed over with no type of its own would reach the player as bytes of no kind and be
	 * refused unread. Only the copy given to the player is retyped - the file the form sends stays as it is,
	 * and the server judges it by its content anyway.
	 */
	const asPlayableWebm = file => {
		return file.type === WEBM_MIME_TYPE ? file : new Blob([file], {
			type: WEBM_MIME_TYPE
		});
	};
	const exceedsAnimatedStickerLimits = (fileSize, metadata) => {
		const {
			webmMaxSize,
			webmMaxResolution,
			webmMaxDuration
		} = im_v2_const.StickerFileLimit;
		if (fileSize > webmMaxSize || Math.max(metadata.width, metadata.height) > webmMaxResolution) {
			return true;
		}

		// containers without a duration are left to the server, it reads the file itself
		return metadata.duration !== null && metadata.duration > webmMaxDuration;
	};

	/**
	 * Reads the very first frame from a single element: one file costs one media player, and
	 * the browser refuses to give more of them than it has. The player comes from the budget of
	 * the page rather than from beside it - a hidden element decodes with the very decoder a
	 * visible sticker plays with, so the form asks the scheduler for one as the stickers do, and
	 * the reading starts on the player it is given.
	 *
	 * No seeking is involved: a freshly loaded element already stands at position zero, and
	 * `loadeddata` means the frame of the current position is decoded and can be drawn.
	 *
	 * The limits are met on the metadata, before anything is drawn: the sides and the duration
	 * are known by then, and a file the limits refuse is not worth a decoded picture of its own.
	 */
	const readFirstFrame = (file, signal = null) => {
		return new Promise((resolve, reject) => {
			const video = document.createElement('video');
			const objectUrl = URL.createObjectURL(file);
			let metadata = null;
			let timeoutId = 0;
			let settled = false;
			let decoded = false;
			let stopWaitingForCancel = () => {};
			const fail = (reason, code = null) => {
				if (settled) {
					return;
				}
				settled = true;
				clearTimeout(timeoutId);
				stopWaitingForCancel();
				im_v2_component_sticker.playbackScheduler.release(player);
				releaseVideo(video, objectUrl);
				// a file readable up to its metadata is not a broken one, its frame just never came
				const readingCode = metadata === null ? PreviewFrameErrorCode.brokenFile : PreviewFrameErrorCode.previewFailed;
				reject(new PreviewFrameError(code ?? readingCode, reason));
			};
			const succeed = frame => {
				if (settled) {
					return;
				}
				settled = true;
				clearTimeout(timeoutId);
				stopWaitingForCancel();
				im_v2_component_sticker.playbackScheduler.release(player);
				releaseVideo(video, objectUrl);
				resolve(frame);
			};
			const waitFor = stage => {
				clearTimeout(timeoutId);
				timeoutId = setTimeout(() => fail(`timeout on ${stage}`), PREVIEW_TIMEOUT);
			};
			const waitForPlayer = () => {
				clearTimeout(timeoutId);
				timeoutId = setTimeout(() => fail('no player came for the preparation'), PLAYER_WAIT_TIMEOUT);
			};
			const startReading = () => {
				waitFor('load');
				video.src = objectUrl;
			};

			/**
			 * The player is gone and so is everything it had decoded, so the file is read again from
			 * the start once a player comes back. Past the decoded frame the element is let alone: the
			 * drawing is a short tail on it, and an element emptied in the middle of the ladder of
			 * scales would give an empty picture instead of the frame.
			 */
			const stopReading = () => {
				if (decoded) {
					return;
				}
				im_v2_component_sticker.releaseVideoElement(video);
				waitForPlayer();
			};
			const player = {
				onPlaybackGranted: () => startReading(),
				onPlaybackRevoked: () => stopReading()
			};
			if (signal) {
				// the player and its url go back on the spot: a cancelled preparation holds neither
				const cancel = () => fail('the preparation was cancelled', PreviewFrameErrorCode.cancelled);
				main_core.Event.bind(signal, 'abort', cancel);
				stopWaitingForCancel = () => main_core.Event.unbind(signal, 'abort', cancel);
			}
			main_core.Event.bind(video, 'loadedmetadata', () => {
				metadata = {
					width: video.videoWidth,
					height: video.videoHeight,
					duration: Number.isFinite(video.duration) ? video.duration * 1000 : null
				};
				if (exceedsAnimatedStickerLimits(file.size, metadata)) {
					fail(describeMetadata(metadata), PreviewFrameErrorCode.fileLimitExceeded);
				}
			});
			main_core.Event.bind(video, 'loadeddata', () => {
				decoded = true;
				// the data is here, so drawing gets a budget of its own instead of the leftovers
				waitFor('drawing');
				// a drawing refused by a limit names the limit; a drawing that broke down is the frame that never came
				drawFrame(video, signal).then(succeed).catch(error => fail(`drawing failed: ${error?.message ?? error}`, error instanceof PreviewFrameError ? error.code : null));
			});
			main_core.Event.bind(video, 'error', () => fail(describeMediaError(video)));
			video.preload = 'auto';
			// muted and inline is what lets the element decode without a user gesture
			video.muted = true;
			video.playsInline = true;
			main_core.Dom.style(video, 'display', 'none');
			// a detached element is what hangs the browsers, so it decodes inside the document
			document.body.append(video);

			// the five seconds of the reading are counted from the player, not from the queue for it
			if (im_v2_component_sticker.playbackScheduler.acquire(player, im_v2_const.PlaybackSurface.form)) {
				startReading();
				return;
			}
			waitForPlayer();
		});
	};

	/**
	 * Draws the decoded frame. The function is async on purpose: a throw from the canvas would
	 * otherwise escape the event listener it is called from and leave the caller waiting for a
	 * timeout instead of an answer.
	 */
	const drawFrame = async (video, signal) => {
		const {
			width,
			height
		} = getFrameSize(video.videoWidth, video.videoHeight);
		if (width === 0 || height === 0) {
			throw new Error(`empty frame size ${video.videoWidth}x${video.videoHeight}`);
		}
		return encodeWithinLimit(video, width, height, PREVIEW_SCALES, signal);
	};

	/**
	 * Encodes the frame at the largest scale it fits the upload channel in. A frame heavier than
	 * the channel takes is refused here rather than sent: the server would refuse it anyway, and
	 * the reason reaches the user only from this side.
	 */
	const encodeWithinLimit = async (video, width, height, scales, signal) => {
		// a step of the ladder is a canvas of its own: the walk stops where the preparation was broken off
		if (signal?.aborted === true) {
			throw new Error('the preparation was cancelled');
		}
		const [scale, ...smaller] = scales;
		const frame = await encodeFrame(video, Math.floor(width * scale), Math.floor(height * scale));
		if (frame.size <= im_v2_const.StickerFileLimit.previewMaxSize) {
			return frame;
		}
		if (smaller.length === 0) {
			throw new PreviewFrameError(PreviewFrameErrorCode.fileLimitExceeded, `the frame stays heavier than the uploader takes: ${frame.size}`);
		}
		return encodeWithinLimit(video, width, height, smaller, signal);
	};

	/** The format the portal reads. Asked of the server rather than guessed: only it knows its own decoders. */
	const getPreviewMimeType = () => {
		return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.stickerPreviewWebpSupported) ? WEBP_MIME_TYPE : PNG_MIME_TYPE;
	};
	const encodeFrame = (video, width, height) => {
		return new Promise((resolve, reject) => {
			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const context = canvas.getContext('2d');
			if (context === null) {
				reject(new Error('the browser gave no 2d context'));
				return;
			}

			// nothing is painted under the frame, so its transparency survives
			context.drawImage(video, 0, 0, width, height);
			canvas.toBlob(frame => frame === null ? reject(new Error('the frame gave no image')) : resolve(frame), getPreviewMimeType(), PREVIEW_QUALITY);
		});
	};
	const getFrameSize = (width, height) => {
		const limit = im_v2_const.StickerFileLimit.webmMaxResolution;
		// ratio is capped at 1: a sticker smaller than the limit is never blown up
		const ratio = Math.min(limit / width, limit / height, 1);
		return {
			width: Math.floor(width * ratio),
			height: Math.floor(height * ratio)
		};
	};

	// a browser without webp encoding silently answers png, so the name follows the bytes
	const buildPreviewName = (file, frame) => {
		// the frame is named by the type it came back as; the type asked for answers for a blob that has none
		const extension = ui_uploader_core.getExtensionFromType(frame.type) || ui_uploader_core.getExtensionFromType(getPreviewMimeType());
		return `${ui_uploader_core.getFilenameWithoutExtension(file.name)}.${extension}`;
	};
	const describeMediaError = video => {
		const error = video.error;
		return error === null ? 'the element reported an error' : `media error ${error.code}: ${error.message}`;
	};
	const describeMetadata = metadata => {
		return `${metadata.width}x${metadata.height}, duration ${metadata.duration}`;
	};
	const releaseVideo = (video, objectUrl) => {
		im_v2_component_sticker.releaseVideoElement(video);
		video.remove();
		URL.revokeObjectURL(objectUrl);
	};

	/**
	 * A file over the limits is refused with the very text the server refusal gets: the same file
	 * meets the same limits either way, so both sides name them from one source. Every other way
	 * of failing here - a file that would not open, a frame that never came - means the same to
	 * its owner and is told by the phrase of a file that could not be read.
	 */
	const getAnimatedRejectReason = errorCode => {
		if (errorCode === PreviewFrameErrorCode.fileLimitExceeded) {
			return im_v2_lib_sticker.getFileLimitMessage(im_v2_const.StickerType.webm);
		}
		return im_v2_lib_sticker.getUnreadableFileMessage();
	};

	/**
	 * Preparing an animation decodes it in a hidden player and draws its frame on a canvas, and the
	 * files reach the filter all at once: a file the user picked is loaded within the same tick, so
	 * nothing above holds the fifty the widget takes apart. Two at a time keep the form responsive
	 * while the rest wait their turn.
	 */
	const MAX_PARALLEL_PREPARATIONS = 2;
	class UploaderFilter extends ui_uploader_core.Filter {
		#withAnimatedStickers;
		#onPreviewReady;
		#preparationsInProgress = 0;
		#preparationsWaiting = [];
		#cancellation = new AbortController();
		#isDestroyed = false;
		constructor(uploader, filterOptions) {
			super(uploader, filterOptions);
			this.#withAnimatedStickers = filterOptions.withAnimatedStickers === true;
			this.#onPreviewReady = filterOptions.onPreviewReady;
			uploader?.subscribe(ui_uploader_core.UploaderEvent.DESTROY, () => this.#onUploaderDestroy());
		}

		/**
		 * The form is closed: the files it still held are not prepared any more. The one being prepared
		 * gives its player back at once, and the ones waiting for a slot are let go untouched - fifty
		 * files at two slots and five seconds of waiting each would go on decoding for minutes after
		 * the uploader that asked for them is gone.
		 */
		#onUploaderDestroy() {
			this.#isDestroyed = true;
			this.#cancellation.abort();
			const waiting = this.#preparationsWaiting;
			this.#preparationsWaiting = [];
			this.#preparationsInProgress = 0;
			waiting.forEach(resume => resume());
		}

		// every file is judged by the rules of its own kind, whatever the rest of the pack is made of
		async apply(file) {
			// the one place the kind of a file is settled: the rest of the form goes by the answer left here
			const format = await resolveFileStickerFormat(file);

			// bytes of neither kind the form takes make no sticker, whatever the name and the type say of
			// them: sent, they would be refused by the server for what they are, only later and without a frame
			if (format === null) {
				throw new ui_uploader_core.UploaderError('UPLOADING_ERROR', im_v2_lib_sticker.getUploadErrorMessage(im_v2_const.ErrorCode.sticker.wrongFileFormat));
			}
			if (format === im_v2_const.StickerType.webm) {
				// the kind of a file is settled by its content here, so the availability of animations is
				// met here too. Most of what would reach this line is stopped above: ui.uploader.core takes
				// apart every file whose name carries a picture extension and refuses the one whose bytes
				// are of another kind. It goes by the extension alone, though, so an animation the picker
				// gave a picture type to under a name of any other extension walks past it - and without
				// this it would be prepared and uploaded only to be refused by the server
				if (!this.#withAnimatedStickers) {
					throw new ui_uploader_core.UploaderError('UPLOADING_ERROR', im_v2_lib_sticker.getUploadErrorMessage(im_v2_const.ErrorCode.sticker.wrongFileFormat));
				}
				await this.#prepareAnimated(file);
			}
			// animation belongs to webm here, and a webp carrying one breaks no limit of a picture: it is
			// refused for what it is, by the very text the server refusal of such a file is told with
			else if (file.getType() === WEBP_MIME_TYPE$1 && file.isAnimated()) {
				throw new ui_uploader_core.UploaderError('UPLOADING_ERROR', im_v2_lib_sticker.getUploadErrorMessage(im_v2_const.ErrorCode.sticker.wrongFileFormat));
			} else if (!this.#isValid(file)) {
				throw new ui_uploader_core.UploaderError('UPLOADING_ERROR', im_v2_lib_sticker.getFileLimitMessage(im_v2_const.StickerType.image));
			}
		}
		async #prepareAnimated(file) {
			// the form went away while the kind of the file was being settled: it never queues for a slot
			if (this.#isDestroyed) {
				return;
			}
			await this.#takePreparationSlot();
			try {
				// the form went away while the file waited its turn: no player is made for it at all
				if (this.#isDestroyed) {
					return;
				}
				await prepareAnimatedSticker(file.getBinary(), this.#cancellation.signal).then(({
					previewFile
				}) => {
					// the tile shows the very frame the pack will get; ui makes none of its own in Safari
					file.setClientPreview(previewFile);
					this.#onPreviewReady(file, previewFile);
				}, error => {
					// a preparation the closing of the form broke off is a refusal told to nobody
					if (this.#isDestroyed) {
						return;
					}
					throw new ui_uploader_core.UploaderError('UPLOADING_ERROR', getAnimatedRejectReason(error.code));
				});
			} finally {
				this.#releasePreparationSlot();
			}
		}
		#takePreparationSlot() {
			if (this.#preparationsInProgress < MAX_PARALLEL_PREPARATIONS) {
				this.#preparationsInProgress += 1;
				return Promise.resolve();
			}
			return new Promise(resolve => {
				this.#preparationsWaiting.push(resolve);
			});
		}

		// the slot is handed over rather than given back: a file that waited for it starts on the spot
		#releasePreparationSlot() {
			// the queue is gone with the form, and the count of the slots along with it
			if (this.#isDestroyed) {
				return;
			}
			const next = this.#preparationsWaiting.shift();
			if (next) {
				next();
				return;
			}
			this.#preparationsInProgress -= 1;
		}

		/**
		 * A picture is held to the limits of a picture, whatever of the raster kinds it is: the server
		 * weighs and measures webp, png and jpeg alike, so a file stopped here is one the server would
		 * refuse anyway - and stopped here it is refused by the very text that refusal is told with,
		 * before a byte of it is sent. Animation is no limit of a picture and is settled before this.
		 */
		#isValid(file) {
			const isAllowedSize = file.getSize() <= im_v2_const.StickerFileLimit.imageMaxSize;
			const isAllowedResolution = file.getWidth() <= im_v2_const.StickerFileLimit.imageMaxResolution && file.getHeight() <= im_v2_const.StickerFileLimit.imageMaxResolution;
			return isAllowedSize && isAllowedResolution;
		}
	}

	const CONTROLLER_ACTION = 'im.v2.controller.sticker.stickerUploader';
	const MAX_FILES_COUNT = 50;
	const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
	/**
	 * The option holds back the loading of the files, not their preparation: a file the user picked is
	 * loaded within the same tick, and what the option spaces out is the previews ui.uploader.core makes
	 * of the pictures itself. The burst of preparations is held back by the filter of its own.
	 */
	const MAX_PARALLEL_LOADS = 2;
	// webp is what the frame is encoded in; png stays for browsers that cannot encode webp
	const PREVIEW_FILE_TYPES = ['image/webp', 'image/png'];
	const STICKER_FILE_ID = 'stickerFileId';
	const UPLOAD_SIGNATURE_SEPARATOR = '.';

	/**
	 * The upload is identified by the guid of its file. The client holds the signed token the
	 * uploader gave it - the guid followed by a signature - while the server names a refused file
	 * by the guid alone, so both sides are cut down to it before they are compared.
	 */
	const getUploadGuid = uuid => {
		return main_core.Type.isStringFilled(uuid) ? uuid.split(UPLOAD_SIGNATURE_SEPARATOR)[0] : null;
	};

	/**
	 * What the form learns after every change: the stickers the pack is made of, and whether any file
	 * is still on its way to the server.
	 */

	class Uploader extends main_core_events.EventEmitter {
		// insertion order is the order of the stickers in the pack
		#stickers = new Map();
		/**
		 * The stickers a save took to the server, by the id of their file. The server answers for their
		 * uploads from here on: until it does, nothing on this side drops them, or the pack could be written
		 * over uploads that are gone. What the save did not take comes back through takeBackStickers(), what
		 * it took leaves through acceptStickers().
		 */
		#lentStickerIds = new Set();
		#fileUploader = null;
		#previewUploader = null;
		#withAnimatedStickers;
		static UPLOAD_EVENT = 'uploadedFiles';
		static UPLOAD_ERROR_EVENT = 'uploadError';
		constructor({
			withAnimatedStickers = false
		} = {}) {
			super();
			this.setEventNamespace('BX.Messenger.v2.Textarea.StickersUploader');
			this.#withAnimatedStickers = withAnimatedStickers;
		}
		getOptions() {
			return {
				controller: CONTROLLER_ACTION,
				multiple: true,
				maxFileCount: MAX_FILES_COUNT,
				maxParallelLoads: MAX_PARALLEL_LOADS,
				autoUpload: true,
				maxFileSize: MAX_FILE_SIZE,
				acceptedFileTypes: this.#getAcceptedFileTypes(),
				// the server judges a sticker by its content, so it has to receive the bytes itself
				serverOptions: {
					presignedChunkUpload: false
				},
				events: {
					[ui_uploader_core.UploaderEvent.FILE_ADD_START]: event => this.#addSticker(event.getData().file, event.getTarget()),
					[ui_uploader_core.UploaderEvent.FILE_COMPLETE]: event => this.#completeSticker(event.getData().file),
					[ui_uploader_core.UploaderEvent.FILE_REMOVE]: event => this.#removeSticker(event.getData().file),
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: event => this.#failSticker(event.getData())
				},
				filters: [{
					type: ui_uploader_core.FilterType.PREPARATION,
					filter: UploaderFilter,
					options: {
						withAnimatedStickers: this.#withAnimatedStickers,
						onPreviewReady: (file, previewFile) => this.#addPreview(file, previewFile)
					}
				}]
			};
		}
		destroy() {
			this.#previewUploader?.destroy();
			this.#previewUploader = null;
			// the widget owns this one and destroys it itself
			this.#fileUploader = null;
			this.#stickers.clear();
			this.#lentStickerIds.clear();
		}

		/**
		 * The server judges the uploads one by one and names the file of every refusal that belongs
		 * to one. Such a file keeps its tile, and the tile is marked with the refusal the same way a
		 * file the uploader itself stopped is - it is the only place the user sees which of the files
		 * the pack would not take - but the file leaves the pack: it has been uploaded and judged
		 * already, and sending it a second time would earn the same refusal.
		 *
		 * The reason is told from here too: the limits differ by kind of file, and this is the only
		 * side that knows which file the server named. A refusal about the pack as a whole names no
		 * file and is told about elsewhere.
		 *
		 * The answer of the server may close the form together with the tiles, and the notification is
		 * all that stays of the refusal then: it names the file, so the reason is not left without one.
		 */
		refuseStickers(refusals) {
			refusals.forEach(refusal => {
				if (!im_v2_lib_sticker.isFileRefusal(refusal)) {
					return;
				}
				const sticker = this.#findByUuid(refusal.customData.uuid);
				const reason = this.#getRefusalReason(refusal.code, sticker);
				this.#emitError(sticker ? this.#nameFileInReason(sticker, reason) : reason);
				if (sticker) {
					this.#markRefused(sticker, refusal.code, reason);
				}
			});
			this.#emitStickers();
		}

		/**
		 * The files the server took are in the pack, and the form has nothing left to do with them: their
		 * tiles leave the form, so that a save after a refused name sends the files that are still here and
		 * not the ones the pack already holds. The server is asked for nothing about them - the uploads
		 * became the files of the pack, and there is no upload left to drop.
		 */
		acceptStickers(uuids) {
			uuids.forEach(uuid => {
				const sticker = this.#findByUuid(uuid);
				if (!sticker) {
					return;
				}
				this.#lentStickerIds.delete(sticker.file.getId());
				this.#leaveWithoutAWord(sticker);
			});
			this.#holdQuotaForRefused();
			this.#emitStickers();
		}

		/**
		 * A save takes the uploads of these stickers to the server, and the server answers for them from
		 * here on. The save names either half of a pair, and both halves belong to the same sticker.
		 */
		lendStickers(uuids) {
			uuids.forEach(uuid => {
				const sticker = this.#findByUuid(uuid);
				if (sticker) {
					this.#lentStickerIds.add(sticker.file.getId());
				}
			});
		}

		/**
		 * The save has answered: the stickers it did not take are the form's again, and leave the way any
		 * sticker of the form does. The ones it took leave through acceptStickers().
		 */
		takeBackStickers(uuids) {
			uuids.forEach(uuid => {
				const sticker = this.#findByUuid(uuid);
				if (sticker) {
					this.#lentStickerIds.delete(sticker.file.getId());
				}
			});
		}

		/**
		 * The form goes while a save is out with the uploads of some of its stickers. The widget drops
		 * every upload it still holds from the server when it goes, and these must not be among them: the
		 * server is writing them into the pack. They leave the widget with no word to the server, the way
		 * the accepted ones do, and the server answers for them.
		 */
		detachLentStickers() {
			this.#lentStickerIds.forEach(fileId => {
				const sticker = this.#stickers.get(fileId);
				if (sticker) {
					this.#leaveWithoutAWord(sticker);
				}
			});
			this.#lentStickerIds.clear();
		}
		#leaveWithoutAWord(sticker) {
			// the record goes first: the removal of the tile reports back, and the report must find no upload to drop
			this.#stickers.delete(sticker.file.getId());
			sticker.previewFile?.remove({
				removeFromServer: false
			});
			sticker.file.remove({
				removeFromServer: false
			});
		}
		#nameFileInReason(sticker, reason) {
			return main_core.Loc.getMessage('IM_STICKER_PACK_FORM_FILE_REFUSED', {
				'#FILE_NAME#': sticker.fileName,
				'#REASON#': reason
			});
		}

		// a file the form no longer holds tells no kind, and limits of the wrong kind are worse than none
		#getRefusalReason(errorCode, sticker) {
			const stickerType = getKnownFileStickerFormat(sticker?.file);
			return im_v2_lib_sticker.getUploadErrorMessage(errorCode, stickerType) ?? main_core.Loc.getMessage('IM_STICKER_PACK_FORM_UPLOADING_ERROR');
		}
		#getAcceptedFileTypes() {
			return getStickerMimeTypes(this.#withAnimatedStickers);
		}

		// the widget owns the uploader, and the events it sends are the only way from here to the quota it keeps
		#addSticker(file, fileUploader) {
			this.#fileUploader ??= fileUploader;
			this.#stickers.set(file.getId(), {
				file,
				fileName: file.getName(),
				uuid: null,
				previewFile: null,
				previewUuid: null,
				isRefused: false
			});

			// the pack has not changed yet, but the form has something to wait for now
			this.#emitStickers();
		}
		#completeSticker(file) {
			const sticker = this.#stickers.get(file.getId());
			if (!sticker) {
				return;
			}

			// the tile shows the name the user picked the file under, not the one the server stored it under
			file.setName(sticker.fileName);
			if (!file.getServerFileId()) {
				return;
			}
			sticker.uuid = file.getServerFileId();
			// the frame may be refused while the file is still on its way, and only now there is an upload to drop
			if (sticker.isRefused) {
				this.#dropUpload(sticker);
				return;
			}
			this.#emitStickers();
		}
		#removeSticker(file) {
			this.#dropPreview(file.getId());
			this.#stickers.delete(file.getId());
			this.#holdQuotaForRefused();
			this.#emitStickers();
		}

		// the reason is told outside as well: the tile of ui shows it under the pointer only
		#failSticker({
			file,
			error
		}) {
			this.#emitError(error?.getMessage() || main_core.Loc.getMessage('IM_STICKER_PACK_FORM_UPLOADING_ERROR'));
			this.#refuse(file);
		}

		/**
		 * The uploader has marked the tile itself by the time it tells of a refusal of its own, so the
		 * file is only taken out of the pack here.
		 */
		#refuse(file) {
			this.#refuseSticker(file.getId());
			this.#emitStickers();
		}

		/**
		 * The tile of the widget draws the errors of its file, and a refusal the uploader knows nothing
		 * about - the answer of the server, a frame that never reached it - is put there from here: an
		 * unmarked tile of an uploaded file looks accepted.
		 */
		#markRefused(sticker, errorCode, reason) {
			sticker.file.addError(new ui_uploader_core.UploaderError(errorCode, reason));
			this.#refuseSticker(sticker.file.getId());
		}

		/**
		 * One answer to every refusal of a file: the tile stays - it is the only place the user sees
		 * which of the files the pack would not take - and the file leaves the pack, because a file
		 * judged once would earn the same refusal a second time.
		 */
		#refuseSticker(fileId) {
			// the frame goes with it: left alone it would stay on the server for good
			this.#dropPreview(fileId);
			const sticker = this.#stickers.get(fileId);
			if (sticker) {
				sticker.isRefused = true;
				this.#dropUpload(sticker);
			}
			this.#holdQuotaForRefused();
		}

		/**
		 * A file the pack refused is never named to the server again, so nothing on that side would ever
		 * remove it: the server is asked to drop it from here, the way the widget asks on a removed tile.
		 * The tile itself stays in the widget with the reason, so the widget is not the one to ask.
		 */
		#dropUpload(sticker) {
			// a file that never reached the server has nothing to drop there
			if (sticker.uuid === null) {
				return;
			}
			this.#fileUploader?.getServer().createRemoveController()?.remove(sticker.file);
		}

		/**
		 * The tile of a refused file stays, and the uploader counts every file it still holds against the
		 * limit: fifty refusals in a row would leave the user unable to pick a replacement until every tile
		 * is cleared by hand. The refused ones are kept out of the count instead - the limit is the fifty
		 * files a pack takes, not fifty attempts at them.
		 */
		#holdQuotaForRefused() {
			const refused = [...this.#stickers.values()].filter(sticker => sticker.isRefused).length;
			this.#fileUploader?.setMaxFileCount(MAX_FILES_COUNT + refused);
		}

		// the pair lives and dies together
		#dropPreview(fileId) {
			const sticker = this.#stickers.get(fileId);
			if (!sticker?.previewFile) {
				return;
			}
			this.#previewUploader.removeFile(sticker.previewFile);
			sticker.previewFile = null;
		}

		/**
		 * The frame goes to an uploader of its own: the widget shows a tile for every file of
		 * its uploader, and the user has added one sticker, not two files.
		 *
		 * Taking the frame takes seconds, and the file can leave the form meanwhile: a frame queued
		 * for a file that is gone would reach the server with nothing left to remove it by.
		 */
		#addPreview(file, previewFile) {
			const sticker = this.#stickers.get(file.getId());
			if (!sticker) {
				return;
			}
			sticker.previewFile = this.#getPreviewUploader().addFile(previewFile);
			sticker.previewFile.setCustomData(STICKER_FILE_ID, file.getId());
		}
		#completePreview(previewFile) {
			const sticker = this.#stickers.get(previewFile.getCustomData(STICKER_FILE_ID));
			if (!sticker) {
				return;
			}
			sticker.previewUuid = previewFile.getServerFileId();
			this.#emitStickers();
		}

		/**
		 * A frame has no tile of its own, and a sticker without the frame never becomes ready: left
		 * alone it would keep the form waiting forever, so the pair leaves the pack. The tile of the
		 * sticker stays and carries the refusal, as it does for a refusal of any other kind.
		 */
		#failPreview({
			file
		}) {
			const reason = im_v2_lib_sticker.getUnreadableFileMessage();
			this.#emitError(reason);
			const sticker = this.#stickers.get(file?.getCustomData(STICKER_FILE_ID));
			if (!sticker) {
				return;
			}

			// the same code the server refuses a sticker whose frame never came with
			this.#markRefused(sticker, im_v2_const.ErrorCode.sticker.previewRequired, reason);
			this.#emitStickers();
		}

		// the server names either half of the pair, and both of them belong to the same sticker
		#findByUuid(uuid) {
			const guid = getUploadGuid(uuid);
			if (guid === null) {
				return undefined;
			}
			return [...this.#stickers.values()].find(sticker => {
				return getUploadGuid(sticker.uuid) === guid || getUploadGuid(sticker.previewUuid) === guid;
			});
		}
		#getPreviewUploader() {
			this.#previewUploader ??= new ui_uploader_core.Uploader({
				controller: CONTROLLER_ACTION,
				multiple: true,
				autoUpload: true,
				maxFileSize: MAX_FILE_SIZE,
				acceptedFileTypes: PREVIEW_FILE_TYPES,
				serverOptions: {
					presignedChunkUpload: false
				},
				events: {
					[ui_uploader_core.UploaderEvent.FILE_COMPLETE]: event => this.#completePreview(event.getData().file),
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: event => this.#failPreview(event.getData())
				}
			});
			return this.#previewUploader;
		}
		#emitStickers() {
			const stickers = [...this.#stickers.values()];
			const state = {
				stickers: stickers.filter(sticker => this.#isReady(sticker)).map(({
					uuid,
					previewUuid
				}) => ({
					uuid,
					previewUuid
				})),
				// a file still on its way is in no pack yet: saving now would leave it out silently
				isUploading: stickers.some(sticker => this.#isUploading(sticker))
			};
			this.emit(Uploader.UPLOAD_EVENT, state);
		}
		#emitError(message) {
			this.emit(Uploader.UPLOAD_ERROR_EVENT, {
				message
			});
		}

		// an animated sticker without its frame is refused by the server, so it waits for the pair
		#isReady(sticker) {
			if (sticker.isRefused || sticker.uuid === null) {
				return false;
			}
			return sticker.previewFile === null || sticker.previewUuid !== null;
		}
		#isUploading(sticker) {
			return !sticker.isRefused && !this.#isReady(sticker);
		}
	}

	const BYTES_IN_KILOBYTE = 1024;
	const MILLISECONDS_IN_SECOND = 1000;

	// @vue/component
	const UploadButton = {
		name: 'UploadButton',
		components: {
			UiButton: ui_vue3_components_button.Button,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		inject: ['uploader', 'withAnimatedStickers'],
		computed: {
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			OutlineIcons: () => ui_iconSet_api_core.Outline,
			// only the text that speaks of an animation is given its numbers
			description() {
				if (!this.withAnimatedStickers) {
					return main_core.Loc.getMessage('IM_STICKER_PACK_FORM_DESCRIPTION');
				}

				// the same limits in the same whole units the refusal names them with, or the two
				// texts would disagree about what the form takes
				return main_core.Loc.getMessage('IM_STICKER_PACK_FORM_DESCRIPTION_ALL', {
					'#SIZE#': Math.floor(im_v2_const.StickerFileLimit.webmMaxSize / BYTES_IN_KILOBYTE),
					'#RESOLUTION#': im_v2_const.StickerFileLimit.webmMaxResolution,
					'#DURATION#': Math.floor(im_v2_const.StickerFileLimit.webmMaxDuration / MILLISECONDS_IN_SECOND),
					'#FRAME_RATE#': im_v2_const.StickerFileLimit.webmMaxFrameRate
				});
			}
		},
		mounted() {
			this.uploader.assignBrowse(this.$refs.fileInput);
		},
		methods: {
			onUploadClick() {
				this.$refs.fileInput.click();
			},
			onHelpdeskLinkClick() {
				im_v2_lib_helpdesk.openHelpdeskArticle('26987270');
			},
			loc(phraseCode) {
				return main_core.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-sticker-pack-form-upload-button__container">
			<div class="bx-im-sticker-pack-form-upload-button__button">
				<UiButton
					:size="ButtonSize.MEDIUM"
					:leftIcon="OutlineIcons.PLUS_L"
					:text="loc('IM_STICKER_PACK_FORM_ADD_FILES_BUTTON')"
					@click="onUploadClick"
				/>
				<!--
					assignBrowse is given a real input on purpose: for any other element the
					uploader builds an input of its own and never unbinds it, so a file picked
					after the form is gone reaches an uploader that no longer exists
				-->
				<input
					type="file"
					class="bx-im-sticker-pack-form-upload-button__file-input"
					ref="fileInput"
				/>
			</div>
			<div class="bx-im-sticker-pack-form-upload-button__description">
				<RichLoc
					:text="description"
					placeholder="[url]"
				>
					<template #url="{ text }">
						<span 
							class="bx-im-sticker-pack-form-upload-button__description-link" 
							@click="onHelpdeskLinkClick"
						>
							{{ text }}
						</span>
					</template>
				</RichLoc>
			</div>
		</div>
	`
	};

	const TILE_SELECTOR = '.ui-tile-uploader-item';
	// the frame of the tile is the box the animation covers, and the only positioned box of its size
	const FRAME_SELECTOR = '.ui-tile-uploader-item-image';

	/**
	 * Plays an animated sticker on the tile of the form, so the file is seen the way it will look in
	 * the pack. The tile itself belongs to the widget of ui: the only place a component of ours can be
	 * given a tile to work with is the extra action, which lives in a corner of it, so the playing
	 * layer is teleported from there onto the frame of the tile and the frame stays underneath.
	 *
	 * The extra action appears once the file is uploaded, and so does the animation - at the same
	 * moment the widget lifts the dimming of an unfinished upload, in one visible change of the tile.
	 */
	// @vue/component
	const TileAnimation = {
		name: 'TileAnimation',
		components: {
			AnimatedSticker: im_v2_component_sticker.AnimatedSticker
		},
		inject: ['uploader', 'stickersObserver'],
		props: {
			/** @type TileWidgetItem */
			item: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				frameNode: null,
				sourceUri: '',
				visible: false,
				failed: false
			};
		},
		computed: {
			PlaybackSurface: () => im_v2_const.PlaybackSurface,
			// the kind is asked of the file rather than of the tile: the file carries what it was taken as
			isAnimated() {
				return getKnownFileStickerFormat(this.uploader.getFile(this.item.id)) === im_v2_const.StickerType.webm;
			},
			isPlaying() {
				return this.frameNode !== null && this.visible && !this.failed;
			}
		},
		created() {
			this.tile = null;
		},
		mounted() {
			if (!this.isAnimated) {
				return;
			}
			const tile = this.$el.closest(TILE_SELECTOR);
			const frameNode = tile?.querySelector(FRAME_SELECTOR);
			// the file is gone by now if the tile was removed while the frame was being prepared
			const binary = this.uploader.getFile(this.item.id)?.getBinary();
			if (!frameNode || !binary) {
				return;
			}
			this.tile = tile;
			this.frameNode = frameNode;
			this.sourceUri = URL.createObjectURL(binary);
			this.stickersObserver.observe(tile, this.setVisible);
		},
		beforeUnmount() {
			if (this.tile) {
				this.stickersObserver.unobserve(this.tile);
				this.tile = null;
			}
			if (this.sourceUri !== '') {
				URL.revokeObjectURL(this.sourceUri);
				this.sourceUri = '';
			}
		},
		methods: {
			setVisible(isVisible) {
				this.visible = isVisible;
			},
			// the tile keeps its frame on its own, so a file the browser refuses just stays a picture
			onPlaybackFailed() {
				this.failed = true;
			}
		},
		template: `
		<span class="bx-im-sticker-pack-form-tile-animation">
			<Teleport v-if="isPlaying" :to="frameNode">
				<span
					class="bx-im-sticker-pack-form-tile-animation__layer"
					data-testid="im-sticker-pack-form-tile-animation-layer"
				>
					<AnimatedSticker
						:uri="sourceUri"
						:frameUri="item.previewUrl"
						:surface="PlaybackSurface.form"
						@playbackFailed="onPlaybackFailed"
					/>
				</span>
			</Teleport>
		</span>
	`
	};

	const UploaderWidgetOptions = {
		readonly: false,
		hideDropArea: false,
		slots: {
			[ui_uploader_tileWidget.TileWidgetSlot.BEFORE_DROP_AREA]: ui_vue3.markRaw(UploadButton),
			[ui_uploader_tileWidget.TileWidgetSlot.ITEM_EXTRA_ACTION]: ui_vue3.markRaw(TileAnimation)
		}
	};
	const UploaderWidget = {
		name: 'UploaderWidget',
		components: {
			TileWidgetComponent: ui_uploader_tileWidget.TileWidgetComponent
		},
		props: {
			withAnimatedStickers: {
				type: Boolean,
				default: false
			},
			/** The pack is being saved: the tiles stay as they are until the server has answered for them */
			isSaving: {
				type: Boolean,
				default: false
			}
		},
		emits: ['uploadedStickers'],
		/**
		 * One observer for all the tiles: the form takes up to fifty files, most of them out of sight
		 * in the slider, and every playing tile is a media player the browser gives out in a limited
		 * number - the more so as the video preview of ui leaks one on every file it looks at.
		 */
		provide() {
			this.stickersObserver = new im_v2_component_sticker.VisibleStickersObserver();
			return {
				stickersObserver: this.stickersObserver
			};
		},
		data() {
			// the widget reads its options as they change, so they belong to this very form
			return {
				widgetOptions: {
					...UploaderWidgetOptions
				}
			};
		},
		computed: {
			uploaderOptions() {
				return this.uploader.getOptions();
			}
		},
		watch: {
			/**
			 * A tile removed while the save is out would drop an upload the server is writing into the
			 * pack, so the tiles keep still until the answer comes.
			 */
			isSaving(isSaving) {
				this.widgetOptions.readonly = isSaving;
			}
		},
		created() {
			this.uploader = new Uploader({
				withAnimatedStickers: this.withAnimatedStickers
			});
			this.uploader.subscribe(Uploader.UPLOAD_EVENT, event => {
				const state = event.getData();
				this.$emit('uploadedStickers', state);
			});
			// the uploader itself must not know about the notifier: it would drag the application core
			this.uploader.subscribe(Uploader.UPLOAD_ERROR_EVENT, event => {
				im_v2_lib_notifier.Notifier.sticker.onUploadError(event.getData().message);
			});
		},
		beforeUnmount() {
			// the widget of ui drops every upload it holds when it goes; the ones a save is out with are the server's
			this.uploader.detachLentStickers();
		},
		unmounted() {
			this.stickersObserver.destroy();
			this.uploader.destroy();
		},
		methods: {
			// the form learns the refusals from the server, the uploader knows the file behind every uuid
			refuseStickers(refusals) {
				this.uploader.refuseStickers(refusals);
			},
			// the files the server took leave the form: they are in the pack now
			acceptStickers(uuids) {
				this.uploader.acceptStickers(uuids);
			},
			// the files a save sends are the server's until it answers for them
			lendStickers(uuids) {
				this.uploader.lendStickers(uuids);
			},
			takeBackStickers(uuids) {
				this.uploader.takeBackStickers(uuids);
			}
		},
		template: `
		<TileWidgetComponent
			:uploaderOptions="uploaderOptions"
			:widgetOptions="widgetOptions"
		/>
	`
	};

	const SLIDER_ID = 'im:sticker-pack-form';
	const SLIDER_WIDTH = 700;

	// @vue/component
	const StickerPackForm = {
		name: 'StickerPackForm',
		components: {
			BInput: ui_system_input_vue.BInput,
			UiButton: ui_vue3_components_button.Button,
			StickerPackFormHeader,
			UploaderWidget
		},
		props: {
			pack: {
				/** @type ImModelStickerPack */
				type: Object,
				default: () => {}
			}
		},
		emits: ['close'],
		provide() {
			return {
				withAnimatedStickers: this.withAnimatedStickers
			};
		},
		data() {
			return {
				uploadedStickers: [],
				isUploading: false,
				isSaving: false,
				packName: this.pack?.name || ''
			};
		},
		computed: {
			InputDesign: () => ui_system_input_vue.InputDesign,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			hasUploadedStickers() {
				return this.uploadedStickers.length > 0;
			},
			/**
			 * A pack with no sticker in it is not a pack: the server would save it empty. A file still
			 * on its way is not in the pack either, and its tile already looks like the rest - saving
			 * now would leave it out without a word. A save under way waits for its answer: a second
			 * request would create a second pack. A name erased is refused by the server, so the form
			 * refuses it first: a pack always comes with a name, and an empty field here means the
			 * user rubbed it out rather than left it alone.
			 */
			canSave() {
				if (this.isUploading || this.isSaving) {
					return false;
				}
				if (this.isUpdateMode) {
					return this.packName.length > 0;
				}
				return this.hasUploadedStickers;
			},
			withAnimatedStickers() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.animatedStickersAvailable);
			},
			isUpdateMode() {
				return Boolean(this.pack);
			},
			saveButtonName() {
				if (this.isUpdateMode) {
					return this.loc('IM_STICKER_PACK_FORM_BUTTON_SAVE');
				}
				return this.loc('IM_STICKER_PACK_FORM_BUTTON_CREATE');
			},
			contentContainer() {
				return main_core.Tag.render`<div></div>`;
			},
			footerContainer() {
				return main_core.Tag.render`<div></div>`;
			},
			title() {
				if (this.isUpdateMode) {
					return main_core.Loc.getMessage('IM_STICKER_PACK_FORM_UPDATE_TITLE');
				}
				return main_core.Loc.getMessage('IM_STICKER_PACK_FORM_CREATE_TITLE');
			}
		},
		created() {
			this.openSlider();
		},
		beforeUnmount() {
			this.closeSlider();
		},
		methods: {
			openSlider() {
				main_sidepanel.SidePanel.Instance.open(SLIDER_ID, {
					cacheable: false,
					width: SLIDER_WIDTH,
					contentCallback: () => {
						return this.createLayoutContent();
					},
					events: {
						onCloseComplete: () => {
							this.$emit('close');
						}
					}
				});
			},
			closeSlider() {
				const slider = main_sidepanel.SidePanel.Instance.getSlider(SLIDER_ID);
				if (!slider) {
					return;
				}
				slider.close();
			},
			createLayoutContent() {
				return ui_sidepanel_layout.Layout.createContent({
					title: this.title,
					design: {
						section: false,
						alignButtonsLeft: true
					},
					content: () => this.contentContainer,
					buttons: () => [this.footerContainer]
				});
			},
			onUploadedStickers({
				stickers,
				isUploading
			}) {
				this.uploadedStickers = stickers;
				this.isUploading = isUploading;
			},
			onSave() {
				if (this.isSaving) {
					return;
				}
				if (this.isUpdateMode) {
					void this.updatePack();
					return;
				}
				void this.createPack();
			},
			/**
			 * The refusals come back either way - beside the pack the server did save or instead of
			 * it - and every one of them naming a file is told at the form. A pack that was not saved
			 * keeps the form open for another try, and the try is offered again only from here: while
			 * the answer is on its way a second request would create a second pack. The files the
			 * server took leave the form whatever the rest of the answer: they are in the pack, and the
			 * next try must not send them a second time.
			 */
			async save(saving) {
				// the uploads the save sent are the server's while it answers: a form closed meanwhile drops none of them
				const sentUuids = this.uploadedStickers.map(sticker => sticker.uuid);
				this.$refs.uploader?.lendStickers(sentUuids);
				this.isSaving = true;
				const {
					isSaved,
					refusals,
					acceptedUuids
				} = await saving.catch(error => {
					// an answer of an unforeseen shape is a pack that was not saved, with no reason to read
					im_v2_lib_logger.Logger.warn('StickerPackForm: the save of the pack failed', error);
					return {
						isSaved: false,
						refusals: [],
						acceptedUuids: []
					};
				});
				this.isSaving = false;
				// the answer is in: the files the pack took leave the form, the rest are the form's again
				this.$refs.uploader?.takeBackStickers(sentUuids);
				if (main_core.Type.isArrayFilled(acceptedUuids)) {
					this.$refs.uploader?.acceptStickers(acceptedUuids);
				}
				if (main_core.Type.isArrayFilled(refusals)) {
					this.tellRefusals(refusals);
				} else if (!isSaved) {
					// a refusal explained by nothing at all - a lost connection, an answer of an
					// unforeseen shape - still leaves the user with a reason to read
					im_v2_lib_notifier.Notifier.sticker.onUploadError(this.loc('IM_STICKER_PACK_FORM_UPLOADING_ERROR'));
				}
				return isSaved;
			},
			/**
			 * The uploader tells a refusal of a file while it still holds that file: only there is
			 * the kind of the file known, and with it the limits its text names. A form closed before
			 * the answer came holds nothing any more, so its refusals are told as notifications, with
			 * the limits named for no kind. Either way a refusal is told once and by one side: the
			 * ones naming no file the service told about already.
			 */
			tellRefusals(refusals) {
				const uploader = this.$refs.uploader;
				if (uploader) {
					uploader.refuseStickers(refusals);
					return;
				}
				im_v2_lib_notifier.Notifier.sticker.onUploadErrors(refusals.filter(refusal => im_v2_lib_sticker.isFileRefusal(refusal)));
			},
			async createPack() {
				const isSaved = await this.save(im_v2_provider_service_sticker.StickerService.getInstance().createPack({
					items: this.uploadedStickers,
					type: im_v2_const.StickerPackType.custom,
					name: this.packName
				}));
				if (!isSaved) {
					return;
				}
				im_v2_lib_notifier.Notifier.sticker.onCreatePackComplete();
				this.$emit('close');
			},
			async updatePack() {
				const isSaved = await this.save(im_v2_provider_service_sticker.StickerService.getInstance().updatePack({
					items: this.uploadedStickers,
					id: this.pack.id,
					type: this.pack.type,
					name: this.packName
				}));
				if (!isSaved) {
					return;
				}
				im_v2_lib_notifier.Notifier.sticker.onUpdatePackComplete();
				this.$emit('close');
			},
			loc(phraseCode, replacements = {}) {
				return main_core.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<Teleport :to="contentContainer">
			<div class="bx-im-sticker-pack-form__section">
				<StickerPackFormHeader />
				<UploaderWidget
					ref="uploader"
					:withAnimatedStickers="withAnimatedStickers"
					:isSaving="isSaving"
					@uploadedStickers="onUploadedStickers"
				/>
			</div>
			<div
				v-if="hasUploadedStickers || isUpdateMode"
				class="bx-im-sticker-pack-form__section"
			>
				<div class="bx-im-sticker-pack-form__pack-title">
					{{ loc('IM_STICKER_PACK_FORM_PACK_NAME') }}
				</div>
				<BInput v-model.trim="packName" :design="InputDesign.Primary" />
			</div>
		</Teleport>
		<Teleport :to="footerContainer">
			<div class="bx-im-sticker-pack-form__buttons">
				<UiButton
					:size="ButtonSize.MEDIUM"
					:text="saveButtonName"
					:disabled="!canSave"
					@click="onSave"
				/>
				<UiButton
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:text="loc('IM_STICKER_PACK_FORM_BUTTON_CANCEL')"
					@click="$emit('close');"
				/>
			</div>
		</Teleport>
	`
	};

	exports.StickerPackForm = StickerPackForm;

})(this.BX.Messenger.v2.Component.Sticker = this.BX.Messenger.v2.Component.Sticker || {}, BX, BX.SidePanel, BX.UI.SidePanel, BX.UI.System.Input.Vue, BX.Vue3.Components, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Provider.Service, BX.Vue3, BX.UI.Uploader, BX.Messenger.v2.Component, BX.Event, BX.UI.Uploader, BX.UI.Vue3.Components, BX.UI.IconSet, BX.Messenger.v2.Lib);
//# sourceMappingURL=sticker-pack-form.bundle.js.map
