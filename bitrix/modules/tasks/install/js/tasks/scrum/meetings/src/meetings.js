import { Dom, Event, Extension, Loc, Tag, Text, Type } from 'main.core';
import { BaseEvent } from 'main.core.events';
import { Loader } from 'main.loader';
import { Menu, Popup } from 'main.popup';

import {
	FocusNavigator,
	InteractivityChecker,
	LiveAnnouncer,
	RESTORE_FOCUS_EVENT,
} from 'ui.a11y';
import { PopupComponentsMaker } from 'ui.popupcomponentsmaker';

import { CreatedEvent, CreatedEventType } from './created.event';
import { ListEvents } from './list.events';
import { RequestSender } from './request.sender';
import { Culture, CultureData } from './culture';

import 'ui.design-tokens';
import 'ui.fonts.opensans';
import 'ui.icons.b24';
import 'ui.icons.service';

import '../css/base.css';

type Params = {
	groupId: number
}

type MeetingsResponse = {
	data: {
		listEvents: Array<CreatedEventType>,
		mapCreatedEvents: ?MapCreatedEvents,
		todayEvent: ?CreatedEventType,
		isTemplatesClosed: boolean,
		defaultSprintDuration: number,
		calendarSettings: CalendarSettings,
		culture: CultureData
	}
}

type CalendarSettings = {
	workTimeStart: number,
	weekDays: Object,
	weekStart: Object,
	interval: number
}

type ChatsResponse = {
	data: {
		chats: Array<Chat>
	}
}

type MapCreatedEvents = {
	daily?: number,
	planning?: number,
	review?: number,
	retrospective?: number
}

type Chat = {
	id: number,
	type: string,
	icon: string,
	name: string,
	users: Array<ChatUser>
}

type ChatUser = {
	id: number,
	photo: {
		src: string,
	},
	name: string,
	pathToUser: string
}

type EventTemplate = {
	id: string,
	entityId: string,
	name: string,
	desc: string,
	from: Date,
	to: Date,
	rrule: Rrule,
	roles: Array<EntityList>,
	uiClass: string,
	color: string,
	hint: string
}

type EntityList = {
	id: string,
	entityId: string
}

type Rrule = {
	FREQ: string,
	INTERVAL: number,
	BYDAY: {
		WE: string,
		FR: string
	}
}

type CalendarFormData = {
	name: string,
	description: string,
	color: string,
	from?: Date,
	to?: Date,
	rrule?: Rrule,
}

type CalendarEventSubscription = {
	subscribe: Function,
	unsubscribe: Function,
}

type RecurringEventTemplateParams = {
	id: string,
	name: string,
	hint: string,
	uiClass: string,
	color: string,
	groupId: number,
	calendarSettings: CalendarSettings,
	weekStartDayNumber: number,
	includeAssistant: boolean,
	getNextWeekStartDate: Function,
}

const POPUP_VIEWPORT_MARGIN = 8;
const POPUP_MIN_VIEWPORT_HEIGHT = 200;
const POPUP_WIDTH = 350;
const POPUP_ANGLE_ARROW_CENTER = 16;

function createCalendarEventSubscription(
	eventEmitter,
	sliderId: string,
	onEntrySave: Function,
): CalendarEventSubscription
{
	let entrySaveHandler = null;
	let sliderLoadHandler = null;
	let sliderCloseHandler = null;
	let isSubscribed = false;
	let isSliderLoadSubscribed = false;
	let unsubscribeTimer = null;

	const isTargetSlider = (event: BaseEvent): boolean => {
		const [sliderEvent] = event.getCompatData();

		return sliderId === sliderEvent?.getSlider()?.getUrl()?.toString();
	};

	const unsubscribeSliderLoad = () => {
		if (!isSliderLoadSubscribed)
		{
			return;
		}

		isSliderLoadSubscribed = false;
		eventEmitter?.unsubscribe('SidePanel.Slider:onLoad', sliderLoadHandler);
	};

	const clearUnsubscribeTimer = () => {
		if (unsubscribeTimer !== null)
		{
			window.clearTimeout(unsubscribeTimer);
			unsubscribeTimer = null;
		}
	};

	const unsubscribe = () => {
		clearUnsubscribeTimer();

		if (!isSubscribed)
		{
			return;
		}

		isSubscribed = false;
		unsubscribeSliderLoad();
		eventEmitter?.unsubscribe('SidePanel.Slider:onCloseComplete', sliderCloseHandler);
		if (entrySaveHandler)
		{
			eventEmitter?.unsubscribe('BX.Calendar:onEntrySave', entrySaveHandler);
			entrySaveHandler = null;
		}
	};

	sliderLoadHandler = (event: BaseEvent) => {
		if (!isTargetSlider(event))
		{
			return;
		}

		unsubscribeSliderLoad();
		entrySaveHandler = (baseEvent: BaseEvent) => {
			const data = baseEvent.getData();
			if (sliderId === data.sliderId)
			{
				unsubscribe();
				onEntrySave(data);
			}
		};
		eventEmitter.subscribe('BX.Calendar:onEntrySave', entrySaveHandler);
	};

	sliderCloseHandler = (event: BaseEvent) => {
		if (isTargetSlider(event) && unsubscribeTimer === null)
		{
			unsubscribeTimer = window.setTimeout(() => {
				unsubscribeTimer = null;
				unsubscribe();
			}, 0);
		}
	};

	return {
		subscribe: () => {
			if (isSubscribed)
			{
				return;
			}

			isSubscribed = true;
			isSliderLoadSubscribed = true;
			eventEmitter.subscribe('SidePanel.Slider:onLoad', sliderLoadHandler);
			eventEmitter.subscribe('SidePanel.Slider:onCloseComplete', sliderCloseHandler);
		},
		unsubscribe,
	};
}

function showCalendarSlider(SliderLoader, sliderId: string, formData: CalendarFormData, roles, groupId: number)
{
	new SliderLoader(
		0,
		{
			sliderId,
			participantsSelectorEntityList: [
				{
					id: 'user',
				},
				{
					id: 'project-roles',
					options: {
						projectId: groupId,
					},
					dynamicLoad: true,
				},
			],
			formDataValue: formData,
			participantsEntityList: roles,
			type: 'group',
			ownerId: groupId,
		},
	).show();
}

function createProjectRoles(groupId: number, includeAssistant: boolean): Array<EntityList>
{
	const roleIds = includeAssistant ? ['A', 'M', 'E'] : ['M', 'E'];

	return roleIds.map((roleId) => ({
		id: `${groupId}_${roleId}`,
		entityId: 'project-roles',
	}));
}

function createDailyEventTemplate(groupId: number, calendarSettings: CalendarSettings): EventTemplate
{
	return {
		id: 'daily',
		entityId: 'project-roles',
		name: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_DAILY'),
		desc: '',
		from: new Date((new Date()).setHours(calendarSettings.workTimeStart, 0, 0)),
		to: new Date((new Date()).setHours(calendarSettings.workTimeStart, 15, 0)),
		rrule: {
			FREQ: 'WEEKLY',
			INTERVAL: 1,
			BYDAY: calendarSettings.weekDays,
		},
		roles: createProjectRoles(groupId, false),
		uiClass: 'widget-meetings__sprint-daily',
		color: '#2FC6F6',
		hint: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_DAILY'),
	};
}

function createRecurringEventTemplate(params: RecurringEventTemplateParams): EventTemplate
{
	const {
		id,
		name,
		hint,
		uiClass,
		color,
		groupId,
		calendarSettings,
		weekStartDayNumber,
		includeAssistant,
		getNextWeekStartDate,
	} = params;

	return {
		id,
		entityId: 'project-roles',
		name,
		desc: '',
		from: new Date(
			getNextWeekStartDate(weekStartDayNumber)
				.setHours(calendarSettings.workTimeStart, 0, 0),
		),
		to: new Date(
			getNextWeekStartDate(weekStartDayNumber)
				.setHours(calendarSettings.workTimeStart + 1, 0, 0),
		),
		rrule: {
			FREQ: 'WEEKLY',
			INTERVAL: calendarSettings.interval,
			BYDAY: calendarSettings.weekStart,
		},
		roles: createProjectRoles(groupId, includeAssistant),
		uiClass,
		color,
		hint,
	};
}

export class Meetings
{
	constructor(params: Params)
	{
		this.groupId = parseInt(params.groupId, 10);

		this.requestSender = new RequestSender();

		this.todayEvent = new CreatedEvent();
		this.listEvents = new ListEvents();
		this.todayEvent.subscribe('showView', this.onShowView.bind(this));
		this.listEvents.subscribe('showView', this.onShowView.bind(this));

		this.menu = null;
		this.popup = null;
		this.popupContentNode = null;
		this.meetingsNode = null;
		this.chatsNode = null;
		this.meetingsSectionNode = null;
		this.chatsSectionNode = null;
		this.eventsStatusNode = null;
		this.chatsStatusNode = null;
		this.liveAnnouncer = null;
		this.eventTemplatesMenu = null;
		this.eventTemplatesMenuButton = null;
		this.errorMessageBox = null;
		this.popupRestoreFocusTarget = null;
		this.externalFocusRestoreGuard = null;
		this.popupNaturalWidth = null;
		this.popupResizeTarget = null;
		this.popupResizeHandler = null;
		this.popupOverlayResizeFrame = null;
		this.eventTemplatesMenuNaturalWidth = null;
		this.eventTemplatesMenuResizeTarget = null;
		this.eventTemplatesMenuResizeHandler = null;

		this.surfaceGeneration = 0;
		this.operationGenerations = new Map();
		this.operationTokens = new Map();
		this.busyOwners = new WeakMap();
		this.clearedOperations = new WeakSet();

		this.refreshTitleIds();
	}

	refreshTitleIds()
	{
		const titleIdSuffix = Text.getRandom();

		this.eventsSectionTitleId = `tasks-scrum-meetings-events-title-${titleIdSuffix}`;
		this.chatsSectionTitleId = `tasks-scrum-meetings-chats-title-${titleIdSuffix}`;
		this.todayEventTitleId = `tasks-scrum-meetings-today-title-${titleIdSuffix}`;
	}

	showMenu(targetNode: HTMLElement)
	{
		this.clearExternalFocusRestoreGuard();

		if (this.menu && this.menu.isShown())
		{
			this.menu.close();

			return;
		}

		this.sendOpenSectionAnalytics();
		const surfaceGeneration = this.openSurface();
		this.popupRestoreFocusTarget = targetNode;
		const response = this.requestSender.getMeetings({
			groupId: this.groupId,
		}).then((meetingsResponse: MeetingsResponse) => {
			if (this.isSurfaceCurrent(surfaceGeneration))
			{
				Culture.getInstance().setData(meetingsResponse.data.culture);
			}

			return meetingsResponse;
		});

		const meetingsContent = this.renderMeetings(response, surfaceGeneration);
		const chatsContent = this.renderChats(response, surfaceGeneration);
		this.eventsStatusNode = this.renderSectionStatus('scrum-meetings-status-events');
		this.chatsStatusNode = this.renderSectionStatus('scrum-meetings-status-chats');
		let popup = null;
		let liveAnnouncer = null;

		popup = new Popup({
			id: 'tasks-scrum-meetings-widget-popup',
			bindElement: targetNode,
			ariaLabel: Loc.getMessage('TSM_MEETINGS_POPUP_ARIA_LABEL'),
			angle: {
				offset: (POPUP_WIDTH / 2) - POPUP_ANGLE_ARROW_CENTER,
			},
			closeByEsc: true,
			overlay: true,
			focusTrap: {
				isolateOutside: true,
				preventScroll: false,
				initialFocus: () => this.getInitialFocusTarget(popup, surfaceGeneration),
				restoreFocus: this.createRestoreFocusHandler(targetNode, () => popup.getPopupContainer()),
			},
			events: {
				onClose: () => this.handlePopupClose(popup, surfaceGeneration),
				onDestroy: () => this.handlePopupDestroy(popup, liveAnnouncer),
			},
		});

		this.initializeMenu(
			targetNode,
			popup,
			this.withSectionFallback(meetingsContent, surfaceGeneration),
			this.withSectionFallback(chatsContent, surfaceGeneration),
		);

		liveAnnouncer = new LiveAnnouncer({
			container: popup.getPopupContainer(),
		});
		this.liveAnnouncer = liveAnnouncer;

		const operation = this.beginOperation(
			'getMeetings',
			[this.meetingsSectionNode, this.chatsSectionNode],
		);

		response
			.then(() => Promise.all([meetingsContent, chatsContent]))
			.then(() => {
				if (!this.completeOperation(operation))
				{
					return;
				}

				this.connectSectionsToHeadings();
				this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENTS_LOADED');
				this.setSectionStatus(this.chatsStatusNode, 'TSM_CHATS_LOADED');
				this.focusLoadedContent(popup, surfaceGeneration);
			})
			.catch((errorResponse) => {
				this.handleRequestError(
					operation,
					errorResponse,
					'TSM_MEETINGS_LOAD_ERROR',
					this.popupContentNode,
					[this.eventsStatusNode, this.chatsStatusNode],
				);
			})
		;

		this.menu.show();
		this.bindPopupResize(popup);
		this.setLoadingStatusesAfterFrame(operation);
	}

	setLoadingStatusesAfterFrame(operation: Object)
	{
		window.requestAnimationFrame(() => {
			if (!this.isOperationCurrent(operation))
			{
				return;
			}

			this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENTS_LOADING');
			this.setSectionStatus(this.chatsStatusNode, 'TSM_CHATS_LOADING');
		});
	}

	initializeMenu(
		targetNode: HTMLElement,
		popup: Popup,
		meetingsContent: Promise,
		chatsContent: Promise,
	)
	{
		this.menu = new PopupComponentsMaker({
			id: 'tasks-scrum-meetings-widget',
			target: targetNode,
			width: POPUP_WIDTH,
			cacheable: false,
			popupLoader: popup,
			content: [
				{
					attrs: {
						'data-role': 'meetings-section',
						'data-testid': 'scrum-meetings-section-events',
						role: 'region',
						'aria-label': Loc.getMessage('TSM_MEETINGS_HEADER_TITLE'),
					},
					html: [
						{
							html: meetingsContent,
						},
					],
				},
				{
					attrs: {
						'data-role': 'chats-section',
						'data-testid': 'scrum-meetings-section-chats',
						role: 'region',
						'aria-label': Loc.getMessage('TSM_CHATS_HEADER_TITLE'),
					},
					html: [
						{
							html: chatsContent,
						},
					],
				},
			],
		});
		this.popup = this.menu.getPopup();
		this.popupContentNode = this.menu.getContentWrapper();
		Dom.addClass(this.popup.getPopupContainer(), 'tasks-scrum__widget-meetings--popup');
		Dom.addClass(this.popupContentNode, 'tasks-scrum__widget-meetings--popup-content');
		Dom.attr(this.popupContentNode, {
			tabindex: '-1',
			'data-testid': 'scrum-meetings-dialog',
		});
		this.meetingsSectionNode = this.popupContentNode.querySelector('[data-role="meetings-section"]');
		this.chatsSectionNode = this.popupContentNode.querySelector('[data-role="chats-section"]');
		Dom.prepend(this.eventsStatusNode, this.meetingsSectionNode);
		Dom.prepend(this.chatsStatusNode, this.chatsSectionNode);
	}

	connectSectionsToHeadings()
	{
		const sections = [
			[this.meetingsSectionNode, this.eventsSectionTitleId],
			[this.chatsSectionNode, this.chatsSectionTitleId],
		];

		sections.forEach(([sectionNode, headingId]) => {
			if (!Type.isElementNode(sectionNode?.querySelector(`#${headingId}`)))
			{
				return;
			}

			Dom.attr(sectionNode, {
				'aria-label': null,
				'aria-labelledby': headingId,
			});
		});
	}

	renderSectionStatus(testId: string): HTMLElement
	{
		return Tag.render`
			<span
				class="tasks-scrum__widget-meetings--visually-hidden"
				role="status"
				aria-live="polite"
				aria-atomic="true"
				data-testid="${testId}"
			></span>
		`;
	}

	renderMeetings(response: Promise, surfaceGeneration: number): Promise
	{
		return response.then(
			(meetingsResponse: MeetingsResponse) => {
				if (!this.isSurfaceCurrent(surfaceGeneration))
				{
					return null;
				}

				this.meetingsNode = Tag.render`
					<div class="tasks-scrum__widget-meetings tasks-scrum__widget-meetings--scope">
						${this.renderMeetingsHeader(meetingsResponse)}
						${this.renderEventTemplates(meetingsResponse)}
						${this.renderScheduledMeetings(meetingsResponse)}
					</div>
				`
				;

				return this.meetingsNode;
			},
			() => this.renderSectionFallback(surfaceGeneration),
		);
	}

	renderChats(response: Promise, surfaceGeneration: number): Promise
	{
		return response.then(
			(chatsResponse: ChatsResponse) => {
				if (!this.isSurfaceCurrent(surfaceGeneration))
				{
					return null;
				}

				const chats = chatsResponse.data.chats;

				this.chatsNode = Tag.render`
					<div class="tasks-scrum__widget-meetings tasks-scrum__widget-meetings--scope">
						<div class="tasks-scrum__widget-meetings--header">
							<div
								class="ui-icon ui-icon-service-livechat tasks-scrum__widget-meetings--icon-chats"
								aria-hidden="true"
							><i></i></div>
							<div
								class="tasks-scrum__widget-meetings--header-title"
								id="${this.chatsSectionTitleId}"
							>
								${Loc.getMessage('TSM_CHATS_HEADER_TITLE')}
							</div>
						</div>
						${this.renderChatsList(chats)}
						${this.renderChatsEmpty(chats)}
	
					</div>
				`;

				return this.chatsNode;
			},
			() => this.renderSectionFallback(surfaceGeneration),
		);
	}

	renderSectionFallback(surfaceGeneration: number): ?HTMLElement
	{
		return this.isSurfaceCurrent(surfaceGeneration)
			? Tag.render`<div class="tasks-scrum__widget-meetings tasks-scrum__widget-meetings--scope"></div>`
			: null
		;
	}

	withSectionFallback(content: Promise, surfaceGeneration: number): Promise
	{
		return content.catch(() => this.renderSectionFallback(surfaceGeneration));
	}

	renderChatsList(chats: Array<Chat>): HTMLElement
	{
		const visibility = chats.length > 0 ? '--visible' : '';

		return Tag.render`
			<ul class="tasks-scrum__widget-meetings--chat-content ${visibility}" role="list">
				${
					chats.map((chat: Chat) => {
						const chatIconClass = Type.isStringFilled(chat.icon) ? '' : 'default';
						const chatNameId = `tasks-scrum-meetings-chat-${chat.id}-name`;
						const chatParticipantsId = `tasks-scrum-meetings-chat-${chat.id}-participants`;
						const chatParticipants = chat.users
							.map((user: ChatUser) => user.name)
							.filter((name: string) => Type.isStringFilled(name))
							.join(', ')
						;
						const chatNode = Tag.render`
							<li class="tasks-scrum__widget-meetings--chat-item">
								<button
									type="button"
									class="tasks-scrum__widget-meetings--chat-container"
									aria-describedby="${chatParticipantsId}"
									data-testid="scrum-meetings-chat-${chat.id}"
								>
									<div
										class="ui-icon ui-icon-common-company tasks-scrum__widget-meetings--chat-icon"
										aria-hidden="true"
									>
										<i class="chat-icon ${chatIconClass}"></i>
									</div>
									<div class="tasks-scrum__widget-meetings--chat-info">
										<div class="tasks-scrum__widget-meetings--chat-name" id="${chatNameId}">
											${Text.encode(chat.name)}
										</div>
										<div class="users-icon tasks-scrum__widget-meetings--chat-users">
											${this.renderChatUser(chat.users)}
										</div>
									</div>
								</button>
								<span
									class="tasks-scrum__widget-meetings--visually-hidden"
									id="${chatParticipantsId}"
								>${Text.encode(chatParticipants)}</span>
							</li>
						`;
						const chatButton = chatNode.querySelector('button');
						Dom.attr(chatButton, 'aria-label', Loc.getMessage('TSM_MEETINGS_CHAT_ACCESSIBLE_NAME', {
							'#CHAT_NAME#': chat.name,
						}));

						this.setIconBackground(chatNode.querySelector('.chat-icon'), chat.icon);
						Event.bind(chatButton, 'click', this.openChat.bind(this, chat, chatButton));

						return chatNode;
					})
				}
			</ul>
		`;
	}

	openChat(chat: Chat, chatNode: HTMLElement)
	{
		const loader = new Loader({
			target: chatNode,
			size: 34,
			mode: 'inline',
			color: 'rgba(82, 92, 105, 0.9)',
		});

		loader.show();
		const operation = this.beginOperation(
			'getChat',
			[chatNode, this.chatsSectionNode],
			() => loader.hide(),
		);
		this.setSectionStatus(this.chatsStatusNode, 'TSM_CHAT_OPENING', {
			'#CHAT_NAME#': chat.name,
		});

		this.requestSender.getChat({
			groupId: this.groupId,
			chatId: chat.id,
		})
			.then(() => {
				if (!this.isOperationCurrent(operation))
				{
					return;
				}

				try
				{
					const messenger = top.window.BXIM;
					if (!messenger || !Type.isFunction(messenger.openMessenger))
					{
						throw new TypeError('Messenger entry point is unavailable');
					}

					messenger.openMessenger(`chat${parseInt(chat.id, 10)}`);
				}
				catch
				{
					this.handleClientError(
						operation,
						'TSM_MEETINGS_CHAT_OPEN_ERROR',
						chatNode,
						[this.chatsStatusNode],
					);

					return;
				}

				this.completeOperation(operation);
				this.closeForExternalEntry();
			})
			.catch((errorResponse) => {
				this.handleRequestError(
					operation,
					errorResponse,
					'TSM_MEETINGS_CHAT_OPEN_ERROR',
					chatNode,
					[this.chatsStatusNode],
				);
			})
		;
	}

	renderChatUser(users: Array<ChatUser>): HTMLElement
	{
		const uiIconClasses = 'tasks-scrum__widget-meetings--chat-icon-user ui-icon ui-icon-common-user';

		return Tag.render`
			${
				users.map((user: ChatUser) => {
					const userNode = Tag.render`
						<div
							class="user-icon ${uiIconClasses}"
							title="${Text.encode(user.name)}"
							aria-hidden="true"
						>
							<i></i>
						</div>
					`;

					this.setIconBackground(userNode.querySelector('i'), user.photo?.src);

					return userNode;
				})
			}
		`;
	}

	setIconBackground(iconNode: ?HTMLElement, iconUrl: ?string)
	{
		if (Type.isElementNode(iconNode) && Type.isStringFilled(iconUrl))
		{
			const cssSafeIconUrl = encodeURI(iconUrl).replaceAll("'", '%27');
			Dom.style(iconNode, 'backgroundImage', `url('${cssSafeIconUrl}')`);
		}
	}

	renderChatsEmpty(chats: Array<Chat>): HTMLElement
	{
		const visibility = chats.length > 0 ? '' : '--visible';

		return Tag.render`
			<div class="tasks-scrum__widget-meetings--content">
				<div class="tasks-scrum__widget-meetings--empty-chats ${visibility}">
					<div class="tasks-scrum__widget-meetings--empty-name">
						${Loc.getMessage('TSM_CHATS_EMPTY_TITLE')}
					</div>
					<div class="tasks-scrum__widget-meetings--empty-text">
						${Loc.getMessage('TSM_CHATS_EMPTY_TEXT')}
					</div>
				</div>
			</div>
		`;
	}

	renderMeetingsHeader(response: MeetingsResponse): HTMLElement
	{
		const calendarSettings = response.data.calendarSettings;

		const uiClasses = 'ui-btn-split ui-btn-light-border ui-btn-xs ui-btn-light ui-btn-no-caps ui-btn-round';

		const node = Tag.render`
			<div class="tasks-scrum__widget-meetings--header">

				<div
					class="ui-icon ui-icon-service-calendar tasks-scrum__widget-meetings--icon-calendar"
					aria-hidden="true"
				>
					<i></i>
				</div>

				<div
					class="tasks-scrum__widget-meetings--header-title"
					id="${this.eventsSectionTitleId}"
				>
					${Loc.getMessage('TSM_MEETINGS_HEADER_TITLE')}
				</div>

				<div class="tasks-scrum__widget-meetings--btn-create ${uiClasses}">
					<button
						type="button"
						class="ui-btn-main"
						data-role="create-default-event"
						data-testid="scrum-meetings-create-default"
					>
						${Loc.getMessage('TSM_MEETINGS_CREATE_BUTTON')}
					</button>
					<button
						type="button"
						class="ui-btn-menu"
						data-role="show-menu-event-templates"
						aria-label="${Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_MENU_BUTTON_LABEL')}"
						aria-haspopup="menu"
						aria-expanded="false"
						data-testid="scrum-meetings-create-menu"
					></button>
				</div>

			</div>
		`;

		const button = node.querySelector('[data-role="create-default-event"]');
		const menu = node.querySelector('.ui-btn-menu');

		Event.bind(button, 'click', this.showEventSidePanel.bind(this));
		Event.bind(menu, 'click', this.showMenuWithEventTemplates.bind(this, menu, calendarSettings));

		return node;
	}

	renderEventTemplates(response: MeetingsResponse): HTMLElement
	{
		const mapCreatedEvents = response.data.mapCreatedEvents;
		const listEvents = response.data.listEvents;
		const isTemplatesClosed = response.data.isTemplatesClosed;
		const calendarSettings = response.data.calendarSettings;
		const availableEventTemplates = this.getAvailableEventTemplates(calendarSettings, mapCreatedEvents);

		const templateVisibility = (
			isTemplatesClosed
			|| availableEventTemplates.length === 0
				? ''
				: '--visible'
		);
		const emptyVisibility = (isTemplatesClosed && listEvents.length === 0 ? '--visible' : '');

		const contentVisibilityClass = emptyVisibility === '' && templateVisibility === '' ? '--content-hidden' : '';

		const node = Tag.render`
			<div class="tasks-scrum__widget-meetings--content ${contentVisibilityClass}">

				<div
					class="tasks-scrum__widget-meetings--creation-block ${templateVisibility}"
					data-testid="scrum-meetings-templates-block"
				>
					<button
						type="button"
						class="tasks-scrum__widget-meetings--creation-close-btn"
						data-role="close-event-templates"
						aria-label="${Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_CLOSE_BUTTON_LABEL')}"
						data-testid="scrum-meetings-close-templates"
					></button>
					<div class="tasks-scrum__widget-meetings--create-element-info">
						${Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_INFO')}
					</div>
					<ul class="tasks-scrum__widget-meetings--creation-list" role="list">
						${availableEventTemplates.map((eventTemplate) => this.renderEventTemplate(eventTemplate))}
					</ul>
				</div>
	
				<div
					class="tasks-scrum__widget-meetings--empty-meetings ${emptyVisibility}"
					data-testid="scrum-meetings-meetings-empty"
				>
					<div class="tasks-scrum__widget-meetings--empty-name">
						${Loc.getMessage('TSM_MEETINGS_EMPTY_TITLE')}
					</div>
					<div class="tasks-scrum__widget-meetings--empty-text">
						${Loc.getMessage('TSM_MEETINGS_EMPTY_TEXT')}
					</div>
					${
						availableEventTemplates.length > 0
							? Tag.render`
								<button
									type="button"
									class="tasks-scrum__widget-meetings--one-click-btn ui-qr-popupcomponentmaker__btn"
									data-testid="scrum-meetings-show-templates"
								>
									${Loc.getMessage('TSM_MEETINGS_CREATE_ONE_CLICK')}
								</button>
							`
							: ''
					}
				</div>
			</div>
		`;

		const closeButton = node.querySelector('.tasks-scrum__widget-meetings--creation-close-btn');
		const oneClickButton = node.querySelector('.tasks-scrum__widget-meetings--one-click-btn');

		const templatesNode = node.querySelector('.tasks-scrum__widget-meetings--creation-block');
		const emptyNode = node.querySelector('.tasks-scrum__widget-meetings--empty-meetings');

		Event.bind(
			closeButton,
			'click',
			this.closeEventTemplates.bind(this, closeButton, templatesNode, emptyNode, listEvents.length > 0),
		);
		if (Type.isElementNode(oneClickButton))
		{
			Event.bind(oneClickButton, 'click', () => {
				Dom.addClass(templatesNode, '--visible');
				Dom.removeClass(emptyNode, '--visible');

				const firstTemplateButton = templatesNode.querySelector(
					'.tasks-scrum__widget-meetings--create-element-action',
				);
				if (InteractivityChecker.isFocusable(firstTemplateButton))
				{
					FocusNavigator.focusTarget(firstTemplateButton, { preventScroll: false });
				}
			});
		}

		return node;
	}

	renderScheduledMeetings(response: MeetingsResponse): HTMLElement
	{
		const todayEvent = response.data.todayEvent;
		const listEvents = response.data.listEvents;

		const todayEventVisibility = (Type.isNull(todayEvent) ? '' : '--visible');
		const todayEventItem = Type.isNull(todayEvent)
			? ''
			: Tag.render`
				<li class="tasks-scrum__widget-meetings--timetable-item">
					${this.todayEvent.render(todayEvent)}
				</li>
			`
		;

		this.listEvents.setTodayEvent(todayEvent);

		return Tag.render`
			<div class="tasks-scrum__widget-meetings--timetable">
				<div class="tasks-scrum__widget-meetings--timetable-container ${todayEventVisibility}">
					<div
						class="tasks-scrum__widget-meetings--timetable-title"
						id="${this.todayEventTitleId}"
					>
						${Loc.getMessage('TSM_TODAY_EVENT_TITLE')}
					</div>
					<ul
						class="tasks-scrum__widget-meetings--timetable-list"
						role="list"
						aria-labelledby="${this.todayEventTitleId}"
					>
						${todayEventItem}
					</ul>
				</div>
				${this.listEvents.render(listEvents)}
			</div>
		`;
	}

	renderEventTemplate(eventTemplate: EventTemplate): HTMLElement
	{
		const templateNameId = `tasks-scrum-meetings-template-${eventTemplate.id}-name`;
		const templateActionId = `tasks-scrum-meetings-template-${eventTemplate.id}-action`;
		const templateHintId = `tasks-scrum-meetings-template-${eventTemplate.id}-hint`;
		const templateHint = this.getEventTemplateHintText(eventTemplate);
		const node = Tag.render`
			<li class="tasks-scrum__widget-meetings--create-element ${Text.encode(eventTemplate.uiClass)}">
				<button
					type="button"
					class="tasks-scrum__widget-meetings--create-element-action"
					data-role="create-event-template-${eventTemplate.id}"
					data-testid="scrum-meetings-template-${eventTemplate.id}"
					aria-labelledby="${templateNameId} ${templateActionId}"
					aria-describedby="${templateHintId}"
				>
					<span class="tasks-scrum__widget-meetings--create-element-title">
						<span
							class="tasks-scrum__widget-meetings--create-element-name"
							id="${templateNameId}"
						>
							${Text.encode(eventTemplate.name)}
						</span>
						<span
							class="tasks-scrum__widget-meetings--create-element-hint"
							id="${templateHintId}"
						>
							${Text.encode(templateHint)}
						</span>
					</span>
					<span class="tasks-scrum__widget-meetings--create-btn">
						<span class="ui-qr-popupcomponentmaker__btn" id="${templateActionId}">
							${Loc.getMessage('TSM_MEETINGS_CREATE_BUTTON')}
						</span>
					</span>
				</button>
			</li>
		`;

		const createButton = node.querySelector('button');

		Event.bind(createButton, 'click', this.openCalendarSidePanel.bind(this, eventTemplate, createButton));

		return node;
	}

	onShowView(baseEvent: BaseEvent)
	{
		const { event, actionNode } = baseEvent.getData();
		this.openCalendarEvent(event, actionNode);
	}

	openCalendarEvent(event: CreatedEventType, actionNode: HTMLElement)
	{
		const operation = this.beginOperation(
			'openCalendarEvent',
			[actionNode, this.meetingsSectionNode],
		);
		this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENT_OPENING');

		try
		{
			const SliderLoader = window.top.BX?.Calendar?.SliderLoader;
			if (!Type.isFunction(SliderLoader))
			{
				throw new TypeError('Calendar entry point is unavailable');
			}

			new SliderLoader(
				event.id,
				{
					entryDateFrom: new Date(event.from * 1000),
				},
			).show();
		}
		catch
		{
			this.handleClientError(
				operation,
				'TSM_MEETINGS_MEETING_OPEN_ERROR',
				actionNode,
				[this.eventsStatusNode],
			);

			return;
		}

		this.completeOperation(operation);
		this.closeForExternalEntry();
	}

	showEventSidePanel(event: MouseEvent)
	{
		const actionNode = Type.isElementNode(event.currentTarget) ? event.currentTarget : undefined;
		this.openCalendarSidePanel(undefined, actionNode);
	}

	showMenuWithEventTemplates(targetNode: HTMLElement, calendarSettings: CalendarSettings)
	{
		if (this.eventTemplatesMenu && this.eventTemplatesMenu.getPopupWindow().isShown())
		{
			this.eventTemplatesMenu.close();

			return;
		}

		const targetContainer = this.getPopupTargetContainer();
		if (!targetContainer)
		{
			return;
		}

		const eventTemplatesMenu = new Menu({
			id: 'tsm-event-templates-menu',
			bindElement: targetNode,
			targetContainer,
			className: 'tasks-scrum__widget-meetings--menu',
			ariaLabel: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATES_MENU_ARIA_LABEL'),
			closeByEsc: true,
			cacheable: false,
			focusTrap: {
				initialFocus: 'first-tabbable',
				restoreFocus: this.createRestoreFocusHandler(
					targetNode,
					() => eventTemplatesMenu.getPopupWindow().getPopupContainer(),
				),
			},
			events: {
				onShow: () => {
					if (this.eventTemplatesMenu === eventTemplatesMenu)
					{
						this.closeErrorMessageBox();
						this.setMainPopupClosingByEsc(false);
						Dom.attr(targetNode, 'aria-expanded', 'true');
					}
				},
				onAfterShow: () => {
					if (this.eventTemplatesMenu === eventTemplatesMenu)
					{
						eventTemplatesMenu.getNavigation().focusFirst();
					}
				},
				onClose: () => {
					if (this.eventTemplatesMenu === eventTemplatesMenu)
					{
						this.setMainPopupClosingByEsc(this.errorMessageBox === null);
						Dom.attr(targetNode, 'aria-expanded', 'false');
					}
				},
				onDestroy: () => this.handleEventTemplatesMenuDestroy(eventTemplatesMenu, targetNode),
			},
		});
		this.eventTemplatesMenu = eventTemplatesMenu;
		this.eventTemplatesMenuButton = targetNode;

		eventTemplatesMenu.addMenuItem({
			text: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_BLANK'),
			delimiter: true,
		});

		this.getEventTemplates(calendarSettings)
			.forEach((eventTemplate: EventTemplate) => {
				eventTemplatesMenu.addMenuItem({
					text: eventTemplate.name,
					attrs: {
						'data-testid': `scrum-meetings-template-menu-${eventTemplate.id}`,
					},
					onclick: (event, menuItem) => {
						menuItem.getMenuWindow().close();
						this.openCalendarSidePanel(eventTemplate, targetNode);
					},
				});
			})
		;

		eventTemplatesMenu.show();
		this.bindEventTemplatesMenuResize(eventTemplatesMenu);
	}

	handleEventTemplatesMenuDestroy(menu: Menu, targetNode: HTMLElement)
	{
		if (this.eventTemplatesMenu !== menu)
		{
			return;
		}

		this.unbindEventTemplatesMenuResize();
		this.setMainPopupClosingByEsc(this.errorMessageBox === null);
		Dom.attr(targetNode, 'aria-expanded', 'false');
		this.eventTemplatesMenu = null;
		this.eventTemplatesMenuButton = null;
	}

	bindEventTemplatesMenuResize(menu: Menu)
	{
		this.unbindEventTemplatesMenuResize();

		const naturalWidth = menu.getPopupWindow().getPopupContainer().offsetWidth;
		if (!Type.isNumber(naturalWidth) || naturalWidth <= 0)
		{
			return;
		}

		this.eventTemplatesMenuNaturalWidth = naturalWidth;
		this.eventTemplatesMenuResizeTarget = window.visualViewport ?? window;
		this.eventTemplatesMenuResizeHandler = () => this.adjustEventTemplatesMenuToViewport(menu);

		Event.bind(this.eventTemplatesMenuResizeTarget, 'resize', this.eventTemplatesMenuResizeHandler);
		this.adjustEventTemplatesMenuToViewport(menu);
	}

	adjustEventTemplatesMenuToViewport(menu: Menu)
	{
		const popup = menu.getPopupWindow();
		const availableWidth = this.getAvailableViewportWidth();
		if (
			this.eventTemplatesMenu !== menu
			|| popup.isDestroyed()
			|| !popup.isShown()
			|| availableWidth === null
			|| !Type.isNumber(this.eventTemplatesMenuNaturalWidth)
		)
		{
			return;
		}

		const menuWidth = Math.min(this.eventTemplatesMenuNaturalWidth, availableWidth);
		Dom.toggleClass(
			popup.getPopupContainer(),
			'--narrow',
			menuWidth < this.eventTemplatesMenuNaturalWidth,
		);
		popup.setWidth(menuWidth);
		popup.adjustPosition({ forceBindPosition: true });
		this.keepPopupInsideViewport(popup);
		this.limitPopupHeightToViewport(popup);
	}

	unbindEventTemplatesMenuResize()
	{
		if (this.eventTemplatesMenuResizeTarget && this.eventTemplatesMenuResizeHandler)
		{
			Event.unbind(
				this.eventTemplatesMenuResizeTarget,
				'resize',
				this.eventTemplatesMenuResizeHandler,
			);
		}

		this.eventTemplatesMenuNaturalWidth = null;
		this.eventTemplatesMenuResizeTarget = null;
		this.eventTemplatesMenuResizeHandler = null;
	}

	setMainPopupClosingByEsc(enable: boolean)
	{
		if (this.popup && !this.popup.isDestroyed())
		{
			this.popup.setClosingByEsc(enable);
		}
	}

	openCalendarSidePanel(eventTemplate?: EventTemplate, actionNode?: HTMLElement)
	{
		this.sendCreateEventAnalytics();

		const operation = this.beginOperation(
			'openCalendarSidePanel',
			[actionNode, this.meetingsSectionNode],
		);
		this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENT_OPENING');

		const participantsEntityList = eventTemplate ? eventTemplate.roles : [];

		const formData = eventTemplate
			? {
				name: eventTemplate.name,
				description: eventTemplate.desc,
				from: eventTemplate.from,
				to: eventTemplate.to,
				color: eventTemplate.color,
				rrule: eventTemplate.rrule,
			}
			: {
				name: '',
				description: '',
				color: '#86b100',
			}
		;

		const sliderId = Text.getRandom();
		let eventSubscription = null;

		try
		{
			const eventEmitter = top.BX?.Event?.EventEmitter;
			const SliderLoader = window.top.BX?.Calendar?.SliderLoader;
			if (!Type.isFunction(SliderLoader) || !eventEmitter)
			{
				throw new TypeError('Calendar entry point is unavailable');
			}

			eventSubscription = createCalendarEventSubscription(
				eventEmitter,
				sliderId,
				(data) => {
					if (eventTemplate)
					{
						this.requestSender.saveEventInfo({
							groupId: this.groupId,
							templateId: eventTemplate.id,
							eventId: data.responseData.entryId,
						})
							.catch((response) => {
								this.requestSender.showErrorAlert(response, undefined, this.getErrorContext());
							})
						;
					}
				},
			);

			eventSubscription.subscribe();
			showCalendarSlider(SliderLoader, sliderId, formData, participantsEntityList, this.groupId);
		}
		catch
		{
			eventSubscription?.unsubscribe();

			this.handleClientError(
				operation,
				'TSM_MEETINGS_MEETING_OPEN_ERROR',
				actionNode,
				[this.eventsStatusNode],
			);

			return;
		}

		this.completeOperation(operation);
		this.closeForExternalEntry();
	}

	closeEventTemplates(
		closeButton: HTMLElement,
		templatesNode: HTMLElement,
		emptyNode: HTMLElement,
		hasEvents: boolean,
	)
	{
		if (this.operationTokens.has('closeTemplates'))
		{
			return;
		}

		const operation = this.beginOperation(
			'closeTemplates',
			[closeButton, templatesNode],
		);
		this.setSectionStatus(this.eventsStatusNode, 'TSM_EVENT_TEMPLATES_CLOSING');

		this.requestSender.closeTemplates({
			groupId: this.groupId,
		})
			.then(() => {
				if (!this.completeOperation(operation))
				{
					return;
				}

				const activeElement = templatesNode.ownerDocument.activeElement;
				const focusLeavesWithTemplates = (
					Type.isElementNode(activeElement)
					&& templatesNode.contains(activeElement)
				);

				Dom.removeClass(templatesNode, '--visible');
				if (!hasEvents)
				{
					Dom.addClass(emptyNode, '--visible');
				}

				this.clearSectionStatuses([this.eventsStatusNode]);
				if (focusLeavesWithTemplates)
				{
					this.focusMainCreateAction();
				}
			})
			.catch((errorResponse) => {
				this.handleRequestError(
					operation,
					errorResponse,
					'TSM_MEETINGS_TEMPLATES_HIDE_ERROR',
					closeButton,
					[this.eventsStatusNode],
				);
			})
		;
	}

	openSurface(): number
	{
		this.surfaceGeneration += 1;
		this.invalidateOperations();
		this.refreshTitleIds();

		return this.surfaceGeneration;
	}

	isSurfaceCurrent(surfaceGeneration: number): boolean
	{
		return (
			this.surfaceGeneration === surfaceGeneration
			&& this.popup !== null
			&& !this.popup.isDestroyed()
		);
	}

	handlePopupClose(popup: Popup, surfaceGeneration: number)
	{
		if (this.popup !== popup || this.surfaceGeneration !== surfaceGeneration)
		{
			return;
		}

		this.unbindPopupResize();
		this.closeEventTemplatesMenu();
		this.closeErrorMessageBox();
		this.surfaceGeneration += 1;
		this.invalidateOperations();
	}

	handlePopupDestroy(popup: Popup, liveAnnouncer: ?LiveAnnouncer)
	{
		liveAnnouncer?.destroy();

		if (this.popup !== popup)
		{
			return;
		}

		this.unbindPopupResize();
		this.surfaceGeneration += 1;
		this.invalidateOperations();

		this.closeEventTemplatesMenu();
		this.closeErrorMessageBox();
		this.unbindContentEvents(this.popupContentNode);

		this.menu = null;
		this.popup = null;
		this.popupContentNode = null;
		this.meetingsNode = null;
		this.chatsNode = null;
		this.meetingsSectionNode = null;
		this.chatsSectionNode = null;
		this.eventsStatusNode = null;
		this.chatsStatusNode = null;
		this.popupRestoreFocusTarget = null;
		if (this.liveAnnouncer === liveAnnouncer)
		{
			this.liveAnnouncer = null;
		}
	}

	bindPopupResize(popup: Popup)
	{
		this.unbindPopupResize();

		const naturalWidth = popup.getPopupContainer().offsetWidth;
		if (!Type.isNumber(naturalWidth) || naturalWidth <= 0)
		{
			return;
		}

		this.popupNaturalWidth = naturalWidth;
		this.popupResizeTarget = window.visualViewport ?? window;
		this.popupResizeHandler = () => this.adjustPopupToViewport(popup);

		Event.bind(this.popupResizeTarget, 'resize', this.popupResizeHandler);
		this.adjustPopupToViewport(popup);
	}

	adjustPopupToViewport(popup: Popup)
	{
		if (
			this.popup !== popup
			|| popup.isDestroyed()
			|| !popup.isShown()
			|| !Type.isNumber(this.popupNaturalWidth)
		)
		{
			return;
		}

		const availableWidth = this.getAvailableViewportWidth();
		if (availableWidth === null)
		{
			return;
		}

		const popupWidth = Math.min(this.popupNaturalWidth, availableWidth);
		Dom.toggleClass(popup.getPopupContainer(), '--narrow', popupWidth < this.popupNaturalWidth);
		popup.setWidth(popupWidth);
		popup.adjustPosition({ forceBindPosition: true });
		this.keepPopupInsideViewport(popup);
		this.limitPopupHeightToViewport(popup);
		this.schedulePopupOverlayResize(popup);
	}

	getAvailableViewportWidth(): ?number
	{
		const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
		if (!Type.isNumber(viewportWidth))
		{
			return null;
		}

		return Math.max(0, viewportWidth - (POPUP_VIEWPORT_MARGIN * 2));
	}

	limitPopupHeightToViewport(popup: Popup)
	{
		const popupContainer = popup.getPopupContainer();
		const popupWindow = popupContainer.ownerDocument.defaultView;
		if (!popupWindow)
		{
			return;
		}

		const viewportTop = popupWindow.visualViewport?.offsetTop ?? 0;
		const viewportHeight = popupWindow.visualViewport?.height ?? popupWindow.innerHeight;
		if (!Type.isNumber(viewportHeight))
		{
			return;
		}

		const viewportBottom = viewportTop + viewportHeight;
		const heightWithinViewport = Math.max(viewportHeight - (POPUP_VIEWPORT_MARGIN * 2), 0);
		const wantedHeight = Math.min(POPUP_MIN_VIEWPORT_HEIGHT, heightWithinViewport);
		const heightBelowTop = viewportBottom
			- popupContainer.getBoundingClientRect().top
			- POPUP_VIEWPORT_MARGIN;

		if (heightBelowTop < wantedHeight)
		{
			this.movePopupUp(popupContainer, popupWindow, wantedHeight - heightBelowTop, viewportTop);
		}

		const availableHeight = viewportBottom
			- popupContainer.getBoundingClientRect().top
			- POPUP_VIEWPORT_MARGIN;

		Dom.style(popupContainer, 'maxHeight', `${Math.max(availableHeight, 0)}px`);
	}

	movePopupUp(popupContainer: HTMLElement, popupWindow: Object, distance: number, viewportTop: number)
	{
		const popupTop = popupContainer.getBoundingClientRect().top;
		const shift = Math.min(distance, popupTop - viewportTop - POPUP_VIEWPORT_MARGIN);
		if (shift <= 0)
		{
			return;
		}

		const currentTop = Number.parseFloat(
			popupWindow.getComputedStyle(popupContainer).getPropertyValue('top'),
		);
		if (Number.isFinite(currentTop))
		{
			Dom.style(popupContainer, 'top', `${currentTop - shift}px`);
		}
	}

	keepPopupInsideViewport(popup: Popup)
	{
		const popupContainer = popup.getPopupContainer();
		const popupWindow = popupContainer.ownerDocument.defaultView;
		if (!popupWindow)
		{
			return;
		}

		const viewportLeft = popupWindow.visualViewport?.offsetLeft ?? 0;
		const viewportWidth = popupWindow.visualViewport?.width ?? popupWindow.innerWidth;
		const viewportRight = viewportLeft + viewportWidth;
		const popupRect = popupContainer.getBoundingClientRect();
		let correction = 0;

		if (popupRect.left < viewportLeft + POPUP_VIEWPORT_MARGIN)
		{
			correction = viewportLeft + POPUP_VIEWPORT_MARGIN - popupRect.left;
		}
		else if (popupRect.right > viewportRight - POPUP_VIEWPORT_MARGIN)
		{
			correction = viewportRight - POPUP_VIEWPORT_MARGIN - popupRect.right;
		}

		const popupLeft = Number.parseFloat(
			popupWindow.getComputedStyle(popupContainer).getPropertyValue('left'),
		);
		if (correction !== 0 && Number.isFinite(popupLeft))
		{
			Dom.style(popupContainer, 'left', `${popupLeft + correction}px`);
		}
	}

	schedulePopupOverlayResize(popup: Popup)
	{
		if (this.popupOverlayResizeFrame !== null)
		{
			window.cancelAnimationFrame(this.popupOverlayResizeFrame);
		}

		this.popupOverlayResizeFrame = window.requestAnimationFrame(() => {
			this.popupOverlayResizeFrame = null;
			if (
				this.popup !== popup
				|| popup.isDestroyed()
				|| !popup.isShown()
				|| !popup.hasOverlay()
			)
			{
				return;
			}

			popup.hideOverlay();
			popup.resizeOverlay();
			popup.showOverlay();
		});
	}

	unbindPopupResize()
	{
		if (this.popupResizeTarget && this.popupResizeHandler)
		{
			Event.unbind(this.popupResizeTarget, 'resize', this.popupResizeHandler);
		}

		if (this.popupOverlayResizeFrame !== null)
		{
			window.cancelAnimationFrame(this.popupOverlayResizeFrame);
		}

		this.popupNaturalWidth = null;
		this.popupResizeTarget = null;
		this.popupResizeHandler = null;
		this.popupOverlayResizeFrame = null;
	}

	closeEventTemplatesMenu()
	{
		if (!this.eventTemplatesMenu)
		{
			return;
		}

		const eventTemplatesMenu = this.eventTemplatesMenu;
		eventTemplatesMenu.getFocusTrap()?.setRestoreFocus(false);
		this.unbindEventTemplatesMenuResize();

		if (this.eventTemplatesMenuButton)
		{
			Dom.attr(this.eventTemplatesMenuButton, 'aria-expanded', 'false');
		}

		this.eventTemplatesMenu = null;
		this.eventTemplatesMenuButton = null;
		eventTemplatesMenu.destroy();
	}

	getInitialFocusTarget(popup: ?Popup, surfaceGeneration: number): ?HTMLElement
	{
		if (!this.isSurfaceCurrent(surfaceGeneration) || this.popup !== popup)
		{
			return null;
		}

		const createButton = this.popupContentNode?.querySelector('[data-role="create-default-event"]');
		if (InteractivityChecker.isFocusable(createButton))
		{
			return createButton;
		}

		return InteractivityChecker.isFocusable(this.popupContentNode) ? this.popupContentNode : null;
	}

	getPopupOpener(targetNode: HTMLElement): HTMLElement
	{
		return targetNode.closest('[data-id="spaces-scrum-video-call-menu"]') ?? targetNode;
	}

	getRestoreFocusTarget(targetNode: HTMLElement): ?HTMLElement
	{
		const opener = this.getPopupOpener(targetNode);

		return InteractivityChecker.isFocusable(opener) ? opener : null;
	}

	focusLoadedContent(popup: Popup, surfaceGeneration: number)
	{
		if (!this.isSurfaceCurrent(surfaceGeneration) || this.popup !== popup)
		{
			return;
		}

		const popupContainer = popup.getPopupContainer();
		const activeElement = popupContainer.ownerDocument.activeElement;
		const focusIsAtFallback = (
			activeElement === popupContainer
			|| activeElement === this.popupContentNode
		);

		if (!focusIsAtFallback)
		{
			return;
		}

		const target = this.getInitialFocusTarget(popup, surfaceGeneration);
		if (target)
		{
			FocusNavigator.focusTarget(target, { preventScroll: false });
		}
	}

	createRestoreFocusHandler(targetNode: HTMLElement, getPopupContainer: Function): Function
	{
		const popupOpener = this.getPopupOpener(targetNode);
		const ownerDocument = popupOpener.ownerDocument;
		const openingContext = popupOpener.parentElement;

		return () => {
			const popupContainer = getPopupContainer();
			const activeElement = ownerDocument.activeElement;
			if (InteractivityChecker.isFocusable(activeElement) && !popupContainer?.contains(activeElement))
			{
				return activeElement;
			}

			const opener = this.getRestoreFocusTarget(popupOpener);
			if (opener)
			{
				return opener;
			}

			if (
				!openingContext?.isConnected
				|| openingContext === ownerDocument.body
				|| openingContext === ownerDocument.documentElement
				|| openingContext.closest('[inert], [aria-hidden="true"]')
			)
			{
				return null;
			}

			if (InteractivityChecker.isFocusable(openingContext))
			{
				return openingContext;
			}

			return FocusNavigator.getFirst(openingContext, {
				accept: (node) => !node.closest('[aria-hidden="true"]') && !popupContainer?.contains(node),
			});
		};
	}

	focusMainCreateAction()
	{
		const createButton = this.popupContentNode?.querySelector('[data-role="create-default-event"]');
		if (InteractivityChecker.isFocusable(createButton))
		{
			FocusNavigator.focusTarget(createButton, { preventScroll: false });
		}
	}

	getPopupTargetContainer(): ?HTMLElement
	{
		if (!this.popup || this.popup.isDestroyed())
		{
			return null;
		}

		return this.popup.getPopupContainer();
	}

	beginOperation(action: string, busyTargets: Array, cleanup?: Function): Object
	{
		const previousOperation = this.operationTokens.get(action);
		if (previousOperation)
		{
			this.clearOperation(previousOperation);
		}

		const operationGeneration = (this.operationGenerations.get(action) || 0) + 1;
		this.operationGenerations.set(action, operationGeneration);

		const operation = {
			action,
			surfaceGeneration: this.surfaceGeneration,
			operationGeneration,
			busyTargets: busyTargets.filter((target) => Type.isElementNode(target) && target.isConnected),
			cleanup,
		};
		this.operationTokens.set(action, operation);

		operation.busyTargets.forEach((target) => {
			this.busyOwners.set(target, operation);
			Dom.attr(target, 'aria-busy', 'true');
		});

		return operation;
	}

	isOperationCurrent(operation: Object): boolean
	{
		return (
			this.isSurfaceCurrent(operation.surfaceGeneration)
			&& this.operationGenerations.get(operation.action) === operation.operationGeneration
			&& this.operationTokens.get(operation.action) === operation
		);
	}

	completeOperation(operation: Object): boolean
	{
		if (!this.isOperationCurrent(operation))
		{
			return false;
		}

		this.clearOperation(operation);
		this.operationTokens.delete(operation.action);

		return true;
	}

	clearOperation(operation: Object)
	{
		if (this.clearedOperations.has(operation))
		{
			return;
		}

		this.clearedOperations.add(operation);
		operation.busyTargets.forEach((target) => {
			if (this.busyOwners.get(target) === operation)
			{
				this.busyOwners.delete(target);
				Dom.attr(target, 'aria-busy', null);
			}
		});

		if (Type.isFunction(operation.cleanup))
		{
			operation.cleanup();
		}
	}

	invalidateOperations()
	{
		this.operationTokens.forEach((operation) => {
			this.clearOperation(operation);
		});
		this.operationTokens.clear();
	}

	handleRequestError(
		operation: Object,
		response,
		announcementKey: string,
		focusTarget?: HTMLElement,
		statusNodes: Array<?HTMLElement> = [],
	)
	{
		if (!this.completeOperation(operation))
		{
			return;
		}

		this.clearSectionStatuses(statusNodes);
		this.announce(announcementKey, {}, 'assertive');
		this.requestSender.showErrorAlert(
			response,
			undefined,
			this.getErrorContext(focusTarget),
		);
	}

	handleClientError(
		operation: Object,
		messageKey: string,
		focusTarget?: HTMLElement,
		statusNodes: Array<?HTMLElement> = [],
	)
	{
		if (!this.completeOperation(operation))
		{
			return;
		}

		const message = Loc.getMessage(messageKey);
		this.clearSectionStatuses(statusNodes);
		this.announce(messageKey, {}, 'assertive');
		this.requestSender.showError(
			message,
			Loc.getMessage('TSM_MEETINGS_ERROR_POPUP_TITLE'),
			this.getErrorContext(focusTarget),
		);
	}

	getErrorContext(focusTarget?: HTMLElement): Object
	{
		const targetContainer = this.getPopupTargetContainer();
		const fallbackTarget = this.getInitialFocusTarget(this.popup, this.surfaceGeneration);

		return {
			targetContainer,
			trigger: InteractivityChecker.isFocusable(focusTarget) ? focusTarget : fallbackTarget,
			onShow: (messageBox) => {
				this.closeEventTemplatesMenu();
				this.closeErrorMessageBox();
				this.errorMessageBox = messageBox;
				this.setMainPopupClosingByEsc(false);
			},
			onClose: (messageBox) => {
				if (this.errorMessageBox === messageBox)
				{
					this.errorMessageBox = null;
					this.setMainPopupClosingByEsc(this.eventTemplatesMenu === null);
				}
			},
		};
	}

	closeErrorMessageBox()
	{
		if (!this.errorMessageBox)
		{
			return;
		}

		const popup = this.errorMessageBox.getPopupWindow();
		this.errorMessageBox = null;
		popup.getFocusTrap()?.setRestoreFocus(false);
		popup.destroy();
	}

	announce(messageKey: string, replacements = {}, politeness = 'polite')
	{
		const message = Loc.getMessage(messageKey, replacements);
		if (this.liveAnnouncer && Type.isStringFilled(message))
		{
			this.liveAnnouncer.announce(message, politeness);
		}
	}

	setSectionStatus(statusNode: ?HTMLElement, messageKey: string, replacements = {})
	{
		if (!Type.isElementNode(statusNode))
		{
			return;
		}

		const message = Loc.getMessage(messageKey, replacements);
		const sectionStatusNode = statusNode;
		sectionStatusNode.textContent = Type.isString(message) ? message : '';
	}

	clearSectionStatuses(statusNodes: Array<?HTMLElement>)
	{
		statusNodes.forEach((statusNode) => {
			if (Type.isElementNode(statusNode))
			{
				const sectionStatusNode = statusNode;
				sectionStatusNode.textContent = '';
			}
		});
	}

	closeForExternalEntry()
	{
		if (!this.popup || this.popup.isDestroyed() || !this.popup.isShown())
		{
			return;
		}

		this.blockExternalFocusRestore();
		this.popup.getFocusTrap()?.setRestoreFocus(false);
		this.closeEventTemplatesMenu();
		this.menu.close();
	}

	blockExternalFocusRestore()
	{
		this.clearExternalFocusRestoreGuard();

		const targetNode = this.popupRestoreFocusTarget;
		const popupContainer = this.popup?.getPopupContainer();
		if (!Type.isElementNode(targetNode) || !Type.isElementNode(popupContainer))
		{
			return;
		}

		const ownerDocument = targetNode.ownerDocument;
		const restoreHandler = (event) => {
			event.preventDefault();
			this.clearExternalFocusRestoreGuard();
		};

		const focusHandler = (event) => {
			const focusTarget = event.target;

			if (
				Type.isElementNode(focusTarget)
				&& focusTarget !== ownerDocument.body
				&& !popupContainer.contains(focusTarget)
			)
			{
				this.clearExternalFocusRestoreGuard();
			}
		};

		this.externalFocusRestoreGuard = {
			targetNode,
			ownerDocument,
			restoreHandler,
			focusHandler,
		};
		Event.bind(targetNode, RESTORE_FOCUS_EVENT, restoreHandler);
		Event.bind(ownerDocument, 'focusin', focusHandler);
	}

	clearExternalFocusRestoreGuard()
	{
		if (!this.externalFocusRestoreGuard)
		{
			return;
		}

		const guard = this.externalFocusRestoreGuard;
		this.externalFocusRestoreGuard = null;
		Event.unbind(guard.targetNode, RESTORE_FOCUS_EVENT, guard.restoreHandler);
		Event.unbind(guard.ownerDocument, 'focusin', guard.focusHandler);
	}

	unbindContentEvents(contentNode: HTMLElement)
	{
		if (!Type.isElementNode(contentNode))
		{
			return;
		}

		Event.unbindAll(contentNode);
		contentNode.querySelectorAll('*').forEach((node) => Event.unbindAll(node));
	}

	sendOpenSectionAnalytics()
	{
		return this.sendAnalytics({
			event: 'open_section',
			cSection: 'project',
			cSubSection: 'meeting',
			cElement: 'meeting_button',
			projectId: this.groupId,
			status: 'success',
		});
	}

	sendCreateEventAnalytics()
	{
		return this.sendAnalytics({
			event: 'click_create_event',
			cSection: 'project',
			cSubSection: 'project_header',
			cElement: 'slider',
			projectId: this.groupId,
			status: 'success',
		});
	}

	sendAnalytics(eventData: Object): Promise
	{
		try
		{
			const analytics = globalThis.BX?.Calendar?.Analytics?.Analytics;
			if (!Type.isFunction(analytics?.sendEvent))
			{
				return Promise.resolve();
			}

			return Promise.resolve(analytics.sendEvent({
				...eventData,
				userType: this.getAnalyticsUserType(),
			})).catch(() => {});
		}
		catch
		{
			return Promise.resolve();
		}
	}

	getAnalyticsUserType(): ?string
	{
		try
		{
			const settings = Extension.getSettings('socialnetwork.v2.lib.event-sender') ?? {};

			return Type.isStringFilled(settings.userType) ? settings.userType : null;
		}
		catch
		{
			return null;
		}
	}

	getEventTemplates(calendarSettings: CalendarSettings): Set<EventTemplate>
	{
		const daysNumberMap = {
			MO: 1,
			TU: 2,
			WE: 3,
			TH: 4,
			FR: 5,
			SA: 6,
			SU: 7,
		};

		const weekStartDay = calendarSettings.weekStart[Object.keys(calendarSettings.weekStart)[0]];
		const weekStartDayNumber = daysNumberMap[weekStartDay];

		return new Set([
			createDailyEventTemplate(this.groupId, calendarSettings),
			createRecurringEventTemplate({
				id: 'planning',
				name: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_PLANNING'),
				hint: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_PLANNING'),
				uiClass: 'widget-meetings__sprint-planning',
				color: '#DA51D4',
				groupId: this.groupId,
				calendarSettings,
				weekStartDayNumber,
				includeAssistant: true,
				getNextWeekStartDate: this.getNextWeekStartDate.bind(this),
			}),
			createRecurringEventTemplate({
				id: 'review',
				name: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_REVIEW'),
				hint: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_REVIEW'),
				uiClass: 'widget-meetings__sprint-review',
				color: '#FF5752',
				groupId: this.groupId,
				calendarSettings,
				weekStartDayNumber,
				includeAssistant: true,
				getNextWeekStartDate: this.getNextWeekStartDate.bind(this),
			}),
			createRecurringEventTemplate({
				id: 'retrospective',
				name: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_NAME_RETROSPECTIVE'),
				hint: Loc.getMessage('TSM_MEETINGS_EVENT_TEMPLATE_HINT_RETROSPECTIVE'),
				uiClass: 'widget-meetings__sprint-retrospective',
				color: '#FF5752',
				groupId: this.groupId,
				calendarSettings,
				weekStartDayNumber,
				includeAssistant: false,
				getNextWeekStartDate: this.getNextWeekStartDate.bind(this),
			}),
		]);
	}

	getAvailableEventTemplates(
		calendarSettings: CalendarSettings,
		mapCreatedEvents: ?MapCreatedEvents,
	): Array<EventTemplate>
	{
		const eventTemplates = [...this.getEventTemplates(calendarSettings).values()];
		if (Type.isArray(mapCreatedEvents) || !Type.isPlainObject(mapCreatedEvents))
		{
			return eventTemplates;
		}

		return eventTemplates.filter((eventTemplate) => {
			return Type.isUndefined(mapCreatedEvents[eventTemplate.id]);
		});
	}

	getNextWeekStartDate(weekStartDayNumber: number): Date
	{
		const date = new Date();
		const targetDate = new Date();

		const delta = weekStartDayNumber - date.getDay();

		if (delta >= 0)
		{
			targetDate.setDate(date.getDate() + delta);
		}
		else
		{
			targetDate.setDate(date.getDate() + 7 + delta);
		}

		return targetDate;
	}

	getEventTemplateHintText(eventTemplate: EventTemplate): string
	{
		if (!Type.isStringFilled(eventTemplate.hint))
		{
			return '';
		}

		const hintText = Text.decode(eventTemplate.hint.replaceAll(/<[^>]*>/g, '')).trim();
		if (!hintText.startsWith(eventTemplate.name))
		{
			return hintText;
		}

		return hintText
			.slice(eventTemplate.name.length)
			.replace(/^\s*[–—-]\s*/, '')
			.trim()
		;
	}
}
