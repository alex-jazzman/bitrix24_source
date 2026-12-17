/**
 * @module im/messenger/lib/element/dialog/message/block/message
 */
jn.define('im/messenger/lib/element/dialog/message/block/message', (require, exports, module) => {
	const { Type } = require('type');
	const { clone } = require('utils/object');
	const { Color, Indent } = require('tokens');
	const { Icon } = require('assets/icons');
	const { Loc } = require('im/messenger/loc');
	const { Theme } = require('im/lib/theme');
	const {
		MessageType,
		MessageComponent,
		BlockElementType,
		BlockButtonDesignMap,
		BlockFooterElementBehaviour,
		BlockFooterKind,
		BlockFooterChipSize,
		BlockFooterChipSizeMap,
		BlockFooterIconMap,
		BlockSourceChipId,
		BlockChipDesignMap,
		BlockChipDefaultDesign,
		FileType,
	} = require('im/messenger/const');
	const { Image } = require('im/messenger/lib/element/dialog/message/element/image/image');
	const { Video } = require('im/messenger/lib/element/dialog/message/element/video/video');
	const { File } = require('im/messenger/lib/element/dialog/message/element/file/file');
	const { Audio } = require('im/messenger/lib/element/dialog/message/element/audio/audio');
	const { MessageHelper, formatFileSize } = require('im/messenger/lib/helper');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { CustomMessage } = require('im/messenger/lib/element/dialog/message/custom/message');
	const { BlockMarkdown } = require('im/messenger/lib/element/dialog/message/block/markdown');

	const AI_ASSISTANT_COLOR_TOKEN = 'ai-assistant';

	// A block element the client must not render (its server FEAT flag is off) is downgraded to this
	// unknown type, so native falls back to the existing unsupported-block stub: the same path old
	// builds without native support for the element already use.
	const UNSUPPORTED_BLOCK_ELEMENT_TYPE = 'unsupported';

	const FILE_BLOCK_ELEMENT_TYPES = new Set([
		BlockElementType.file,
		BlockElementType.audio,
	]);

	// Behaviours of a footer element the client knows how to resolve on a tap. An element with any
	// other behaviour is left out of the payload: the application must not draw what nothing answers.
	const FOOTER_ELEMENT_TYPES = new Set(Object.values(BlockFooterElementBehaviour));

	// the id of the element that carries the addresses of a footer the build cannot draw: the id of
	// the source element plus this suffix, the shape the server used while it degraded the footer
	const FOOTER_URLS_ELEMENT_ID_SUFFIX = '_footerLinks';

	// A single file tile carries its own download icon, so the batch download caption
	// is a part of a multi-file container only.
	const BATCH_DOWNLOAD_MIN_FILE_COUNT = 2;

	const AI_ASSISTANT_GRADIENT = {
		colors: [
			Color.bgBitrixGptGradient5.toHex(),
			Color.bgBitrixGptGradient4.toHex(),
			Color.bgBitrixGptGradient3.toHex(),
			Color.bgBitrixGptGradient2.toHex(),
			Color.bgBitrixGptGradient1.toHex(),
		],
		positions: [0.0167, 0.2182, 0.5244, 0.7641, 0.9721],
		angle: 264,
	};

	const AI_ASSISTANT_MY_MESSAGE_COLOR = Color.baseWhiteFixed.toHex();

	const PROGRESS_MIN_VALUE = 0;
	const PROGRESS_MAX_VALUE = 100;

	// the web falls back on the same token, so an unknown one looks the same on every client
	const PROGRESS_FALLBACK_COLOR_TOKEN = 'base';
	const SOLID_GRADIENT_POSITIONS = [0, 1];

	const MY_MESSAGE_COLOR_BLOCK_TYPES = new Set([
		BlockElementType.title,
		BlockElementType.orderedList,
		BlockElementType.unorderedList,
	]);

	/** @type {Record<string, string>} */
	const BlockColorMap = {
		base: Color.base1.toHex(),
		primary: Color.chatMyPrimary2.toHex(),
		secondary: Color.base2.toHex(),
		alert: Color.accentMainAlert.toHex(),
		success: Color.accentSoftElementGreen.toHex(),
		tertiary: Color.base3.toHex(),
	};

	/** @type {Record<string, string>} */
	const BlockMyMessageColorMap = {
		base: Color.base1.toHex(),
		primary: Color.chatMyPrimary2.toHex(),
		secondary: Color.chatOtherBase1_1.toHex(),
		alert: Color.chatMyChannelAlert.toHex(),
		success: Color.chatMyColorShade.toHex(),
		tertiary: Color.chatOtherBase1_2.toHex(),
	};

	/** @type {Record<string, string>} */
	const BlockBackgroundColorMap = {
		plain: Color.chatOtherMessage1.toHex(),
	};

	/**
	 * @class BlockMessage
	 */
	class BlockMessage extends CustomMessage
	{
		// the key the application reads the elements of a footer of one kind from, and the shape it
		// reads them in
		static #footerPayload = Object.freeze({
			[BlockFooterKind.button]: { key: 'buttons', convert: (item) => BlockMessage.#toFooterButton(item) },
			[BlockFooterKind.chip]: { key: 'chips', convert: (item) => BlockMessage.#toFooterChip(item) },
		});

		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {CreateMessageOptions|{}} options
		 */
		constructor(modelMessage, options = {})
		{
			super(modelMessage, options);
			this.mediaList = [];
			/** @type {BlockConfig|{}} */
			this.block = {};

			this.setMessage(modelMessage.text, options);
			this.#prepareBlock(modelMessage, options);
		}

		/**
		 * @return {DialogWidgetItem}
		 */
		toDialogWidgetItem()
		{
			const item = {
				...super.toDialogWidgetItem(),
				builder: this.#getBlockWithoutSource(),
			};

			if (this.mediaList.length > 0)
			{
				item.mediaList = this.mediaList;
			}

			return item;
		}

		/**
		 * Converts internal block state to native format, stripping sources.
		 * @return {object}
		 */
		#getBlockWithoutSource()
		{
			if (!this.block?.elements)
			{
				return this.block;
			}

			const { elements, ...rest } = this.block;

			return {
				...rest,
				blocks: elements.map(({ sources, ...element }) => element),
			};
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {CreateMessageOptions|{}} options
		 */
		#prepareBlock(modelMessage, options)
		{
			const store = serviceLocator.get('core').getStore();
			const raw = modelMessage.block ?? store.getters['messagesModel/blockModel/getByMessageId'](modelMessage.id);
			const cloned = clone(raw);

			this.block = {
				elements: cloned?.elements ?? [],
				background: cloned?.background ?? null,
			};

			const messageHelper = MessageHelper.createByModel(modelMessage);

			this.#gateUnsupportedFormBlock();
			this.#gateUnsupportedFileBlocks();
			this.#convertMarkdown();
			this.#resolveBlockColors();
			this.#addUnsupportedBlockStub();
			this.#addSourceButton();
			this.#convertCardButtons();
			this.#convertFormButtons();
			this.#convertFooter();
			this.#prepareMediaList(messageHelper);
			this.#prepareBlockFiles(messageHelper, modelMessage, options);
			this.#applyBackground();
		}

		#applyBackground()
		{
			const backgroundColor = BlockBackgroundColorMap[this.block?.background];
			if (backgroundColor)
			{
				this.setIsBackgroundOn(true);
				this.setBackgroundColor(backgroundColor);
			}
		}

		/**
		 * @param {MessageHelper|null} messageHelper
		 */
		#prepareMediaList(messageHelper)
		{
			const files = messageHelper?.getBlockMediaFiles() ?? [];

			this.mediaList = [];
			for (const file of files)
			{
				if (file.type === FileType.image)
				{
					this.mediaList.push(Image.createByFileModel(file).toMessageFormat());
				}
				else if (file.type === FileType.video)
				{
					this.mediaList.push(Video.createByFileModel(file).toMessageFormat());
				}
			}
		}

		/**
		 * Fills the data channels of the file block elements (DTO-06): the file container gets
		 * ready file models and the ready-made batch download caption, the audio element gets a
		 * ready audio model. Native resolves nothing and formats nothing on its own.
		 *
		 * @param {MessageHelper|null} messageHelper
		 * @param {MessagesModelState} modelMessage
		 * @param {CreateMessageOptions|{}} options
		 */
		#prepareBlockFiles(messageHelper, modelMessage, options)
		{
			if (!this.#hasFileBlockElement() || !messageHelper)
			{
				return;
			}

			// the playback state addresses the message, so the channel goes to the element that state
			// belongs to: an extra audio element would get a player nothing controls
			const playableAudioIndex = this.block.elements.findIndex(
				(element) => element.type === BlockElementType.audio,
			);

			this.block.elements = this.block.elements.map((element, index) => {
				if (element.type === BlockElementType.file)
				{
					return BlockMessage.#addFileList(element, messageHelper);
				}

				if (element.type === BlockElementType.audio && index === playableAudioIndex)
				{
					return BlockMessage.#addAudio(element, messageHelper, modelMessage, options);
				}

				return element;
			});
		}

		/**
		 * The files are read from the store only for a message that really carries a file element:
		 * a block message without one must not pay for the lookup on every update.
		 *
		 * @return {boolean}
		 */
		#hasFileBlockElement()
		{
			if (!Type.isArrayFilled(this.block?.elements))
			{
				return false;
			}

			return this.block.elements.some((element) => FILE_BLOCK_ELEMENT_TYPES.has(element.type));
		}

		/**
		 * @param {FileBlockElementType} element
		 * @param {MessageHelper} messageHelper
		 * @return {FileBlockElementType|FileBlockDialogWidgetItemBlock}
		 */
		static #addFileList(element, messageHelper)
		{
			const fileIds = MessageHelper.getBlockElementFileIds(element);
			const fileList = messageHelper.getBlockFilesByIds(fileIds)
				.map((fileModel) => File.createByFileModel(fileModel).toMessageFormat());

			// a container with no resolved model is left without the channel, the same way an audio
			// element without its model is: native gets no data to render instead of an empty frame
			if (fileList.length === 0)
			{
				return element;
			}

			const preparedElement = { ...element, fileList };

			const downloadText = BlockMessage.#getBatchDownloadText(fileList);
			if (downloadText !== '')
			{
				preparedElement.downloadText = downloadText;
			}

			return preparedElement;
		}

		/**
		 * @param {AudioBlockElementType} element
		 * @param {MessageHelper} messageHelper
		 * @param {MessagesModelState} modelMessage
		 * @param {CreateMessageOptions|{}} options
		 * @return {AudioBlockElementType|AudioBlockDialogWidgetItemBlock}
		 */
		static #addAudio(element, messageHelper, modelMessage, options)
		{
			const fileIds = MessageHelper.getBlockElementFileIds(element);
			const [fileModel] = messageHelper.getBlockFilesByIds(fileIds);

			// a file that is not audio is left without the channel, the same way a missing model is:
			// the playback resolver skips such a file, so a player for it would never start
			if (fileModel?.type !== FileType.audio)
			{
				return element;
			}

			const audio = new Audio(modelMessage, fileModel, null, options);

			// `Audio` opens both channels by the file flag, not by the state of the message, so the
			// client closes them here: block audio is neither transcribed nor a voice note
			return {
				...element,
				audio: { ...audio.toMessageFormat(), speech2text: null, aiAnimation: null },
			};
		}

		/**
		 * Batch download caption of the file container: the client counts the files, sums up
		 * their size and declines the phrase, native shows the string as is.
		 *
		 * @param {Array<MessageFile>} fileList
		 * @return {string}
		 */
		static #getBatchDownloadText(fileList)
		{
			if (fileList.length < BATCH_DOWNLOAD_MIN_FILE_COUNT)
			{
				return '';
			}

			const totalSize = fileList.reduce((size, file) => size + (file.sizeBytes ?? 0), 0);

			return Loc.getMessagePlural(
				'IMMOBILE_BUILDER_MESSAGE_FILE_BLOCK_DOWNLOAD_ALL',
				fileList.length,
				{
					'#COUNT#': fileList.length,
					'#SIZE#': formatFileSize(totalSize),
				},
			) ?? '';
		}

		/**
		 * Builder Markdown mode: the text fields get canonical BBCode, a text block is split around
		 * a table, a code block and a quote. Works on the clone, the block model is left as it came.
		 */
		#convertMarkdown()
		{
			if (!Feature.isBuilderMarkdownEnabled || !Type.isArrayFilled(this.block?.elements))
			{
				return;
			}

			this.block.elements = BlockMarkdown.convert(this.block.elements);
		}

		#resolveBlockColors()
		{
			if (!this.block?.elements)
			{
				return;
			}

			const isMyDarkMessage = this.me && Theme.getInstance().getId() === 'dark';
			this.block.elements = BlockMessage.resolveColors(this.block.elements, isMyDarkMessage);
		}

		/**
		 * @param {Array<BaseBlockElementType>} blocks
		 * @param {boolean} [isMe=false]
		 * @return {Array<BaseBlockElementType>}
		 */
		static resolveColors(blocks, isMe = false)
		{
			return blocks.map((block) => BlockMessage.#resolveColorToken(block, isMe));
		}

		/**
		 * @param {object} target
		 * @param {boolean} isMe
		 * @param {boolean} useMyColorMap
		 * @return {object}
		 */
		static #resolveColor(target, isMe, useMyColorMap)
		{
			if (!target.color)
			{
				return target;
			}

			const colorMap = useMyColorMap ? BlockMyMessageColorMap : BlockColorMap;
			const resolved = { ...target };
			if (resolved.color === AI_ASSISTANT_COLOR_TOKEN)
			{
				delete resolved.color;
				if (isMe)
				{
					resolved.color = AI_ASSISTANT_MY_MESSAGE_COLOR;
				}
				else
				{
					resolved.colorGradient = AI_ASSISTANT_GRADIENT;
				}
			}
			else if (colorMap[resolved.color])
			{
				resolved.color = colorMap[resolved.color];
			}

			return resolved;
		}

		/**
		 * @param {BaseBlockElementType} block
		 * @param {boolean} isMe
		 * @return {BaseBlockElementType}
		 */
		static #resolveColorToken(block, isMe)
		{
			const useMyColorMap = isMe && MY_MESSAGE_COLOR_BLOCK_TYPES.has(block.type);
			const resolved = BlockMessage.#resolveColor(block, isMe, useMyColorMap);

			if (resolved.icon?.color)
			{
				resolved.icon = BlockMessage.#resolveColor(resolved.icon, isMe, useMyColorMap);
			}

			if (Type.isArrayFilled(resolved.elements))
			{
				resolved.elements = resolved.elements.map((element) => {
					const resolvedElement = BlockMessage.#resolveColor(element, isMe, useMyColorMap);
					if (resolvedElement.icon?.color)
					{
						resolvedElement.icon = BlockMessage.#resolveColor(resolvedElement.icon, isMe, useMyColorMap);
					}

					return resolvedElement;
				});
			}

			return BlockMessage.#resolveProgress(resolved, isMe);
		}

		/**
		 * Progress of the agent work block: the client expands the color token and normalizes the
		 * value, so native gets it as `{ value, colorGradient }` and resolves nothing on its own.
		 *
		 * @param {BaseBlockElementType} element
		 * @param {boolean} isMe
		 * @return {BaseBlockElementType}
		 */
		static #resolveProgress(element, isMe)
		{
			if (element.type !== BlockElementType.aiAssistantSearch || Type.isNil(element.progress))
			{
				return element;
			}

			const progress = {
				value: BlockMessage.#clampProgressValue(element.progress.value),
				colorGradient: BlockMessage.#resolveGradientByToken(element.progress.colorToken, isMe),
			};

			return { ...element, progress };
		}

		/**
		 * Expands a color token the same way a block color is expanded. The progress carries a
		 * gradient and nothing else, so a plain color is passed as a gradient of one color: every
		 * token reaches native as a color of its own, and no platform is left picking a default.
		 * The server sends no token for the default progress, so the branded one is the client choice.
		 *
		 * @param {BlockColorToken} [colorToken]
		 * @param {boolean} isMe
		 * @return {BlockColorGradient}
		 */
		static #resolveGradientByToken(colorToken, isMe)
		{
			const token = Type.isStringFilled(colorToken) ? colorToken : AI_ASSISTANT_COLOR_TOKEN;
			const { color, colorGradient } = BlockMessage.#resolveColor({ color: token }, isMe, false);

			if (colorGradient)
			{
				return colorGradient;
			}

			// an unknown token is left as it came, so the token itself marks the one to fall back on
			const plainColor = color === token
				? BlockColorMap[PROGRESS_FALLBACK_COLOR_TOKEN]
				: color;

			return BlockMessage.#toSolidGradient(plainColor);
		}

		/**
		 * @param {string} color
		 * @return {BlockColorGradient}
		 */
		static #toSolidGradient(color)
		{
			return {
				colors: [color, color],
				positions: SOLID_GRADIENT_POSITIONS,
				angle: AI_ASSISTANT_GRADIENT.angle,
			};
		}

		/**
		 * Second line after the server normalization: a value out of the range or not a number at
		 * all is clamped instead of breaking the block. A numeric string is read as the number it
		 * carries, the same way a block file id is.
		 *
		 * @param {number|string} value
		 * @return {number}
		 */
		static #clampProgressValue(value)
		{
			const numericValue = Number(value);
			if (!Number.isFinite(numericValue))
			{
				return PROGRESS_MIN_VALUE;
			}

			return Math.min(Math.max(numericValue, PROGRESS_MIN_VALUE), PROGRESS_MAX_VALUE);
		}

		/**
		 * @param {string} design
		 * @return {string}
		 */
		static #resolveButtonDesign(design)
		{
			return BlockButtonDesignMap[design] ?? 'filled';
		}

		#convertCardButtons()
		{
			if (!Type.isArrayFilled(this.block?.elements))
			{
				return;
			}

			this.block.elements = this.block.elements.map((block) => {
				if (block.type !== 'card' || !Type.isArrayFilled(block.buttons))
				{
					return block;
				}

				return {
					...block,
					buttons: block.buttons.map((row) => {
						return row.map((button) => ({
							...button,
							text: button.title || '',
							design: BlockMessage.#resolveButtonDesign(button.design),
							height: Indent.S.getName(),
							disabled: button.isDisabled ?? false,
							hasLoader: button.isLoading ?? false,
						}));
					}),
				};
			});
		}

		/**
		 * Defensive gate for the interactive form block (Feature.isMessageFormBlockAvailable).
		 * The server create path is already gated on the backend; this guards messages that
		 * still carry a `form` element (e.g. restored from the local DB cache or sent while the
		 * flag differed). With the flag off, the form element is downgraded to an unknown type,
		 * so native renders the existing unsupported-block stub instead of the form UI. Other
		 * block element types and card buttons are untouched.
		 */
		#gateUnsupportedFormBlock()
		{
			if (Feature.isMessageFormBlockAvailable || !Type.isArrayFilled(this.block?.elements))
			{
				return;
			}

			this.block.elements = this.block.elements.map((element) => {
				if (element.type !== BlockElementType.form)
				{
					return element;
				}

				return { ...element, type: UNSUPPORTED_BLOCK_ELEMENT_TYPE };
			});
		}

		/**
		 * Gate for the `file` and `audio` block elements (Feature.isMessageFileAudioBlockAvailable).
		 * The server create path is already gated on the backend; this guards messages that still
		 * carry such an element (e.g. restored from the local DB cache or sent while the flag
		 * differed). With the flag off, the element is downgraded to an unknown type, so native
		 * renders the existing unsupported-block stub instead of the file UI. The rest of the
		 * block elements are untouched.
		 */
		#gateUnsupportedFileBlocks()
		{
			if (Feature.isMessageFileAudioBlockAvailable || !Type.isArrayFilled(this.block?.elements))
			{
				return;
			}

			this.block.elements = this.block.elements.map((element) => {
				if (!FILE_BLOCK_ELEMENT_TYPES.has(element.type))
				{
					return element;
				}

				return { ...element, type: UNSUPPORTED_BLOCK_ELEMENT_TYPE };
			});
		}

		#convertFormButtons()
		{
			if (!Type.isArrayFilled(this.block?.elements))
			{
				return;
			}

			this.block.elements = BlockMessage.convertFormButtons(this.block.elements);
		}

		/**
		 * Resolves the design tokens of form buttons for the native payload.
		 * Form fields and buttons keep the server ids as is:
		 * the stable button id is required to resolve the submit action.
		 *
		 * @param {Array<BaseBlockElementType>} elements
		 * @return {Array<BaseBlockElementType>}
		 */
		static convertFormButtons(elements)
		{
			return elements.map((element) => {
				if (element.type !== BlockElementType.form || !Type.isArrayFilled(element.buttons))
				{
					return element;
				}

				return {
					...element,
					buttons: element.buttons.map((row) => {
						return row.map((button) => ({
							...button,
							design: BlockMessage.#resolveButtonDesign(button.design),
						}));
					}),
				};
			});
		}

		/**
		 * Footer of a block (TPL-01): the rows of elements the application draws under the block
		 * content. The server keeps them in `footer` and gives every element a kind of its own,
		 * while the application draws one kind for the whole footer and picks it by the payload key
		 * (`buttons` or `chips`), so the kinds are collapsed here and `footer` itself never reaches
		 * native, whatever shape the server gave it. A build without the native footer gets no key
		 * at all: an empty one would reserve space nothing fills.
		 */
		#convertFooter()
		{
			if (!Type.isArrayFilled(this.block?.elements))
			{
				return;
			}

			this.block.elements = this.block.elements.flatMap(
				(element) => BlockMessage.#convertElementFooter(element),
			);
		}

		/**
		 * The footer is drawn only when the build renders it and the portal keeps it switched on.
		 * The native capability alone is not enough: a footer that reached the device before the
		 * flag was switched off lives on in the local database and in broadcast events, and a tap
		 * on it is refused by the server without a word to the person.
		 *
		 * @return {boolean}
		 */
		static #isFooterDrawable()
		{
			return Feature.isMessageBlockFooterSupported && Feature.isMessageBlockFooterAvailable;
		}

		/**
		 * @param {BaseBlockElementType} element
		 * @return {BaseBlockElementType|Array<BaseBlockElementType>}
		 */
		static #convertElementFooter(element)
		{
			const { footer, ...elementWithoutFooter } = element;
			if (!Type.isArrayFilled(footer))
			{
				return elementWithoutFooter;
			}

			if (!BlockMessage.#isFooterDrawable())
			{
				return BlockMessage.#degradeFooterToText(elementWithoutFooter, footer);
			}

			const rows = footer
				.filter((row) => Type.isArray(row))
				.map((row) => row.filter((item) => BlockMessage.#isResolvableFooterItem(item)))
			;

			// the application draws one kind for the whole footer and picks it by the payload key, so
			// a single button decides the kind and the chips of that footer are dropped: losing the
			// action of the author costs more than losing a chip
			const hasButton = rows.some(
				(row) => row.some((item) => BlockMessage.#getFooterKind(item) === BlockFooterKind.button),
			);
			const kind = hasButton ? BlockFooterKind.button : BlockFooterKind.chip;
			const { key, convert } = BlockMessage.#footerPayload[kind];

			const convertedRows = rows
				.map((row) => {
					return row
						.filter((item) => BlockMessage.#getFooterKind(item) === kind)
						.map((item) => convert(item));
				})
				.filter((row) => row.length > 0)
			;

			if (convertedRows.length === 0)
			{
				return elementWithoutFooter;
			}

			return {
				...elementWithoutFooter,
				[key]: convertedRows,
			};
		}

		/**
		 * A build without the native footer still has to give the person the address a link button
		 * would have opened: while the server degraded the footer, it appended those addresses to
		 * the text of the block, and nothing else carries them. A portal that switched the footer
		 * off is the other case and gets no addresses: there the footer is hidden on purpose.
		 *
		 * @return {boolean}
		 */
		static #isFooterTextFallbackNeeded()
		{
			return Feature.isMessageBlockFooterAvailable && !Feature.isMessageBlockFooterSupported;
		}

		/**
		 * @param {BaseBlockElementType} element - the element the footer was taken off
		 * @param {Array} footer
		 * @return {BaseBlockElementType|Array<BaseBlockElementType>}
		 */
		static #degradeFooterToText(element, footer)
		{
			if (!BlockMessage.#isFooterTextFallbackNeeded())
			{
				return element;
			}

			const urls = BlockMessage.#collectFooterLinkUrls(footer);
			if (urls.length === 0)
			{
				return element;
			}

			const urlsText = urls.join('\n');
			if (Type.isStringFilled(element.text))
			{
				return { ...element, text: `${element.text}\n${urlsText}` };
			}

			// an element with no text of its own has nowhere to take the addresses, so they go into
			// an element of their own next to it - the way the server did it
			return [element, BlockMessage.#createFooterUrlsElement(element, urlsText)];
		}

		/**
		 * The addresses keep the order of the footer: top to bottom, left to right. An addressed
		 * element leaves no address behind at all - not even for the person it names: the text is
		 * one for every recipient of the message, so an address put into it is read by everyone.
		 *
		 * @param {Array} footer
		 * @return {Array<string>}
		 */
		static #collectFooterLinkUrls(footer)
		{
			return footer
				.filter((row) => Type.isArray(row))
				.flatMap((row) => row)
				.filter(
					(item) => item?.type === BlockFooterElementBehaviour.linkButton
						&& Type.isStringFilled(item.url)
						&& !BlockMessage.#isAddressedToSomeone(item),
				)
				.map((item) => item.url)
			;
		}

		/**
		 * @param {object} item
		 * @return {boolean}
		 */
		static #isAddressedToSomeone(item)
		{
			return 'forUsers' in item;
		}

		/**
		 * @param {BaseBlockElementType} element
		 * @param {string} urlsText
		 * @return {BaseBlockElementType}
		 */
		static #createFooterUrlsElement(element, urlsText)
		{
			return {
				id: `${element.id ?? ''}${FOOTER_URLS_ELEMENT_ID_SUFFIX}`,
				type: BlockElementType.text,
				text: urlsText,
				sources: [],
			};
		}

		/**
		 * An element the tap of which the client cannot resolve is left out of the payload: an
		 * unknown behaviour, an id that is not a filled string (the tap is resolved by the id, so
		 * two elements without one would collapse into a single element) and the id reserved for
		 * the sources chip of the client. An element addressed to other people goes the same way.
		 *
		 * @param {object} item
		 * @return {boolean}
		 */
		static #isResolvableFooterItem(item)
		{
			if (!FOOTER_ELEMENT_TYPES.has(item?.type) || !Type.isStringFilled(item.id))
			{
				return false;
			}

			if (item.id === BlockSourceChipId)
			{
				return false;
			}

			return BlockMessage.#isAddressedToMe(item);
		}

		/**
		 * The list is read while the payload is built and not while the message is written to the
		 * local database: the stored footer keeps it, so a change of the list brings the element
		 * back without a rewrite of the base.
		 *
		 * @param {object} item
		 * @return {boolean}
		 */
		static #isAddressedToMe(item)
		{
			if (!BlockMessage.#isAddressedToSomeone(item))
			{
				return true;
			}

			return Type.isArray(item.forUsers)
				&& item.forUsers.includes(serviceLocator.get('core').getUserId());
		}

		/**
		 * A footer element without a kind of its own is a button, the way the server reads it.
		 *
		 * @param {object} item
		 * @return {string}
		 */
		static #getFooterKind(item)
		{
			return item.kind === BlockFooterKind.chip ? BlockFooterKind.chip : BlockFooterKind.button;
		}

		/**
		 * The server id is kept as is: the tap is resolved by it. The caption comes in `title` and
		 * is renamed, the way the caption of a card button is.
		 *
		 * @param {object} item
		 * @return {object}
		 */
		static #toFooterButton(item)
		{
			return {
				id: item.id,
				text: item.title || '',
				design: BlockMessage.#resolveButtonDesign(item.design),
				disabled: false,
				hasLoader: false,
				...BlockMessage.#resolveFooterAppearance(item),
			};
		}

		/**
		 * Only a build that declares the icon-only footer element draws an element without a title,
		 * so the title is hidden for it alone: the empty text overrides the title of the element,
		 * and the title travels on as its accessible name and as the text the build draws when it
		 * does not know the icon. Any other build draws the title next to the icon. The flag of the
		 * server is never sent on.
		 *
		 * @param {object} item
		 * @return {object}
		 */
		static #resolveFooterAppearance(item)
		{
			const entry = Object.hasOwn(BlockFooterIconMap, item.icon) ? BlockFooterIconMap[item.icon] : null;
			if (!Type.isStringFilled(entry?.iconName))
			{
				return {};
			}

			const { iconName, fallbackIcon } = entry;
			if (item.showTitle !== false || !Feature.isMessageBlockFooterIconOnlySupported)
			{
				return { iconName };
			}

			const appearance = {
				text: '',
				iconName,
				accessibilityLabel: item.title,
				fallbackTitle: item.title,
			};

			if (Type.isStringFilled(fallbackIcon))
			{
				appearance.fallbackIcon = fallbackIcon;
			}

			return appearance;
		}

		/**
		 * @param {object} item
		 * @return {object}
		 */
		static #toFooterChip(item)
		{
			return {
				id: item.id,
				text: item.title || '',
				size: BlockMessage.#resolveChipSize(item.size),
				...BlockMessage.#resolveChipDesign(item.design),
				...BlockMessage.#resolveFooterAppearance(item),
			};
		}

		/**
		 * The application reads the design without a default of its own: an unknown one leaves the
		 * chip with no colors at all, so the client resolves it here.
		 *
		 * @param {string} design
		 * @return {{design: string, mode: string}}
		 */
		static #resolveChipDesign(design)
		{
			return BlockChipDesignMap[design] ?? BlockChipDefaultDesign;
		}

		/**
		 * The server names two sizes and refuses the rest on send, so an element reaching here with no
		 * size of its own was either stored before the field existed or sent without it. Either way it
		 * is drawn in the size footer chips have always been drawn in.
		 *
		 * Own keys only: a value like `constructor` would reach the prototype of the map and hand the
		 * chip a function instead of a size.
		 *
		 * @param {string} [size]
		 * @return {string}
		 */
		static #resolveChipSize(size)
		{
			return Object.hasOwn(BlockFooterChipSizeMap, size) ? BlockFooterChipSizeMap[size] : BlockFooterChipSize;
		}

		#addUnsupportedBlockStub()
		{
			const text = Loc.getMessage('IMMOBILE_BUILDER_MESSAGE_UNSUPPORTED_BLOCK_STUB_TEXT');

			const coloredText = `[color=${Color.accentMainAlert.toHex()}]${text}[/color]`;

			let url = 'https://play.google.com/store/apps/details?id=com.bitrix24.android';
			if (Application.getPlatform() === 'ios')
			{
				url = 'https://apps.apple.com/ru/app/bitrix24/id561683423';
			}

			this.block.unsupportedBlock = {
				text: `[url=${url}]${coloredText}[/url]`,
				iconColor: Color.accentMainAlert.toHex(),
			};
		}

		#addSourceButton()
		{
			const hasSources = this.block.elements?.some((block) => block.sources);
			if (!hasSources)
			{
				return;
			}

			this.block.sourceButton = {
				icon: Icon.EARTH.getIconName(),
				text: Loc.getMessage('IMMOBILE_BUILDER_MESSAGE_SOURCE_BUTTON_TEXT'),
			};
		}

		/**
		 * Block messages render text through the block elements, not through the message field.
		 * We only keep quote elements in message because native needs them for the quote UI,
		 * while the rest of the text would be redundant with block content.
		 * In builder Markdown mode the message field stays empty: everything in the message text is in
		 * the block fields, and a quote of a text block, a server one too, goes as a markdownQuote block
		 * in its place.
		 *
		 * @override
		 * @param {string} text
		 * @param {object} options
		 */
		setMessage(text = '', options = {})
		{
			if (Feature.isBuilderMarkdownEnabled)
			{
				this.message = [];

				return;
			}

			super.setMessage(text, options);

			this.message = this.message.filter((element) => {
				return element.type === 'quote-active' || element.type === 'quote-inactive';
			});
		}

		/**
		 * @abstract
		 * @return {string}
		 */
		static getComponentId()
		{
			return MessageComponent.blockMessage;
		}

		/**
		 * @abstract
		 * @return {object | undefined}
		 */
		get metaData()
		{
			return {};
		}

		/**
		 * @abstract
		 * @return {string}
		 */
		getType()
		{
			return MessageType.builder;
		}

		/**
		 * The playback state of the block audio is read from the same message model fields a regular
		 * audio message uses: one audio block per message keeps the "message -> one playing audio"
		 * identity. Native gets the state inside the audio element of the block.
		 *
		 * @return {boolean}
		 */
		getIsPlaying()
		{
			return this.#getAudioElement()?.audio?.isPlaying === true;
		}

		/**
		 * @param {number} playingTime
		 */
		setPlayingTime(playingTime)
		{
			if (!Type.isNumber(playingTime))
			{
				return;
			}

			const audioElement = this.#getAudioElement();
			if (audioElement?.audio)
			{
				audioElement.audio.playingTime = playingTime;
			}
		}

		/**
		 * @return {AudioBlockDialogWidgetItemBlock|AudioBlockElementType|null}
		 */
		#getAudioElement()
		{
			if (!Type.isArrayFilled(this.block?.elements))
			{
				return null;
			}

			return this.block.elements.find((element) => element.type === BlockElementType.audio) ?? null;
		}

		/** @override */
		getComponentParams()
		{
			return this.getModelMessage()?.params?.COMPONENT_PARAMS ?? {};
		}
	}

	module.exports = {
		BlockMessage,
	};
});
