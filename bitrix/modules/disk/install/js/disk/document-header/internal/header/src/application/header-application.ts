import { Type } from 'main.core';
import { type App as VueApp, BitrixVue, reactive } from 'ui.vue3';
import { createPinia, setActivePinia } from 'ui.vue3.pinia';

import {
	EditFormInjectionKey,
	EditModeAdapterInjectionKey,
	type EditModeState,
	EditorAdapterInjectionKey,
	EditUrlInjectionKey,
	FileChatAdapterInjectionKey,
	HeaderElement,
	type MountContext,
	NameAsPageHeadingInjectionKey,
	PresentationAdapterInjectionKey,
	RenameRefusal,
	type RenameResult,
	type SaveStatus,
	SaveStatusInjectionKey,
	showBoost,
	ShowPromoImmediatelyInjectionKey,
} from 'disk.document-header';

import { HeaderTestId } from '../const/testid';
import { applyComposition, loadComposition } from '../feature/load-composition/load-composition';
import { renameObject } from '../feature/rename-object/rename-object';
import { loadInitialPresence } from '../feature/sync-presence/sync-presence';
import { reportTimeToActions } from '../lib/timing/timing';
import { useCompositionStore } from '../model/composition/composition';
import { App } from './app';

/**
 * Classes of events the header leaves a trace of. Neither of them takes the opened object down: the
 * header simply does not appear, and the failure stays visible before a user reports it.
 */
const FailureEvent = Object.freeze({
	Composition: 'composition',
} as const);

/**
 * The application of the header: the store, the components and the subscriptions to the editor. The
 * facade `disk.document-header` checks the context of the opening and creates the application once this
 * extension has arrived, so the context is taken here as already checked.
 */
export class HeaderApplication
{
	#container: HTMLElement;
	#context: MountContext;
	#pinia: ReturnType<typeof createPinia> | null = null;
	#app: VueApp | null = null;
	#unsubscribeFromAdapter: (() => void) | null = null;
	#unsubscribeFromEditMode: (() => void) | null = null;
	#saveStatus: SaveStatus = reactive({ state: 'neutral' });
	#isUnmounted: boolean = false;

	constructor(container: HTMLElement, context: MountContext)
	{
		this.#container = container;
		this.#context = context;

		void this.#start();
	}

	unmount(): void
	{
		this.#isUnmounted = true;
		this.#unsubscribeFromAdapter?.();
		this.#unsubscribeFromAdapter = null;
		this.#unsubscribeFromEditMode?.();
		this.#unsubscribeFromEditMode = null;
		this.#app?.unmount();
		this.#app = null;
		this.#pinia = null;
	}

	/**
	 * Renaming of the object from outside the header - the editor of the object may rename it on its
	 * own side, and the object follows. The header owns its own store, so the store is addressed here
	 * rather than through whichever one happens to be active on the page.
	 */
	async rename(newName: string): Promise<RenameResult>
	{
		if (this.#pinia === null)
		{
			return { success: false, refusal: RenameRefusal.Refused, message: '' };
		}

		setActivePinia(this.#pinia);

		return renameObject(this.#context.documentSessionHash, newName);
	}

	async #start(): Promise<void>
	{
		const pinia = createPinia();
		// the composition is put into the store outside any component, so the store is made active first
		setActivePinia(pinia);
		this.#pinia = pinia;

		// The page hands the description of the opening over together with itself, and the header is
		// drawn without waiting for anything. The request stays the way back for a page which carried
		// no description, and the way the header refreshes the description afterwards.
		if (!applyComposition(this.#context.composition))
		{
			const loaded = await loadComposition(
				this.#context.documentSessionHash,
				this.#context.unifiedLinkSignature,
				this.#context.shortLinkCode,
			);
			if (!loaded.success)
			{
				reportFailure(FailureEvent.Composition, `${loaded.error.code} ${loaded.error.message}`.trim());

				return;
			}

			if (this.#isUnmounted)
			{
				return;
			}
		}

		const store = useCompositionStore();
		if (store.composition?.objectType === 'document' && !this.#editsInPlace())
		{
			// a document at rest reads as saved; a board states its own mode through its adapter instead
			this.#saveStatus.state = 'saved';
		}

		this.#subscribeToAdapter();
		this.#subscribeToEditMode();
		this.#mount(pinia);

		reportTimeToActions(store.composition?.objectType ?? '');

		if (store.hasElement(HeaderElement.Presence))
		{
			// the roster arrives after the header is drawn: the block appears once it is confirmed
			void loadInitialPresence(this.#context.documentSessionHash, this.#context.unifiedLinkSignature);
		}

		if (store.hasElement(HeaderElement.Boost))
		{
			void showBoost({
				containerId: this.#context.boostContainerId,
				sessionBoost: this.#context.sessionBoost,
				isCancelled: () => this.#isUnmounted,
			});
		}
	}

	#mount(pinia: ReturnType<typeof createPinia>): void
	{
		const app = BitrixVue.createApp(App, {
			documentSessionHash: this.#context.documentSessionHash,
			boostContainerId: this.#context.boostContainerId,
			logoUrl: this.#context.logoUrl,
		});

		app.use(pinia);
		app.provide(SaveStatusInjectionKey, this.#saveStatus);
		app.provide(EditorAdapterInjectionKey, this.#context.adapter);
		app.provide(EditUrlInjectionKey, this.#context.editUrl);
		app.provide(
			EditFormInjectionKey,
			Type.isPlainObject(this.#context.editForm) ? this.#context.editForm : undefined,
		);
		app.provide(FileChatAdapterInjectionKey, this.#context.fileChatAdapter ?? null);
		app.provide(PresentationAdapterInjectionKey, this.#context.presentationAdapter ?? null);
		app.provide(EditModeAdapterInjectionKey, this.#context.editModeAdapter ?? null);
		app.provide(ShowPromoImmediatelyInjectionKey, this.#context.shouldShowPromoImmediately);
		app.provide(NameAsPageHeadingInjectionKey, this.#context.shouldRenderNameAsPageHeading === true);

		// the mount removes the strip of the facade, and the logo is the only thing of it the focus can be on
		const hadFocus = this.#container.contains(document.activeElement);
		app.mount(this.#container);
		if (hadFocus)
		{
			this.#container.querySelector<HTMLElement>(`[data-testid="${HeaderTestId.Logo}"]`)?.focus();
		}

		this.#app = app;
	}

	/**
	 * What the editor reports is passed on as it is, with one rule of the header on top: a document
	 * is never shown as neutral. Neutral means the editor claims nothing - the document is at rest -
	 * and a document at rest reads as saved. Everything the editor does claim, the saving of a change
	 * among it, reaches the indicator unchanged.
	 *
	 * A page which edits the document in place is the exception: it reports the state at rest itself,
	 * and its neutral means that nothing is to be shown - in the viewing nothing is being saved.
	 */
	#subscribeToAdapter(): void
	{
		const unsubscribe = this.#context.adapter.subscribeToSaveStatus((status: SaveStatus) => {
			const objectType = useCompositionStore().composition?.objectType;
			const readsAsSaved = objectType === 'document' && !this.#editsInPlace();
			this.#saveStatus.state = status.state === 'neutral' && readsAsSaved ? 'saved' : status.state;
			this.#saveStatus.errorMessage = status.errorMessage;
		});

		this.#unsubscribeFromAdapter = Type.isFunction(unsubscribe) ? unsubscribe : null;
	}

	/**
	 * The page which writes the object hands out what it has written last: once it names an address
	 * of the downloading, the link of the header leads there, and an absent address keeps the one of
	 * the composition. The address stays after the editing ends, since the written version stays too.
	 */
	#subscribeToEditMode(): void
	{
		const adapter = this.#context.editModeAdapter;
		if (adapter === undefined)
		{
			return;
		}

		const applyState = (state: EditModeState): void => {
			if (Type.isStringFilled(state?.downloadUrl))
			{
				useCompositionStore(this.#pinia ?? undefined).setDownloadUrl(state.downloadUrl);
			}
		};

		const unsubscribe = adapter.subscribeToState(applyState);
		this.#unsubscribeFromEditMode = Type.isFunction(unsubscribe) ? unsubscribe : null;

		applyState(adapter.getState());
	}

	#editsInPlace(): boolean
	{
		return this.#context.editModeAdapter !== undefined;
	}
}

function reportFailure(event: string, detail: string): void
{
	console.error(`[disk.document-header] ${event} failed: ${detail}`);
}
