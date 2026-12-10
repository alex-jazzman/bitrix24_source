import { EventEmitter } from 'main.core.events';
import { mapGetters } from 'ui.vue3.vuex';
import { CardsColumn } from './cards-column';
import { DataPanel } from './data-panel';
import { SaveController } from '../app/save-controller';
import { ValidationController } from '../app/validation-controller';
import { PreviewReloadController } from '../app/preview-reload-controller';
import { ConnectionController } from '../app/connection-controller';
import { hasDatasetNameError } from '../lib/dataset-name-validation';
import { captureOpener } from '../lib/focus-return';
import { bindFocusHint } from '../lib/focus-hint';
import { bindSaveShortcut, declareSaveShortcut } from '../lib/save-shortcut';

const SAVE_EVENT = 'biconnector:dataset-import-v2:save';
const CHECK_FILE_EVENT = 'biconnector:dataset-import-v2:check-file';
const EXPORT_FILE_EVENT = 'biconnector:dataset-import-v2:export-file';
const DATA_FORMATS_SAVE_EVENT = 'BIConnector.DatasetImportV2.DataFormats:onSave';
const SLIDER_MESSAGE_EVENT = 'SidePanel.Slider:onMessage';
const SAVE_BUTTON_SELECTOR = '.biconnector-dataset-import-v2-save-btn';
const READONLY_CHIP_SELECTOR = '.biconnector-dataset-import-v2-readonly-chip';
const READONLY_CHIP_TEXT_SELECTOR = '.biconnector-dataset-import-v2-readonly-chip__text';

export const RootLayout = {
	components: {
		CardsColumn,
		DataPanel,
	},
	inject: ['appParams'],
	props: {
		sourceId: {
			type: String,
			required: true,
		},
	},
	data()
	{
		return {
			isSaving: false,
		};
	},
	computed:
	{
		...mapGetters([
			'hasFile',
			'areNoRowsVisible',
			'hasFieldNameErrors',
			'isSystem',
			'isEditingForbidden',
			'isEditMode',
			'isReadOnly',
			'datasetProperties',
			'connectionProperties',
			'connectionEditing',
			'hasPreviewSchemaMismatch',
			'tableGroupIds',
			'isConnectionLoading',
		]),
		isExternalConnection()
		{
			return this.sourceId !== 'csv' && this.sourceId !== 'system';
		},
		hasSource()
		{
			return this.hasFile
				|| Boolean(this.connectionProperties?.connectionId && this.connectionProperties?.tableName);
		},
		reservedNames()
		{
			return this.appParams?.reservedNames ?? [];
		},
		hasDatasetNameErrors()
		{
			if (this.isEditMode || this.isSystem)
			{
				return false;
			}

			return hasDatasetNameError(this.datasetProperties?.name, this.reservedNames);
		},
		isSaveEnabled()
		{
			return this.hasSource
				&& (!this.isExternalConnection || !this.connectionEditing)
				&& !this.areNoRowsVisible
				&& !this.hasDatasetNameErrors
				&& !this.hasFieldNameErrors
				&& !this.hasPreviewSchemaMismatch
				&& !this.isConnectionLoading
				&& !this.isEditingForbidden
				&& !this.isTableGroupMissing;
		},
		isTableGroupMissing()
		{
			return !this.isReadOnly && this.tableGroupIds.length === 0;
		},
	},
	watch:
	{
		isSaveEnabled:
		{
			immediate: true,
			handler(value)
			{
				this.$nextTick(() => this.syncSaveButton(Boolean(value)));
			},
		},
	},
	created()
	{
		this.onSaveClick = () => this.handleSave();
		this.onCheckFileClick = () => this.saveController?.checkFile();
		this.onExportFileClick = () => this.saveController?.exportFile(captureOpener());
		this.onDataFormatsSaved = (event) => {
			const [messageEvent] = event?.getData?.() ?? [];
			if (messageEvent?.getEventId?.() !== DATA_FORMATS_SAVE_EVENT)
			{
				return;
			}

			const data = messageEvent.data;
			if (data && typeof data === 'object')
			{
				this.$store.commit('setDataFormats', data);
			}
		};
		EventEmitter.subscribe(SAVE_EVENT, this.onSaveClick);
		EventEmitter.subscribe(CHECK_FILE_EVENT, this.onCheckFileClick);
		EventEmitter.subscribe(EXPORT_FILE_EVENT, this.onExportFileClick);
		EventEmitter.subscribe(SLIDER_MESSAGE_EVENT, this.onDataFormatsSaved);
	},
	mounted()
	{
		this.saveController = new SaveController(this.$store, {
			sourceCode: this.sourceId,
			isSupersetReady: Boolean(this.appParams?.isSupersetReady),
		});
		this.saveController.attach();
		this.validationController = new ValidationController(this.$store, { sourceCode: this.sourceId });
		this.validationController.attach();
		this.previewReloadController = new PreviewReloadController(this.$store, {
			sourceCode: this.sourceId,
			onReloadStart: () => this.validationController.cancelScheduled(),
			onReloadFinish: () => {
				void this.validationController.validate();
			},
		});
		this.previewReloadController.attach();
		this.connectionController = new ConnectionController(this.$store, { sourceCode: this.sourceId });
		this.connectionController.attach();
		this.syncSaveButton(this.isSaveEnabled);
		this.bindReadonlyChipHint();
		this.bindSaveShortcut();
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(SAVE_EVENT, this.onSaveClick);
		EventEmitter.unsubscribe(CHECK_FILE_EVENT, this.onCheckFileClick);
		EventEmitter.unsubscribe(EXPORT_FILE_EVENT, this.onExportFileClick);
		EventEmitter.unsubscribe(SLIDER_MESSAGE_EVENT, this.onDataFormatsSaved);
		this.saveController?.detach();
		this.validationController?.detach();
		this.previewReloadController?.detach();
		this.connectionController?.detach();
		this.unbindReadonlyChipHint?.();
		this.unbindReadonlyChipHint = null;
		this.unbindSaveShortcut?.();
		this.unbindSaveShortcut = null;
	},
	methods:
	{
		bindReadonlyChipHint()
		{
			const chip = document.querySelector(READONLY_CHIP_SELECTOR);
			const holder = chip?.querySelector('[data-hint]');
			if (!holder)
			{
				return;
			}

			const ownerText = chip.querySelector(READONLY_CHIP_TEXT_SELECTOR)?.textContent?.trim() ?? '';
			this.unbindReadonlyChipHint = bindFocusHint(holder, ownerText);
		},
		bindSaveShortcut()
		{
			const button = document.querySelector(SAVE_BUTTON_SELECTOR);
			if (!button)
			{
				return;
			}

			const undeclare = declareSaveShortcut(button);
			const unbind = bindSaveShortcut({
				getButton: () => document.querySelector(SAVE_BUTTON_SELECTOR),
				isSaving: () => this.isSaving,
				save: () => {
					void this.handleSave();
				},
			});
			this.unbindSaveShortcut = () => {
				unbind();
				undeclare();
			};
		},
		async handleSave()
		{
			if (!this.saveController || this.isSaving || !this.isSaveEnabled)
			{
				return;
			}
			const opener = captureOpener();
			this.isSaving = true;
			this.setSaveButtonWaiting(true);
			try
			{
				await this.saveController.save(opener);
			}
			finally
			{
				this.isSaving = false;
				this.setSaveButtonWaiting(false);
			}
		},
		syncSaveButton(enabled)
		{
			const btn = document.querySelector(SAVE_BUTTON_SELECTOR);
			if (!btn || this.isSaving)
			{
				return;
			}
			btn.disabled = !enabled;
			btn.classList.toggle('ui-btn-disabled', !enabled);
		},
		setSaveButtonWaiting(isWaiting)
		{
			const btn = document.querySelector(SAVE_BUTTON_SELECTOR);
			if (!btn)
			{
				return;
			}
			// The waiting button stays focusable: aria-disabled instead of disabled, a repeat is dropped by isSaving
			btn.classList.toggle('ui-btn-wait', isWaiting);
			if (isWaiting)
			{
				btn.setAttribute('aria-disabled', 'true');
			}
			else
			{
				btn.removeAttribute('aria-disabled');
				btn.disabled = !this.isSaveEnabled;
				btn.classList.toggle('ui-btn-disabled', !this.isSaveEnabled);
			}
		},
	},
	// language=Vue
	template: `
		<div class="biconnector-dataset-import-v2">
			<div class="biconnector-dataset-import-v2__body">
				<CardsColumn />
				<DataPanel />
			</div>
		</div>
	`,
};
