/**
 * @module im/messenger/lib/dev/menu/dialog/block-message
 */
jn.define('im/messenger/lib/dev/menu/dialog/block-message', (require, exports, module) => {
	const { Color } = require('tokens');
	const { EventType } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { BlockMessage: BlockMessageElement } = require('im/messenger/lib/element/dialog/message/block/message');
	const { BlockMarkdown } = require('im/messenger/lib/element/dialog/message/block/markdown');

	const DIALOG_MESSAGE_ID = '1';
	const GPT_ANSWER_HEADING = '# Plans for a small team';
	const GPT_ADD_TABLE_BUTTON_ID = 'gpt-add-table';
	const SERVER_QUOTE_DELIMITER = '-'.repeat(54);
	const GPT_ADDED_TABLE = [
		'| Step | Owner |',
		'|---|---|',
		'| Invite colleagues | Admin |',
		'| Set up **access rights** for every department of the company | Admin |',
	].join('\n');

	class BlockMessage extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.defaultState = {
				blocks: [
					{
						type: 'text',
						text: 'This is a sample text message.',
					},
				],
			};

			this.state = {
				configText: JSON.stringify(this.defaultState, null, 2),
				config: this.defaultState,
				parseError: false,
			};

			this.checkInPresetBlocks = this.#buildCheckInPresetBlocks();
			this.searchPresetBlocks = this.#buildSearchPresetBlocks();
			this.gptMarkdownPresetBlocks = this.#buildGptMarkdownPresetBlocks();
			this.legacyPresetBlocks = this.#buildLegacyPresetBlocks();
			this.widget = null;
			this.elements = this.#buildElements();
		}

		#buildCheckInPresetBlocks()
		{
			return [
				{
					type: 'title',
					text: 'January 10th Daily Plan from bitrixGPT',
					size: 1,
					color: 'ai-assistant',
				},
				{
					type: 'title',
					text: 'January 10th Daily Plan from bitrixGPT',
					size: 1,
					color: 'secondary',
				},
				{
					type: 'title',
					text: 'January 10th Daily Plan from bitrixGPT',
					size: 1,
					color: 'base',
				},
				{
					type: 'title',
					text: 'January 10th Daily Plan from bitrixGPT',
					size: 1,
					color: 'primary',
				},
				{
					type: 'title',
					text: 'January 10th Daily Plan from bitrixGPT',
					size: 1,
					color: 'alert',
				},
				{
					type: 'map',
					imageUrl: '',
					text: 'Moscow, New Arbat St., 10',
					status: 'working from office',
				},
				{
					type: 'spaceDivider',
					size: 's',
				},
				{
					type: 'title',
					text: 'General Information',
					size: 1,
					color: 'base',
				},
				{
					type: 'text',
					text: 'Today, your entry point is the main office. Pass through the main reception. Don’t forget to check in!',
				},
				{
					type: 'spaceDivider',
					size: 's',
				},
				{
					type: 'title',
					text: 'Entry Requirements',
					size: 1,
					color: 'base',
				},
				{
					type: 'unorderedList',
					icon: { type: 'arrow' },
					elements: [
						{ text: '[color=#1F86FF]Have your badge with you[/color]' },
						{ text: '[color=#1F86FF]Fill out the self-assessment form[/color]' },
						{ text: '[color=#1F86FF]Follow security instructions[/color]' },
					],
				},
				{
					type: 'spaceDivider',
					size: 's',
				},
				{
					type: 'title',
					text: 'Entry Time',
					size: 1,
					color: 'base',
				},
				{
					type: 'table',
					rows: [
						[
							{ text: '[color=#1F86FF]08:00 – 09:00[/color]' },
							{ text: 'Reception' },
						],
						[
							{ text: '[color=#1F86FF]09:00 – 10:00[/color]' },
							{ text: 'Main' },
						],
						[
							{ text: '[color=#1F86FF]13:00 – 15:00[/color]' },
							{ text: 'Secondary' },
						],
					],
				},
				{
					type: 'lineDivider',
				},
			];
		}

		#buildSearchPresetBlocks()
		{
			return [
				{
					type: 'unorderedList',
					color: 'tertiary',
					icon: { type: 'search', color: 'tertiary' },
					fold: {
						title: 'Thinking for 24 seconds',
						isOpened: false,
					},
					elements: [
						{ text: 'IT conferences in Kaliningrad', color: 'tertiary' },
						{ text: 'Small conferences Kaliningrad April', color: 'tertiary' },
						{ text: 'Major IT conferences Kaliningrad April 26', color: 'tertiary' },
					],
				},
				{ type: 'spaceDivider', size: 'm' },
				{
					type: 'title',
					text: 'Infoforum-Kaliningrad',
					size: 1,
				},
				{
					type: 'text',
					text: 'The 1st Interregional Conference on Information Security in the Northwestern District. [SOURCE=1]infoforum.ru[/SOURCE]',
					sources: {
						1: {
							url: 'https://infoforum.ru',
							metaData: { title: 'Infoforum', description: 'Infoforum-Kaliningrad' },
						},
					},
				},
				{
					type: 'unorderedList',
					icon: { type: 'bullet' },
					elements: [
						{ text: 'Dates: April 27-30, 2026 [SOURCE=2]safe-surf.ru[/SOURCE]' },
						{ text: 'Venue: Immanuel Kant Baltic Federal University (Kaliningrad) and a coastal event' },
						{ text: 'Main topic: Best practices in digital transformation and information security in regions [SOURCE=3]example.com[/SOURCE]' },
					],
					sources: {
						2: { url: 'https://safe-surf.ru', metaData: { title: 'safe-surf.ru', description: 'Information security news' } },
						3: { url: 'https://example.com/rights', metaData: { title: 'Access rights', description: 'Access rights configuration docs' } },
					},
				},
			];
		}

		/**
		 * A BitrixGPT-like answer: the Markdown structures go in the builder text fields,
		 * the tables get rows of different width to show the column alignment.
		 */
		#buildGptMarkdownPresetBlocks()
		{
			const sources = {
				1: {
					url: 'https://helpdesk.bitrix24.ru',
					metaData: { title: 'Helpdesk', description: 'Bitrix24 helpdesk' },
				},
				2: {
					url: 'https://www.bitrix24.ru/prices/',
					metaData: { title: 'Prices', description: 'Bitrix24 plans' },
				},
			};

			return [
				{
					type: 'text',
					text: [
						GPT_ANSWER_HEADING,
						'',
						'## What to compare',
						'',
						'3. Number of users',
						'4. Disk space',
						'5. Automation rules',
						'',
						'Check the `Standard` plan first, it fits most teams.',
						'',
						'---',
						'',
						'```',
						'const plan = getPlan(\'standard\');',
						'plan.users = 50;',
						'```',
						'',
						'> The plan can be changed at any time [source=1]helpdesk[/source]',
						'',
						'| Plan | Users | Disk | Price per month |',
						'|---|---|---|---|',
						'| Basic | 5 | 24 GB | 1 990 |',
						'| Standard | 50 | 100 GB | 5 990 [source=2]prices[/source] |',
						'| Professional with **all tools** and *unlimited* automation | Unlimited | 1 TB | 11 990 |',
						'',
						'Prices are given for an annual payment.',
						'',
						'| Period | Discount |',
						'|---|---|',
						'| 1 year | 20% |',
						'| 2 years and more | 25% |',
					].join('\n'),
					sources,
				},
				{
					type: 'text',
					text: [
						'Next steps:',
						'',
						'| Step | Time |',
						'|---|---|',
						'| Choose a plan | 5 min |',
						'| Pay with a card or an invoice | 10 min |',
					].join('\n'),
					buttons: [
						[
							{ id: GPT_ADD_TABLE_BUTTON_ID, type: 'eventButton', title: 'Add table', actionId: 'devAddTable' },
						],
					],
				},
				{
					type: 'text',
					text: [
						'You asked about this message:',
						SERVER_QUOTE_DELIMITER,
						'John Smith [12.10.2026 10:00] #chat12/345',
						'Which plan fits **50 users**? [source=1]helpdesk[/source]',
						'```',
						'plan.users = 50;',
						'```',
						'> as discussed yesterday',
						SERVER_QUOTE_DELIMITER,
						'The Standard plan fits 50 users.',
						SERVER_QUOTE_DELIMITER,
						'This unpaired delimiter stays text.',
					].join('\n'),
					sources,
				},
				{
					type: 'text',
					text: 'A quote tag stays text: [quote]x[/quote]',
				},
				{
					type: 'card',
					title: 'Quoted card',
					text: [
						'**Card** with a server quote:',
						SERVER_QUOTE_DELIMITER,
						'John Smith [12.10.2026 10:00] #chat12/345',
						'quoted in a card',
						SERVER_QUOTE_DELIMITER,
					].join('\n'),
				},
				{
					type: 'card',
					title: 'Standard plan',
					text: [
						'**50 users** and `100 GB` on Disk.',
						'',
						'| Feature | Included |',
						'|---|---|',
						'| CRM | Yes |',
						'| Online documents and video calls | Yes |',
					].join('\n'),
				},
				{
					type: 'orderedList',
					elements: [
						{ text: 'Open **Settings**' },
						{ text: 'Select `Plans`' },
						{ text: 'Press *Change plan*' },
					],
				},
				{
					type: 'table',
					rows: [
						[{ text: '**Plan**' }, { text: '`standard`' }],
						[{ text: 'Users' }, { text: '**50**' }],
						[{ text: 'Disk' }, { text: '`100 GB`' }],
					],
				},
			];
		}

		/**
		 * Blocks "as before the update": no Markdown, the iOS snapshots with and without the capability are compared.
		 */
		#buildLegacyPresetBlocks()
		{
			return [
				{
					type: 'text',
					text: '[h1]Legacy heading[/h1][hr]Text after the heading and the line.',
				},
				{
					type: 'text',
					text: [
						'First line of the text.',
						'Second line after the line break.',
						'',
						'[list]',
						'[*]First item',
						'[*]Second item with [icode]inline code[/icode]',
						'[/list]',
						'Last line with [icode]code[/icode].',
					].join('\n'),
				},
				{
					type: 'card',
					title: 'Legacy card',
					text: [
						'Card description, first line.',
						'Second line of the description.',
						'[list]',
						'[*]Card item one',
						'[*]Card item two with [icode]code[/icode]',
						'[/list]',
					].join('\n'),
				},
			];
		}

		#buildElements()
		{
			return [
				{
					key: 'title',
					type: 'element',
					label: 'Title',
					default: {
						type: 'title',
						text: 'Title',
						size: 1,
						color: 'base',
					},
				},
				{
					key: 'text',
					type: 'element',
					label: 'Text',
					default: {
						type: 'text',
						text: 'This is a sample text message.',
					},
				},
				{
					key: 'lineDivider',
					type: 'element',
					label: 'Line Divider',
					default: {
						type: 'lineDivider',
					},
				},
				{
					key: 'spaceDivider',
					type: 'element',
					label: 'Space Divider',
					default: {
						type: 'spaceDivider',
						size: 's',
					},
				},
				{
					key: 'map',
					type: 'element',
					label: 'Map',
					default: {
						type: 'map',
						imageUrl: ' ',
						text: 'Moscow, New Arbat St., 10',
						status: 'working from office',
					},
				},
				{
					key: 'unorderedList',
					type: 'element',
					label: 'Unordered',
					default: {
						type: 'unorderedList',
						icon: { type: 'bullet' },
						elements: [
							{ text: 'First item' },
							{ text: 'Second item' },
							{ text: 'Third item' },
						],
					},
				},
				{
					key: 'orderedList',
					type: 'element',
					label: 'Ordered',
					default: {
						type: 'orderedList',
						elements: [
							{ text: 'First item' },
							{ text: 'Second item' },
							{ text: 'Third item' },
						],
					},
				},
				{
					key: 'aiAssistantSearch',
					type: 'element',
					label: 'AI Search',
					default: {
						type: 'aiAssistantSearch',
						title: 'Searching',
						text: 'Looking for information...',
					},
				},
				{
					key: 'table',
					type: 'element',
					label: 'Table',
					default: {
						type: 'table',
						rows: [
							[{ text: '1' }, { text: '2' }],
							[{ text: '3' }, { text: '4' }],
						],
					},
				},
				{
					key: 'checkInPreset',
					type: 'preset',
					label: 'Check-In',
					blocks: this.checkInPresetBlocks,
				},
				{
					key: 'searchPreset',
					type: 'preset',
					label: 'Search',
					blocks: this.searchPresetBlocks,
				},
				{
					key: 'gptMarkdownPreset',
					type: 'preset',
					label: 'GPT Markdown',
					blocks: this.gptMarkdownPresetBlocks,
				},
				{
					key: 'legacyPreset',
					type: 'preset',
					label: 'Legacy blocks',
					blocks: this.legacyPresetBlocks,
				},
				{
					key: 'gptAddTable',
					type: 'action',
					label: 'GPT +table',
					action: () => this.appendGptTable(),
				},
			];
		}

		render()
		{
			return View(
				{
					style: {
						flexDirection: 'column',
					},
					onClick: () => {
						this.inputRef?.blur?.({ hideKeyboard: true });
					},
				},
				this.renderEditor(),
				this.renderElementGrid(),
				this.renderPreviewStub(),
			);
		}

		renderElementGrid()
		{
			return ScrollView(
				{
					style: {
						height: 70,
						marginLeft: 10,
						marginBottom: 10,
					},
					horizontal: true,
					showsHorizontalScrollIndicator: false,
				},
				View(
					{
						style: {
							flexDirection: 'row',
							alignItems: 'center',
							paddingVertical: 10,
						},
					},
					...this.elements.map((item) => Button({
						style: this.#getButtonStyle(item),
						text: item.label,
						onClick: () => {
							if (item.type === 'preset')
							{
								this.addPresetBlocks(item.blocks);
							}
							else if (item.type === 'action')
							{
								item.action();
							}
							else
							{
								this.addElement(item.default);
							}
						},
					})),
				),
			);
		}

		#getButtonStyle(item)
		{
			const isPreset = item.type === 'preset';

			return {
				backgroundColor: isPreset
					? Color.accentSoftBlue3.toHex()
					: Color.accentSoftBlue2.toHex(),
				color: isPreset ? '#1976d2' : '#333333',
				fontWeight: 'bold',
				fontSize: 16,
				width: isPreset ? 160 : 110,
				height: 45,
				borderRadius: 4,
				marginRight: 8,
				marginLeft: isPreset ? 8 : 0,
			};
		}

		addPresetBlocks(blocks)
		{
			let config = [];
			let parseError = false;
			try
			{
				config = JSON.parse(this.state.configText);
				if (!Array.isArray(config.blocks))
				{
					config = { blocks: [] };
				}
			}
			catch (e)
			{
				console.error(e);
				parseError = true;
				config = { blocks: [] };
			}

			const ts = Date.now();
			const blocksWithId = blocks.map((block, idx) => ({
				...block,
				id: ts + idx,
			}));
			config.blocks = [...config.blocks, ...blocksWithId];
			const configText = JSON.stringify(config, null, 2);

			this.setState({
				config,
				configText,
				parseError,
			});
		}

		/**
		 * Updates the BitrixGPT answer block with one more table: the fragments after it get new `#md<k>` ids,
		 * an open dialog gets the update in place.
		 */
		appendGptTable()
		{
			const blocks = this.state.config?.blocks;
			const index = Array.isArray(blocks)
				? blocks.findIndex((block) => block.type === 'text' && block.text?.startsWith(GPT_ANSWER_HEADING))
				: -1;
			if (index === -1)
			{
				console.warn('appendGptTable: add the GPT Markdown preset first');

				return;
			}

			const updatedBlocks = [...blocks];
			const block = updatedBlocks[index];
			const textEnd = block.text.indexOf('\n\nPrices are given');
			updatedBlocks[index] = {
				...block,
				text: textEnd === -1
					? `${block.text}\n\n${GPT_ADDED_TABLE}`
					: `${block.text.slice(0, textEnd)}\n\n${GPT_ADDED_TABLE}${block.text.slice(textEnd)}`,
			};

			const config = { ...this.state.config, blocks: updatedBlocks };
			this.setState({
				config,
				configText: JSON.stringify(config, null, 2),
				parseError: false,
			}, () => this.#updateDialogMessage());
		}

		#updateDialogMessage()
		{
			if (!this.widget)
			{
				return;
			}

			this.widget.updateMessageById(DIALOG_MESSAGE_ID, this.preparedMessage())
				?.catch?.((error) => console.error(error));
		}

		clearConfig()
		{
			this.setState({
				configText: JSON.stringify(this.defaultState, null, 2),
				config: this.defaultState,
				parseError: null,
			});
		}

		addElement(element)
		{
			let config = [];
			let parseError = false;
			try
			{
				config = JSON.parse(this.state.configText);

				if (!Array.isArray(config.blocks))
				{
					config = { blocks: [] };
				}
			}
			catch (e)
			{
				console.error(e);
				parseError = true;
				config = { blocks: [] };
			}
			// Generate a unique id for the new block
			const newElement = { ...element, id: Date.now() };
			config.blocks.push(newElement);

			const configText = JSON.stringify(config, null, 2);

			this.setState({
				config,
				configText,
				parseError,
			});
		}

		renderEditor()
		{
			const hasError = this.state.parseError;

			return View(
				{
					style: {
						marginTop: 15,
						marginBottom: 15,
						marginRight: 25,
						marginLeft: 10,
					},
				},
				View(
					{
						style: {
							flexDirection: 'row',
							alignItems: 'center',
							marginBottom: 8,
						},
					},
					Text({
						style: {
							fontSize: 16,
							fontWeight: 'bold',
							flex: 1,
						},
						text: 'Configuration JSON',
					}),
					hasError && Text({
						style: {
							fontSize: 13,
							color: Color.accentSoftElementRed1.toHex(),
							marginLeft: 8,
							maxWidth: 120,
							textAlign: 'right',
						},
						text: 'json is broken',
					}),
					View(
						{
							style: {
								marginLeft: 12,
							},
						},
						Button({
							style: {
								backgroundColor: Color.accentSoftBlue3.toHex(),
								color: Color.accentMainPrimaryalt.toHex() || '#1976d2',
								borderWidth: 1,
								borderColor: Color.accentMainPrimaryalt.toHex() || '#1976d2',
								borderRadius: 6,
								fontSize: 13,
								height: 28,
								paddingHorizontal: 10,
								paddingVertical: 0,
								minWidth: 48,
							},
							text: 'clear',
							onClick: () => this.clearConfig(),
						}),
					),
				),
				TextInput({
					style: {
						color: '#333333',
						fontSize: 16,
						fontWeight: 'normal',
						backgroundColor: '#fff',
						borderRadius: 8,
						borderWidth: 1,
						borderColor: hasError ? Color.accentSoftElementRed1.toHex() : Color.bgSeparatorPrimary.toHex(),
						padding: 10,
						height: 400,
					},
					showBBCode: true,
					enable: true,
					multiline: true,
					value: this.state.configText,
					placeholder: '{}',
					placeholderTextColor: '#80333333',
					onChangeText: (text) => {
						let parseError = false;
						let parsed = [];
						try
						{
							parsed = JSON.parse(text);
						}
						catch (e)
						{
							console.error(e);
							parseError = true;
						}

						this.setState({
							configText: text,
							config: parseError ? this.state.config : parsed,
							parseError,
						});
					},
					ref: (ref) => {
						this.inputRef = ref;
					},
					onBlur: () => {
						this.inputRef?.blur?.({ hideKeyboard: true });
					},
				}),
			);
		}

		renderPreviewStub()
		{
			return View(
				{
					style: {
						margin: 10,
						marginRight: 24,
					},
				},
				Button({
					style: {
						backgroundColor: Color.accentSoftBlue1.toHex(),
						borderRadius: 12,
						fontSize: 25,
						color: '#888',
						textAlign: 'center',
					},
					text: 'Show message',
					onClick: () => this.openDialogWidget(),
				}),
			);
		}

		openDialogWidget()
		{
			this.titleParams = {
				text: 'Message block view',
			};

			PageManager.openWidget(
				'chat.dialog',
				{
					titleParams: this.titleParams,
					backdrop: {
						mediumPositionPercent: 90,
						horizontalSwipeAllowed: false,
						onlyMediumPosition: true,
					},
				},
			)
				.then(this.onWidgetReady.bind(this))
				.catch((error) => console.error(error))
			;
		}

		onWidgetReady(widget)
		{
			widget.textField.hide();
			widget.chatJoinButton.show({ text: 'close' });
			widget.chatJoinButton.on('tap', () => widget.close());
			widget.on(EventType.dialog.messageBuilderButtonTap, (messageId, elementId, buttonId) => {
				if (buttonId === GPT_ADD_TABLE_BUTTON_ID)
				{
					this.appendGptTable();
				}
			});
			widget.on(EventType.view.close, () => {
				this.widget = null;
			});
			this.widget = widget;
			console.log('setMessages', this.preparedMessage());
			widget.setMessages([this.preparedMessage()]);
		}

		preparedMessage()
		{
			const config = { ...this.state.config };
			if (config.blocks)
			{
				const blocks = Feature.isBuilderMarkdownEnabled ? BlockMarkdown.convert(config.blocks) : config.blocks;
				config.blocks = BlockMessageElement.resolveColors(blocks);
			}

			return { ...this.toDialogWidgetItem(), builder: config };
		}

		toDialogWidgetItem()
		{
			return {
				align: null,
				attach: [],
				authorId: 1,
				avatar: null,
				avatarUrl: '',
				canBeChecked: false,
				canBeQuoted: false,
				commentInfo: null,
				forwardText: '',
				id: DIALOG_MESSAGE_ID,
				isAuthorBottomMessage: false,
				isAuthorTopMessage: false,
				isBackgroundWide: false,
				keyboard: [],
				loadText: '',
				me: false,
				message: [{ text: 'text', type: 'text' }],
				reactions: [],
				read: false,
				richLink: null,
				showAvatar: false,
				showAvatarsInReaction: false,
				showReaction: false,
				showUsername: false,
				status: 'sent',
				statusText: '',
				style: {
					isBackgroundOn: true,
					marginBottom: 4,
					marginTop: 4,
					rightTail: true,
					roundedCorners: true,
					textAlign: 'left',
				},
				testId: '',
				time: '--:--',
				title: { text: 'username' },
				type: 'builder',
				userColor: '#df532d',
				username: 'username',
			};
		}
	}

	module.exports = { BlockMessage };
});
