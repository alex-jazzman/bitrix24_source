import { Loc } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Outline } from 'ui.icon-set.api.core';
import { Dialog as SelectorDialog } from 'ui.entity-selector';
import 'ui.icon-set.outline';

import { type ChatDraft } from '../feature/create-chat/create-chat';

import '../style.css';

export type DialogError = 'accessDenied' | 'common' | 'partial';

/**
 * The part of the dialog state the form shows; the controller owns it.
 */
export type DialogView = {
	submitting: boolean,
	creationBlocked: boolean,
	error: DialogError | null,
};

export type FormInstance = {
	focusTitle(): void,
	isInOpenSelector(target: EventTarget | null): boolean,
};

const TestId = {
	dialog: 'disk-compact-chat-creation-dialog',
	title: 'disk-compact-chat-creation-title',
	members: 'disk-compact-chat-creation-members',
	create: 'disk-compact-chat-creation-create',
	cancel: 'disk-compact-chat-creation-cancel',
	close: 'disk-compact-chat-creation-close',
	error: 'disk-compact-chat-creation-error',
};

const USER_ENTITY = 'user';

type MemberItem = [string, number | string];

/**
 * The form of the dialog. TitleInput and ChatMembersSelector are the form elements of the messenger, registered
 * on the application by the controller.
 */
export const DiskCompactChatCreationApp = defineComponent({
	name: 'DiskCompactChatCreationApp',
	components: {
		UiButton,
		Alert,
	},
	props: {
		view: {
			type: Object as PropType<DialogView>,
			required: true,
		},
		currentUserId: {
			type: Number,
			required: true,
		},
		onSubmit: {
			type: Function as PropType<(draft: ChatDraft) => void>,
			required: true,
		},
		onDismiss: {
			type: Function as PropType<() => void>,
			required: true,
		},
	},
	expose: ['focusTitle', 'isInOpenSelector'],
	setup(): Object
	{
		return {
			TestId,
			AirButtonStyle,
			ButtonSize,
			AlertDesign,
			Outline,
			// ChatMembersSelector uses the user chat type only to choose picker entities, not to create the chat.
			memberSelectorChatType: USER_ENTITY,
		};
	},
	data(): { title: string, userIds: number[] }
	{
		return {
			title: '',
			userIds: [],
		};
	},
	computed: {
		// The server adds the current user itself; the picker shows them as a member nobody can remove.
		currentUser(): MemberItem[]
		{
			return this.currentUserId > 0 ? [[USER_ENTITY, this.currentUserId]] : [];
		},
		hasTitle(): boolean
		{
			return this.title.trim() !== '';
		},
		canSubmit(): boolean
		{
			return this.hasTitle && this.userIds.length > 0 && !this.view.creationBlocked;
		},
		errorText(): string
		{
			if (this.view.error === null)
			{
				return '';
			}

			if (this.view.error === 'partial')
			{
				return this.loc('DISK_COMPACT_CHAT_CREATION_ERROR_PARTIAL');
			}

			return this.view.error === 'accessDenied'
				? this.loc('DISK_COMPACT_CHAT_CREATION_ERROR_ACCESS_DENIED')
				: this.loc('DISK_COMPACT_CHAT_CREATION_ERROR_COMMON')
			;
		},
	},
	watch: {
		'view.submitting': function(submitting: boolean): void {
			const titleInput = this.titleInput();
			if (titleInput)
			{
				titleInput.readOnly = submitting;
			}

			const tagSelector = this.membersDialog()?.getTagSelector();
			if (submitting)
			{
				tagSelector?.lock();
			}
			else
			{
				tagSelector?.unlock();
			}
		},
	},
	mounted(): void
	{
		const titleInput = this.titleInput();
		titleInput?.setAttribute('data-testid', TestId.title);
		titleInput?.setAttribute('data-autofocus', '');
		titleInput?.setAttribute('aria-label', this.loc('DISK_COMPACT_CHAT_CREATION_NAME_PLACEHOLDER'));
		this.$el.querySelector(`[data-testid="${TestId.close}"]`)
			?.setAttribute('aria-label', this.loc('DISK_COMPACT_CHAT_CREATION_CLOSE_ARIA'));
	},
	methods: {
		loc(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		titleInput(): HTMLInputElement | null
		{
			return (this.$refs.titleField as HTMLElement).querySelector('input');
		},
		focusTitle(): void
		{
			this.titleInput()?.focus();
		},
		// The selector dialog of ChatMembersSelector: the one whose tag selector is rendered into the members field.
		membersDialog(): SelectorDialog | null
		{
			const members = this.$refs.members as HTMLElement | undefined;
			if (!members)
			{
				return null;
			}

			return SelectorDialog.getInstances().find((dialog: SelectorDialog) => {
				const tagSelector = dialog.getTagSelector();

				return tagSelector !== null && members.contains(tagSelector.getOuterContainer());
			}) ?? null;
		},
		isInOpenSelector(target: EventTarget | null): boolean
		{
			const members = this.$refs.members as HTMLElement;
			const dialog = this.membersDialog();

			return dialog?.isOpen() === true
				&& target instanceof Node
				&& (members.contains(target) || dialog.getContainer().contains(target))
			;
		},
		handleMembersChange(members: MemberItem[]): void
		{
			this.userIds = members
				.filter(([entityId]: MemberItem) => entityId === USER_ENTITY)
				.map(([, id]: MemberItem) => Number(id))
				.filter((id: number) => id !== this.currentUserId)
			;
		},
		handleEnter(event: KeyboardEvent): void
		{
			// the Enter that commits an IME composition is not a submit
			if (event.isComposing || event.keyCode === 229)
			{
				return;
			}

			this.handleSubmit();
		},
		handleSubmit(): void
		{
			if (this.view.submitting || !this.canSubmit)
			{
				return;
			}

			this.onSubmit({ title: this.title, userIds: [...this.userIds] });
		},
	},
	template: `
		<div
			class="disk-compact-chat-creation"
			:data-testid="TestId.dialog"
		>
			<div ref="titleField" class="disk-compact-chat-creation__title" @keydown.enter="handleEnter">
				<TitleInput v-model="title" :placeholder="loc('DISK_COMPACT_CHAT_CREATION_NAME_PLACEHOLDER')"/>
			</div>
			<div
				ref="members"
				class="disk-compact-chat-creation__members"
				role="group"
				:aria-label="loc('DISK_COMPACT_CHAT_CREATION_USERS_LABEL')"
				:data-testid="TestId.members"
			>
				<ChatMembersSelector
					:chatType="memberSelectorChatType"
					:chatMembers="currentUser"
					:undeselectedItems="currentUser"
					@membersChange="handleMembersChange"
				/>
			</div>
			<Alert
				v-if="errorText"
				:design="AlertDesign.tintedAlert"
				role="alert"
				:data-testid="TestId.error"
			>{{ errorText }}</Alert>
			<div class="disk-compact-chat-creation__footer">
				<UiButton
					:text="loc('DISK_COMPACT_CHAT_CREATION_CREATE')"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.LARGE"
					:disabled="!canSubmit"
					:loading="view.submitting"
					:dataset="{ testid: TestId.create }"
					@click="handleSubmit"
				/>
				<UiButton
					:text="loc('DISK_COMPACT_CHAT_CREATION_CANCEL')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.LARGE"
					:disabled="view.submitting"
					:dataset="{ testid: TestId.cancel }"
					@click="onDismiss"
				/>
			</div>
			<UiButton
				class="disk-compact-chat-creation__close"
				:style="AirButtonStyle.PLAIN"
				:size="ButtonSize.LARGE"
				:leftIcon="Outline.CROSS_L"
				:disabled="view.submitting"
				:dataset="{ testid: TestId.close }"
				@click="onDismiss"
			/>
			<div class="disk-compact-chat-creation__status" role="status">
				{{ view.submitting ? loc('DISK_COMPACT_CHAT_CREATION_PENDING_ARIA') : '' }}
			</div>
		</div>
	`,
});
