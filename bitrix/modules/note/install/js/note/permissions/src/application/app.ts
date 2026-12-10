import { TextSm } from 'ui.system.typography.vue';
import { type Component, defineComponent, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { mapState } from 'ui.vue3.pinia';

import { NotePermissionsMemberTab } from '../component/member-tab/member-tab';
import { NotePermissionsNameField } from '../component/name-field/name-field';
import { NotePermissionsTabBar } from '../component/tab-bar/tab-bar';
import {
	PERMISSIONS_PANEL_ID,
	PERMISSIONS_TAB_ID,
	PermissionsKind,
	PermissionsTab,
	type PermissionsTabValue,
} from '../const';
import { ensurePublicTab } from '../lib/public-tab-loader/public-tab-loader';
import { useNotePermissionsStore } from '../model/permissions';

/**
 * What the window asks of the public tab. Every control of the tab writes itself, so the one thing
 * left to ask for is the write still waiting out its pause when the window goes away.
 */
export type PublicTabHandle = {
	flush: () => Promise<void>,
};

type AppData = {
	activeTab: PermissionsTabValue,
	publicTab: Component | null,
	isPublicTabLoading: boolean,
	isPublicTabReading: boolean,
	isPublicTabBusy: boolean,
	hasPublicTabLoadFailed: boolean,
};

export const App = defineComponent({
	name: 'NotePermissionsApp',
	components: { NotePermissionsMemberTab, NotePermissionsNameField, NotePermissionsTabBar, TextSm, UiButton },
	props: {
		// The feature flag of external access, carried from the application that opened the window.
		// Off, and this is the plain permissions window: no tab bar, no bundle, none of its phrases.
		publicTabAvailable: {
			type: Boolean,
			default: false,
		},
		collectionId: {
			type: Number,
			default: 0,
		},
		// The heading row of the window: `ui.system.dialog` takes only a string as its title, so the
		// name of the knowledge base is drawn into that row from here.
		headerSlot: {
			type: HTMLElement,
			default: null,
		},
	},
	emits: ['close'],
	expose: ['getPublicTab'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, PermissionsTab };
	},
	data(): AppData
	{
		return {
			activeTab: PermissionsTab.Members,
			publicTab: null,
			isPublicTabLoading: false,
			isPublicTabReading: false,
			isPublicTabBusy: false,
			hasPublicTabLoadFailed: false,
		};
	},
	computed: {
		...mapState(useNotePermissionsStore, ['kind']),

		// Only a knowledge base is named from this window; an article carries the title of its page
		// and the window keeps a text heading of its own.
		hasNameField(): boolean
		{
			return this.kind === PermissionsKind.Collection;
		},
		isPublicTabActive(): boolean
		{
			return this.activeTab === PermissionsTab.Public;
		},
		/**
		 * One wait for the two phases the tab goes through: its bundle on the way here, and then the
		 * request it sends the moment it is mounted. The window draws it with a single node that
		 * lives across both, so the spinner neither restarts nor moves half way through. Only these
		 * two phases are worth the spinner - it takes the panel off the screen, and there is nothing
		 * to show yet.
		 */
		isPublicTabWaiting(): boolean
		{
			if (this.hasPublicTabLoadFailed)
			{
				return false;
			}

			return this.publicTab === null ? this.isPublicTabLoading : this.isPublicTabReading;
		},
		// What the tab does afterwards - switching the link on and off - waits in plain sight, with
		// the settings where they were: no spinner over them, and the panel saying it is busy all
		// the same, because a wait nobody can see is the one a screen reader most needs told.
		isPublicPanelBusy(): boolean
		{
			if (this.hasPublicTabLoadFailed)
			{
				return false;
			}

			return this.isPublicTabWaiting || this.isPublicTabBusy;
		},
		membersPanelAttrs(): Object
		{
			return this.panelAttrs(PermissionsTab.Members);
		},
		publicPanelAttrs(): Object
		{
			return this.panelAttrs(PermissionsTab.Public);
		},
	},
	watch: {
		activeTab(tab: PermissionsTabValue): void
		{
			if (tab === PermissionsTab.Public)
			{
				void this.loadPublicTab();
			}
		},
	},
	methods: {
		// Without the bar there is a single pane and nothing to switch between: a lone tabpanel with
		// no tab to name it would be worse than a plain block.
		panelAttrs(tab: PermissionsTabValue): Object
		{
			if (!this.publicTabAvailable)
			{
				return {};
			}

			return {
				id: PERMISSIONS_PANEL_ID[tab],
				role: 'tabpanel',
				'aria-labelledby': PERMISSIONS_TAB_ID[tab],
			};
		},

		getPublicTab(): PublicTabHandle | null
		{
			return (this.$refs.publicTab as PublicTabHandle | undefined) ?? null;
		},

		async loadPublicTab(): Promise<void>
		{
			if (this.publicTab !== null || this.isPublicTabLoading)
			{
				return;
			}

			this.isPublicTabLoading = true;
			// The tab reports the end of its own wait; until it does, the window keeps waiting - a
			// spinner taken away between the two phases would be a blink.
			this.isPublicTabReading = true;
			this.isPublicTabBusy = true;
			this.hasPublicTabLoadFailed = false;
			try
			{
				// A component definition must not live in reactive state: the renderer would be
				// handed Vue's proxy of it instead of the definition itself.
				this.publicTab = markRaw(await ensurePublicTab());
			}
			catch (error)
			{
				console.error('note.permissions: failed to load the public tab', error);
				this.hasPublicTabLoadFailed = true;
			}
			finally
			{
				this.isPublicTabLoading = false;
			}
		},

		handlePublicTabLoading(value: boolean): void
		{
			this.isPublicTabReading = value === true;
		},

		handlePublicTabBusy(value: boolean): void
		{
			this.isPublicTabBusy = value === true;
		},
	},
	template: `
		<div class="note-permissions-popup-shell">
			<Teleport v-if="hasNameField && headerSlot !== null" :to="headerSlot">
				<NotePermissionsNameField/>
			</Teleport>
			<!-- Without the heading row of the window the field falls back into its body: a window
			     that cannot be named at all would be worse than one named in the wrong place. -->
			<NotePermissionsNameField v-else-if="hasNameField"/>

			<NotePermissionsTabBar v-if="publicTabAvailable" v-model:activeTab="activeTab"/>

			<div v-show="!isPublicTabActive" v-bind="membersPanelAttrs">
				<NotePermissionsMemberTab/>
			</div>

			<!-- The tab is hidden while the window waits for it to arrive, so the panel is what says
			     the wait is on: the busy state of the tab itself would be out of reach behind
			     display: none. Later waits of the tab hide nothing and are said here all the same. -->
			<div
				v-if="publicTabAvailable"
				v-show="isPublicTabActive"
				v-bind="publicPanelAttrs"
				:aria-busy="isPublicPanelBusy ? 'true' : null"
			>
				<component
					:is="publicTab"
					v-if="publicTab !== null"
					v-show="!isPublicTabWaiting"
					ref="publicTab"
					:collectionId="collectionId"
					@update:loading="handlePublicTabLoading"
					@update:busy="handlePublicTabBusy"
					@close="$emit('close')"
				/>
				<div v-if="hasPublicTabLoadFailed" class="note-permissions-tab-error">
					<TextSm className="note-permissions-tab-error__text">
						{{ loc('NOTE_PERMISSIONS_POPUP_TAB_LOAD_FAILED') }}
					</TextSm>
					<UiButton
						:text="loc('NOTE_PERMISSIONS_POPUP_TAB_RETRY')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE"
						:dataset="{ testid: 'note-permissions-tab-retry' }"
						@click="loadPublicTab"
					/>
				</div>
				<div
					v-if="isPublicTabWaiting"
					class="note-permissions-popup-loader"
					role="status"
					data-testid="note-public-tab-loader"
				>
					<div class="note-permissions-popup-loader__spinner"></div>
					<span class="note-permissions-visually-hidden">
						{{ loc('NOTE_PERMISSIONS_POPUP_LOADING') }}
					</span>
				</div>
			</div>
		</div>
	`,
});
