import { defineStore } from 'ui.vue3.pinia';

import { LevelStatus } from '../../const/destination';
import { type DestinationVerdict, type LevelStatusValue } from '../../const/types';

// DTO-02: one folder of a tree level. `verdict` is the hint the labels are drawn
// from; the confirm button is driven by the precheck instead.
export type DestinationFolder = {
	id: number,
	name: string,
	hasSubFolders: boolean,
	isLink: boolean,
	verdict: DestinationVerdict,
};

// Root of the tree - the root folder of the picked storage. It has a name of its
// own but never a verdict of its own: it is not a level item.
export type FolderTreeRoot = {
	folderId: number,
	name: string,
};

export type Breadcrumb = {
	id: number,
	name: string,
};

// Mirrors the 600ms of the flash in folder-tree.css: the mark of a freshly created folder
// comes off once the flash has played.
const FRESH_DURATION = 600;

// The timer of that mark. One popup carries one tree, so a single handle is enough; it is
// dropped when the tree is re-rooted, so a closed popup leaves nothing pending.
let freshTimeoutId: number | null = null;

// The row of a folder being created, sitting inside the level of `parentId`. It is
// the tree's own state and not the session's: what is being typed belongs to the
// level it is typed in, and re-rooting the tree takes it away with everything else.
export type FolderDraft = {
	parentId: number,
	name: string,
	saving: boolean,
	error: string | null,
};

type FolderTreeState = {
	root: FolderTreeRoot | null,
	epoch: number,
	nodes: { [id: number]: DestinationFolder },
	children: { [parentId: number]: number[] },
	parents: { [id: number]: number },
	levels: { [parentId: number]: LevelStatusValue },
	levelPending: { [parentId: number]: boolean },
	errors: { [parentId: number]: string },
	// Levels the prefetch has been refused. The refusal itself is not kept in the status
	// of the level - the level is given back, so the person can still open the row - and
	// what is left of it is kept here, in the tree it happened in.
	prefetchRefused: { [parentId: number]: boolean },
	expanded: { [id: number]: boolean },
	draft: FolderDraft | null,
	// The folder created last, so its row can be pointed out as it arrives. It is a
	// mark on the tree rather than a step of the creation: a tree dropped for another
	// storage takes it along with everything else it held.
	createdFolderId: number | null,
};

// The destination tree of the picked storage.
//
// A level answered once is kept for the life of the popup: re-expanding a node
// reads it back from here instead of asking the server again (LBS item 8). The
// cache is scoped to the tree, so re-rooting the tree on a storage change drops
// it whole, together with the path the breadcrumbs are built from.
//
// Every re-rooting raises the epoch, and a level is written only under the epoch it
// was asked for, the way the precheck of the session is written only under its own
// (session.ts). Without it an answer to a tree that has been dropped would land in
// the tree that replaced it: A - B - A hands the same folder ids back, so the ids
// alone cannot tell one tree from the other.
export const useFolderTreeStore = defineStore('diskDestinationFolderTree', {
	state: (): FolderTreeState => ({
		root: null,
		epoch: 0,
		nodes: {},
		children: {},
		parents: {},
		levels: {},
		levelPending: {},
		errors: {},
		prefetchRefused: {},
		expanded: {},
		draft: null,
		createdFolderId: null,
	}),
	getters: {
		rootFolderId(): number | null
		{
			return this.root?.folderId ?? null;
		},
		levelStatus(): (folderId: number) => LevelStatusValue
		{
			return (folderId: number): LevelStatusValue => this.levels[folderId] ?? LevelStatus.Idle;
		},
		hasLevel(): (folderId: number) => boolean
		{
			return (folderId: number): boolean => this.levels[folderId] === LevelStatus.Loaded;
		},
		isLevelLoading(): (folderId: number) => boolean
		{
			return (folderId: number): boolean => this.levels[folderId] === LevelStatus.Loading;
		},
		// Whether the level of the node is worth a placeholder, which is not the same as
		// being on its way: a level answered inside the threshold is drawn at once, and
		// the placeholder it never showed cannot flicker.
		isLevelPending(): (folderId: number) => boolean
		{
			return (folderId: number): boolean => this.levelPending[folderId] === true;
		},
		levelError(): (folderId: number) => string | null
		{
			return (folderId: number): string | null => this.errors[folderId] ?? null;
		},
		// Whether the prefetch has already been refused this level. It says nothing about
		// the expansion: the person opening the row asks the server again and gets either
		// the level or a way to try again.
		isPrefetchRefused(): (folderId: number) => boolean
		{
			return (folderId: number): boolean => this.prefetchRefused[folderId] === true;
		},
		childrenOf(): (folderId: number) => DestinationFolder[]
		{
			return (folderId: number): DestinationFolder[] => (this.children[folderId] ?? [])
				.map((id: number) => this.nodes[id])
				.filter((folder: DestinationFolder | undefined): boolean => folder !== undefined)
			;
		},
		nodeById(): (folderId: number) => DestinationFolder | null
		{
			return (folderId: number): DestinationFolder | null => this.nodes[folderId] ?? null;
		},
		isExpanded(): (folderId: number) => boolean
		{
			return (folderId: number): boolean => this.expanded[folderId] === true;
		},
		// The level the row of a new folder is being typed in, if any.
		draftParentId(): number | null
		{
			return this.draft?.parentId ?? null;
		},
		// Path from the root down to the folder, root included. An unknown folder -
		// one from a tree that has been dropped - has no path at all.
		pathTo(): (folderId: number | null) => Breadcrumb[]
		{
			return (folderId: number | null): Breadcrumb[] => {
				const root = this.root;
				if (root === null || folderId === null)
				{
					return [];
				}

				const trail: Breadcrumb[] = [];
				let currentId: number | null = folderId;
				while (currentId !== null && currentId !== root.folderId)
				{
					const node = this.nodes[currentId];
					if (node === undefined)
					{
						return [];
					}

					trail.unshift({ id: node.id, name: node.name });
					currentId = this.parents[currentId] ?? null;
				}

				if (currentId === null)
				{
					return [];
				}

				trail.unshift({ id: root.folderId, name: root.name });

				return trail;
			};
		},
	},
	actions: {
		// Re-roots the tree on the picked storage, dropping every cached level, the
		// expansion state and the parent links the breadcrumbs are built from.
		setRoot(root: FolderTreeRoot | null): void
		{
			// The epoch is the one thing carried over the reset: it counts the trees that
			// have been rooted here, and a counter that starts over cannot tell them apart.
			const epoch = this.epoch + 1;

			if (freshTimeoutId !== null)
			{
				clearTimeout(freshTimeoutId);
				freshTimeoutId = null;
			}

			this.$reset();
			this.epoch = epoch;
			this.root = root;
		},
		// Claims the right to request a level and hands back the token of the tree it was
		// claimed for. A level already answered or already in flight is refused with
		// `null`; a failed one is offered again, so a retry stays possible.
		beginLevelLoad(folderId: number): number | null
		{
			const status = this.levels[folderId] ?? LevelStatus.Idle;
			if (status === LevelStatus.Loaded || status === LevelStatus.Loading)
			{
				return null;
			}

			this.levels[folderId] = LevelStatus.Loading;
			delete this.errors[folderId];

			return this.epoch;
		},
		// The placeholder of a level belongs to the level, not to the scenario that asked
		// for it: expanding a node whose level another scenario already sent for turns the
		// same placeholder on, and whoever the level answers to takes it away.
		showLevelPending(folderId: number): void
		{
			this.levelPending[folderId] = true;
		},
		// Taking the placeholder away is a write into the tree like every other one, so it
		// happens only under the epoch it was raised in. An answer to a tree that has been
		// dropped would otherwise put out the placeholder of the tree that replaced it -
		// and the timer that raised it is spent, so nothing would raise it again and the
		// slow level would be left with no sign of the wait at all.
		hideLevelPending(token: number, folderId: number): boolean
		{
			if (token !== this.epoch)
			{
				return false;
			}

			delete this.levelPending[folderId];

			return true;
		},
		// Gives a claimed level back the way it was claimed. A level fetched ahead that
		// came back empty-handed would otherwise stay claimed for good, and the row would
		// be closed to the expansion the person asks for later.
		releaseLevel(token: number, folderId: number): boolean
		{
			if (token !== this.epoch)
			{
				return false;
			}

			delete this.levels[folderId];

			return true;
		},
		// Remembers that this level was refused to the prefetch, so the reaches that follow
		// cost nothing: a refusal that holds - the feature switched off, the object gone,
		// the network silent - holds for every one of them. Written under the epoch it
		// happened in like every other write: A - B - A hands the same folder ids back, and
		// a refusal of a tree that is gone must say nothing about the tree that replaced it.
		rememberPrefetchRefusal(token: number, folderId: number): boolean
		{
			if (token !== this.epoch)
			{
				return false;
			}

			this.prefetchRefused[folderId] = true;

			return true;
		},
		applyLevel(token: number, folderId: number, items: DestinationFolder[]): boolean
		{
			if (token !== this.epoch)
			{
				return false;
			}

			items.forEach((folder: DestinationFolder) => {
				this.nodes[folder.id] = folder;
				this.parents[folder.id] = folderId;
			});

			this.children[folderId] = items.map((folder: DestinationFolder) => folder.id);
			this.levels[folderId] = LevelStatus.Loaded;
			delete this.errors[folderId];
			// The refusal was about a level nobody had. This one is in, so there is nothing
			// left to refuse and nothing left to remember.
			delete this.prefetchRefused[folderId];

			return true;
		},
		failLevel(token: number, folderId: number, code: string): boolean
		{
			if (token !== this.epoch)
			{
				return false;
			}

			this.levels[folderId] = LevelStatus.Error;
			this.errors[folderId] = code;

			return true;
		},
		// Puts a folder the server has just created into the level it was created in:
		// the level is already at hand, and asking for it again would answer the same
		// thing plus a round trip.
		appendToLevel(parentId: number, folder: DestinationFolder): void
		{
			// The flash belongs to the arrival of the folder and to nothing else: kept on
			// the store it played again every time the level was folded and opened, on a
			// folder created long before. The row draws it while the mark is on, so the
			// mark comes off on its own once the flash has run its course.
			if (freshTimeoutId !== null)
			{
				clearTimeout(freshTimeoutId);
			}

			this.createdFolderId = folder.id;
			freshTimeoutId = setTimeout(() => {
				freshTimeoutId = null;
				if (this.createdFolderId === folder.id)
				{
					this.createdFolderId = null;
				}
			}, FRESH_DURATION);
			this.nodes[folder.id] = folder;
			this.parents[folder.id] = parentId;

			const ids = this.children[parentId] ?? [];
			if (!ids.includes(folder.id))
			{
				this.children[parentId] = [...ids, folder.id];
			}

			// A folder that had nothing inside it now has: without this the row would
			// keep its empty arrow box and the level could not be folded away.
			const parent = this.nodes[parentId];
			if (parent !== undefined && !parent.hasSubFolders)
			{
				this.nodes[parentId] = { ...parent, hasSubFolders: true };
			}
		},
		openDraft(parentId: number, name: string): void
		{
			this.draft = { parentId, name, saving: false, error: null };
		},
		// Typing takes the refusal off the field: the message named the name that was
		// refused, not the one being typed now.
		setDraftName(name: string): void
		{
			if (this.draft === null)
			{
				return;
			}

			this.draft = { ...this.draft, name, error: null };
		},
		// Claims the right to send and reports whether the caller should: a second
		// Enter while the first is on its way creates nothing.
		beginDraftSave(): boolean
		{
			if (this.draft === null || this.draft.saving)
			{
				return false;
			}

			this.draft = { ...this.draft, saving: true, error: null };

			return true;
		},
		failDraftSave(code: string): void
		{
			if (this.draft === null)
			{
				return;
			}

			this.draft = { ...this.draft, saving: false, error: code };
		},
		closeDraft(): void
		{
			this.draft = null;
		},
		expand(folderId: number): void
		{
			this.expanded[folderId] = true;
		},
		collapse(folderId: number): void
		{
			delete this.expanded[folderId];
		},
		reset(): void
		{
			this.$reset();
		},
	},
});
