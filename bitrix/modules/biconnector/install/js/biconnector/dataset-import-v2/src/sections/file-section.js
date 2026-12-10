import { Loc } from 'main.core';
import { mapGetters } from 'ui.vue3.vuex';

import { showDeleteFileConfirm, showReplaceFileConfirm } from '../app/delete-file-confirm';
import { MascotVideo } from './mascot-video';

function isFocusLost()
{
	const active = document.activeElement;

	return active === null || active === document.body || active === document.documentElement;
}

export const FileSection = {
	components: { MascotVideo },
	inject: ['sourceId'],
	emits: ['pick-file', 'remove-file'],
	data()
	{
		return {
			titleMessage: Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_TITLE'),
			emptyHint: Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_EMPTY_HINT'),
			browseLabel: Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_BROWSE'),
			replaceLabel: Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_REPLACE'),
			removeHint: Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_REMOVE'),
			dragTitle: Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_DRAG_TITLE'),
			dragHint: Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_DRAG_HINT'),
			isDragging: false,
			dragCounter: 0,
		};
	},
	computed:
	{
		...mapGetters(['isEditMode', 'isEditingForbidden', 'isUploading', 'uploadStep']),
		loadingMessage()
		{
			const step = Math.max(1, Math.min(3, Number(this.uploadStep) || 1));

			return Loc.getMessage(`DATASET_IMPORT_V2_FILE_SECTION_LOADING_${step}`);
		},
		fileProperties()
		{
			return this.$store.state.config.fileProperties;
		},
		hasLocalFile()
		{
			return Boolean(this.fileProperties.fileToken) || Boolean(this.fileProperties.fileName);
		},
		hasFile()
		{
			return this.hasLocalFile || this.isEditMode;
		},
		fileName()
		{
			return this.fileProperties.fileName || '';
		},
		removeAriaLabel()
		{
			return Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_REMOVE_FILE_ARIA', {
				'#FILE_NAME#': this.fileName,
			});
		},
		isCsv()
		{
			return this.sourceId === 'csv';
		},
		canReplaceFile()
		{
			return !this.isEditingForbidden;
		},
		canRemoveFile()
		{
			return !this.isEditMode || Boolean(this.fileProperties.fileToken);
		},
	},
	watch:
	{
		hasFile(isFilled)
		{
			if (!isFilled)
			{
				return;
			}

			// The watcher runs before the DOM update: «Browse» is still in the document here.
			const browse = this.$refs.browse ?? null;
			if (isFocusLost() || (browse !== null && document.activeElement === browse))
			{
				void this.$nextTick(() => this.focusReplace());
			}
		},
	},
	methods:
	{
		focusBrowse()
		{
			this.$refs.browse?.focus();
		},
		focusReplace()
		{
			(this.$refs.replace ?? this.$refs.remove)?.focus();
		},
		getReplaceTarget()
		{
			return this.$refs.replace ?? null;
		},
		getBrowseTarget()
		{
			return this.$refs.browse ?? null;
		},
		onBrowse()
		{
			if (this.isUploading)
			{
				return;
			}
			this.onPick();
		},
		onPick()
		{
			if (this.canReplaceFile && this.$refs.input)
			{
				this.$refs.input.click();
			}
		},
		onReplace()
		{
			if (!this.hasLocalFile)
			{
				this.onPick();

				return;
			}
			showReplaceFileConfirm({
				fileName: this.fileName,
				opener: this.getReplaceTarget(),
				fallback: () => this.getReplaceTarget(),
				confirmTarget: () => this.getReplaceTarget(),
				onConfirm: () => this.onPick(),
			});
		},
		onRemove(event)
		{
			if (event)
			{
				event.preventDefault();
				event.stopPropagation();
			}
			if (this.isEditMode)
			{
				this.$emit('remove-file');
				void this.$nextTick(() => this.focusReplace());

				return;
			}
			showDeleteFileConfirm({
				fileName: this.fileName,
				opener: event?.currentTarget ?? this.$refs.remove ?? null,
				fallback: () => this.getBrowseTarget(),
				confirmTarget: () => this.getBrowseTarget(),
				confirmFirst: true,
				onConfirm: () => {
					this.$emit('remove-file');
				},
			});
		},
		onInputChange(event)
		{
			const file = event.target.files?.[0];
			if (file)
			{
				this.$emit('pick-file', file);
			}
			event.target.value = '';
		},
		hasDraggedFiles(event)
		{
			const types = event?.dataTransfer?.types;
			if (!types)
			{
				return false;
			}
			for (let i = 0; i < types.length; i++)
			{
				if (types[i] === 'Files')
				{
					return true;
				}
			}

			return false;
		},
		onDragEnter(event)
		{
			if (!this.hasDraggedFiles(event))
			{
				return;
			}
			event.preventDefault();
			this.dragCounter += 1;
			this.isDragging = true;
		},
		onDragOver(event)
		{
			if (!this.hasDraggedFiles(event))
			{
				return;
			}
			event.preventDefault();
		},
		onDragLeave(event)
		{
			if (!this.hasDraggedFiles(event))
			{
				return;
			}
			event.preventDefault();
			this.dragCounter = Math.max(0, this.dragCounter - 1);
			if (this.dragCounter === 0)
			{
				this.isDragging = false;
			}
		},
		onDrop(event)
		{
			event.preventDefault();
			this.dragCounter = 0;
			this.isDragging = false;
			const file = event.dataTransfer?.files?.[0];
			if (!file || !this.canReplaceFile || (this.isUploading && !this.hasFile))
			{
				return;
			}
			if (this.hasLocalFile)
			{
				showReplaceFileConfirm({
					fileName: this.fileName,
					fallback: () => this.getReplaceTarget(),
					confirmTarget: () => this.getReplaceTarget(),
					onConfirm: () => this.$emit('pick-file', file),
				});

				return;
			}
			this.$emit('pick-file', file);
		},
	},
	// language=Vue
	template: `
		<section
			v-if="isCsv"
			class="biconnector-dataset-import-v2-file-section"
			:class="{
				'biconnector-dataset-import-v2-file-section--empty': !hasFile,
				'biconnector-dataset-import-v2-file-section--filled': hasFile,
				'biconnector-dataset-import-v2-file-section--dragging': isDragging,
			}"
			@dragenter="onDragEnter"
			@dragover="onDragOver"
			@dragleave="onDragLeave"
			@drop="onDrop"
		>
			<input
				ref="input"
				type="file"
				accept=".csv"
				class="biconnector-dataset-import-v2-file-section__hidden-input"
				@change="onInputChange"
			/>

			<header class="biconnector-dataset-import-v2-file-section__header">
				<span class="biconnector-dataset-import-v2-file-section__header-icon ui-icon-set --o-attach" aria-hidden="true"></span>
				<span
					class="biconnector-dataset-import-v2-file-section__header-title ui-typography-text-md"
					role="heading"
					aria-level="2"
				>{{ titleMessage }}</span>
				<template v-if="hasFile">
					<span v-if="hasLocalFile" class="biconnector-dataset-import-v2-file-section__chip">
						<span class="biconnector-dataset-import-v2-file-section__chip-icon" aria-hidden="true"></span>
						<span class="biconnector-dataset-import-v2-file-section__chip-name ui-typography-text-sm">{{ fileName }}</span>
						<button
							v-if="canRemoveFile"
							ref="remove"
							type="button"
							class="biconnector-dataset-import-v2-file-section__chip-remove"
							:title="removeHint"
							:aria-label="removeAriaLabel"
							@click="onRemove"
						>
							<span class="biconnector-dataset-import-v2-file-section__chip-remove-icon ui-icon-set --cross-30" aria-hidden="true"></span>
						</button>
					</span>
					<span v-if="hasLocalFile && canReplaceFile" class="biconnector-dataset-import-v2-file-section__divider"></span>
					<button
						v-if="canReplaceFile"
						ref="replace"
						type="button"
						class="biconnector-dataset-import-v2-file-section__replace ui-typography-text-sm"
						@click="onReplace"
					>{{ replaceLabel }}</button>
				</template>
			</header>

			<div v-if="!hasFile" class="biconnector-dataset-import-v2-file-section__empty">
				<MascotVideo class="biconnector-dataset-import-v2-file-section__mascot" :playing="isUploading" aria-hidden="true" />
				<p
					class="biconnector-dataset-import-v2-file-section__empty-text ui-typography-text-sm"
					:class="{ 'biconnector-dataset-import-v2-file-section__empty-text--loading': isUploading }"
					role="status"
					aria-live="polite"
				>{{ isUploading ? loadingMessage : emptyHint }}</p>
				<button
					ref="browse"
					type="button"
					class="biconnector-dataset-import-v2-file-section__browse"
					:class="{ 'biconnector-dataset-import-v2-file-section__browse--loading': isUploading }"
					:aria-disabled="isUploading ? 'true' : null"
					:aria-label="isUploading ? browseLabel : null"
					@click="onBrowse"
				>
					<template v-if="isUploading">
						<span class="biconnector-dataset-import-v2-file-section__browse-spinner" aria-hidden="true"></span>
					</template>
					<template v-else>
						<span class="biconnector-dataset-import-v2-file-section__browse-icon ui-icon-set --o-attach" aria-hidden="true"></span>
						{{ browseLabel }}
					</template>
				</button>
			</div>

			<div
				v-if="isDragging && !hasFile"
				class="biconnector-dataset-import-v2-file-section__drag-overlay"
			>
				<div class="biconnector-dataset-import-v2-file-section__drag-content">
					<div class="biconnector-dataset-import-v2-file-section__drag-heading">
						<span class="biconnector-dataset-import-v2-file-section__drag-icon ui-icon-set --o-upload-file" aria-hidden="true"></span>
						<span class="biconnector-dataset-import-v2-file-section__drag-title">{{ dragTitle }}</span>
					</div>
					<p class="biconnector-dataset-import-v2-file-section__drag-hint">{{ dragHint }}</p>
				</div>
			</div>
		</section>
	`,
};
