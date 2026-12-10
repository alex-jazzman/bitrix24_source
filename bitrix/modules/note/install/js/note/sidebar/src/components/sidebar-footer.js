import { Loc, Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { App as PermissionsApp } from 'note.permissions';
import { NoteMobileBridgeContext } from 'note.ui.mobile-bridge';
import { notifyError } from 'note.ui.notify';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.notification';
import { ensureImportDialog } from '../services/import-dialog-loader';

export const SidebarFooter = {
	name: 'SidebarFooter',
	components: {
		BIcon,
	},
	props: {
		state: { type: Object, required: true },
		actions: { type: Object, required: true },
		themeActions: { type: Object, default: null },
	},
	emits: ['toggle-collapsed'],
	data(): Object
	{
		return {
			// Fetching the extension takes a moment during which the button looks unanswered, and a
			// second click there would stack a second dialog with a polling loop of its own.
			importOpening: false,
			// The bridge is announced after the first frame, so the switch is hidden by the
			// subscription below rather than by the value read at the start.
			insideMobileShell: NoteMobileBridgeContext.get(),
		};
	},
	created(): void
	{
		this.unsubscribeBridge = NoteMobileBridgeContext.subscribe((event: Object): void => {
			this.insideMobileShell = event?.data?.declared === true;
		});
	},
	beforeUnmount(): void
	{
		this.unsubscribeBridge?.();
		this.unsubscribeBridge = null;
	},
	computed: {
		canEditGlobalPermissions(): boolean
		{
			return Boolean(this.state?.permissions?.canEditGlobalPermissions);
		},
		isMobile(): boolean
		{
			return Boolean(this.state?.isMobile);
		},
		canImport(): boolean
		{
			return Boolean(this.state?.permissions?.canImport);
		},
		importDialogOptions(): Object
		{
			const permissions = this.state?.permissions;

			return {
				outlineImportEnabled: Boolean(permissions?.canImportOutline),
				wikiImportEnabled: Boolean(permissions?.canImportWiki),
				landingImportEnabled: Boolean(permissions?.canImportLanding),
				migrator: {
					canOffer: Boolean(permissions?.canOfferMigrator),
					canInstall: Boolean(permissions?.canInstallMarketApps),
					url: Type.isString(permissions?.migratorUrl) ? permissions.migratorUrl : '',
				},
			};
		},
		// An unfinished Outline run keeps the entry even while Outline is hidden: the wizard is where
		// its progress and result are shown.
		showImportEntry(): boolean
		{
			if (!this.canImport || this.isMobile)
			{
				return false;
			}

			const options = this.importDialogOptions;

			return (
				options.outlineImportEnabled
				|| options.wikiImportEnabled
				|| options.landingImportEnabled
				|| Boolean(this.state?.permissions?.hasUnfinishedOutlineImport)
				|| options.migrator.canOffer
			);
		},
		isCollapsed(): boolean
		{
			return Boolean(this.state?.sidebarCollapsed);
		},
		importLabel(): string
		{
			return Loc.getMessage('NOTE_SIDEBAR_IMPORT_COLLECTION_MENU') || '';
		},
		permissionsLabel(): string
		{
			return Loc.getMessage('NOTE_SIDEBAR_OPEN_PERMISSIONS') || '';
		},
		toggleLabel(): string
		{
			return Loc.getMessage(
				this.isCollapsed ? 'NOTE_SIDEBAR_TOGGLE_EXPAND' : 'NOTE_SIDEBAR_TOGGLE_COLLAPSE',
			) || '';
		},
		toggleIconName(): string
		{
			return this.isCollapsed ? 'chevron-right-l' : 'chevron-left-l';
		},
		hasThemeToggle(): boolean
		{
			// Inside the shell of the app the theme belongs to the app: a switch of ours there would
			// argue with it and write down a preference the reader never asked to change.
			if (this.insideMobileShell)
			{
				return false;
			}

			return Type.isPlainObject(this.themeActions) && Type.isFunction(this.themeActions.toggle);
		},
		isDarkTheme(): boolean
		{
			return this.themeActions?.state?.theme === 'dark';
		},
		themeIconName(): string
		{
			return this.isDarkTheme ? 'o-sun' : 'o-moon';
		},
		// The tree screen keeps only the theme switch here, and inside the app not even that: an empty
		// footer would still draw its strip and its border.
		hasButtons(): boolean
		{
			if (!this.isMobile)
			{
				return true;
			}

			return this.hasThemeToggle;
		},
		themeLabel(): string
		{
			return Loc.getMessage(
				this.isDarkTheme ? 'NOTE_SIDEBAR_THEME_TO_LIGHT' : 'NOTE_SIDEBAR_THEME_TO_DARK',
			) || '';
		},
	},
	methods: {
		async openImportDialog(): Promise<void>
		{
			if (this.importOpening)
			{
				return;
			}

			this.importOpening = true;
			try
			{
				const ImportDialog = await ensureImportDialog();
				const dialog = new ImportDialog({
					...this.importDialogOptions,
					onComplete: async (collectionId) => {
						if (Type.isFunction(this.actions?.refreshCollections))
						{
							await this.actions.refreshCollections();
						}
						if (collectionId && Type.isFunction(this.actions?.navigateToWorkspace))
						{
							this.actions.navigateToWorkspace(collectionId);
						}
					},
				});
				dialog.show();
			}
			catch (error)
			{
				this.notifyImportFailure();
				console.error('note.sidebar: failed to open import dialog', error);
			}
			finally
			{
				this.importOpening = false;
			}
		},
		notifyImportFailure(): void
		{
			const content = Loc.getMessage('NOTE_SIDEBAR_IMPORT_OPEN_FAILED') || '';
			if (!content)
			{
				return;
			}

			notifyError({ content, position: 'top-right' });
		},
		onToggleCollapsed(): void
		{
			this.$emit('toggle-collapsed');
		},
		onToggleTheme(): void
		{
			if (this.hasThemeToggle)
			{
				this.themeActions.toggle();
			}
		},
		async onOpenPermissions(): Promise<void>
		{
			try
			{
				if (Type.isFunction(PermissionsApp?.openGlobalSettings))
				{
					PermissionsApp.openGlobalSettings();

					return;
				}
			}
			catch (error)
			{
				console.error('note.sidebar: failed to open permissions', error);
			}

			const sidePanel = SidePanel?.Instance || null;
			if (sidePanel && Type.isFunction(sidePanel.open))
			{
				sidePanel.open('/note/settings/permissions/', { cacheable: false });
			}
		},
	},
	template: `
		<footer v-if="hasButtons" class="sidebar-footer" :class="{ 'is-collapsed': isCollapsed }">
			<button
				v-if="canEditGlobalPermissions && !isMobile"
				type="button"
				class="sidebar-footer__btn"
				:title="permissionsLabel"
				:aria-label="permissionsLabel"
				data-testid="note-sidebar-permissions"
				@click="onOpenPermissions"
			>
				<BIcon class="sidebar-footer__icon" name="o-settings" :size="24" />
			</button>
			<button
				v-if="showImportEntry"
				type="button"
				class="sidebar-footer__btn"
				:title="importLabel"
				:aria-label="importLabel"
				data-testid="note-sidebar-import"
				@click="openImportDialog"
			>
				<BIcon class="sidebar-footer__icon" name="o-download" :size="24" />
			</button>
			<button
				v-if="hasThemeToggle"
				type="button"
				class="sidebar-footer__btn sidebar-footer__btn--theme"
				:title="themeLabel"
				:aria-label="themeLabel"
				:aria-pressed="isDarkTheme.toString()"
				data-testid="note-sidebar-theme"
				@click="onToggleTheme"
			>
				<BIcon class="sidebar-footer__icon" :name="themeIconName" :size="24" />
			</button>
			<button
				v-if="!isMobile"
				type="button"
				class="sidebar-footer__btn sidebar-footer__btn--toggle"
				:title="toggleLabel"
				:aria-label="toggleLabel"
				:aria-pressed="isCollapsed.toString()"
				data-testid="note-sidebar-collapse"
				@click="onToggleCollapsed"
			>
				<BIcon class="sidebar-footer__icon" :name="toggleIconName" :size="24" />
			</button>
		</footer>
	`,
};
