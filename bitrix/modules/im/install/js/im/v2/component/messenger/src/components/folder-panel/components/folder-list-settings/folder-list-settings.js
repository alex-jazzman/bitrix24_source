import { Event, Text } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { PopupManager } from 'main.popup';
import { FocusTrap } from 'ui.a11y';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import { HeadlineXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { ErrorCode, EventType, Layout } from 'im.v2.const';
import { Analytics, AnalyticsSection } from 'im.v2.lib.analytics';
import { EscEventAction } from 'im.v2.lib.esc-manager';
import { FolderManager } from 'im.v2.lib.folder';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelFolder } from 'im.v2.model';
import { FolderService } from 'im.v2.provider.service.folder';

import { FolderListDraft } from './classes/folder-list-draft';
import { FolderListUnsavedPopup } from './classes/folder-list-unsaved-popup';
import { FolderListSettingsContent } from './components/folder-list-settings-content';

import './css/folder-list-settings.css';

const CLOSE_ICON_SIZE = 24;
const OUTSIDE_PRESS_OPTIONS = { capture: true };

// @vue/component
export const FolderListSettings = {
	name: 'FolderListSettings',
	components: { BIcon, HeadlineXs, UiButton, FolderListSettingsContent },
	emits: ['close'],
	data()
	{
		return {
			draftState: FolderListDraft.createState(),
			isSaving: false,
			isCreatingFolder: false,
			titleId: `bx-im-folder-list-title-${Text.getRandom()}`,
		};
	},
	computed: {
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		OutlineIcons: () => OutlineIcons,
		CLOSE_ICON_SIZE: () => CLOSE_ICON_SIZE,
		folderList(): ImModelFolder[]
		{
			return this.$store.getters['recent/folders/getVisibleList'];
		},
		hiddenFolderList(): ImModelFolder[]
		{
			return this.$store.getters['recent/folders/getHiddenList'];
		},
		sortedIds(): number[]
		{
			return this.$store.getters['recent/folders/getList'].map((folder: ImModelFolder) => folder.id);
		},
		draft(): FolderListDraft
		{
			return new FolderListDraft(this.draftState, {
				visible: this.folderList,
				hidden: this.hiddenFolderList,
				sortedIds: this.sortedIds,
			});
		},
		layoutName(): string
		{
			return this.$store.getters['application/getLayout'].name;
		},
	},
	watch: {
		layoutName(layoutName: string)
		{
			if (layoutName === Layout.createFolder)
			{
				this.stepAsideForCreation();

				return;
			}

			if (this.isCreatingFolder)
			{
				this.forceClosePanel();
			}
		},
	},
	created()
	{
		this.getEmitter().subscribe(EventType.key.onBeforeEscape, this.onBeforeEscape);
	},
	mounted()
	{
		this.startFocusTrap();
		this.startOutsideClickHandling();
	},
	beforeUnmount()
	{
		this.stopEscapeHandling();
		this.stopFocusTrap();
		this.stopOutsideClickHandling();
		this.unsavedPopup?.destroy();
		this.unsavedPopup = null;
	},
	methods: {
		onBeforeEscape(): string
		{
			this.closePanel();

			return EscEventAction.handled;
		},
		// Every way out of the screen goes through here, so the offer to save is asked once and cannot be
		// walked around - Esc, the cross, Cancel and a click past the panel all end up in the same place.
		// A row menu opening another screen is not one of them: the exit there is not the user's to
		// decide, so it gives up the modal layer at once and asks nothing.
		closePanel()
		{
			if (this.unsavedPopup?.isShown())
			{
				return;
			}

			if (this.draft.hasChanges())
			{
				this.askToSave();

				return;
			}

			this.forceClosePanel();
		},
		forceClosePanel()
		{
			this.stopEscapeHandling();
			this.stopFocusTrap();
			this.stopOutsideClickHandling();
			this.$emit('close');
		},
		askToSave()
		{
			if (this.unsavedPopup)
			{
				this.unsavedPopup.show();

				return;
			}

			this.unsavedPopup = new FolderListUnsavedPopup();
			this.unsavedPopup.subscribe(FolderListUnsavedPopup.events.onSave, () => {
				void this.onSave();
			});
			this.unsavedPopup.subscribe(FolderListUnsavedPopup.events.onDiscard, () => {
				this.forceClosePanel();
			});
			this.unsavedPopup.show();
		},
		stopEscapeHandling()
		{
			this.getEmitter().unsubscribe(EventType.key.onBeforeEscape, this.onBeforeEscape);
		},
		startFocusTrap()
		{
			this.focusTrap = new FocusTrap(this.$el, {
				initialFocus: 'container',
				restoreFocus: true,
				isolateOutside: true,
			});
			this.focusTrap.activate();
		},
		stopFocusTrap()
		{
			this.focusTrap?.destroy();
			this.focusTrap = null;
		},
		startOutsideClickHandling()
		{
			Event.bind(document, 'mousedown', this.onOutsideClick, OUTSIDE_PRESS_OPTIONS);
		},
		stopOutsideClickHandling()
		{
			Event.unbind(document, 'mousedown', this.onOutsideClick, OUTSIDE_PRESS_OPTIONS);
		},
		onOutsideClick(event: MouseEvent)
		{
			if (PopupManager.isAnyPopupShown() || event.composedPath().includes(this.$el))
			{
				return;
			}

			this.closePanel();
		},
		onCreateClick()
		{
			Analytics.getInstance().folder.onClickCreateFolder(AnalyticsSection.folderList);
			FolderManager.startCreation();
		},
		stepAsideForCreation()
		{
			this.isCreatingFolder = true;
			this.stopEscapeHandling();
			this.stopFocusTrap();
			this.stopOutsideClickHandling();
		},
		async onSave()
		{
			if (!this.draft.hasChanges())
			{
				this.forceClosePanel();

				return;
			}

			const fields = this.draft.getSaveFields();

			this.isSaving = true;
			try
			{
				await (new FolderService()).saveList(fields);
			}
			catch (error)
			{
				this.handleSaveError(error);

				return;
			}
			finally
			{
				this.isSaving = false;
			}

			if (fields.restore.length > 0)
			{
				Notifier.folder.onShowComplete();
			}

			this.forceClosePanel();
		},
		handleSaveError(error: ?{ code?: string })
		{
			if (error?.code === ErrorCode.folder.sortStaleScreen)
			{
				this.draftState = FolderListDraft.createState();
			}

			Notifier.folder.handleSaveListError(error);
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			class="bx-im-folder-list__panel"
			role="dialog"
			aria-modal="true"
			:aria-labelledby="titleId"
			data-testid="folder-list-settings-panel"
		>
			<div class="bx-im-folder-list__header" data-testid="folder-list-settings-header">
				<HeadlineXs
					tag="h2"
					:id="titleId"
					data-testid="folder-list-settings-title"
				>
					{{ loc('IM_MESSENGER_FOLDER_LIST_TITLE') }}
				</HeadlineXs>
				<div class="bx-im-folder-list__header-actions">
					<UiButton
						:size="ButtonSize.EXTRA_SMALL"
						:style="AirButtonStyle.OUTLINE"
						:text="loc('IM_MESSENGER_FOLDER_LIST_CREATE_BUTTON')"
						:dataset="{ testid: 'folder-list-settings-create-btn' }"
						@click="onCreateClick"
					/>
					<button
						type="button"
						class="bx-im-folder-list__close-button --focus-visible"
						:aria-label="loc('IM_MESSENGER_FOLDER_LIST_CLOSE_ARIA_LABEL')"
						data-testid="folder-list-settings-close-btn"
						@click="closePanel"
					>
						<BIcon :name="OutlineIcons.CROSS_L" :size="CLOSE_ICON_SIZE" :hoverable="true" />
					</button>
				</div>
			</div>
			<FolderListSettingsContent
				:draft="draft"
				@update:draftState="draftState = $event"
				@close="forceClosePanel"
			/>
			<div class="bx-im-folder-list__footer" data-testid="folder-list-settings-footer">
				<UiButton
					:size="ButtonSize.MEDIUM"
					:loading="isSaving"
					:text="loc('IM_MESSENGER_FOLDER_LIST_SAVE')"
					:dataset="{ testid: 'folder-list-settings-save-btn' }"
					@click="onSave"
				/>
				<UiButton
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:text="loc('IM_MESSENGER_FOLDER_LIST_CANCEL')"
					:dataset="{ testid: 'folder-list-settings-cancel-btn' }"
					@click="closePanel"
				/>
			</div>
		</div>
	`,
};
