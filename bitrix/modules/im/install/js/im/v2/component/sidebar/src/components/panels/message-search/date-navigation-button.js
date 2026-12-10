import { type JsonObject } from 'main.core';
import { type BaseEvent, type EventEmitter } from 'main.core.events';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { hint } from 'ui.vue3.directives.hint';

import { EventType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { DateFormatter } from 'im.v2.lib.date-formatter';
import { DateCalendar, parseCalendarDay } from 'im.v2.lib.date-navigation';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { type ImModelChat, type ImModelMessage } from 'im.v2.model';
import { type CalendarDay } from 'im.v2.provider.service.date-navigation';

const ICON_SIZE = 24;

// One opening: the handler of a picked day is also what names the entry to the analytics.
type CalendarOpening = {
	selectedDate: CalendarDay | '',
	viewDate: CalendarDay | '',
	onDaySelect: (payload: { date: CalendarDay }) => void,
};

// @vue/component
export const DateNavigationButton = {
	name: 'DateNavigationButton',
	directives: { hint },
	components: { BIcon },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
	},
	emits: ['open'],
	data(): JsonObject
	{
		return {
			isCalendarOpened: false,
		};
	},
	computed:
	{
		Outline: () => Outline,
		ICON_SIZE: () => ICON_SIZE,
		isDateNavigationAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isMessageDateNavigationAvailable);
		},
		dateNavigationTitle(): string
		{
			return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_SEARCH_MESSAGE_DATE_NAVIGATION_TITLE');
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
	},
	created()
	{
		// not in data(): a reactive proxy breaks the private fields the calendar reads in destroy()
		this.calendar = null;
	},
	// The panel is kept alive between showings (KeepAlive in sidebar-panel.js), so these hooks run on
	// the first showing too: subscribing in mounted as well would register the handler twice.
	activated()
	{
		if (!this.isDateNavigationAvailable)
		{
			return;
		}

		this.getEmitter().subscribe(EventType.sidebar.openDateNavigationCalendar, this.onOpenCalendarRequest);
	},
	deactivated()
	{
		// unconditionally, unlike the subscription: the feature may have been switched off meanwhile
		this.getEmitter().unsubscribe(EventType.sidebar.openDateNavigationCalendar, this.onOpenCalendarRequest);
		this.destroyCalendar();
	},
	beforeUnmount()
	{
		this.destroyCalendar();
	},
	methods:
	{
		onButtonClick()
		{
			this.openCalendar({
				selectedDate: '',
				viewDate: this.getLastMessageDate(),
				onDaySelect: this.onSearchPanelDaySelect,
			});
		},
		onOpenCalendarRequest(event: BaseEvent<{ dialogId: string, date: CalendarDay }>)
		{
			const { dialogId, date } = event.getData();
			if (dialogId !== this.dialogId)
			{
				return;
			}

			this.openCalendar({
				selectedDate: date,
				viewDate: '',
				onDaySelect: this.onDateDividerDaySelect,
			});
		},
		// aria-expanded speaks for the popup of the calendar, so the flag follows it being shown
		openCalendar(opening: CalendarOpening)
		{
			const { selectedDate, viewDate, onDaySelect } = opening;

			this.$emit('open');
			this.destroyCalendar();

			this.calendar = new DateCalendar({
				bindElement: this.$refs.button,
				dialogId: this.dialogId,
				selectedDate,
				viewDate,
				onDaySelect,
				onClose: this.destroyCalendar,
			});
			this.calendar.show();
			this.isCalendarOpened = true;
		},
		// the popup lives on the page and not inside the button, so nobody else would take it down
		destroyCalendar()
		{
			this.calendar?.destroy();
			this.calendar = null;
			this.isCalendarOpened = false;
		},
		// the month the history ends in; without a last message the calendar just opens on the current one
		getLastMessageDate(): CalendarDay | ''
		{
			const { lastMessageId } = this.dialog;
			if (!lastMessageId)
			{
				return '';
			}

			const message: ?ImModelMessage = this.$store.getters['messages/getById'](lastMessageId);
			if (!message)
			{
				return '';
			}

			return DateFormatter.formatDay(message.date);
		},
		onSearchPanelDaySelect({ date }: { date: CalendarDay })
		{
			Analytics.getInstance().messageSearch.onGoToDateFromSearchPanel({
				dialogId: this.dialogId,
				date: parseCalendarDay(date),
			});

			this.goToMessageByDate(date);
		},
		onDateDividerDaySelect({ date }: { date: CalendarDay })
		{
			Analytics.getInstance().messageSearch.onGoToDateFromDateDivider({
				dialogId: this.dialogId,
				date: parseCalendarDay(date),
			});

			this.goToMessageByDate(date);
		},
		// The same action as the event it sends, seen from the side of this component: the day is handed
		// over to the chat and no answer is read back.
		goToMessageByDate(date: CalendarDay)
		{
			this.getEmitter().emit(EventType.dialog.goToMessageByDate, { dialogId: this.dialogId, date });
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
	},
	template: `
		<button
			v-if="isDateNavigationAvailable"
			ref="button"
			type="button"
			class="bx-im-sidebar-search-header__ds-icon"
			:aria-label="dateNavigationTitle"
			aria-haspopup="dialog"
			:aria-expanded="isCalendarOpened ? 'true' : 'false'"
			v-hint="dateNavigationTitle"
			@click="onButtonClick"
			data-testid="im-sidebar-search-header-date-navigation-button"
		>
			<BIcon :name="Outline.CALENDAR" :size="ICON_SIZE" />
		</button>
	`,
};
