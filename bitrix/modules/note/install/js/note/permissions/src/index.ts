import { Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import 'ui.design-tokens';
import 'ui.design-tokens.air';
import 'ui.icon-set.outline';
import { NoteTheme, NoteThemeContext } from 'note.ui.theme-context';

import { PermissionsKind, PermissionsMode } from './const';
import { type CreateCollectionOptions } from './feature/create-collection/create-collection';
import { NotePermissionsWindow } from './application/permissions';

const GLOBAL_SETTINGS_PATH = '/note/settings/permissions/';
const GLOBAL_SETTINGS_WIDTH = 1200;

export type CollectionPopupOptions = {
	collectionName?: string,
	// Feature flag of external access, provided by the application that opened the window. Off or
	// absent, and the window has no public tab: no tab bar, no bundle, none of its phrases.
	externalAccessEnabled?: boolean,
	theme?: string,
};

export type CreateCollectionPopupOptions = {
	onCreated?: CreateCollectionOptions['onCreated'],
	theme?: string,
};

export type DocumentPopupOptions = {
	theme?: string,
};

function toTargetId(value: number): number | null
{
	const id = Number(value);

	return Number.isInteger(id) && id > 0 ? id : null;
}

class NotePermissionsApp
{
	#window: NotePermissionsWindow | null = null;

	openGlobalSettings(options: { theme?: string } = {}): void
	{
		const sidePanel = SidePanel?.Instance ?? null;
		if (!sidePanel || !Type.isFunction(sidePanel.open))
		{
			return;
		}

		sidePanel.open(GLOBAL_SETTINGS_PATH, {
			cacheable: false,
			width: GLOBAL_SETTINGS_WIDTH,
			designSystemContext: NoteThemeContext.resolveDesignSystemContext(this.#resolveTheme(options?.theme)),
		});
	}

	async openCollectionPopup(collectionId: number, options: CollectionPopupOptions = {}): Promise<void>
	{
		const targetId = toTargetId(collectionId);
		if (targetId === null)
		{
			return;
		}

		await this.#open({
			kind: PermissionsKind.Collection,
			mode: PermissionsMode.Edit,
			targetId,
			name: String(options?.collectionName ?? ''),
			externalAccessEnabled: options?.externalAccessEnabled === true,
			theme: this.#resolveTheme(options?.theme),
		});
	}

	async openCollectionCreatePopup(options: CreateCollectionPopupOptions = {}): Promise<void>
	{
		await this.#open({
			kind: PermissionsKind.Collection,
			mode: PermissionsMode.Create,
			targetId: null,
			theme: this.#resolveTheme(options?.theme),
			onCreated: options?.onCreated,
		});
	}

	async openDocumentPopup(documentId: number, options: DocumentPopupOptions = {}): Promise<void>
	{
		const targetId = toTargetId(documentId);
		if (targetId === null)
		{
			return;
		}

		await this.#open({
			kind: PermissionsKind.Document,
			mode: PermissionsMode.Edit,
			targetId,
			theme: this.#resolveTheme(options?.theme),
		});
	}

	destroy(): void
	{
		this.#window?.close();
		this.#window = null;
	}

	async #open(options: ConstructorParameters<typeof NotePermissionsWindow>[0]): Promise<void>
	{
		this.destroy();
		const window = new NotePermissionsWindow(options);
		this.#window = window;
		await window.open();
	}

	#resolveTheme(theme?: string): string
	{
		if (theme === NoteTheme.DARK || theme === NoteTheme.LIGHT)
		{
			return theme;
		}

		return NoteThemeContext.get();
	}
}

export { NotePermissionsApp };
export const App = new NotePermissionsApp();
