import 'ui.notification';

import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { TagSelector } from 'ui.entity-selector';
import { AirButtonStyle, Button as UiButton, ButtonColor, ButtonSize } from 'ui.vue3.components.button';

import { EventType, UserType } from 'im.v2.const';
import { AddToChatSearch } from 'im.v2.component.search';
import { type ImModelChat, type ImModelUser } from 'im.v2.model';

import { ChatServiceOl } from 'imopenlines.v2.provider.service';

import { DepartmentSearch } from './components/department-search';

import './css/add-to-chat-content.css';

const DEPARTMENT_ID_PREFIX = 'department';
const SEARCH_ENTITY_USER = 'user';
const SEARCH_ENTITY_DEPARTMENT = 'department';

// @vue/component
export const AddToChatContent = {
	name: 'AddToChatContent',
	components: { AddToChatSearch, DepartmentSearch, UiButton },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
	},
	emits: ['close'],
	data(): JsonObject
	{
		return {
			isLoading: false,
			searchQuery: '',
			selectedUserIds: new Set(),
			selectedDepartmentIds: new Set(),
		};
	},
	computed: {
		ButtonSize: () => ButtonSize,
		ButtonColor: () => ButtonColor,
		ButtonStyle: () => AirButtonStyle,
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		chatId(): number
		{
			return this.dialog.chatId;
		},
		selectedUserTagIds(): string[]
		{
			return [...this.selectedUserIds];
		},
		selectedDepartmentTagIds(): number[]
		{
			return [...this.selectedDepartmentIds];
		},
		isInviteButtonDisabled(): boolean
		{
			return this.selectedUserIds.size === 0 && this.selectedDepartmentIds.size === 0;
		},
	},
	created()
	{
		this.chatService = new ChatServiceOl();
		this.membersSelector = this.getTagSelector();
	},
	mounted()
	{
		this.membersSelector.renderTo(this.$refs['tag-selector']);
		this.membersSelector.focusTextBox();
	},
	methods: {
		getTagSelector(): TagSelector
		{
			let timeoutId = null;

			return new TagSelector({
				maxHeight: 111,
				showAddButton: false,
				showTextBox: true,
				addButtonCaption: this.loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_ADD'),
				addButtonCaptionMore: this.loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_ADD_MORE'),
				showCreateButton: false,
				events: {
					onBeforeTagAdd: () => {
						clearTimeout(timeoutId);
					},
					onAfterTagAdd: (event) => {
						const { tag } = event.getData();
						this.addToSelection(tag);
						this.focusSelector();
					},
					onKeyUp: (event) => {
						const { event: keyboardEvent } = event.getData();
						this.getEmitter().emit(EventType.search.keyPressed, { keyboardEvent });
					},
					onBeforeTagRemove: () => {
						clearTimeout(timeoutId);
					},
					onAfterTagRemove: (event) => {
						const { tag } = event.getData();
						this.removeFromSelection(tag);
						this.focusSelector();
					},
					onInput: () => {
						this.searchQuery = this.membersSelector.getTextBoxValue().trim().toLowerCase();
					},
					onBlur: () => {
						const inputText = this.membersSelector.getTextBoxValue();
						if (inputText.length > 0)
						{
							return;
						}

						timeoutId = setTimeout(() => {
							this.membersSelector.hideTextBox();
							this.membersSelector.showAddButton();
						}, 200);
					},
					onContainerClick: () => {
						this.focusSelector();
					},
				},
			});
		},
		focusSelector()
		{
			this.membersSelector.hideAddButton();
			this.membersSelector.showTextBox();
			this.membersSelector.focusTextBox();
		},
		addToSelection(tag: {id: string, entityId: string})
		{
			if (tag.entityId === SEARCH_ENTITY_DEPARTMENT)
			{
				this.selectedDepartmentIds.add(this.getDepartmentIdFromTagId(tag.id));
			}
			else
			{
				this.selectedUserIds.add(tag.id);
			}
		},
		removeFromSelection(tag: {id: string, entityId: string})
		{
			if (tag.entityId === SEARCH_ENTITY_DEPARTMENT)
			{
				this.selectedDepartmentIds.delete(this.getDepartmentIdFromTagId(tag.id));
			}
			else
			{
				this.selectedUserIds.delete(tag.id);
			}
		},
		getDepartmentIdFromTagId(tagId: string): number
		{
			return Number(tagId.slice(DEPARTMENT_ID_PREFIX.length));
		},
		onSelectUser(event: {dialogId: string, nativeEvent: PointerEvent})
		{
			const { dialogId, nativeEvent } = event;
			if (this.selectedUserIds.has(dialogId))
			{
				this.membersSelector.removeTag({ id: dialogId, entityId: SEARCH_ENTITY_USER });
			}
			else
			{
				this.membersSelector.addTag(this.getUserTag(dialogId));
			}

			this.clearSearch(nativeEvent);
		},
		onSelectDepartment(event: {departmentId: number, name: string, nativeEvent: PointerEvent})
		{
			const { departmentId, name, nativeEvent } = event;
			const tagId = `${DEPARTMENT_ID_PREFIX}${departmentId}`;
			if (this.selectedDepartmentIds.has(departmentId))
			{
				this.membersSelector.removeTag({ id: tagId, entityId: SEARCH_ENTITY_DEPARTMENT });
			}
			else
			{
				this.membersSelector.addTag({
					id: tagId,
					entityId: SEARCH_ENTITY_DEPARTMENT,
					title: name,
				});
			}

			this.clearSearch(nativeEvent);
		},
		clearSearch(nativeEvent: PointerEvent)
		{
			this.membersSelector.clearTextBox();
			if (!nativeEvent.altKey)
			{
				this.searchQuery = '';
			}
		},
		getUserTag(dialogId: string): Object
		{
			const user: ImModelUser = this.$store.getters['users/get'](dialogId, true);
			const isExtranet = user.type === UserType.extranet;
			const entityType = isExtranet ? 'extranet' : 'employee';

			return {
				id: dialogId,
				entityId: SEARCH_ENTITY_USER,
				entityType,
				title: user.name,
				avatar: user.avatar.length > 0 ? user.avatar : null,
			};
		},
		onInviteClick()
		{
			if (this.isInviteButtonDisabled || this.isLoading)
			{
				return;
			}

			this.isLoading = true;
			this.chatService.addMembers(
				this.chatId,
				[...this.selectedUserIds],
				[...this.selectedDepartmentIds],
			)
				.then(() => {
					this.$emit('close');
				})
				.catch(() => {
					BX.UI.Notification.Center.notify({
						content: this.loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_ERROR'),
					});
				})
				.finally(() => {
					this.isLoading = false;
				});
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(key: string): string
		{
			return this.$Bitrix.Loc.getMessage(key);
		},
	},
	template: `
		<div class="bx-imol-add-to-chat-entity-selector__container">
			<div class="bx-imol-add-to-chat-entity-selector__input" ref="tag-selector"></div>
			<div class="bx-imol-add-to-chat-entity-selector__search-result-container">
				<DepartmentSearch
					:query="searchQuery"
					:selectedItems="selectedDepartmentTagIds"
					@clickItem="onSelectDepartment"
				/>
				<AddToChatSearch
					:query="searchQuery"
					:dialogId="dialogId"
					:selectedItems="selectedUserTagIds"
					@clickItem="onSelectUser"
				/>
			</div>
			<div class="bx-imol-add-to-chat-entity-selector__buttons">
				<UiButton
					:size="ButtonSize.LARGE"
					:text="loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_INVITE_BUTTON')"
					:loading="isLoading"
					:disabled="isInviteButtonDisabled"
					:style="ButtonStyle.FILLED"
					@click="onInviteClick"
				/>
				<UiButton
					:size="ButtonSize.LARGE"
					:text="loc('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_CANCEL_BUTTON')"
					:style="ButtonStyle.PLAIN"
					@click="$emit('close')"
				/>
			</div>
		</div>
	`,
};
