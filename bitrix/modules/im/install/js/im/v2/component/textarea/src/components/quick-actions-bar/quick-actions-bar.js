import { Runtime, type JsonObject } from 'main.core';
import { Outline as OutlineIcons, Solid as SolidIcons } from 'ui.icon-set.api.vue';
import 'ui.icon-set.solid';

import { GroupSharingController } from 'calendar.sharing.interface';
import { VoteApplication } from 'vote.application';

import { Core } from 'im.v2.application.core';
import { ActionByRole, ChatType, type ChatTypeItem } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ThreadManager } from 'im.v2.lib.channel';
import { EntityCreator } from 'im.v2.lib.entity-creator';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Notifier } from 'im.v2.lib.notifier';
import { PermissionManager } from 'im.v2.lib.permission';
import { type ImModelChat, type ImModelCollabInfo } from 'im.v2.model';

import { BarFocusZone } from './classes/bar-focus-zone';
import { OverflowWatcher } from './classes/overflow-watcher';
import { QuickActionMenu } from './classes/quick-action-menu';
import { QuickActionsManager } from './classes/quick-actions-manager';
import { QuickActionButton } from './components/quick-action-button';

import { type QuickAction } from './types/quick-action';

import './css/quick-actions-bar.css';

const QuickActionId = Object.freeze({
	task: 'task',
	meeting: 'meeting',
	checkIn: 'checkIn',
	vote: 'vote',
	calendarSlot: 'calendarSlot',
	documentSign: 'documentSign',
	more: 'more',
});

// the glows are a set the row walks round, and a record takes its colour by its place in the
// composition - so an action keeps one colour in every chat and at every width
const GLOW_COLOR_COUNT = 7;

const DOCUMENT_SIGN_SLIDER_URL = '/sign/doc/0/?chat_id=';
const CHECK_IN_EXTENSION = 'stafftrack.user-statistics-link';

// @vue/component
export const QuickActionsBar = {
	name: 'QuickActionsBar',
	components: { QuickActionButton },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
	},
	data(): JsonObject
	{
		return {
			needAnimation: false,
			hiddenActionIds: [],
		};
	},
	computed:
	{
		quickActions(): QuickAction[]
		{
			return [
				{
					id: QuickActionId.task,
					icon: SolidIcons.TASK,
					labelCode: 'IM_TEXTAREA_SELECT_TASK',
					clickHandler: this.onCreateTaskClick,
					showCondition: !this.isCopilotChat && this.isTaskCreationAvailable,
					testId: 'im-quick-actions-bar-item-task',
				},
				{
					id: QuickActionId.meeting,
					icon: SolidIcons.CALENDAR_WITH_SLOTS,
					labelCode: 'IM_TEXTAREA_SELECT_MEETING',
					clickHandler: this.onCreateMeetingClick,
					showCondition: !this.isCopilotChat && this.isMeetingCreationAvailable,
					testId: 'im-quick-actions-bar-item-meeting',
				},
				{
					id: QuickActionId.checkIn,
					icon: SolidIcons.LOCATION,
					labelCode: 'IM_TEXTAREA_SELECT_CHECK_IN',
					clickHandler: this.onCheckInClick,
					// External users are left to the server: it drops isCheckInAvailable for them, and for guests
					// as well.
					showCondition: this.isCheckInAvailable && !this.isGuest,
					testId: 'im-quick-actions-bar-item-check-in',
				},
				{
					id: QuickActionId.vote,
					// the solid set holds no poll; the styles of the panel put ours in the path of this one
					icon: OutlineIcons.POLL,
					labelCode: 'IM_TEXTAREA_SELECT_VOTE',
					clickHandler: this.onCreateVoteClick,
					showCondition: this.isVoteCreationAvailable && !this.isGuest,
					testId: 'im-quick-actions-bar-item-vote',
				},
				{
					id: QuickActionId.calendarSlot,
					icon: SolidIcons.CALENDAR_SHARE,
					labelCode: 'IM_TEXTAREA_SELECT_CALENDAR_SLOT',
					clickHandler: this.onCreateCalendarSlotClick,
					showCondition: this.isCalendarSlotAvailable && !this.isGuest,
					testId: 'im-quick-actions-bar-item-calendar-slot',
				},
				{
					id: QuickActionId.documentSign,
					icon: SolidIcons.DOCUMENT_SIGN,
					labelCode: 'IM_TEXTAREA_SELECT_DOCUMENT_SIGN',
					clickHandler: this.onCreateDocumentSignClick,
					showCondition: this.isDocumentSignAvailable && !this.isGuest,
					testId: 'im-quick-actions-bar-item-document-sign',
				},
				// Whatever the owner of this kind of chat registered for it. The bar knows no owner by
				// name: with nothing registered the row is the records above and only them.
				...QuickActionsManager.getInstance().getActions(this.dialogId),
			].map((action: QuickAction, index: number) => ({
				...action,
				glowIndex: (index % GLOW_COLOR_COUNT) + 1,
			}));
		},
		moreAction(): QuickAction
		{
			return {
				id: QuickActionId.more,
				labelCode: 'IM_TEXTAREA_QUICK_ACTIONS_MORE_BUTTON',
				clickHandler: this.onMoreClick,
				testId: 'im-quick-actions-bar-item-more',
				withMenu: true,
			};
		},
		availableQuickActions(): QuickAction[]
		{
			return this.quickActions.filter((action: QuickAction) => action.showCondition ?? true);
		},
		hiddenActions(): QuickAction[]
		{
			return this.availableQuickActions.filter((action: QuickAction) => {
				return this.hiddenActionIds.includes(action.id);
			});
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		chatType(): ChatTypeItem
		{
			return this.dialog.type;
		},
		isCopilotChat(): boolean
		{
			return this.chatType === ChatType.copilot;
		},
		// A mark of being on the spot is sent to people, and a bot is not one of them: the chat carries
		// the type of a private conversation, and only the user behind it tells the two apart.
		isChatWithBot(): boolean
		{
			if (this.chatType !== ChatType.user)
			{
				return false;
			}

			return this.$store.getters['users/isBot'](this.dialogId);
		},
		chatId(): number
		{
			return this.dialog.chatId;
		},
		isTaskCreationAvailable(): boolean
		{
			return EntityCreator.canCreateTaskForChat(this.dialogId);
		},
		isMeetingCreationAvailable(): boolean
		{
			return EntityCreator.canCreateMeetingForChat(this.dialogId);
		},
		isCheckInAvailable(): boolean
		{
			if (!FeatureManager.isFeatureAvailable(Feature.isCheckInAvailable))
			{
				return false;
			}

			// The chats a check-in may be sent from are listed in the table of chat types of the server
			// (Permission::getDefaultByChatTypes()), together with the reasons a type is left out of it.
			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.createCheckIn, this.dialogId)
				&& !this.isChatWithBot;
		},
		isVoteCreationAvailable(): boolean
		{
			// a poll belongs in a thread exactly where the parent chat admits one, and until the parent
			// is loaded the comment chat answers for itself, which the vote module refuses
			const parentChat: ?ImModelChat = this.$store.getters['chats/getParent'](this.dialogId);
			const chat: ImModelChat = ThreadManager.isThread(this.dialogId) && parentChat ? parentChat : this.dialog;

			if (!VoteApplication?.canCreateVoteInChat(chat.type))
			{
				return false;
			}

			return FeatureManager.isFeatureAvailable(Feature.voteCreationAvailable);
		},
		isCalendarSlotAvailable(): boolean
		{
			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.createCalendarSlots, this.dialogId);
		},
		isDocumentSignAvailable(): boolean
		{
			if (!FeatureManager.isFeatureAvailable(Feature.documentSignAvailable))
			{
				return false;
			}

			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.createDocumentSign, this.dialogId);
		},
		isGuest(): boolean
		{
			return this.$store.getters['users/isGuest'](Core.getUserId());
		},
	},
	created()
	{
		// a computed answer would turn over as the chat loads and cut the slide off halfway
		this.needAnimation = !this.dialog.inited;
		this.moreMenu = new QuickActionMenu('im-quick-actions-bar-more-menu');
		this.overflowWatcher = new OverflowWatcher((hiddenIds: string[]) => {
			this.hiddenActionIds = hiddenIds;
		});
		this.barFocusZone = new BarFocusZone();
	},
	beforeUnmount()
	{
		this.barFocusZone.destroy();
		this.overflowWatcher.destroy();
		this.moreMenu.destroy();
	},
	methods:
	{
		onBarChange(bar: ?HTMLElement): void
		{
			if (bar)
			{
				this.overflowWatcher.setBar(bar);
				this.barFocusZone.setBar(bar);

				return;
			}

			this.overflowWatcher.clearBar();
			this.barFocusZone.clearBar();
		},
		onButtonChange(actionId: string, button: ?Object): void
		{
			if (button)
			{
				this.overflowWatcher.observeButton(actionId, button.$el);

				return;
			}

			this.overflowWatcher.unobserveButton(actionId);
		},
		onMoreClick(bindElement: HTMLElement): void
		{
			this.moreMenu.openMenu({ actions: this.hiddenActions }, bindElement);
		},
		onCreateTaskClick(): void
		{
			void (new EntityCreator(this.chatId)).createTaskForChat().catch((error) => {
				Notifier.onDefaultError();
				console.error('ChatTextarea: QuickActionsBar: create task error', error);
			});
			Analytics.getInstance().chatEntities.onCreateTaskFromTextareaClick(this.dialogId);
		},
		onCreateMeetingClick(): void
		{
			// the entity creator reads the refusal of the server itself and hands back an empty answer,
			// so what arrives here is a broken answer rather than the reason
			void (new EntityCreator(this.chatId)).createMeetingForChat().catch((error) => {
				Notifier.onDefaultError();
				console.error('ChatTextarea: QuickActionsBar: create meeting error', error);
			});
			Analytics.getInstance().chatEntities.onCreateEventFromTextareaClick(this.dialogId);
		},
		async onCheckInClick(): Promise<void>
		{
			// the chat is taken before the first await, so the popup opens for the chat the press came
			// from, whatever the props hold once the module has loaded
			const dialogId = this.dialogId;

			Analytics.getInstance().chatEntities.onCreateCheckInFromTextareaClick(dialogId);

			try
			{
				// The check-in module is optional on a portal, so its popup is pulled on demand
				// instead of becoming a dependency of the whole textarea.
				const { UserStatisticsLink } = await Runtime.loadExtension(CHECK_IN_EXTENSION);
				new UserStatisticsLink({ dialogId }).show();
				Analytics.getInstance().checkIn.onOpenCheckInPopupFromTextarea();
			}
			catch (error)
			{
				Notifier.onDefaultError();
				console.error('ChatTextarea: QuickActionsBar: open check-in popup error', error);
			}
		},
		onCreateVoteClick(): void
		{
			const analyticsInstance = Analytics.getInstance();
			const analyticsParams = analyticsInstance.vote.getSerializedParams(this.dialogId);
			const preparedUrl = `/bitrix/components/bitrix/voting.im.edit/slider.php?chatId=${this.chatId}&${analyticsParams}`;
			BX.SidePanel.Instance.open(preparedUrl, {
				cacheable: false,
				width: 600,
				allowChangeHistory: false,
			});
			Analytics.getInstance().chatEntities.onCreateVoteFromTextareaClick(this.dialogId);
		},
		async onCreateCalendarSlotClick(bindElement: HTMLElement): Promise<void>
		{
			// the action stands in the bar of every collab chat, while the module of the sharing may be
			// absent and the number of the project arrives with the chat - to the person, one refusal
			const collabInfo: ImModelCollabInfo = this.$store.getters['chats/collabs/getByChatId'](this.chatId);
			if (!GroupSharingController || !collabInfo?.collabId)
			{
				Notifier.onDefaultError();
				console.error(
					'ChatTextarea: QuickActionsBar: select slots refused',
					GroupSharingController ? 'no number of the project' : 'no sharing of the calendar',
				);

				return;
			}

			try
			{
				const groupSharing = await GroupSharingController.getGroupSharing(collabInfo.collabId, bindElement);
				groupSharing.openDialog();
			}
			catch (errors)
			{
				Notifier.onDefaultError();
				console.error('ChatTextarea: QuickActionsBar: select slots error', errors);
			}
		},
		onCreateDocumentSignClick(): void
		{
			const preparedUrl = DOCUMENT_SIGN_SLIDER_URL + this.chatId;
			BX.SidePanel.Instance.open(preparedUrl, { cacheable: false });
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			v-if="availableQuickActions.length > 0"
			class="bx-im-quick-actions-bar__container --ui-context-edge-dark"
			:class="{ '--animated': needAnimation }"
			data-testid="im-quick-actions-bar"
			role="toolbar"
			:aria-label="loc('IM_TEXTAREA_QUICK_ACTIONS_ARIA')"
			:ref="onBarChange"
		>
			<div class="bx-im-quick-actions-bar__items-container">
				<!-- A button the bar carried below its line stays in the markup: inert takes it off the Tab
				     walk and away from the screen reader, and leaves its box where the watcher measures it. -->
				<QuickActionButton
					v-for="action in availableQuickActions"
					:key="action.id"
					:action="action"
					:inert="hiddenActionIds.includes(action.id) || null"
					:ref="(button) => onButtonChange(action.id, button)"
				/>
			</div>
			<div
				class="bx-im-quick-actions-bar__more"
				:class="{ '--empty': hiddenActions.length === 0 }"
				:inert="hiddenActions.length === 0 || null"
			>
				<QuickActionButton :action="moreAction"/>
			</div>
		</div>
	`,
};
