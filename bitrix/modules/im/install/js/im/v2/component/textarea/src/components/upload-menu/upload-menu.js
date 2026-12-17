import { Runtime, Type, type JsonObject } from 'main.core';
import { type PopupOptions } from 'main.popup';
import { Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import { Text2Xs } from 'ui.system.typography.vue';
import { markRaw } from 'ui.vue3';

import { GroupSharingController } from 'calendar.sharing.interface';
import { VoteApplication } from 'vote.application';

import { Core } from 'im.v2.application.core';
import { IconButton } from 'im.v2.component.elements.icon-button';
import { MessengerMenu, MenuItem, MenuItemIcon } from 'im.v2.component.elements.menu';
import { ActionByRole, ChatType, Color, PromoId, type ChatTypeItem } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ThreadManager } from 'im.v2.lib.channel';
import { EntityCreator } from 'im.v2.lib.entity-creator';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Notifier } from 'im.v2.lib.notifier';
import { PermissionManager } from 'im.v2.lib.permission';
import { PromoManager } from 'im.v2.lib.promo';
import { UploadManager } from 'im.v2.lib.uploading';
import { type ImModelChat, type ImModelCollabInfo } from 'im.v2.model';

import { getFileUploadPolicy, buildPolicyNote } from '../../classes/upload-policy';
import { canVoiceRecorderPromoShow } from '../voice-recorder/voice-recorder-promo';

import { DiskPopup } from './disk-popup';

import '../../css/upload-menu.css';

type UploadMenuItem = {
	icon: $Values<typeof MenuItemIcon>,
	title: string,
	testId: string,
	clickHandler: Function,
	showCondition?: boolean,
	ariaHasPopup?: string,
}

const ICON_SIZE = 24;
const DOCUMENT_SIGN_SLIDER_URL = '/sign/doc/0/?chat_id=';
const CHECK_IN_EXTENSION = 'stafftrack.user-statistics-link';
const CHECK_IN_PROMO_EXTENSION = 'im.v2.component.elements.check-in-promo';

// @vue/component
export const UploadMenu = {
	components: { IconButton, MessengerMenu, MenuItem, DiskPopup, Text2Xs },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		// the bar of the quick actions stands above the field: it carries every action but the file ones,
		// and the paperclip is left with the files alone
		withQuickActions: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['fileSelect', 'diskFileSelect'],
	data(): JsonObject
	{
		return {
			showMenu: false,
			showDiskPopup: false,
			showCheckInPromo: false,
			checkInPromoWatched: false,
			checkInPromoComponent: null,
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		ICON_SIZE: () => ICON_SIZE,
		menuItems(): UploadMenuItem[]
		{
			return [
				{
					icon: MenuItemIcon.file,
					title: this.loc('IM_TEXTAREA_SELECT_LOCAL_FILE'),
					testId: 'im-upload-menu-local-file-item',
					clickHandler: this.onSelectLocalFile,
				},
				{
					icon: MenuItemIcon.b24,
					title: this.loc('IM_TEXTAREA_SELECT_FILE_FROM_B24'),
					testId: 'im-upload-menu-b24-file-item',
					clickHandler: this.onSelectFromB24,
					showCondition: () => !this.isGuest,
				},
				{
					icon: MenuItemIcon.task,
					title: this.loc('IM_TEXTAREA_SELECT_TASK'),
					testId: 'im-upload-menu-task-item',
					clickHandler: this.onCreateTaskClick,
					showCondition: () => !this.withQuickActions
						&& !this.isCopilotChat
						&& this.isTaskCreationAvailable,
				},
				{
					icon: MenuItemIcon.meeting,
					title: this.loc('IM_TEXTAREA_SELECT_MEETING'),
					testId: 'im-upload-menu-meeting-item',
					clickHandler: this.onCreateMeetingClick,
					showCondition: () => !this.withQuickActions
						&& !this.isCopilotChat
						&& this.isMeetingCreationAvailable,
				},
				{
					icon: MenuItemIcon.calendarSlot,
					title: this.loc('IM_TEXTAREA_SELECT_CALENDAR_SLOT'),
					testId: 'im-upload-menu-calendar-slot-item',
					clickHandler: this.onCreateCalendarSlotClick,
					showCondition: () => !this.withQuickActions && this.isCalendarSlotAvailable && !this.isGuest,
				},
				{
					icon: MenuItemIcon.checkIn,
					title: this.loc('IM_TEXTAREA_SELECT_CHECK_IN'),
					testId: 'im-upload-menu-check-in-item',
					// the choice opens the dialog with the code, and the item says so beforehand
					ariaHasPopup: 'dialog',
					clickHandler: this.onCheckInClick,
					showCondition: () => !this.withQuickActions && this.isCheckInAvailable,
				},
				{
					icon: MenuItemIcon.documentSign,
					title: this.loc('IM_TEXTAREA_SELECT_DOCUMENT_SIGN'),
					testId: 'im-upload-menu-document-sign-item',
					clickHandler: this.onCreateDocumentSignClick,
					showCondition: () => !this.withQuickActions && this.isDocumentSignAvailable && !this.isGuest,
				},
				{
					icon: MenuItemIcon.vote,
					title: this.loc('IM_TEXTAREA_SELECT_VOTE'),
					testId: 'im-upload-menu-vote-item',
					clickHandler: this.onCreateVoteClick,
					showCondition: () => !this.withQuickActions && this.isVoteCreationAvailable && !this.isGuest,
				},
			];
		},
		availableMenuItems(): UploadMenuItem[]
		{
			return this.menuItems.filter((item) => {
				if (!Type.isFunction(item.showCondition))
				{
					return true;
				}

				return item.showCondition();
			});
		},
		menuConfig(): PopupOptions
		{
			return {
				width: 278,
				bindElement: this.$refs.upload || {},
				bindOptions: {
					position: 'top',
				},
				offsetTop: 30,
				offsetLeft: -10,
				padding: 0,
			};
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
		isDocumentSignAvailable(): boolean
		{
			const isActiveFeature = FeatureManager.isFeatureAvailable(Feature.documentSignAvailable);
			if (!isActiveFeature)
			{
				return false;
			}

			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.createDocumentSign, this.dialogId);
		},
		isTaskCreationAvailable(): boolean
		{
			return EntityCreator.canCreateTaskForChat(this.dialogId);
		},
		isMeetingCreationAvailable(): boolean
		{
			return EntityCreator.canCreateMeetingForChat(this.dialogId);
		},
		isCalendarSlotAvailable(): boolean
		{
			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.createCalendarSlots, this.dialogId);
		},
		isCheckInAvailable(): boolean
		{
			if (!FeatureManager.isFeatureAvailable(Feature.isCheckInAvailable))
			{
				return false;
			}

			// The chats a check-in may be sent from are listed in the table of chat types of the server
			// (Permission::getDefaultByChatTypes()), together with the reasons a type is left out of it.
			// External users are left to the server: it drops isCheckInAvailable for them, and for guests
			// as well.
			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.createCheckIn, this.dialogId)
				&& !this.isGuest
				&& !this.isChatWithBot;
		},
		needToShowCheckInPromo(): boolean
		{
			// the hint points at the paperclip, and where the bar stands the item it speaks for is not behind it
			if (this.withQuickActions)
			{
				return false;
			}

			if (!this.isCheckInAvailable)
			{
				return false;
			}

			// The hint greets the person who already knows the check-in, and the startup answer folds
			// that history together with the gates the server can settle once (BRIEF, R-11).
			return Core.getApplicationData().shouldShowCheckInPromo === true
				&& PromoManager.getInstance().needToShow(PromoId.checkInFromChat);
		},
		isVoteCreationAvailable(): boolean
		{
			// A thread is judged by the chat it hangs on: a poll belongs in a thread exactly where the
			// parent admits one, and the whitelist of the vote module lists no comment chat at all. The
			// comments of a channel post share that type and are no thread - they keep the answer they
			// had before threads existed. Until the parent is loaded the chat answers for itself, and
			// the whitelist refuses it, so the item waits.
			const parentChat: ?ImModelChat = this.$store.getters['chats/getParent'](this.dialogId);
			const chat: ImModelChat = ThreadManager.isThread(this.dialogId) && parentChat ? parentChat : this.dialog;

			if (!VoteApplication?.canCreateVoteInChat(chat.type))
			{
				return false;
			}

			return FeatureManager.isFeatureAvailable(Feature.voteCreationAvailable);
		},
		iconColor(): string
		{
			if (this.showMenu)
			{
				return Color.accentBlue;
			}

			return Color.gray40;
		},
		isGuest(): boolean
		{
			return this.$store.getters['users/isGuest'](Core.getUserId());
		},
		acceptAttribute(): string | null
		{
			return this.uploadManager.getAcceptAttribute(this.dialogId);
		},
		uploadPolicyNote(): string | null
		{
			const policy = getFileUploadPolicy(this.chatType);
			if (policy === null)
			{
				return null;
			}

			return buildPolicyNote(policy);
		},
		attachLabel(): string
		{
			return this.loc('IM_TEXTAREA_ICON_UPLOAD_TITLE');
		},
		// the promo hint speaks for the paperclip while it is shown, so the native tooltip stands down
		attachTitle(): string | null
		{
			return this.showCheckInPromo ? null : this.attachLabel;
		},
	},
	watch:
	{
		// R-11 asks for the hint on an opened chat, and this component outlives the chat it was mounted
		// in: switching chats only replaces the dialogId prop, so the verdict is read on every change
		// and not once per mount.
		async needToShowCheckInPromo(needToShow: boolean): Promise<void>
		{
			if (!needToShow)
			{
				this.showCheckInPromo = false;

				return;
			}

			await this.tryToShowCheckInPromo();
		},
	},
	created()
	{
		this.uploadManager = new UploadManager();
	},
	async mounted(): Promise<void>
	{
		await this.tryToShowCheckInPromo();
	},
	methods:
	{
		async tryToShowCheckInPromo(): Promise<void>
		{
			// one show per person, remembered here rather than asked of the promo manager: markAsWatched
			// hands back nothing to wait for, so the promo leaves the local list a microtask later and a
			// chat switched inside that gap would be given the hint a second time
			if (this.checkInPromoWatched || !this.needToShowCheckInPromo)
			{
				return;
			}

			// The hint gives way at the field: the promo of the voice recorder came with another feature,
			// greets the same opened chat and spends its single show on the showing itself. Only a rival
			// that can still show holds the queue - a spent one, or one this portal and browser will never
			// put up, delays nothing, or the hint would wait forever where no rival can appear.
			if (await canVoiceRecorderPromoShow())
			{
				return;
			}

			// The hint and the pulsar it draws live in an extension of their own, pulled only for the
			// person who is about to see them: kept as a plain import they would ride in the textarea
			// bundle of every chat opening, check-in on the portal or not.
			if (!this.checkInPromoComponent)
			{
				try
				{
					const { CheckInPromo } = await Runtime.loadExtension(CHECK_IN_PROMO_EXTENSION);

					// the component is a definition, not state: a reactive proxy over it buys nothing
					this.checkInPromoComponent = markRaw(CheckInPromo);
				}
				catch (error)
				{
					console.error('ChatTextarea: UploadMenu: load check-in promo error', error);

					return;
				}
			}

			// the chat could have been left while the extension was on its way, and the show is single
			if (this.checkInPromoWatched || !this.needToShowCheckInPromo)
			{
				return;
			}

			// the hint binds to the paperclip, so it waits for the icon to be in the document
			await this.$nextTick();

			this.showCheckInPromo = true;
		},
		onSelectLocalFile()
		{
			this.$refs.fileInput.click();
			this.showMenu = false;
		},
		onSelectFromB24()
		{
			this.showDiskPopup = true;
			this.showMenu = false;
		},
		onFileSelect(event)
		{
			this.$emit('fileSelect', { event });
			this.showMenu = false;
		},
		onDiskFileSelect(event)
		{
			this.$emit('diskFileSelect', event);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
		getEntityCreator(): EntityCreator
		{
			if (!this.entityCreator)
			{
				this.entityCreator = new EntityCreator(this.chatId);
			}

			return this.entityCreator;
		},
		onCreateTaskClick()
		{
			void this.getEntityCreator().createTaskForChat();
			Analytics.getInstance().chatEntities.onCreateTaskFromTextareaClick(this.dialogId);

			this.showMenu = false;
		},
		onCreateMeetingClick()
		{
			void this.getEntityCreator().createMeetingForChat();
			Analytics.getInstance().chatEntities.onCreateEventFromTextareaClick(this.dialogId);

			this.showMenu = false;
		},
		onUploadButtonClick()
		{
			if (this.showMenu !== true)
			{
				Analytics.getInstance().attachMenu.onOpenUploadMenu(this.dialogId);
			}

			// the hint lives between the opened chat and the first press of the paperclip (BRIEF, R-11)
			if (this.showCheckInPromo)
			{
				this.onCloseCheckInPromo();
			}

			this.showMenu = true;
		},
		onCloseCheckInPromo(): void
		{
			this.showCheckInPromo = false;
			this.checkInPromoWatched = true;
			void PromoManager.getInstance().markAsWatched(PromoId.checkInFromChat);
		},
		async onCreateCalendarSlotClick(event: PointerEvent)
		{
			if (!GroupSharingController)
			{
				return;
			}

			const collabInfo: ImModelCollabInfo = Core.getStore().getters['chats/collabs/getByChatId'](this.chatId);
			if (!collabInfo || !collabInfo.collabId)
			{
				return;
			}

			try
			{
				const groupSharing = await GroupSharingController.getGroupSharing(collabInfo.collabId, event.target);
				groupSharing.openDialog();
				this.showMenu = false;
			}
			catch (errors)
			{
				Notifier.onDefaultError();
				console.error('ChatTextarea: UploadMenu: select slots error', errors);
			}
		},
		async onCheckInClick(): Promise<void>
		{
			this.showMenu = false;
			// the chat is taken once, before the first await: this component outlives the chat it is
			// mounted in, and a person who leaves for another one while the module is loading would
			// otherwise get the code of the chat they left for, reported to analytics as the one they left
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
				console.error('ChatTextarea: UploadMenu: open check-in popup error', error);
			}
		},
		onCreateDocumentSignClick()
		{
			const preparedUrl = DOCUMENT_SIGN_SLIDER_URL + this.chatId;
			BX.SidePanel.Instance.open(preparedUrl, { cacheable: false });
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
			this.showMenu = false;
		},
	},
	template: `
		<div ref="upload" class="bx-im-textarea__icon-container">
			<IconButton
				:iconName="OutlineIcons.ATTACH"
				:label="attachLabel"
				:title="attachTitle"
				:iconColor="iconColor"
				:iconSize="ICON_SIZE"
				:expanded="showMenu"
				:disabled="disabled"
				class="bx-im-textarea__icon"
				data-testid="im-upload-menu-attach-btn"
				@click="onUploadButtonClick"
			/>
		</div>
		<component
			:is="checkInPromoComponent"
			v-if="showCheckInPromo"
			:bindElement="$refs.upload"
			@close="onCloseCheckInPromo"
		/>
		<MessengerMenu v-if="showMenu" :config="menuConfig" @close="showMenu = false" className="bx-im-file-menu__scope">
			<MenuItem
				v-for="item in availableMenuItems"
				:icon="item.icon"
				:title="item.title"
				:data-testid="item.testId"
				:aria-haspopup="item.ariaHasPopup"
				@click="item.clickHandler"
			/>
			<input
				type="file"
				@change="onFileSelect"
				multiple
				class="bx-im-file-menu__file-input"
				ref="fileInput"
				:accept="acceptAttribute || undefined"
				data-testid="im-upload-menu-file-input"
			>
			<template #footer>
				<Text2Xs
					v-if="uploadPolicyNote"
					tag="div"
					wrap="break-words"
					role="note"
					className="bx-im-file-menu__policy-note"
					data-testid="im-upload-menu-policy-note"
				>
					{{ uploadPolicyNote }}
				</Text2Xs>
			</template>
		</MessengerMenu>
		<DiskPopup v-if="showDiskPopup" @diskFileSelect="onDiskFileSelect" @close="showDiskPopup = false"/>
	`,
};
