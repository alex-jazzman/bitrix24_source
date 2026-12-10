import { Dom, Loc, Type } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { defineComponent, inject, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { mapState } from 'ui.vue3.pinia';

import {
	type CompositionModel,
	type DeferredComponent,
	EditFormInjectionKey,
	type EditModeAdapter,
	EditModeAdapterInjectionKey,
	type EditModeState,
	type EditorItem,
	EditUrlInjectionKey,
	HeaderElement,
	loadMenu,
	showPromo,
	ShowPromoImmediatelyInjectionKey,
	startEdit,
} from 'disk.document-header';

import { HeaderTestId } from '../../const/testid';
import { ButtonSpinner } from '../../lib/button-spinner/button-spinner';
import { useCompositionStore } from '../../model/composition/composition';

import './edit-action.css';

const EditControl = 'edit';
const EditorsControl = 'editors';
const ViewControl = 'view';
/** The mark of the refusal stands next to the button in the same area of the header. */
const RefusalClass = 'disk-document-header-edit-refusal';
/** The menu closes on the click which reaches the document first; the same click must not reopen it. */
const ReopenGuard = 250;

/** What the menu of the design system is given, described here so it is not carried by the opening. */
type MenuItem = {
	id: string,
	title: string,
	onClick: () => void,
};

type MenuBinding = {
	bindElement: HTMLElement | null,
	items: MenuItem[],
};

type EditActionContext = {
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	EditControl: string,
	EditIcon: string,
	EditorsControl: string,
	HeaderTestId: typeof HeaderTestId,
	ViewControl: string,
	ViewIcon: string,
	editUrl: string,
	editForm: Record<string, string> | undefined,
	editModeAdapter: EditModeAdapter | null,
	shouldShowPromoImmediately: boolean,
};

type EditActionState = {
	isMenuOpen: boolean,
	anchor: HTMLElement | null,
	closedAt: number,
	/** The menu of the design system arrives on the first opening and stays for the next ones. */
	menuComponent: DeferredComponent | null,
	isMenuLoading: boolean,
	spinner: ButtonSpinner | null,
	/** What the page which edits in place reports; `null` for a page which leads away to an editor. */
	editModeState: EditModeState | null,
	unsubscribeFromEditMode: (() => void) | null,
	modeSpinner: ButtonSpinner | null,
};

/**
 * The transition to editing: the button itself and the menu of the editors next to it. The list of
 * the editors comes with the composition and is neither completed nor filtered here; an object which
 * cannot be edited carries no such element at all, so there is no inactive button to press.
 *
 * A page which edits the object in place gives an adapter of the mode instead: the button then asks
 * the page to enter the mode, the viewing button takes its place while the mode is on, and what is
 * offered follows the state the page reports rather than the composition.
 */
export const EditAction = defineComponent({
	name: 'DiskDocumentHeaderEditAction',
	components: {
		UiButton,
	},
	props: {
		/**
		 * The narrowest header keeps the button and gives up its caption; the name the control is
		 * addressed by does not depend on the width.
		 */
		showCaption: {
			type: Boolean,
			default: true,
		},
	},
	setup(): EditActionContext
	{
		return {
			AirButtonStyle,
			ButtonSize,
			EditControl,
			// the same pencil the name of the object carries, as the mockup draws them alike
			EditIcon: Outline.EDIT_L,
			EditorsControl,
			HeaderTestId,
			ViewControl,
			ViewIcon: Outline.OBSERVER,
			editUrl: inject(EditUrlInjectionKey, ''),
			editForm: inject<Record<string, string> | null>(EditFormInjectionKey, null) ?? undefined,
			editModeAdapter: inject<EditModeAdapter | null>(EditModeAdapterInjectionKey, null),
			shouldShowPromoImmediately: inject(ShowPromoImmediatelyInjectionKey, false),
		};
	},
	data(): EditActionState
	{
		return {
			isMenuOpen: false,
			anchor: null,
			closedAt: 0,
			menuComponent: null,
			isMenuLoading: false,
			spinner: null,
			editModeState: null,
			unsubscribeFromEditMode: null,
			modeSpinner: null,
		};
	},
	computed: {
		...mapState(useCompositionStore, ['composition', 'hasElement']),
		isPresent(): boolean
		{
			if (this.editModeState === null)
			{
				return this.hasElement(HeaderElement.Edit);
			}

			return this.isViewOffered || this.editModeState.canEdit;
		},
		isViewOffered(): boolean
		{
			return this.editModeState?.isActive === true;
		},
		isBusy(): boolean
		{
			return this.editModeState?.isBusy === true;
		},
		editors(): EditorItem[]
		{
			return this.composition?.editors ?? [];
		},
		hasMenu(): boolean
		{
			// editing in place is the only way the page offers, so there is nothing to choose from
			return this.editModeState === null && this.editors.length > 0;
		},
		caption(): string
		{
			return Loc.getMessage('DISK_DOCUMENT_HEADER_EDIT_ACTION') ?? '';
		},
		viewCaption(): string
		{
			return Loc.getMessage('DISK_DOCUMENT_HEADER_VIEW_ACTION') ?? '';
		},
		menuLabel(): string
		{
			return Loc.getMessage('DISK_DOCUMENT_HEADER_EDIT_MENU_ACTION') ?? '';
		},
		menuOptions(): MenuBinding
		{
			return {
				bindElement: this.anchor,
				items: this.editors.map((editor: EditorItem) => this.createMenuItem(editor)),
			};
		},
	},
	watch: {
		// the wait is not in the render, so the update of the button is no news about it
		isBusy: {
			flush: 'post',
			handler(): void
			{
				this.syncModeBusy();
			},
		},
	},
	created(): void
	{
		if (this.editModeAdapter === null)
		{
			return;
		}

		this.editModeState = { ...this.editModeAdapter.getState() };

		const unsubscribe = this.editModeAdapter.subscribeToState((state: EditModeState) => {
			void this.applyEditModeState(state);
		});
		this.unsubscribeFromEditMode = Type.isFunction(unsubscribe) ? unsubscribe : null;
	},
	mounted(): void
	{
		this.syncButtonAttributes();
		this.syncModeBusy();
		void this.showPromoOverButton();
	},
	updated(): void
	{
		this.syncButtonAttributes();
		this.syncSpinner();
		this.syncModeBusy();
	},
	beforeUnmount(): void
	{
		this.unsubscribeFromEditMode?.();
		this.unsubscribeFromEditMode = null;
		this.destroySpinner();
		this.destroyModeSpinner();
	},
	methods: {
		/**
		 * The button pressed to switch the mode gives way to the other one. When the focus was still on
		 * it, the focus moves to the button which appeared, so the keyboard is not thrown to the start of
		 * the page; a focus the page has already put elsewhere - into the editor - is left where it is.
		 * Leaving the mode also picks up a focus which was lost, as the editor which held it is gone.
		 */
		async applyEditModeState(state: EditModeState): Promise<void>
		{
			const wasActive = this.editModeState?.isActive === true;
			const pressed = this.control(wasActive ? ViewControl : EditControl);
			const hadFocus = pressed !== null && document.activeElement === pressed;
			const isLeaving = wasActive && !state.isActive;
			const shouldMoveFocus = hadFocus && wasActive !== state.isActive;
			// a refused "Edit" leaves the header: the focus goes to the mark which tells why
			const isRefusal = !state.isActive && !state.canEdit;
			const area = this.$el instanceof HTMLElement ? this.$el.parentElement : null;

			this.editModeState = { ...state };

			if (!shouldMoveFocus && !(hadFocus && isRefusal) && !isLeaving)
			{
				return;
			}

			await this.$nextTick();
			// the page may take the editor away right after the report, so the loss is judged after the render
			if (!hadFocus && !this.isFocusLost())
			{
				return;
			}

			if (isRefusal)
			{
				area?.querySelector<HTMLElement>(`.${RefusalClass}`)?.focus();

				return;
			}

			this.control(state.isActive ? ViewControl : EditControl)?.focus();
		},
		isFocusLost(): boolean
		{
			const active = document.activeElement;

			return active === null || active === document.body || !active.isConnected;
		},
		handleView(): void
		{
			if (this.editModeAdapter === null || this.isBusy)
			{
				return;
			}

			this.editModeAdapter.exit();
		},
		createMenuItem(editor: EditorItem): MenuItem
		{
			return {
				id: editor.code,
				title: editor.name,
				onClick: () => {
					void this.startEditing(editor.code);
				},
			};
		},
		handleEdit(): void
		{
			if (this.editModeAdapter === null)
			{
				void this.startEditing('');

				return;
			}

			// a switch under way answers no second press
			if (!this.isBusy)
			{
				this.editModeAdapter.enter();
			}
		},
		/**
		 * The scenario of the restriction due right after the object was opened. It is anchored to the
		 * button of the transition, so it appears only where there is a button to press.
		 */
		showPromoOverButton(): Promise<void>
		{
			if (!this.shouldShowPromoImmediately)
			{
				return Promise.resolve();
			}

			return showPromo(this.control(EditControl));
		},
		/**
		 * The menu of the editors is not a part of the opening: it arrives with the extension of its own
		 * on the first press. The control it hangs on keeps its place while the extension is on the way,
		 * so the press does not throw the focus anywhere, and the wait is shown over that same control.
		 */
		async toggleMenu(): Promise<void>
		{
			const anchor = this.control(EditorsControl);
			if (anchor === null || performance.now() - this.closedAt < ReopenGuard || this.isMenuLoading)
			{
				return;
			}

			if (this.isMenuOpen)
			{
				this.isMenuOpen = false;

				return;
			}

			this.anchor = markRaw(anchor);

			if (this.menuComponent === null)
			{
				this.isMenuLoading = true;
				this.syncSpinner();

				const component = await loadMenu();

				this.isMenuLoading = false;
				this.menuComponent = component === null ? null : markRaw(component);
			}

			// a menu which never arrived leaves the button alive: the next press asks for it again
			if (this.menuComponent !== null)
			{
				this.isMenuOpen = true;
			}
		},
		closeMenu(): void
		{
			this.isMenuOpen = false;
			this.closedAt = performance.now();
		},
		syncSpinner(): void
		{
			const control = this.control(EditorsControl);
			if (control === null)
			{
				return;
			}

			Dom.attr(control, 'aria-busy', String(this.isMenuLoading));

			if (this.isMenuLoading)
			{
				this.spinner ??= markRaw(new ButtonSpinner());
				this.spinner.showOver(control);

				return;
			}

			this.destroySpinner();
		},
		destroySpinner(): void
		{
			this.spinner?.destroy();
			this.spinner = null;
		},
		/** The switch of the mode is waited for over the very button which started it. */
		syncModeBusy(): void
		{
			if (this.editModeState === null)
			{
				return;
			}

			const control = this.control(this.isViewOffered ? ViewControl : EditControl);
			if (control === null)
			{
				this.destroyModeSpinner();

				return;
			}

			Dom.attr(control, 'aria-busy', String(this.isBusy));

			if (this.isBusy)
			{
				this.modeSpinner ??= markRaw(new ButtonSpinner());
				this.modeSpinner.showOver(control);

				return;
			}

			this.destroyModeSpinner();
		},
		destroyModeSpinner(): void
		{
			this.modeSpinner?.destroy();
			this.modeSpinner = null;
		},
		async startEditing(editorCode: string): Promise<void>
		{
			const composition: CompositionModel | null = this.composition;
			if (composition === null)
			{
				return;
			}

			await startEdit({
				editorCode,
				editUrl: this.editUrl,
				editForm: this.editForm,
				composition,
				trigger: this.control(EditControl),
			});
		},
		control(name: string): HTMLElement | null
		{
			const node = this.$el instanceof HTMLElement
				? this.$el.querySelector(`[data-header-action="${name}"]`)
				: null
			;

			return node instanceof HTMLElement ? node : null;
		},
		/**
		 * The button of the design system takes no accessible name through its props, and the button
		 * which opens the menu shows an arrow alone - both names are put onto the rendered nodes.
		 *
		 * The menu the second button opens is told about there as well. The menu of the design system
		 * marks its own control while it is open, and it is not on the page until the first press: what
		 * the button carries by itself is what a person hears before pressing anything.
		 */
		syncButtonAttributes(): void
		{
			Dom.attr(this.control(EditControl), 'aria-label', this.caption);
			Dom.attr(this.control(ViewControl), 'aria-label', this.viewCaption);

			const editors = this.control(EditorsControl);

			Dom.attr(editors, 'aria-label', this.menuLabel);
			Dom.attr(editors, 'aria-haspopup', 'menu');
			Dom.attr(editors, 'aria-expanded', this.isMenuOpen ? 'true' : 'false');
		},
	},
	template: `
		<div v-if="isPresent" class="disk-document-header-edit-action">
			<UiButton
				v-if="isViewOffered"
				key="view"
				:text="showCaption ? viewCaption : ''"
				:leftIcon="ViewIcon"
				:dataset="{ headerAction: ViewControl, testid: HeaderTestId.View }"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.OUTLINE"
				@click="handleView"
			/>
			<UiButton
				v-else
				key="edit"
				:text="showCaption ? caption : ''"
				:leftIcon="EditIcon"
				:dataset="{ headerAction: EditControl, testid: HeaderTestId.Edit }"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.FILLED"
				:removeRightCorners="hasMenu"
				@click="handleEdit"
			/>
			<UiButton
				v-if="hasMenu"
				class="disk-document-header-edit-action__menu"
				:dataset="{ headerAction: EditorsControl, testid: HeaderTestId.EditMenu }"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.FILLED"
				removeLeftCorners
				dropdown
				@click="toggleMenu"
			/>
			<component :is="menuComponent" v-if="isMenuOpen" :options="menuOptions" @close="closeMenu"/>
		</div>
	`,
});
