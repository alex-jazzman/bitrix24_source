import { EventEmitter } from 'main.core.events';
import { type JsonObject } from 'main.core';

import { Messenger } from 'im.public';
import { EventType, Layout, PromoId, SystemFolderCode } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { FolderManager } from 'im.v2.lib.folder';
import { LayoutManager } from 'im.v2.lib.layout';
import { PromoManager } from 'im.v2.lib.promo';
import { type ImModelFolder, type ImModelLayout } from 'im.v2.model';

import { FolderAllSettingsBanner } from './components/all-settings-banner/all-settings-banner';
import { BitrixGptFolderPromo } from './components/bitrix-gpt-folder-promo/bitrix-gpt-folder-promo';
import { FolderListSettings } from './components/folder-list-settings/folder-list-settings';
import { PanelItem } from './components/item';
import { OnboardingTour } from './components/onboarding-tour/onboarding-tour';
import { PANEL_TOUR_TARGET, TOUR_STEPS } from './components/onboarding-tour/steps';
import { PanelSettings } from './components/settings';
import { SoundVolumeOnboarding } from './components/sound-volume-onboarding/sound-volume-onboarding';
import { FolderDragManager, type FolderDragMoveEvent, type FolderDragStartEvent } from './classes/drag-manager';
import { PanelItemMenu } from './classes/item-menu';
import { QueuedLauncher } from './classes/queued-launcher';
import { TourLauncher } from './classes/tour-launcher';
import { restoreFocus } from './functions/focus';
import { isSelectedFolder } from './functions/layout';
import { isMessengerOnTop } from './functions/messenger-surface';
import { isItemInListView } from './functions/tour-geometry';

import './css/folder-panel.css';

const NO_TOUR_STEP = 0;

const FIRST_TOUR_STEP = 1;
const LAST_TOUR_STEP = TOUR_STEPS.length;

const SOUND_ONBOARDING_QUEUE_ID = 'im-folder-panel-sound-volume-onboarding';

// The state of the gesture in one place: the folder in hand, the shift it is drawn with and whether
// the gesture has put that folder anywhere else. The folders the hand is passing over need no state of
// their own - they have taken another place in the list, and the panel draws the list.
type DragState = {
	folderId: ?number,
	shift: number,
	isOrderChanged: boolean,
};

// A function and not a module-level constant: the gesture assigns its fields one by one, so a shared
// object would carry the previous gesture's state into the next one.
function createDefaultDragState(): DragState
{
	return { folderId: null, shift: 0, isOrderChanged: false };
}

// @vue/component
export const FolderPanel = {
	name: 'FolderPanel',
	components: {
		PanelSettings,
		PanelItem,
		FolderListSettings,
		OnboardingTour,
		SoundVolumeOnboarding,
		FolderAllSettingsBanner,
		BitrixGptFolderPromo,
	},
	data(): JsonObject
	{
		return {
			showFolderList: false,
			tourStep: NO_TOUR_STEP,
			drag: createDefaultDragState(),
			isSelectionTravelling: false,
			soundOnboardingAnchor: null,
			isSoundOnboardingVisible: false,
		};
	},
	computed: {
		// The panel draws the registry and nothing else, gesture or no gesture: the gesture reorders the
		// registry itself, and an item moves because its folder has taken another place here. So a folder
		// the registry has lost while the gesture runs leaves the panel with it on its own, because the
		// source the panel draws from is never swapped out for another one during the gesture.
		folderList(): ImModelFolder[]
		{
			return this.$store.getters['recent/folders/getVisibleList'];
		},
		selection(): { folderId: ?number, slot: number }
		{
			const slot = this.folderList.findIndex((folder: ImModelFolder) => isSelectedFolder(folder));

			return { folderId: this.folderList[slot]?.id ?? null, slot };
		},
		hasAllFolder(): boolean
		{
			return Boolean(this.$store.getters['recent/folders/getByCode'](SystemFolderCode.all));
		},
		// No active folder means no plate at all: resting in the first slot would read as "All" chosen.
		// The active folder in hand hides it too - there the card carries the background itself.
		isSelectionVisible(): boolean
		{
			return this.selection.folderId !== null && this.selection.folderId !== this.drag.folderId;
		},
		highlightedTourTarget(): ?string
		{
			const target = TOUR_STEPS[this.tourStep - 1]?.target ?? null;
			if (target === null || target === PANEL_TOUR_TARGET)
			{
				return target;
			}

			const item = this.getFolderElement(target);
			const list = this.$refs.list;

			return item && list && isItemInListView(list, item) ? target : null;
		},
		tourAnchorElement(): ?HTMLElement
		{
			const target = this.highlightedTourTarget;
			if (target !== null && target !== PANEL_TOUR_TARGET)
			{
				return this.getFolderElement(target);
			}

			return this.getFolderElement(SystemFolderCode.all) ?? this.getFirstFolderElement();
		},
		isPanelHighlighted(): boolean
		{
			return this.highlightedTourTarget === PANEL_TOUR_TARGET;
		},
		isTourVisible(): boolean
		{
			return this.tourStep !== NO_TOUR_STEP;
		},
	},
	watch: {
		// Whether the folder itself changed is about the previous state, and nothing computed can answer
		// it: the plate travels only there, and takes any other change of slot at once.
		selection(current: { folderId: ?number }, previous: { folderId: ?number })
		{
			this.isSelectionTravelling = current.folderId !== previous.folderId;
		},
	},
	created()
	{
		this.itemElements = new Map();
		this.isUnmounting = false;
		this.tourLauncher = new TourLauncher();
		this.soundOnboardingLauncher = new QueuedLauncher(SOUND_ONBOARDING_QUEUE_ID);
		this.focusBeforeTour = null;
		// The owner of the gesture is a class instance and stays out of reactive state: a Vue proxy
		// around it breaks the access to its private fields on `destroy`.
		this.dragManager = null;

		this.contextMenuManager = new PanelItemMenu();
		this.contextMenuManager.subscribe(PanelItemMenu.events.openFolderList, this.onOpenFolderList);
	},
	mounted()
	{
		EventEmitter.subscribe(EventType.messenger.onClose, this.onMessengerClose);
		// the root of the settings component is the button itself, and the promo card points at it
		this.soundOnboardingAnchor = this.$refs.settings?.$el ?? null;
		this.startTour();
		this.startSoundOnboarding();
		this.initDragManager();
	},
	beforeUnmount()
	{
		this.isUnmounting = true;
		this.tourLauncher.cancel();
		this.soundOnboardingLauncher.cancel();

		EventEmitter.unsubscribe(EventType.messenger.onClose, this.onMessengerClose);
		this.contextMenuManager.destroy();
		this.dragManager?.destroy();
	},
	methods: {
		openFolderLayout(layout: ImModelLayout)
		{
			const layoutManager = LayoutManager.getInstance();

			const targetLayout = layout.name === Layout.folderAll
				? layoutManager.resolveLayoutEntityId(layout)
				: layout;

			EventEmitter.emit(EventType.recent.closeNestedList);
			void layoutManager.setLayout(targetLayout);
		},
		onSelectFolder(folder: ImModelFolder)
		{
			const layout = FolderManager.getFolderLayout(folder);
			if (!layout)
			{
				return;
			}

			Analytics.getInstance().folder.onOpenFolder(folder);

			if (FolderManager.isFolderLayout(layout.name))
			{
				this.openFolderLayout(layout);

				return;
			}

			void Messenger.openNavigationItem({ id: layout.name });
		},
		onFolderContextMenu(folder: ImModelFolder, event: MouseEvent)
		{
			const raisedByPointer = event.button === 2;
			const target = raisedByPointer
				? { left: event.pageX, top: event.pageY }
				: (this.itemElements.get(folder.id) ?? event.currentTarget);

			this.contextMenuManager.openMenu(this.getFolderMenuContext(folder), target);
		},
		// The button of the item opens the menu of the right click at itself and takes the focus back
		// once the menu closes.
		onFolderMenuButton(folder: ImModelFolder, button: HTMLElement)
		{
			this.contextMenuManager.openMenuFromKeyboard(this.getFolderMenuContext(folder), button);
		},
		getFolderMenuContext(folder: ImModelFolder): Object
		{
			return { folderId: folder.id, folderType: folder.type, folder, canHide: folder.canHide };
		},
		onOpenFolderList()
		{
			this.showFolderList = true;
		},
		initDragManager()
		{
			this.dragManager = new FolderDragManager({
				container: this.$refs.list,
				// The tour scrolls the panel to the folder its step speaks of and aims a popup at that
				// item, so a folder travelling under the popup would leave it pointing at a place its
				// folder has left.
				canStart: () => this.canStartDragging(),
			});

			this.dragManager.subscribe(FolderDragManager.events.start, this.onDragStart);
			this.dragManager.subscribe(FolderDragManager.events.move, this.onDragMove);
			this.dragManager.subscribe(FolderDragManager.events.end, this.onDragEnd);

			void this.dragManager.init();
		},
		canStartDragging(): boolean
		{
			return !this.isTourVisible;
		},
		onDragStart(event: FolderDragStartEvent)
		{
			this.drag.folderId = event.getData().folderId;
		},
		onDragMove(event: FolderDragMoveEvent)
		{
			const { shift, isOrderChanged } = event.getData();

			// The fields and not a fresh `drag`: only the folder in hand is drawn with a shift, and a
			// new object would redraw the whole panel on every move of the pointer.
			this.drag.shift = shift;
			this.drag.isOrderChanged = isOrderChanged;
		},
		// The order is in the model already, so the panel only drops the shift and the folder in hand
		// settles into the slot it holds. The whole state goes at once here: it happens once per gesture,
		// so the redraw it costs is the cheaper half of the trade.
		onDragEnd()
		{
			this.drag = createDefaultDragState();
		},
		// The folder in hand goes where the hand holds it and not where its slot is; every other folder
		// stands in its slot, because the gesture has moved it there in the list.
		getShift(folder: ImModelFolder): number
		{
			return folder.id === this.drag.folderId ? this.drag.shift : 0;
		},
		// A gesture that has moved the folder ends with a click of the browser the user never made, and
		// the item is a button. So the folder in hand steps out of the way of the pointer for as long as
		// its place is changed: the release lands in the list under it, and the click the browser then
		// aims at the common ancestor of the press and the release has no handler to reach.
		isReordered(folder: ImModelFolder): boolean
		{
			return this.drag.isOrderChanged && folder.id === this.drag.folderId;
		},
		startTour()
		{
			if (!PromoManager.getInstance().needToShow(PromoId.folderAllOnboarding))
			{
				return;
			}

			void this.tourLauncher.request(() => {
				if (
					this.isUnmounting
					|| !PromoManager.getInstance().needToShow(PromoId.folderAllOnboarding)
					|| !isMessengerOnTop()
				)
				{
					this.tourLauncher.finish();

					return;
				}

				this.focusBeforeTour = document.activeElement;
				this.setTourStep(FIRST_TOUR_STEP);
			});
		},
		setTourStep(step: number)
		{
			this.scrollTourTargetIntoView(step);
			this.tourStep = step;

			if (step === LAST_TOUR_STEP)
			{
				this.markTourAsWatched();
			}
		},
		onTourNext()
		{
			if (this.tourStep < LAST_TOUR_STEP)
			{
				this.setTourStep(this.tourStep + 1);

				return;
			}

			this.openAllFolderSettings();
		},
		onTourPrev()
		{
			if (this.tourStep > FIRST_TOUR_STEP)
			{
				this.setTourStep(this.tourStep - 1);
			}
		},
		onTourGoto(step: number)
		{
			if (step !== this.tourStep)
			{
				this.setTourStep(step);
			}
		},
		onTourClose()
		{
			if (this.isUnmounting)
			{
				return;
			}

			if (this.isTourVisible)
			{
				this.markTourAsWatched();
			}

			this.finishTour();
		},
		onMessengerClose()
		{
			this.isUnmounting = true;
			this.hideTour();
			this.tourLauncher.cancel();
			this.isSoundOnboardingVisible = false;
			this.soundOnboardingLauncher.cancel();
		},
		openAllFolderSettings()
		{
			// the user goes on to the settings screen rather than back to where the tour came in
			this.focusBeforeTour = null;
			this.hideTour();
			FolderManager.openAllFolderSettings();
		},
		finishTour()
		{
			this.hideTour();
			this.returnFocus();
		},
		returnFocus()
		{
			restoreFocus(this.focusBeforeTour, this.$refs.container);
		},
		getFocusFallback(): ?HTMLElement
		{
			return this.$refs.container;
		},
		hideTour()
		{
			this.tourStep = NO_TOUR_STEP;
			this.tourLauncher.finish();
		},
		markTourAsWatched()
		{
			void PromoManager.getInstance().markAsWatched(PromoId.folderAllOnboarding);
		},
		startSoundOnboarding()
		{
			if (!this.canShowSoundOnboarding())
			{
				return;
			}

			void this.soundOnboardingLauncher.request(() => {
				if (this.isUnmounting || !this.canShowSoundOnboarding() || !isMessengerOnTop())
				{
					this.soundOnboardingLauncher.finish();

					return;
				}

				this.isSoundOnboardingVisible = true;
			});
		},
		// The three-dots button comes with the folders, the settings item inside its menu with the shell
		// navigation, and the two flags do not coincide. The card sends the user to the settings, so it
		// follows the flag of the entry point and not the flag of the button it hangs on.
		canShowSoundOnboarding(): boolean
		{
			return (
				FeatureManager.isFeatureAvailable(Feature.isChatShellNavigationWebAvailable)
				&& this.soundOnboardingAnchor !== null
				&& PromoManager.getInstance().needToShow(PromoId.soundVolume)
			);
		},
		// The card reports itself once it has really reached the screen, so a card the queue let out over
		// a messenger already on its way out leaves the promo for the next visit.
		onSoundOnboardingShown()
		{
			if (!PromoManager.getInstance().needToShow(PromoId.soundVolume))
			{
				this.closeSoundOnboarding();

				return;
			}

			void PromoManager.getInstance().markAsWatched(PromoId.soundVolume);
		},
		closeSoundOnboarding()
		{
			this.isSoundOnboardingVisible = false;
			this.soundOnboardingLauncher.finish();
		},
		registerItemElement(folderId: number, item: ?Object)
		{
			if (item)
			{
				this.itemElements.set(folderId, item.$el);

				return;
			}

			this.itemElements.delete(folderId);
		},
		scrollTourTargetIntoView(step: number): void
		{
			const { target } = TOUR_STEPS[step - 1];
			const item = target === PANEL_TOUR_TARGET ? this.getFirstFolderElement() : this.getFolderElement(target);

			item?.scrollIntoView({ block: 'nearest' });
		},
		getFolderElement(code: string): ?HTMLElement
		{
			const folder = this.folderList.find((item: ImModelFolder) => item.code === code);

			return folder ? this.itemElements.get(folder.id) : null;
		},
		getFirstFolderElement(): ?HTMLElement
		{
			return this.itemElements.get(this.folderList[0]?.id);
		},
	},
	template: `
		<div class="bx-im-messenger-folder-panel__wrapper">
			<div
				class="bx-im-messenger-folder-panel__container"
				data-testid="folder-panel-container"
				tabindex="-1"
				ref="container"
			>
				<div
					class="bx-im-messenger-folder-panel__list --hidden-scroll"
					data-testid="folder-panel-list"
					ref="list"
				>
					<div
						class="bx-im-messenger-folder-panel__items"
						:class="{ 'ui-highlighter': isPanelHighlighted }"
						data-testid="folder-panel-items"
						ref="items"
					>
						<div
							v-if="isSelectionVisible"
							class="bx-im-messenger-folder-panel__selection"
							:class="{ '--travelling': isSelectionTravelling }"
							:style="{ '--im-folder-panel__slot': selection.slot }"
							data-testid="folder-panel-selection"
						></div>
						<PanelItem
							v-for="folder in folderList"
							:key="folder.id"
							:item="folder"
							:highlighted="folder.code === highlightedTourTarget"
							:dragged="folder.id === drag.folderId"
							:reordered="isReordered(folder)"
							:shift="getShift(folder)"
							:hasMenuButton="hasAllFolder"
							:ref="(item) => registerItemElement(folder.id, item)"
							@click="onSelectFolder(folder)"
							@contextmenu.prevent="onFolderContextMenu(folder, $event)"
							@openMenu="onFolderMenuButton(folder, $event)"
						/>
					</div>
				</div>
				<div class="bx-im-messenger-folder-panel__footer" data-testid="folder-panel-footer">
					<PanelSettings ref="settings" @openFolderList="onOpenFolderList" />
				</div>
			</div>
			<Transition name="bx-im-folder-list-panel">
				<FolderListSettings v-if="showFolderList" @close="showFolderList = false" />
			</Transition>
			<OnboardingTour
				v-if="isTourVisible"
				:step="tourStep"
				:bindElement="tourAnchorElement"
				:railElement="$refs.container"
				:listElement="$refs.list"
				:frameElement="isPanelHighlighted ? $refs.items : null"
				@prev="onTourPrev"
				@next="onTourNext"
				@goto="onTourGoto"
				@close="onTourClose"
			/>
			<SoundVolumeOnboarding
				v-if="isSoundOnboardingVisible"
				:anchor="soundOnboardingAnchor"
				@shown="onSoundOnboardingShown"
				@close="closeSoundOnboarding"
			/>
			<FolderAllSettingsBanner v-if="hasAllFolder" :getFocusFallback="getFocusFallback" />
			<BitrixGptFolderPromo :getFolderElement="getFolderElement" />
		</div>
	`,
};
