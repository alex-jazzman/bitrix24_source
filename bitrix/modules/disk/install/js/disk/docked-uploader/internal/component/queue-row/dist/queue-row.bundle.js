/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, ui_iconSet_api_vue, ui_iconSet_api_core, ui_iconSet_outline, ui_iconSet_solid, ui_iconSet_disk, ui_vue3_components_button, ui_system_typography_vue, disk_airMessageBox, disk_dockedUploader_internal_model, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_const_action, disk_dockedUploader_internal_lib_formatSize, disk_dockedUploader_internal_lib_progress, disk_dockedUploader_internal_feature_reselectFile, disk_dockedUploader_internal_feature_reselectFolder, disk_dockedUploader_internal_feature_limitPopup, disk_dockedUploader_internal_lib_ariaLabel) {
	'use strict';

	const FOLDER_GLYPH = ui_iconSet_api_core.Disk.FOLDER;
	const GENERIC_GLYPH = ui_iconSet_api_core.Disk.EMPTY;
	const GLYPH_BY_EXTENSION = {
		doc: ui_iconSet_api_core.Disk.DOC,
		docx: ui_iconSet_api_core.Disk.DOCX,
		odt: ui_iconSet_api_core.Disk.ODT,
		xls: ui_iconSet_api_core.Disk.XLS,
		xlsx: ui_iconSet_api_core.Disk.XLSX,
		ods: ui_iconSet_api_core.Disk.ODS,
		ppt: ui_iconSet_api_core.Disk.PPT,
		pptx: ui_iconSet_api_core.Disk.PPTX,
		odp: ui_iconSet_api_core.Disk.ODP,
		odf: ui_iconSet_api_core.Disk.ODF,
		pdf: ui_iconSet_api_core.Disk.PDF,
		txt: ui_iconSet_api_core.Disk.TXT,
		rtf: ui_iconSet_api_core.Disk.TEXT,
		zip: ui_iconSet_api_core.Disk.ZIP,
		rar: ui_iconSet_api_core.Disk.RAR,
		'7z': ui_iconSet_api_core.Disk.ARCHIVE,
		gz: ui_iconSet_api_core.Disk.ARCHIVE,
		gzip: ui_iconSet_api_core.Disk.ARCHIVE,
		tar: ui_iconSet_api_core.Disk.ARCHIVE,
		png: ui_iconSet_api_core.Disk.IMAGE,
		jpg: ui_iconSet_api_core.Disk.IMAGE,
		jpeg: ui_iconSet_api_core.Disk.IMAGE,
		gif: ui_iconSet_api_core.Disk.IMAGE,
		bmp: ui_iconSet_api_core.Disk.IMAGE,
		webp: ui_iconSet_api_core.Disk.IMAGE,
		heic: ui_iconSet_api_core.Disk.IMAGE,
		mp4: ui_iconSet_api_core.Disk.VIDEO,
		mov: ui_iconSet_api_core.Disk.VIDEO,
		avi: ui_iconSet_api_core.Disk.VIDEO,
		wmv: ui_iconSet_api_core.Disk.VIDEO,
		webm: ui_iconSet_api_core.Disk.VIDEO,
		mkv: ui_iconSet_api_core.Disk.VIDEO,
		mp3: ui_iconSet_api_core.Disk.AUDIO,
		wav: ui_iconSet_api_core.Disk.AUDIO,
		ogg: ui_iconSet_api_core.Disk.AUDIO,
		flac: ui_iconSet_api_core.Disk.AUDIO,
		m4a: ui_iconSet_api_core.Disk.AUDIO,
		psd: ui_iconSet_api_core.Disk.PSD,
		php: ui_iconSet_api_core.Disk.PHP
	};
	function fileGlyph(fileName) {
		const dot = fileName.lastIndexOf('.');
		if (dot <= 0) {
			return GENERIC_GLYPH;
		}
		const extension = fileName.slice(dot + 1).toLowerCase();
		return Object.hasOwn(GLYPH_BY_EXTENSION, extension) ? GLYPH_BY_EXTENSION[extension] : GENERIC_GLYPH;
	}

	const ACTION_REF_PREFIX = 'actionBtn-';
	const STATE_PRESENTATION = {
		[disk_dockedUploader_internal_const_status.DisplayStatus.Queued]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_QUEUED',
			icon: null,
			tone: 'muted'
		},
		[disk_dockedUploader_internal_const_status.ClientStatus.Analyzing]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_ANALYZING',
			icon: null,
			tone: 'muted'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Success]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_SUCCESS',
			icon: ui_iconSet_api_vue.Solid.CHECK,
			tone: 'success'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_CANCELLED',
			icon: ui_iconSet_api_vue.Outline.CIRCLE_CROSS,
			tone: 'muted'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Error]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_ERROR',
			icon: ui_iconSet_api_vue.Outline.CROSS_M,
			tone: 'error'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorConnection]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_CONNECTION',
			icon: ui_iconSet_api_vue.Outline.CROSS_M,
			tone: 'error'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaCloud]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_QUOTA',
			icon: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
			tone: 'warning'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaBox]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_QUOTA',
			icon: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
			tone: 'warning'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorPermission]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_PERMISSION',
			icon: ui_iconSet_api_vue.Outline.CROSS_M,
			tone: 'error'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorSize]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_SIZE',
			icon: ui_iconSet_api_vue.Outline.CROSS_M,
			tone: 'error'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorEmpty]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_EMPTY',
			icon: ui_iconSet_api_vue.Outline.CROSS_M,
			tone: 'error'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorFormat]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_FORMAT',
			icon: ui_iconSet_api_vue.Outline.CROSS_M,
			tone: 'error'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBlocked]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_BLOCKED_STORAGE',
			icon: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
			tone: 'warning'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorRestriction]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_RESTRICTION',
			icon: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
			tone: 'warning'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBizprocParams]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_BIZPROC_PARAMS',
			icon: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
			tone: 'warning'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Blocked]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_BLOCKED',
			icon: null,
			tone: 'muted'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.DuplicateConflict]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_NAME_TAKEN',
			icon: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
			tone: 'warning'
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.InterruptedNeedsFile]: {
			labelKey: 'DISK_DOCKED_UPLOADER_STATUS_INTERRUPTED_REPICK',
			icon: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
			tone: 'warning'
		}
	};
	const TEXT_ACTIONS = {
		[disk_dockedUploader_internal_const_action.ItemAction.Retry]: {
			action: disk_dockedUploader_internal_const_action.ItemAction.Retry,
			labelKey: 'DISK_DOCKED_UPLOADER_ACTION_RETRY',
			a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_RETRY_ITEM',
			testid: 'retry'
		},
		[disk_dockedUploader_internal_const_action.ItemAction.Replace]: {
			action: disk_dockedUploader_internal_const_action.ItemAction.Replace,
			labelKey: 'DISK_DOCKED_UPLOADER_ACTION_REPLACE',
			a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_REPLACE_ITEM',
			testid: 'replace'
		},
		[disk_dockedUploader_internal_const_action.ItemAction.SelectFile]: {
			action: disk_dockedUploader_internal_const_action.ItemAction.SelectFile,
			labelKey: 'DISK_DOCKED_UPLOADER_ACTION_SELECT_FILE',
			a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_SELECT_FILE_ITEM',
			testid: 'pick-file'
		}
	};
	const SELECT_FOLDER_ACTION = {
		action: disk_dockedUploader_internal_const_action.ItemAction.SelectFile,
		labelKey: 'DISK_DOCKED_UPLOADER_ACTION_SELECT_FOLDER',
		a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_SELECT_FOLDER_ITEM',
		testid: 'pick-folder'
	};
	const FOLDER_PROGRESS_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Uploading, disk_dockedUploader_internal_const_status.DisplayStatus.Queued]);
	const FOLDER_TERMINAL_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Success, disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]);
	const META_SEPARATOR = ' · ';
	const GLYPH_SIZE = 28;
	const NAME_CLASS = {
		[disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]: 'disk-docked-uploader-text --cancelled',
		[disk_dockedUploader_internal_const_status.DisplayStatus.Blocked]: 'disk-docked-uploader-text --muted'
	};
	const TONE_ICON_COLOR = {
		success: 'var(--ui-color-accent-main-success)',
		error: 'var(--ui-color-accent-main-alert)',
		warning: 'var(--ui-color-accent-main-warning)',
		muted: 'var(--ui-color-base-4)'
	};
	const ROW_TONE_CLASS = {
		success: '--success',
		error: '--error',
		warning: '--warning'
	};
	const QueueRow = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderQueueRow',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			index: {
				type: Number,
				default: 0
			}
		},
		emits: ['action'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ItemAction: disk_dockedUploader_internal_const_action.ItemAction
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(disk_dockedUploader_internal_model.useQueueStore, ['folderProgress']),
			isFolder() {
				return this.item.type === disk_dockedUploader_internal_model.ItemType.Folder;
			},
			nameParts() {
				return disk_airMessageBox.splitFileName(this.item.name);
			},
			nameTextClass() {
				return ['disk-docked-uploader-queue-row__name-text', this.nameClass];
			},
			glyphIcon() {
				return this.isFolder ? FOLDER_GLYPH : fileGlyph(this.item.name);
			},
			sizeText() {
				const size = disk_dockedUploader_internal_lib_formatSize.formatSize(this.item.size ?? 0);
				if (!this.isFolder) {
					return size;
				}
				if (this.item.itemsCount === null) {
					return '';
				}
				const meta = main_core.Loc.getMessagePlural('DISK_DOCKED_UPLOADER_FOLDER_META', this.item.itemsCount, {
					'#COUNT#': String(this.item.itemsCount),
					'#SIZE#': size
				}) ?? '';
				return this.skippedText === '' ? meta : meta + META_SEPARATOR + this.skippedText;
			},
			skippedText() {
				const skipped = this.item.skippedCount ?? 0;
				if (skipped <= 0 || !FOLDER_TERMINAL_STATUSES.has(this.item.displayStatus)) {
					return '';
				}
				return main_core.Loc.getMessagePlural('DISK_DOCKED_UPLOADER_FOLDER_SKIPPED', skipped, {
					'#COUNT#': String(skipped)
				}) ?? '';
			},
			folderAggregate() {
				return this.folderProgress(this.item.itemId);
			},
			showProgress() {
				if (this.isFolder) {
					return FOLDER_PROGRESS_STATUSES.has(this.item.displayStatus) && this.folderAggregate.uploaded > 0;
				}
				return this.item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading && !this.item.waitingForTransfer;
			},
			progressPercent() {
				if (this.isFolder) {
					return disk_dockedUploader_internal_lib_progress.computePercent(this.folderAggregate);
				}
				return disk_dockedUploader_internal_lib_progress.computePercent({
					uploaded: this.item.bytesSent,
					total: this.item.size ?? 0
				});
			},
			isWaitingForNetwork() {
				return this.showProgress && this.item.waitingForNetwork;
			},
			isSaving() {
				const size = this.item.size ?? 0;
				return !this.isFolder && this.showProgress && !this.isWaitingForNetwork && size > 0 && this.item.bytesSent >= size;
			},
			progressLabelClass() {
				if (this.isWaitingForNetwork) {
					return 'disk-docked-uploader-text --warning';
				}
				return `disk-docked-uploader-text ${this.isSaving ? '--dim' : '--progress'}`;
			},
			progressLabel() {
				if (this.isWaitingForNetwork) {
					return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_STATUS_WAITING_NETWORK') ?? '';
				}
				if (this.isSaving) {
					return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_STATUS_SAVING') ?? '';
				}
				return `${this.progressPercent}%`;
			},
			presentation() {
				if (this.item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading && !this.showProgress) {
					return STATE_PRESENTATION[disk_dockedUploader_internal_const_status.DisplayStatus.Queued];
				}
				return STATE_PRESENTATION[this.item.displayStatus] ?? null;
			},
			stateLabelClass() {
				return `disk-docked-uploader-text --${this.presentation ? this.presentation.tone : 'muted'}`;
			},
			nameClass() {
				return NAME_CLASS[this.item.displayStatus] ?? null;
			},
			isStateIconHidden() {
				return this.presentation !== null && ['error', 'warning'].includes(this.presentation.tone);
			},
			stateIconColor() {
				return this.presentation ? TONE_ICON_COLOR[this.presentation.tone] ?? '' : '';
			},
			rowToneClass() {
				if (this.showProgress || !this.presentation) {
					return null;
				}
				if (this.item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Blocked) {
					return '--blocked';
				}
				return ROW_TONE_CLASS[this.presentation.tone] ?? null;
			},
			hasCancel() {
				return this.item.availableActions.includes(disk_dockedUploader_internal_const_action.ItemAction.Cancel) && !this.isSaving;
			},
			isBlockedStorage() {
				return this.item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBlocked && main_core.Type.isStringFilled(this.item.infoHelperCode);
			},
			cancelAriaLabel() {
				return this.itemAriaLabel('DISK_DOCKED_UPLOADER_A11Y_CANCEL_ITEM_NAMED');
			},
			detailsAriaLabel() {
				return this.itemAriaLabel('DISK_DOCKED_UPLOADER_A11Y_DETAILS_ITEM');
			},
			textActions() {
				return this.item.availableActions.map(action => {
					return action === disk_dockedUploader_internal_const_action.ItemAction.SelectFile && this.isFolder ? SELECT_FOLDER_ACTION : TEXT_ACTIONS[action];
				}).filter(button => Boolean(button));
			}
		},
		data() {
			return {
				paintedGlyph: null
			};
		},
		mounted() {
			this.applyButtonAriaLabels();
			this.drawGlyph();
		},
		updated() {
			this.applyButtonAriaLabels();
			this.drawGlyph();
		},
		methods: {
			testId(suffix) {
				return `disk-docked-uploader-${suffix}-${this.index}`;
			},
			drawGlyph() {
				const host = this.$refs.glyph;
				if (host === undefined || this.paintedGlyph === this.glyphIcon) {
					return;
				}
				this.paintedGlyph = this.glyphIcon;
				main_core.Dom.clean(host);
				main_core.Dom.append(new ui_iconSet_api_core.Icon({
					icon: this.glyphIcon,
					size: GLYPH_SIZE
				}).render(), host);
			},
			actionRefName(action) {
				return ACTION_REF_PREFIX + action;
			},
			itemAriaLabel(phraseKey) {
				return main_core.Loc.getMessage(phraseKey, {
					'#NAME#': this.item.name
				}) ?? '';
			},
			applyButtonAriaLabels() {
				disk_dockedUploader_internal_lib_ariaLabel.setButtonAriaLabel(this.$refs.cancelBtn, this.cancelAriaLabel);
				this.textActions.forEach(button => {
					const held = this.$refs[this.actionRefName(button.action)];
					disk_dockedUploader_internal_lib_ariaLabel.setButtonAriaLabel(Array.isArray(held) ? held[0] : held, this.itemAriaLabel(button.a11yLabelKey));
				});
			},
			emitAction(action) {
				if (action === disk_dockedUploader_internal_const_action.ItemAction.SelectFile) {
					if (this.isFolder) {
						disk_dockedUploader_internal_feature_reselectFolder.ReselectFolder.execute(this.item);
					} else {
						disk_dockedUploader_internal_feature_reselectFile.ReselectFile.execute(this.item);
					}
					return;
				}
				this.$emit('action', {
					action,
					itemId: this.item.itemId
				});
			},
			onDetails() {
				disk_dockedUploader_internal_feature_limitPopup.LimitPopup.openForItem(this.item, this.$refs.detailsLink);
			}
		},
		template: `
		<div
			class="disk-docked-uploader-queue-row"
			:class="rowToneClass"
			role="listitem"
			:data-testid="testId('queue-row')"
		>
			<div
				v-if="showProgress"
				class="disk-docked-uploader-queue-row__progress"
				:data-testid="testId('queue-progress-track')"
			>
				<div
					class="disk-docked-uploader-queue-row__progress-fill"
					:style="{ width: progressPercent + '%' }"
					:data-testid="testId('queue-progress-fill')"
				/>
			</div>
			<span
				class="disk-docked-uploader-queue-row__glyph"
				ref="glyph"
				:data-testid="testId('queue-glyph')"
			></span>
			<div class="disk-docked-uploader-queue-row__body" :data-testid="testId('queue-body')">
				<div class="disk-docked-uploader-queue-row__meta" :data-testid="testId('queue-meta')">
					<span
						class="disk-docked-uploader-queue-row__name"
						:title="item.name"
						:data-testid="testId('queue-name')"
					>
						<TextSm :className="nameTextClass"><span
							class="disk-docked-uploader-queue-row__name-head"
						>{{ nameParts.head }}</span><span
							class="disk-docked-uploader-queue-row__name-tail"
						>{{ nameParts.tail }}</span></TextSm>
					</span>
					<span class="disk-docked-uploader-queue-row__size" :data-testid="testId('queue-size')">
						<TextXs className="disk-docked-uploader-text --dim">{{ sizeText }}</TextXs>
					</span>
				</div>
				<span v-if="showProgress" :data-testid="testId('queue-state-label')">
					<TextXs :className="progressLabelClass">{{ progressLabel }}</TextXs>
				</span>
				<div
					v-else-if="presentation"
					class="disk-docked-uploader-queue-row__state"
					:data-testid="testId('queue-state')"
				>
					<BIcon
						v-if="presentation.icon"
						class="disk-docked-uploader-queue-row__state-icon"
						:class="{ '--hidden': isStateIconHidden }"
						:name="presentation.icon"
						:size="18"
						:color="stateIconColor"
						:data-testid="testId('queue-state-icon')"
					/>
					<span
						class="disk-docked-uploader-queue-row__state-label"
						:data-testid="testId('queue-state-label')"
					>
						<TextXs :className="stateLabelClass">{{ loc(presentation.labelKey) }}</TextXs>
					</span>
				</div>
			</div>
			<button
				v-if="isBlockedStorage"
				ref="detailsLink"
				type="button"
				class="disk-docked-uploader-queue-row__details"
				aria-haspopup="dialog"
				:aria-label="detailsAriaLabel"
				:data-testid="testId('queue-details-link')"
				@click="onDetails"
			>
				<TextXs className="disk-docked-uploader-queue-row__details-text">
					{{ loc('DISK_DOCKED_UPLOADER_ACTION_DETAILS') }}
				</TextXs>
			</button>
			<UiButton
				v-for="button in textActions"
				:key="button.action"
				:ref="actionRefName(button.action)"
				:style="AirButtonStyle.OUTLINE"
				:size="ButtonSize.EXTRA_SMALL"
				:text="loc(button.labelKey)"
				:dataset="{ testid: testId('queue-' + button.testid + '-btn') }"
				@click="emitAction(button.action)"
			/>
			<UiButton
				v-if="hasCancel"
				ref="cancelBtn"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:size="ButtonSize.SMALL"
				:leftIcon="Outline.CROSS_M"
				:dataset="{ testid: testId('queue-cancel-btn') }"
				collapsed
				@click="emitAction(ItemAction.Cancel)"
			/>
		</div>
	`
	});

	exports.QueueRow = QueueRow;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.UI.IconSet, BX.UI.IconSet, window, window, window, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.Disk.AirMessageBox, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=queue-row.bundle.js.map
