/**
 * @module bitrix-gpt/voice-runtime/src/analytics-events
 */
jn.define('bitrix-gpt/voice-runtime/src/analytics-events', (require, exports, module) => {
	const TOOL = 'ai';

	const Category = Object.freeze({
		VOICE: 'voice_operations',
		CHAT: 'chat_operations',
	});

	const Event = Object.freeze({
		OPEN_WIDGET: 'open_widget',
		START_RECORD: 'start_record',
		PAUSE_RECORD: 'pause_record',
		RESUME_RECORD: 'resume_record',
		CANCEL_RECORD: 'cancel_record',
		SEND_TRANSCRIPT: 'send_transcript',
		CLICK_SUGGEST: 'click_suggest',
		MINIMIZE_WIDGET: 'minimize_widget',
		CLICK_NEW_CHAT: 'click_new_chat',
		OPEN_ELEMENT: 'open_element',
		GENERATION_STOP: 'generation_stop',
	});

	const State = Object.freeze({
		SILENT: 'silent',
		LISTENING: 'listening',
		PAUSED: 'paused',
		THINKING: 'thinking',
		ANSWER: 'answer',
		ERROR: 'error',
	});

	const OpenType = Object.freeze({
		BUTTON: 'button',
		BADGE_THINKING: 'badge_thinking',
		BADGE_READY: 'badge_ready',
	});

	const CancelType = Object.freeze({
		BUTTON: 'button',
		GESTURE: 'gesture',
		INTERRUPT_BACKGROUND: 'interrupt_background',
		INTERRUPT_NAVIGATION: 'interrupt_navigation',
	});

	const StartStatus = Object.freeze({
		SUCCESS: 'success',
		NO_PERMISSION: 'error_no_permission',
	});

	const ORIGIN = 'voiceWidget';
	const SUGGEST_SET = 'default';

	const SECTION_PATTERN = /^[a-z][\d_a-z]{0,63}$/;
	const CAMEL_PATTERN = /^[a-z][\dA-Za-z]{0,63}$/;
	const ELEMENT_ID_PATTERN = /^[\dA-Za-z]{1,64}$/;
	const ELEMENT_TYPE_PATTERN = /^(task|event|file|crm_[a-z][\d_a-z]{0,31})$/;
	const DIALOG_ID_PATTERN = /^chat(\d+)$/;

	/**
	 * Allowed values of the p4 keys. Keys and values never hold `_`: the analytics validator drops
	 * a p-parameter with more than one underscore.
	 */
	const P4_VALUES = Object.freeze({
		origin: (value) => value === ORIGIN,
		state: (value) => Object.values(State).includes(value),
		hasContext: (value) => typeof value === 'boolean',
		suggestSet: (value) => value === SUGGEST_SET || value === '',
		recordLength: (value) => Number.isSafeInteger(value) && value >= 0,
		pausesCount: (value) => Number.isSafeInteger(value) && value >= 0,
		chatDetached: (value) => typeof value === 'boolean',
	});

	/**
	 * The dictionary of the widget (ADR, 3.1-3.4). Whatever is not listed never reaches the DTO, so the text of
	 * a question or an answer cannot get there.
	 *  - types/statuses: allowed values, the parameter is required;
	 *  - elementTypes: the type is an entity type of a link;
	 *  - p1: prefix of the identifier of the chosen item;
	 *  - p4: keys of the widget state in the order of the dictionary, all of them required;
	 *  - chat: the chat bound to the widget is sent (p5).
	 */
	const EVENT_SPEC = Object.freeze({
		[Event.OPEN_WIDGET]: {
			types: Object.values(OpenType), p4: ['state', 'hasContext', 'suggestSet'], chat: true,
		},
		[Event.START_RECORD]: { statuses: Object.values(StartStatus), p4: ['state'], chat: true },
		[Event.PAUSE_RECORD]: { p4: ['state', 'recordLength'], chat: true },
		[Event.RESUME_RECORD]: { p4: ['state', 'recordLength'], chat: true },
		[Event.CANCEL_RECORD]: {
			types: Object.values(CancelType), p4: ['state', 'recordLength', 'pausesCount'], chat: true,
		},
		[Event.SEND_TRANSCRIPT]: { p4: ['state', 'recordLength', 'pausesCount'], chat: true },
		[Event.CLICK_SUGGEST]: { p1: 'suggest', p4: ['state', 'suggestSet'] },
		[Event.MINIMIZE_WIDGET]: { p4: ['state', 'chatDetached'], chat: true },
		[Event.CLICK_NEW_CHAT]: { p4: ['state'], chat: true },
		[Event.OPEN_ELEMENT]: { elementTypes: true, p1: 'elementId', p4: ['state'], chat: true },
		[Event.GENERATION_STOP]: { category: Category.CHAT, p4: ['origin', 'state'], chat: true },
	});

	const CRM_TYPE_BY_ID = Object.freeze({
		1: 'lead',
		2: 'deal',
		3: 'contact',
		4: 'company',
		7: 'quote',
		31: 'smart_invoice',
	});
	const CRM_DYNAMIC_MIN_ID = 128;

	const IM_SUB_SECTION_BY_TAB = Object.freeze({
		channel: 'channel_list',
		collab: 'project_list',
		openlines: 'openline_list',
	});

	const SECTION_BY_SCREEN = Object.freeze({
		stream: ['livefeed', 'feed'],
		users: ['employees', 'employee_list'],
		'intranet.user.list': ['employees', 'employee_list'],
		'mobile.menu': ['menu', 'main'],
		'call.list': ['calls', 'call_list'],
		'call.sync': ['sync', 'main'],
		'calendar.events': ['calendar', 'calendar'],
		'calendar.event.list': ['calendar', 'calendar'],
		'tasks.dashboard': ['tasks', 'task_list'],
		'tasks.project.list': ['tasks', 'project_list'],
		'tasks.flow.list': ['tasks', 'flow_list'],
		'tasks.template.list': ['tasks', 'template_list'],
		'crm.terminal.payment.list': ['crm', 'terminal'],
		'catalog.store.document.list': ['crm', 'inventory_list'],
		'bizproc.workflow.list': ['bizproc', 'process_list'],
		'disk.file.list': ['disk', 'file_list'],
		'mail.message.list': ['mail', 'mail_list'],
		'mail.draft.list': ['mail', 'mail_list'],
		'sign.document.list': ['sign', 'document_list'],
	});

	const CRM_SCREENS = Object.freeze({
		'crm.entity.list': 'list',
		'crm.category.list': 'list',
		'mobile.entity.details': 'card',
	});

	/**
	 * @param {*} value
	 * @return {?string}
	 */
	const toSectionValue = (value) => {
		if (typeof value !== 'string')
		{
			return null;
		}

		const normalized = value.toLowerCase().replaceAll(/[^\d_a-z]/g, '_');

		return SECTION_PATTERN.test(normalized) ? normalized : null;
	};

	/**
	 * @param {{ entityTypeId?: *, entityTypeName?: * }} entity
	 * @return {?string}
	 */
	const getCrmType = ({ entityTypeId, entityTypeName } = {}) => {
		const typeId = Number(entityTypeId);
		if (Number.isSafeInteger(typeId) && typeId > 0)
		{
			if (typeId >= CRM_DYNAMIC_MIN_ID)
			{
				return 'dynamic';
			}

			if (CRM_TYPE_BY_ID[typeId])
			{
				return CRM_TYPE_BY_ID[typeId];
			}
		}

		const name = toSectionValue(entityTypeName);

		return name?.startsWith('dynamic') ? 'dynamic' : name;
	};

	/**
	 * @param {object} context
	 * @return {string}
	 */
	const getImSubSection = ({ tabId, recentSection, filter } = {}) => {
		const tab = IM_SUB_SECTION_BY_TAB[tabId] ? tabId : recentSection;
		if (IM_SUB_SECTION_BY_TAB[tab])
		{
			return IM_SUB_SECTION_BY_TAB[tab];
		}

		if (/^\d+$/.test(String(filter?.id ?? '')))
		{
			return 'folder_list';
		}

		return 'chat_list';
	};

	/**
	 * The screen of the widget in terms of the section reference of the widget analytics (ADR, 3.2).
	 *
	 * @param {?object} context
	 * @return {{ section?: string, subSection?: string }}
	 */
	const resolveVoiceSection = (context) => {
		const voiceContext = context ?? {};
		const { screen, module: moduleId, pageContext } = voiceContext;
		if (Object.prototype.hasOwnProperty.call(SECTION_BY_SCREEN, screen))
		{
			const [section, subSection] = SECTION_BY_SCREEN[screen];

			return { section, subSection };
		}

		if (screen === 'im.recent')
		{
			return { section: 'im', subSection: getImSubSection(voiceContext) };
		}

		const crmType = Object.prototype.hasOwnProperty.call(CRM_SCREENS, screen) ? getCrmType(voiceContext) : null;
		if (crmType)
		{
			return { section: 'crm', subSection: `${crmType}_${CRM_SCREENS[screen]}` };
		}

		const section = toSectionValue(moduleId ?? pageContext?.system?.module);

		return section ? { section } : {};
	};

	/**
	 * The state of the widget at the moment of an action (ADR, 3.1).
	 *
	 * @param {?object} snapshot
	 * @return {string}
	 */
	const resolveVoiceState = (snapshot) => {
		const { transcriptionError, sending, phase } = snapshot ?? {};
		if (transcriptionError)
		{
			return State.ERROR;
		}

		if (sending || phase === 'thinking')
		{
			return State.THINKING;
		}

		switch (phase)
		{
			case 'answer':
				return State.ANSWER;
			case 'recording':
				return State.LISTENING;
			case 'paused':
				return State.PAUSED;
			default:
				return State.SILENT;
		}
	};

	/** Links of an answer to entities: [pattern, type by the captured groups]; the last group is the id. */
	const ELEMENT_ROUTES = Object.freeze([
		[/\/tasks\/task\/view\/(\d+)\//, () => 'task'],
		[/\/task\/comments\/(\d+)\//, () => 'task'],
		[/\/calendar\/\?(?:[^#]*&)?EVENT_ID=(\d+)/, () => 'event'],
		[/\/type\/(\d+)\/details\/(\d+)\//, (typeId) => crmElementType(getCrmType({ entityTypeId: typeId }))],
		[/\/crm\/([_a-z]+)\/details\/(\d+)\//, (typeName) => crmElementType(getCrmType({ entityTypeName: typeName }))],
		[/\/(?:disk\/file|board|sheet|pres|doc|picture|media|file|audio|html)\/([\dA-Za-z]+)(?=[#/?]|$)/, () => 'file'],
	]);

	/**
	 * @param {?string} crmType
	 * @return {?string}
	 */
	function crmElementType(crmType)
	{
		return crmType ? `crm_${crmType}` : null;
	}

	/**
	 * The entity behind a link of an answer; other links are not entities created by the agent.
	 *
	 * @param {*} url
	 * @return {?{ type: string, id: string }}
	 */
	const parseElementUrl = (url) => {
		if (typeof url !== 'string' || url === '')
		{
			return null;
		}

		for (const [pattern, getType] of ELEMENT_ROUTES)
		{
			const match = pattern.exec(url);
			if (match)
			{
				const groups = match.slice(1);
				const id = groups[groups.length - 1];
				const type = getType(...groups);

				return type && ELEMENT_TYPE_PATTERN.test(type) && ELEMENT_ID_PATTERN.test(id) ? { type, id } : null;
			}
		}

		return null;
	};

	/**
	 * @param {*} dialogId
	 * @return {?number}
	 */
	const getChatId = (dialogId) => {
		const match = typeof dialogId === 'string' ? DIALOG_ID_PATTERN.exec(dialogId) : null;
		const chatId = match ? Number(match[1]) : 0;

		return Number.isSafeInteger(chatId) && chatId > 0 ? chatId : null;
	};

	/**
	 * `urgent_tasks` -> `urgentTasks`: a p-parameter holds a single underscore.
	 *
	 * @param {*} key
	 * @return {?string}
	 */
	const toCamelKey = (key) => {
		if (typeof key !== 'string')
		{
			return null;
		}

		const camel = key.toLowerCase().replaceAll(/_([\da-z])/g, (match, char) => char.toUpperCase());

		return CAMEL_PATTERN.test(camel) ? camel : null;
	};

	/**
	 * @param {string[]} keys
	 * @param {object} values
	 * @return {?string}
	 */
	const buildP4 = (keys, values) => {
		const state = {};
		for (const key of keys)
		{
			const value = key === 'origin' ? ORIGIN : values[key];
			if (!P4_VALUES[key](value))
			{
				return null;
			}

			state[key] = value;
		}

		return JSON.stringify(state);
	};

	/**
	 * @typedef {Object} VoiceEventParams
	 * @property {string} [section]
	 * @property {string} [subSection]
	 * @property {string} [dialogId]
	 * @property {string} [type]
	 * @property {string} [status]
	 * @property {string} [suggestKey] key of a chip, e.g. `urgent_tasks`
	 * @property {string} [elementId]
	 * @property {string} [state]
	 * @property {boolean} [hasContext]
	 * @property {string} [suggestSet]
	 * @property {number} [recordLength]
	 * @property {number} [pausesCount]
	 * @property {boolean} [chatDetached]
	 */

	// The builders below return the fields of the DTO, or `null` when a required value is out of the dictionary.

	const buildType = ({ types, elementTypes }, { type }) => {
		if (!types && !elementTypes)
		{
			return {};
		}

		const isKnown = types ? types.includes(type) : typeof type === 'string' && ELEMENT_TYPE_PATTERN.test(type);

		return isKnown ? { type } : null;
	};

	const buildStatus = ({ statuses }, { status }) => {
		if (!statuses)
		{
			return {};
		}

		return statuses.includes(status) ? { status } : null;
	};

	const buildSection = ({ section, subSection }) => {
		if (!section || toSectionValue(section) !== section)
		{
			return {};
		}

		return subSection && toSectionValue(subSection) === subSection
			? { c_section: section, c_sub_section: subSection }
			: { c_section: section };
	};

	const buildItem = ({ p1 }, { suggestKey, elementId }) => {
		if (p1 === 'suggest')
		{
			const key = toCamelKey(suggestKey);

			return key ? { p1: `suggest_${key}` } : null;
		}

		if (p1 === 'elementId')
		{
			return ELEMENT_ID_PATTERN.test(String(elementId ?? '')) ? { p1: `elementId_${elementId}` } : null;
		}

		return {};
	};

	const buildState = ({ p4 }, values) => {
		if (!p4)
		{
			return {};
		}

		const state = buildP4(p4, values);

		return state === null ? null : { p4: state };
	};

	const buildChat = ({ chat }, { dialogId }) => {
		const chatId = chat ? getChatId(dialogId) : null;

		return chatId ? { p5: `chatId_${chatId}` } : {};
	};

	/**
	 * Builds the DTO of an event of the voice widget. An unknown event or a value out of the dictionary gives
	 * `null`; an unfit screen or dialog id is just left out.
	 *
	 * @param {string} event
	 * @param {VoiceEventParams} [params]
	 * @return {?AnalyticsDTO}
	 */
	const buildVoiceEvent = (event, params = {}) => {
		const spec = Object.prototype.hasOwnProperty.call(EVENT_SPEC, event) ? EVENT_SPEC[event] : null;
		if (!spec)
		{
			return null;
		}

		const values = params ?? {};
		const fields = [
			buildType(spec, values),
			buildStatus(spec, values),
			buildSection(values),
			buildItem(spec, values),
			buildState(spec, values),
			buildChat(spec, values),
		];
		if (fields.includes(null))
		{
			return null;
		}

		return Object.assign({ tool: TOOL, category: spec.category ?? Category.VOICE, event }, ...fields);
	};

	module.exports = {
		Event,
		State,
		OpenType,
		CancelType,
		StartStatus,
		ORIGIN,
		SUGGEST_SET,
		buildVoiceEvent,
		resolveVoiceSection,
		resolveVoiceState,
		parseElementUrl,
	};
});
