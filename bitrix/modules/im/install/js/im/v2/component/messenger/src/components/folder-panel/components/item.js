import { CounterSize, CounterStyle } from 'ui.cnt';
import { BIcon, Outline as OutlineIcons, Solid as SolidIcons } from 'ui.icon-set.api.vue';
import { Counter as BCounter } from 'ui.vue3.components.counter';

import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import 'ui.system.highlighter';

import { FolderType, SystemFolderCode, UnmutableSystemFolderCodes } from 'im.v2.const';
import { type ImModelFolder } from 'im.v2.model';
import { CounterManager } from 'im.v2.lib.counter';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { FolderManager } from 'im.v2.lib.folder';

import { isSelectedFolder } from '../functions/layout';

import '../css/item.css';

// @vue/component
export const PanelItem = {
	name: 'PanelItem',
	components: { BCounter, BIcon },
	props: {
		item: {
			type: Object,
			required: true,
		},
		highlighted: {
			type: Boolean,
			default: false,
		},
		dragged: {
			type: Boolean,
			default: false,
		},
		reordered: {
			type: Boolean,
			default: false,
		},
		shift: {
			type: Number,
			default: 0,
		},
		hasMenuButton: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['openMenu'],
	computed: {
		CounterSize: () => CounterSize,
		CounterStyle: () => CounterStyle,
		muteIconName: () => SolidIcons.NOTIFICATION_OFF,
		menuIconName: () => OutlineIcons.MORE_M,
		folder(): ImModelFolder
		{
			return this.item;
		},
		isSelected(): boolean
		{
			return isSelectedFolder(this.folder);
		},
		isSystemFolder(): boolean
		{
			return this.folder.type === FolderType.system;
		},
		counter(): number
		{
			const { definition } = this.folder;
			if (this.$store.getters['recent/folders/isComposite'](this.folder.id))
			{
				const sourceDefinitions = this.$store.getters['recent/folders/getSourceDefinitions'](this.folder.id);

				return this.$store.getters['counters/getCounterByRecentSections'](sourceDefinitions);
			}

			if (this.isSystemFolder)
			{
				const folderRecentType = definition.recentSection;

				return this.$store.getters['counters/getCounterByRecentType'](folderRecentType);
			}

			const folderChatIds = definition.chats.map((chat) => chat.chatId);

			return this.$store.getters['counters/getTotalCounterByIdsWithChildren'](folderChatIds);
		},
		showCounter(): boolean
		{
			// "Channels" is a company-wide showcase folder, not a personal one, so no unread counter there
			return this.counter > 0 && this.folder.code !== SystemFolderCode.openChannel;
		},
		// The rule of the folder as the person reads it off the rail. It stands on the folder itself and
		// asks nothing of its chats, so an empty folder under the rule is marked the same way a full one is.
		// The mark follows the same flag the menu item of the rule follows. A portal that turns the feature
		// off keeps the rules already written on its folders, and none of them silences a chat any more:
		// a mark left behind would say a folder is silent while its chats ring. The same holds for a rule
		// a folder refusing one still carries.
		showMuteMark(): boolean
		{
			if (!FeatureManager.isFeatureAvailable(Feature.isFolderMuteAvailable))
			{
				return false;
			}

			return this.folder.isMuted === true && !UnmutableSystemFolderCodes.includes(this.folder.code);
		},
		maxCounterValue(): number
		{
			return CounterManager.getCounterDisplayLimit() - 1;
		},
		// The folder in hand is the one item drawn away from its slot: it stands where the hand holds it
		// and not where the list has put it. The owner of the gesture measures the shift, the item only
		// applies what it was handed.
		// `translate` and not `transform`: a transform of the item may be wanted for something else, and
		// the two properties apply independently of one another.
		dragStyle(): ?{ translate: string }
		{
			return this.shift === 0 ? null : { translate: `0 ${this.shift}px` };
		},
		containerClasses(): Record<string, boolean>
		{
			return {
				'--selected': this.isSelected,
				'--dragged': this.dragged,
				'--reordered': this.reordered,
				'ui-highlighter': this.highlighted,
			};
		},
		iconName(): string
		{
			// A personal folder has no system code, so the map of the library has nothing to answer for it
			return this.isSystemFolder ? FolderManager.getFolderIcon(this.folder.code) : SolidIcons.CHATS;
		},
		// The colour BitrixGPT logo the item draws is a temporary stand-in: the design system carries no
		// colour glyph for this folder yet.
		isCopilotFolder(): boolean
		{
			return this.isSystemFolder && this.folder.code === SystemFolderCode.copilot;
		},
		// The name of the item and the states drawn on it, the way the chat title spells its own marks
		// out: a state that lives as an icon alone reaches the accessibility tree no other way. Listing
		// the states beats writing a phrase per combination - four of them for two marks.
		ariaLabel(): string
		{
			return [this.folderName, ...this.states].join(', ');
		},
		// The badge stands before the title in the DOM and the glyph says nothing at all, so the name of
		// the item is spelled out: read off the content it would come out as "1 All".
		folderName(): string
		{
			if (!this.showCounter)
			{
				return this.folder.title;
			}

			// A locale that has no phrase gets an empty string back from Loc, and an empty name is no name
			// at all: the reader falls back to the content and says "1 All". The title alone stands in.
			const phrase = this.loc('IM_MESSENGER_FOLDER_PANEL_ITEM_UNREAD_ARIA_LABEL');
			if (!phrase)
			{
				return this.folder.title;
			}

			// The real number and not the capped one the badge draws: "99+" is a size of the badge.
			// The phrase is filled in a single pass, because Loc fills it in as many passes as there are
			// placeholders: a folder named "#count#" would land in the title and be read as the number.
			const values = new Map([
				['#TITLE#', this.folder.title],
				['#COUNT#', String(this.counter)],
			]);

			return phrase
				.replaceAll(/#TITLE#|#COUNT#/gi, (placeholder: string) => values.get(placeholder.toUpperCase()));
		},
		menuButtonAriaLabel(): string
		{
			return this.loc('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_BUTTON_ARIA', { '#TITLE#': this.folder.title });
		},
		// A locale without the phrase adds nothing rather than a comma with nothing after it.
		states(): string[]
		{
			const states = [];

			if (this.showMuteMark)
			{
				const phrase = this.loc('IM_MESSENGER_FOLDER_PANEL_ITEM_MUTED_ARIA_LABEL');
				if (phrase)
				{
					states.push(phrase);
				}
			}

			return states;
		},
	},
	methods: {
		// The selection and the context menu hang on the root of the item, so the click stops here:
		// it would select the folder on its way up.
		onMenuButtonClick()
		{
			this.$emit('openMenu', this.$refs.menuButton);
		},
		loc(phraseCode: string, replacements: ?Object = null): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div
			class="bx-im-messenger-folder-panel__item"
			:class="containerClasses"
			:style="dragStyle"
			data-testid="folder-panel-item"
			:data-folder-id="folder.id"
			:data-folder-code="folder.code || null"
		>
			<button
				type="button"
				class="bx-im-messenger-folder-panel-item__button --focus-visible"
				:aria-label="ariaLabel"
				:aria-current="isSelected ? 'true' : null"
				aria-haspopup="menu"
				data-testid="folder-panel-item-button"
			>
				<BIcon
					:name="iconName"
					class="bx-im-messenger-folder-panel-item__glyph"
					:class="{ '--bitrix-gpt-logo': isCopilotFolder }"
					data-testid="folder-panel-item-icon"
				/>
				<BIcon
					v-if="showMuteMark"
					:name="muteIconName"
					class="bx-im-messenger-folder-panel-item__mute-mark"
					data-testid="folder-panel-mute-mark"
				/>
				<div
					v-else-if="showCounter"
					class="bx-im-messenger-folder-panel-item__counter"
					data-testid="folder-panel-counter"
				>
					<BCounter
						:value="counter"
						:maxValue="maxCounterValue"
						:style="CounterStyle.FILLED"
						:size="CounterSize.MEDIUM"
					/>
				</div>
				<div
					class="bx-im-messenger-folder-panel-item__title --ellipsis"
					:title="folder.title"
					data-testid="folder-panel-item-title"
				>
					{{ folder.title }}
				</div>
			</button>
			<button
				v-if="hasMenuButton"
				type="button"
				class="bx-im-messenger-folder-panel-item__menu-button --focus-visible"
				:aria-label="menuButtonAriaLabel"
				aria-haspopup="menu"
				data-testid="folder-panel-item-menu-button"
				ref="menuButton"
				@click.stop="onMenuButtonClick"
			>
				<BIcon :name="menuIconName" class="bx-im-messenger-folder-panel-item__menu-icon" />
			</button>
		</div>
	`,
};
