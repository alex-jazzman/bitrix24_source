import { Loc } from 'main.core';
import { EventEmitter, BaseEvent } from 'main.core.events';
import { App as PermissionsApp } from 'note.permissions';
import { notifyError } from 'note.ui.notify';
import { NoteEvent } from '../../services/note-events';
import type { Collection } from '../../type';
import type { SidebarApi } from '../../services/sidebar-api';

export class CollectionUseCases
{
	#api: SidebarApi;
	#dialog: Object;
	#store: Object;
	#uiState: Object;
	#messages: Object;
	#onFail: (error: mixed) => void;
	#notifyError: (content: string) => void;
	#emitAction: (action: string, data: Object) => void;
	#isDragging: () => boolean;
	#router: Object | null;
	#homeRouteName: string;
	#documentRouteName: string;
	#workspaceRouteName: string;
	#getRouteDocumentContext: () => Object | null;
	#saveSidebarState: () => void;
	#prefetchTimer: ?TimeoutID = null;
	#emojiSeries: Map<number, Object> = new Map();
	#handleExternalCollectionRenamed: Function | null = null;
	#treeExpansion: Object | null;

	constructor({
		api,
		dialog,
		store,
		uiState,
		messages,
		onFail,
		notify = (content) => notifyError({ content, position: 'top-right' }),
		emitAction,
		isDragging = () => false,
		router = null,
		routeNames = {},
		getRouteDocumentContext,
		saveSidebarState = () => {},
		// The record of the open branches; absent with the feature off.
		treeExpansion = null,
	}: Object)
	{
		this.#treeExpansion = treeExpansion;
		this.#api = api;
		this.#dialog = dialog;
		this.#store = store;
		this.#uiState = uiState;
		this.#messages = messages;
		this.#onFail = onFail;
		this.#notifyError = notify;
		this.#emitAction = emitAction;
		this.#isDragging = isDragging;
		this.#router = router;
		this.#homeRouteName = routeNames.home || 'home';
		this.#documentRouteName = routeNames.document || 'document';
		this.#workspaceRouteName = routeNames.workspace || 'workspace';
		this.#getRouteDocumentContext = getRouteDocumentContext || (() => null);
		this.#saveSidebarState = saveSidebarState;

		this.#handleExternalCollectionRenamed = (event) => {
			const { id, name } = event.getData();
			const collectionId = Number(id);
			if (!Number.isInteger(collectionId) || collectionId <= 0)
			{
				return;
			}

			this.#store.actions.updateCollectionLocal(collectionId, { name: String(name || '') });
		};
		EventEmitter.subscribe(NoteEvent.COLLECTION_RENAMED, this.#handleExternalCollectionRenamed);
	}

	// Undoes what the constructor subscribed. See DocumentUseCases::destroy for why a global subscription
	// left behind is not merely untidy.
	destroy(): void
	{
		if (this.#handleExternalCollectionRenamed !== null)
		{
			EventEmitter.unsubscribe(NoteEvent.COLLECTION_RENAMED, this.#handleExternalCollectionRenamed);
			this.#handleExternalCollectionRenamed = null;
		}
	}

	isCollectionExpanded(collectionId: number): boolean
	{
		return Boolean(this.#uiState.expandedCollections[Number(collectionId)]);
	}

	canCreateCollections(): boolean
	{
		return Boolean(this.#store.state.globalPermissions.canEditCollections);
	}

	canEditCollection(collection: Collection): boolean
	{
		return Boolean(collection?.canEditCollection);
	}

	canManageCollectionPermissions(collection: Collection): boolean
	{
		return Boolean(collection?.canManagePermissions);
	}

	async openCollection(collection: Collection, origin: string = 'collections'): Promise<void>
	{
		await this.#store.actions.selectCollection(collection.id, { origin });

		this.#emitAction('onOpenCollection', { collectionId: Number(collection.id) });
	}

	prefetchCollectionChildren(collection: Collection | null): void
	{
		clearTimeout(this.#prefetchTimer);

		if (!collection || this.#isDragging())
		{
			return;
		}

		const collectionId = Number(collection.id);
		this.#prefetchTimer = setTimeout(() => {
			this.#store.actions.prefetchChildren(collectionId, null);
		}, 300);
	}

	// `deep` - Shift with the arrow: the base opens or closes with everything inside it.
	async toggleCollectionExpanded(collection: Collection, { deep = false }: { deep?: boolean } = {}): Promise<void>
	{
		const id = Number(collection.id);
		const nextValue = !this.isCollectionExpanded(id);
		if (deep && this.#treeExpansion)
		{
			this.#treeExpansion.recordCollection(id, nextValue);
			if (nextValue)
			{
				await this.#treeExpansion.expandDeep(id, null);
			}
			else
			{
				this.#treeExpansion.collapseDeep(id, null);
			}

			return;
		}

		this.#uiState.expandedCollections[id] = nextValue;
		this.#treeExpansion?.recordCollection(id, nextValue);
		if (nextValue && this.#treeExpansion)
		{
			await this.#treeExpansion.ensureOpenBranches(id, null);
		}
		else if (nextValue)
		{
			await this.#store.actions.ensureChildrenLoaded(id, null);
		}
		// Closing a base keeps the expanded state inside it, see toggleDocExpanded.
	}

	toggleCollectionsSection(): void
	{
		this.#uiState.collectionsSectionExpanded = !this.#uiState.collectionsSectionExpanded;
	}

	async loadMoreCollections(): Promise<void>
	{
		if (
			this.#store.state.collectionsLoading.value
			|| !this.#store.state.collectionsHasNextPage.value
		)
		{
			return;
		}

		await this.#store.actions.loadCollections(true);
	}

	async refreshCollections(): Promise<void>
	{
		await this.#store.actions.loadCollections(false);
	}

	createCollection(): void
	{
		if (!this.canCreateCollections())
		{
			return;
		}

		void PermissionsApp.openCollectionCreatePopup({
			onCreated: (collection) => this.#onCollectionCreated(collection),
		});
	}

	async #onCollectionCreated(collection: { id: number, name: string, position?: number }): Promise<void>
	{
		const id = Number(collection?.id);
		if (!Number.isInteger(id) || id <= 0)
		{
			return;
		}

		const name = String(collection?.name || '');
		const maxPosition = this.#store.state.collections.value.reduce(
			(max, item) => Math.max(max, Number(item?.position || 0)),
			0,
		);
		this.#store.actions.insertCollectionLocal({
			id,
			name,
			position: Number(collection?.position || (maxPosition + 1)),
			canEditCollection: true,
			canManagePermissions: true,
		});
		EventEmitter.emit(NoteEvent.COLLECTION_RENAMED, new BaseEvent({
			data: { id, name },
		}));

		// A base created into a closed block opens it, and that is a state to remember like any other:
		// left unsaved, the block would close itself again on the next load.
		this.#uiState.collectionsSectionExpanded = true;
		this.#saveSidebarState();
		this.#uiState.expandedCollections[id] = true;
		await this.openCollection({ id, name });
		if (this.#router && this.#workspaceRouteName)
		{
			await this.#router.push({ name: this.#workspaceRouteName, params: { id } });
		}
	}

	renameCollection(collection: Collection): void
	{
		if (!this.canEditCollection(collection))
		{
			return;
		}

		this.#uiState.renamingCollectionId = Number(collection.id);
	}

	async confirmRenameCollection(collectionId: number, newName: string): Promise<void>
	{
		this.#uiState.renamingCollectionId = null;
		if (!newName)
		{
			return;
		}

		const id = Number(collectionId);
		const current = this.#store.queries.findCollection(id);
		const previousName = current ? String(current.name ?? '') : null;

		if (previousName === newName)
		{
			return;
		}

		this.#store.actions.updateCollectionLocal(id, { name: newName });

		try
		{
			await this.#api.updateCollection(id, newName);
			EventEmitter.emit(NoteEvent.COLLECTION_RENAMED, new BaseEvent({
				data: { id, name: newName },
			}));
		}
		catch (error)
		{
			if (previousName !== null)
			{
				this.#store.actions.updateCollectionLocal(id, { name: previousName });
			}

			this.#onFail(error);
		}
	}

	// The choice shows at once; one request per base is in flight, a choice made meanwhile waits as the next one.
	setCollectionEmoji(collectionId: number, emoji: ?string): Promise<boolean>
	{
		const id = Number(collectionId);
		if (!Number.isInteger(id) || id <= 0)
		{
			return Promise.resolve(false);
		}

		const shown = emoji ?? null;
		const series = this.#emojiSeries.get(id);
		const before = this.#store.queries.findCollection(id)?.emoji ?? null;
		this.#store.actions.updateCollectionLocal(id, { emoji: shown });
		if (series)
		{
			// The store moves away from our last guess only by a push; that is the value to go back to.
			if (before !== series.shown)
			{
				series.confirmed = before;
			}

			series.shown = shown;
			series.next?.resolve(true);

			return new Promise((resolve) => {
				series.next = { emoji: shown, resolve };
			});
		}

		const opened = {
			confirmed: before,
			shown,
			next: null,
		};
		this.#emojiSeries.set(id, opened);

		return this.#runCollectionEmojiSeries(id, shown);
	}

	async #runCollectionEmojiSeries(id: number, first: ?string): Promise<boolean>
	{
		const series = this.#emojiSeries.get(id);
		let request = first;
		let ok = true;
		let superseded = false;
		let resolveCurrent = null;
		for (;;)
		{
			try
			{
				// Requests of a base go one by one, so the server applies them in the order of the choices.
				// eslint-disable-next-line no-await-in-loop
				const answer = await this.#api.setCollectionEmoji(id, request);
				series.confirmed = answer?.emoji ?? null;
				ok = true;
			}
			catch
			{
				ok = false;
			}

			const next = series.next;
			if (!next)
			{
				break;
			}

			series.next = null;
			resolveCurrent?.(true);
			resolveCurrent = next.resolve;
			superseded = true;
			request = next.emoji;
		}

		this.#emojiSeries.delete(id);
		if (ok)
		{
			this.#store.actions.updateCollectionLocal(id, { emoji: series.confirmed });
		}
		else
		{
			// The picker phrase is loaded with the picker; the generic one covers a page without it.
			this.#notifyError(Loc.getMessage('NOTE_EMOJI_SAVE_ERROR') || this.#messages?.errorGeneric || '');

			// A push that landed during the series is newer than our guess: it stays.
			if ((this.#store.queries.findCollection(id)?.emoji ?? null) === series.shown)
			{
				this.#store.actions.updateCollectionLocal(id, { emoji: series.confirmed });
			}
		}

		resolveCurrent?.(ok);

		return superseded ? true : ok;
	}

	cancelRenameCollection(): void
	{
		this.#uiState.renamingCollectionId = null;
	}

	#isRouteDocumentInCollection(collectionId: number): boolean
	{
		const normalizedCollectionId = Number(collectionId);
		if (!Number.isInteger(normalizedCollectionId) || normalizedCollectionId <= 0)
		{
			return false;
		}

		const route = this.#router?.currentRoute?.value;
		if (!route || route.name !== this.#documentRouteName)
		{
			return false;
		}

		const routeDoc = this.#getRouteDocumentContext()?.document ?? null;
		if (routeDoc && Number(routeDoc.collectionId) === normalizedCollectionId)
		{
			return true;
		}

		if (routeDoc)
		{
			return false;
		}

		const routeDocId = Number(route.params?.id);
		if (!Number.isInteger(routeDocId) || routeDocId <= 0)
		{
			return false;
		}

		return Boolean(this.#store.queries.findLoadedDocument(normalizedCollectionId, routeDocId));
	}

	#getFirstCollectionId(excludedCollectionId: number): number | null
	{
		const collection = this.#store.state.collections.value.find((item) => {
			const collectionId = Number(item?.id);

			return Number.isInteger(collectionId) && collectionId > 0 && collectionId !== excludedCollectionId;
		});
		const collectionId = Number(collection?.id);

		return Number.isInteger(collectionId) && collectionId > 0 ? collectionId : null;
	}

	#isSameCollectionCursor(left: mixed, right: mixed): boolean
	{
		if (left === null || right === null)
		{
			return left === right;
		}

		return Number(left?.position) === Number(right?.position)
			&& Number(left?.id) === Number(right?.id)
		;
	}

	async #resolveNextCollectionId(excludedCollectionId: number): Promise<{
		collectionId: number | null,
		loadFailed: boolean,
	}>
	{
		let nextCollectionId = this.#getFirstCollectionId(excludedCollectionId);
		let retried = false;
		while (nextCollectionId === null && this.#store.state.collectionsHasNextPage.value)
		{
			const previousCursor = this.#store.state.collectionsCursor.value;
			let loaded = false;
			try
			{
				loaded = await this.#store.actions.loadCollections(true);
			}
			catch
			{
				loaded = false;
			}
			if (!loaded)
			{
				if (retried)
				{
					return { collectionId: null, loadFailed: true };
				}

				retried = true;
				try
				{
					loaded = await this.#store.actions.loadCollections(false);
				}
				catch
				{
					loaded = false;
				}
				if (!loaded)
				{
					return { collectionId: null, loadFailed: true };
				}

				nextCollectionId = this.#getFirstCollectionId(excludedCollectionId);
				continue;
			}

			nextCollectionId = this.#getFirstCollectionId(excludedCollectionId);
			if (
				nextCollectionId === null
				&& this.#store.state.collectionsHasNextPage.value
				&& this.#isSameCollectionCursor(previousCursor, this.#store.state.collectionsCursor.value)
			)
			{
				return { collectionId: null, loadFailed: false };
			}
		}

		return { collectionId: nextCollectionId, loadFailed: false };
	}

	#emitCollectionDeletionStatus(collectionId: number, status: 'started' | 'cancelled'): void
	{
		EventEmitter.emit(NoteEvent.COLLECTION_DELETION_STARTED, new BaseEvent({
			data: { collectionId, status },
		}));
	}

	// The page of the base, or an article of it, is what an archive or a deletion takes away from under
	// the reader: any other page stays where it is.
	#isRouteInCollection(collectionId: number): boolean
	{
		const route = this.#router?.currentRoute?.value;
		if (route?.name === this.#workspaceRouteName && Number(route.params?.id) === collectionId)
		{
			return true;
		}

		return this.#isRouteDocumentInCollection(collectionId);
	}

	// What may be done to the base and to the articles of it is no longer what the favorites rows say.
	#forgetCollectionRights(collectionId: number): void
	{
		this.#store.actions.suspendRowRights?.([collectionId]);
		this.#store.actions.invalidateFavorites?.();
	}

	async deleteCollection(collection: Collection): Promise<boolean>
	{
		if (!this.canManageCollectionPermissions(collection))
		{
			return false;
		}

		const confirmed = await this.#dialog.confirm(
			this.#messages.confirmDeleteCollection,
			this.#messages.confirmDeleteCollectionTitle,
			this.#messages.delete,
			{ destructive: true },
		);
		if (!confirmed)
		{
			return false;
		}

		const collectionId = Number(collection.id);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return false;
		}

		this.#emitCollectionDeletionStatus(collectionId, 'started');
		try
		{
			await this.#api.deleteCollection(collectionId);
		}
		catch (error)
		{
			this.#emitCollectionDeletionStatus(collectionId, 'cancelled');
			this.#onFail(error);

			return false;
		}

		this.#forgetCollectionRights(collectionId);
		if (!this.#isRouteInCollection(collectionId))
		{
			this.#removeCollection(collectionId);

			return true;
		}

		const { collectionId: nextCollectionId, loadFailed } = await this.#resolveNextCollectionId(collectionId);
		if (loadFailed)
		{
			this.#removeCollection(collectionId);
			this.#onFail(new Error('Collections loading failed'));

			return true;
		}

		if (nextCollectionId !== null)
		{
			await this.#router?.replace({
				name: this.#workspaceRouteName,
				params: { id: String(nextCollectionId) },
			});
		}
		else
		{
			await this.#router?.replace({ name: this.#homeRouteName });
		}

		this.#removeCollection(collectionId);

		return true;
	}

	async archiveCollection(collection: Collection): Promise<boolean>
	{
		if (!this.canManageCollectionPermissions(collection))
		{
			return false;
		}

		const confirmed = await this.#dialog.confirm(
			this.#messages.confirmArchiveCollection,
			this.#messages.confirmArchiveCollectionTitle,
			this.#messages.archiveConfirm,
		);
		if (!confirmed)
		{
			return false;
		}

		const collectionId = Number(collection.id);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return false;
		}

		// The page of the base takes the base leaving the list for its own archive, not for a lost base.
		this.#emitCollectionDeletionStatus(collectionId, 'started');
		try
		{
			await this.#api.archiveCollection(collectionId);
		}
		catch (error)
		{
			this.#emitCollectionDeletionStatus(collectionId, 'cancelled');
			this.#onFail(error);

			return false;
		}

		this.#forgetCollectionRights(collectionId);
		const shouldLeavePage = this.#isRouteInCollection(collectionId);
		this.#removeCollection(collectionId);
		if (shouldLeavePage)
		{
			await this.#router?.replace({ name: this.#homeRouteName });
		}

		return true;
	}

	#removeCollection(collectionId: number): void
	{
		this.#store.actions.removeCollectionLocal(collectionId);
		delete this.#uiState.expandedCollections[collectionId];
	}
}
