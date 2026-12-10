/* eslint-disable */
this.BX = this.BX || {};
this.BX.BIConnector = this.BX.BIConnector || {};
(function (exports, ui_vue3, main_core_events, ui_vue3_vuex, main_core, ui_sidepanel, ui_hint, biconnector_focusHint, ui_a11y, main_popup, ui_system_dialog, ui_buttons, biconnector_dialogA11y, ui_iconSet_api_core, biconnector_errorMessage, main_sidepanel, biconnector_fileExport, ui_analytics) {
	'use strict';

	const HINT_ATTRIBUTE = 'data-hint';
	const HINT_HTML_ATTRIBUTE = 'data-hint-html';
	const DESCRIPTION_CLASS = 'biconnector-dataset-import-v2-focus-hint__description';
	let descriptionCounter = 0;
	function getHintPlainText(holder) {
		const text = holder.getAttribute(HINT_ATTRIBUTE) ?? '';
		if (!holder.hasAttribute(HINT_HTML_ATTRIBUTE)) {
			return text.trim();
		}
		const container = document.createElement('div');
		container.innerHTML = text;
		return (container.textContent ?? '').trim();
	}
	function createDescription(holder) {
		descriptionCounter++;
		const description = document.createElement('div');
		description.id = `biconnector-dataset-import-v2-focus-hint-${descriptionCounter}`;
		description.className = DESCRIPTION_CLASS;
		description.hidden = true;
		holder.append(description);
		return description;
	}
	function hasCommandModifier(event) {
		return event.ctrlKey || event.metaKey || event.altKey;
	}
	function hideHintIcons(holder) {
		holder.querySelectorAll('.ui-hint-icon').forEach(icon => {
			icon.setAttribute('aria-hidden', 'true');
		});
	}
	function nameFocusHint(holder, ownerText) {
		holder.setAttribute('aria-label', main_core.Loc.getMessage('DATASET_IMPORT_V2_HINT_ARIA', {
			'#OWNER#': ownerText
		}) || ownerText);
	}
	function bindFocusHint(holder, ownerText) {
		const previousLabel = holder.getAttribute('aria-label');
		const previousDescribedBy = holder.getAttribute('aria-describedby');
		const description = createDescription(holder);
		const syncDescription = () => {
			description.textContent = getHintPlainText(holder);
		};
		const hint = biconnector_focusHint.FocusHint.bind(holder, {
			focusVisibleOnly: true,
			escapePreventsDefault: true
		});
		const show = () => {
			syncDescription();
			hint?.show(holder);
		};
		const onFocus = () => {
			syncDescription();
		};
		const onKeyDown = event => {
			if ((event.key === 'Enter' || event.key === ' ') && !hasCommandModifier(event)) {
				event.preventDefault();
				show();
			}
		};
		const onMouseEnter = () => {
			hint?.adopt(holder);
		};
		const onMouseLeave = () => {
			if (document.activeElement !== holder) {
				hint?.forget();
			}
		};
		nameFocusHint(holder, ownerText);
		holder.setAttribute('aria-describedby', description.id);
		syncDescription();
		hideHintIcons(holder);
		main_core.Event.bind(holder, 'focus', onFocus);
		main_core.Event.bind(holder, 'keydown', onKeyDown);
		main_core.Event.bind(holder, 'mouseenter', onMouseEnter);
		main_core.Event.bind(holder, 'mouseleave', onMouseLeave);
		return () => {
			main_core.Event.unbind(holder, 'focus', onFocus);
			main_core.Event.unbind(holder, 'keydown', onKeyDown);
			main_core.Event.unbind(holder, 'mouseenter', onMouseEnter);
			main_core.Event.unbind(holder, 'mouseleave', onMouseLeave);
			hint?.destroy();
			description.remove();
			if (previousLabel === null) {
				holder.removeAttribute('aria-label');
			} else {
				holder.setAttribute('aria-label', previousLabel);
			}
			if (previousDescribedBy === null) {
				holder.removeAttribute('aria-describedby');
			} else {
				holder.setAttribute('aria-describedby', previousDescribedBy);
			}
		};
	}
	const FIELD_HINT_ATTRIBUTE = 'data-biconnector-field-hint';
	let fieldHintCounter = 0;
	function getPlainText(html) {
		const container = document.createElement('div');
		container.innerHTML = html;
		return (container.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
	}
	function getDescribedByIds(field) {
		return (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(id => id !== '');
	}
	function setDescribedByIds(field, ids) {
		if (ids.length > 0) {
			field.setAttribute('aria-describedby', ids.join(' '));
		} else {
			field.removeAttribute('aria-describedby');
		}
	}
	class FieldHint {
		#field;
		#anchor;
		#html;
		#onMore;
		#key;
		#description;
		#observer;
		#isShown = false;
		constructor(field, anchor, html, onMore) {
			fieldHintCounter++;
			this.#field = field;
			this.#anchor = anchor;
			this.#html = html;
			this.#onMore = onMore;
			this.#key = String(fieldHintCounter);
			this.#description = field.ownerDocument.createElement('div');
			this.#description.id = `biconnector-dataset-import-v2-field-hint-${this.#key}`;
			this.#description.hidden = true;
			this.#description.textContent = getPlainText(html);
			anchor.append(this.#description);
			this.#observer = new MutationObserver(() => this.#syncDescribedBy());
		}
		bind() {
			this.#syncDescribedBy();
			this.#observer.observe(this.#field, {
				attributes: true,
				attributeFilter: ['aria-describedby']
			});
			main_core.Event.bind(this.#field, 'focus', this.#onFocus);
			main_core.Event.bind(this.#field, 'blur', this.#onBlur);
			main_core.Event.bind(this.#field, 'keydown', this.#onKeyDown);
			main_core.Event.bind(this.#anchor, 'mouseenter', this.#onFocus);
			main_core.Event.bind(this.#anchor, 'mouseleave', this.#onMouseLeave);
		}
		destroy() {
			this.#observer.disconnect();
			main_core.Event.unbind(this.#field, 'focus', this.#onFocus);
			main_core.Event.unbind(this.#field, 'blur', this.#onBlur);
			main_core.Event.unbind(this.#field, 'keydown', this.#onKeyDown);
			main_core.Event.unbind(this.#anchor, 'mouseenter', this.#onFocus);
			main_core.Event.unbind(this.#anchor, 'mouseleave', this.#onMouseLeave);
			this.#hide();
			this.#description.remove();
			setDescribedByIds(this.#field, getDescribedByIds(this.#field).filter(id => id !== this.#description.id));
		}
		#syncDescribedBy() {
			const ids = getDescribedByIds(this.#field);
			if (!ids.includes(this.#description.id)) {
				setDescribedByIds(this.#field, [...ids, this.#description.id]);
			}
		}
		#getLink() {
			const content = this.#field.ownerDocument.querySelector(`[${FIELD_HINT_ATTRIBUTE}="${this.#key}"]`);
			return content?.querySelector('a') ?? null;
		}
		#isInHint(node) {
			const content = this.#field.ownerDocument.querySelector(`[${FIELD_HINT_ATTRIBUTE}="${this.#key}"]`);
			const popup = content?.closest('.popup-window') ?? content;
			return Boolean(popup && node instanceof Node && popup.contains(node));
		}
		#bindLink() {
			const link = this.#getLink();
			if (link) {
				main_core.Event.bind(link, 'click', this.#onLinkClick);
				main_core.Event.bind(link, 'keydown', this.#onLinkKeyDown);
				main_core.Event.bind(link, 'focusout', this.#onLinkFocusOut);
			}
			return link;
		}
		#show() {
			ui_hint.Hint.show(this.#anchor, `<span ${FIELD_HINT_ATTRIBUTE}="${this.#key}">${this.#html}</span>`, false);
			this.#isShown = true;
			this.#bindLink();
		}
		#hide() {
			if (this.#isShown) {
				this.#isShown = false;
				ui_hint.Hint.hide();
			}
		}
		#onFocus = () => {
			this.#show();
		};
		#onBlur = event => {
			if (!this.#isInHint(event.relatedTarget)) {
				this.#hide();
			}
		};
		#onKeyDown = event => {
			if (event.key === 'Enter' && !hasCommandModifier(event)) {
				event.preventDefault();
				if (!this.#isShown) {
					this.#show();
				}
				this.#bindLink()?.focus();
				return;
			}
			if (event.key === 'Escape' && this.#isShown) {
				event.preventDefault();
				event.stopPropagation();
				this.#hide();
			}
		};
		#onMouseLeave = () => {
			const activeElement = this.#field.ownerDocument.activeElement;
			if (activeElement === this.#field || this.#isInHint(activeElement)) {
				return;
			}
			this.#isShown = false;
			ui_hint.Hint.hide(this.#anchor);
		};
		#onLinkClick = event => {
			event.preventDefault();
			this.#field.focus();
			this.#onMore();
		};
		#onLinkKeyDown = event => {
			if (event.key === 'Escape' || event.key === 'Tab') {
				event.preventDefault();
				event.stopPropagation();
				this.#field.focus();
				this.#hide();
			}
		};
		#onLinkFocusOut = event => {
			if (event.relatedTarget !== this.#field && !this.#isInHint(event.relatedTarget)) {
				this.#hide();
			}
		};
	}
	function bindFieldHint(field, anchor, html, onMore) {
		const hint = new FieldHint(field, anchor, html, onMore);
		hint.bind();
		return () => hint.destroy();
	}

	const CollapsibleCard = {
		props: {
			id: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			hint: {
				type: String,
				default: ''
			},
			iconClass: {
				type: String,
				default: '--o-database'
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		mounted() {
			this.initHint();
		},
		updated() {
			this.initHint();
		},
		beforeUnmount() {
			this.unbindFocusHint();
		},
		methods: {
			initHint() {
				if (this.hint && !this.disabled && this.$el) {
					ui_hint.Hint.init(this.$el);
				}
				this.syncFocusHint();
			},
			syncFocusHint() {
				const holder = this.$refs.hintHolder ?? null;
				if (holder === this.focusHintHolder && this.title === this.focusHintOwner) {
					return;
				}
				this.unbindFocusHint();
				if (holder) {
					this.focusHintHolder = holder;
					this.focusHintOwner = this.title;
					this.focusHintUnbind = bindFocusHint(holder, this.title);
				}
			},
			unbindFocusHint() {
				this.focusHintUnbind?.();
				this.focusHintUnbind = null;
				this.focusHintHolder = null;
				this.focusHintOwner = null;
			}
		},
		template: `
		<section
			class="biconnector-dataset-import-v2-card"
			:class="{ 'biconnector-dataset-import-v2-card--disabled': disabled }"
			:data-card-id="id"
		>
			<header class="biconnector-dataset-import-v2-card__header">
				<span
					class="biconnector-dataset-import-v2-card__icon ui-icon-set"
					:class="iconClass"
					aria-hidden="true"
				></span>
				<span
					class="biconnector-dataset-import-v2-card__title ui-typography-text-md"
					role="heading"
					aria-level="2"
				>{{ title }}</span>
				<button
					v-if="hint && !disabled"
					ref="hintHolder"
					type="button"
					class="biconnector-dataset-import-v2-card__title-hint"
					:data-hint="hint"
					data-hint-outline
				></button>
				<span v-if="!disabled" class="biconnector-dataset-import-v2-card__header-extra">
					<slot name="header-extra" />
				</span>
			</header>
			<div v-if="!disabled" class="biconnector-dataset-import-v2-card__body">
				<slot />
			</div>
		</section>
	`
	};

	const DATA_FORMATS_URL = '/bitrix/components/bitrix/biconnector.dataset.import.v2.data-formats/slider.php';
	function isFocusLost$3() {
		const active = document.activeElement;
		return active === null || active === document.body || active === document.documentElement;
	}
	const FileSettingsCard = {
		components: {
			CollapsibleCard
		},
		inject: ['appParams', 'sourceId'],
		data() {
			return {
				titleMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_FILE_TITLE'),
				encodingLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_FILE_ENCODING'),
				separatorLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_FILE_SEPARATOR'),
				firstLineHeaderLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_FILE_FIRST_LINE_HEADER'),
				dataFormatsLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_FILE_DATA_FORMATS')
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isEditMode', 'isLockedByRights', 'hasPreview', 'isUploading']),
			fileProperties() {
				return this.$store.state.config.fileProperties;
			},
			isCsv() {
				return this.sourceId === 'csv';
			},
			encoding: {
				get() {
					return this.fileProperties.encoding;
				},
				set(value) {
					this.$store.commit('setFileProperties', {
						encoding: value
					});
				}
			},
			separator: {
				get() {
					return this.fileProperties.separator;
				},
				set(value) {
					this.$store.commit('setFileProperties', {
						separator: value
					});
				}
			},
			firstLineHeader: {
				get() {
					return Boolean(this.fileProperties.firstLineHeader);
				},
				set(value) {
					this.$store.commit('setFileProperties', {
						firstLineHeader: value
					});
				}
			},
			showDataFormats() {
				return this.isCsv && !this.isLockedByRights;
			},
			isParsingOptionsEditable() {
				return !this.isEditMode || Boolean(this.fileProperties.fileToken);
			},
			isCardDisabled() {
				return !this.hasPreview && (!this.fileProperties.fileToken || Boolean(this.isUploading));
			}
		},
		methods: {
			openDataFormats() {
				const params = new URLSearchParams();
				const current = this.$store.state.config.dataFormats || {};
				Object.entries(current).forEach(([key, value]) => {
					params.append(`dataFormats[${key}]`, String(value ?? ''));
				});
				ui_sidepanel.SidePanel.Instance.open(`${DATA_FORMATS_URL}?${params.toString()}`, {
					allowChangeHistory: false,
					cacheable: false,
					width: 630,
					events: {
						onCloseComplete: () => this.returnFocusToDataFormats()
					}
				});
			},
			returnFocusToDataFormats() {
				const link = this.$refs.dataFormatsLink;
				if (link && link.isConnected && isFocusLost$3()) {
					link.focus();
				}
			}
		},
		template: `
		<CollapsibleCard
			id="file-settings"
			:title="titleMessage"
			icon-class="--o-file-settings"
			:disabled="isCardDisabled"
		>
			<template #header-extra>
				<button
					v-if="showDataFormats"
					ref="dataFormatsLink"
					type="button"
					class="biconnector-dataset-import-v2-card__header-link ui-typography-text-sm"
					@click="openDataFormats"
				>
					<span class="biconnector-dataset-import-v2-card__header-link-text">{{ dataFormatsLabel }}</span>
					<span class="biconnector-dataset-import-v2-card__header-link-icon ui-icon-set --chevron-right" aria-hidden="true"></span>
				</button>
			</template>
			<div v-if="isCsv" class="biconnector-dataset-import-v2-card__row">
				<label class="biconnector-dataset-import-v2-card__field">
					<span class="biconnector-dataset-import-v2-card__field-label">{{ encodingLabel }}</span>
					<select v-model="encoding" class="biconnector-dataset-import-v2-card__select" :disabled="!isParsingOptionsEditable">
						<option
							v-for="option in (appParams.encodings || [])"
							:key="option.value"
							:value="option.value"
						>{{ option.title }}</option>
					</select>
				</label>
				<label class="biconnector-dataset-import-v2-card__field">
					<span class="biconnector-dataset-import-v2-card__field-label">{{ separatorLabel }}</span>
					<select v-model="separator" class="biconnector-dataset-import-v2-card__select" :disabled="!isParsingOptionsEditable">
						<option
							v-for="option in (appParams.separators || [])"
							:key="option.value"
							:value="option.value"
						>{{ option.title }}</option>
					</select>
				</label>
			</div>
			<label v-if="isCsv" class="biconnector-dataset-import-v2-card__toggle">
				<input
					type="checkbox"
					class="biconnector-dataset-import-v2-card__toggle-input"
					v-model="firstLineHeader"
					:disabled="!isParsingOptionsEditable"
				/>
				<span class="biconnector-dataset-import-v2-card__toggle-track">
					<span class="biconnector-dataset-import-v2-card__toggle-knob"></span>
				</span>
				<span class="biconnector-dataset-import-v2-card__toggle-label">{{ firstLineHeaderLabel }}</span>
			</label>
		</CollapsibleCard>
	`
	};

	const lastErrors = new Map();
	function announceFieldError(key, text, isEdited) {
		if (!text) {
			lastErrors.delete(key);
			return;
		}
		if (lastErrors.get(key) === text) {
			return;
		}
		lastErrors.set(key, text);
		if (isEdited) {
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		}
	}

	const TABLE_GROUP_ENTITY_ID = 'biconnector-table-group';
	const SYSTEM_GROUP_AVATAR = '/bitrix/js/ui/icons/disk/images/ui-icon-air-folder-24.svg';
	const CUSTOM_GROUP_AVATAR = '/bitrix/js/ui/icons/disk/images/ui-icon-air-folder-person.svg';
	const TABLE_GROUP_AVATAR_OPTIONS = {
		borderRadius: '4px'
	};
	function getTableGroupAvatar(group) {
		return group.type === 'SYSTEM' ? SYSTEM_GROUP_AVATAR : CUSTOM_GROUP_AVATAR;
	}

	function hideTagAvatars(selector) {
		selector.getTags().forEach(tag => {
			main_core.Dom.attr(tag.getAvatarContainer(), 'aria-hidden', 'true');
		});
	}
	const TableGroupView = ui_vue3.defineComponent({
		name: 'BiconnectorDatasetImportV2TableGroupView',
		data() {
			return {
				label: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_TABLE_GROUPS_LABEL') ?? ''
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isEditMode', 'isSystem', 'datasetProperties']),
			tableGroups() {
				return this.datasetProperties?.tableGroups ?? [];
			},
			isVisible() {
				return (this.isEditMode || this.isSystem) && this.tableGroups.length > 0;
			}
		},
		async mounted() {
			if (!this.isVisible) {
				return;
			}
			const {
				TagSelector: TagSelectorClass
			} = await main_core.Runtime.loadExtension('ui.entity-selector');
			const selector = this.initSelector(TagSelectorClass);
			if (selector) {
				hideTagAvatars(selector);
			}
		},
		methods: {
			getTags() {
				return this.tableGroups.map(group => ({
					id: group.id,
					entityId: TABLE_GROUP_ENTITY_ID,
					title: group.name,
					avatar: getTableGroupAvatar(group),
					avatarOptions: TABLE_GROUP_AVATAR_OPTIONS
				}));
			},
			initSelector(TagSelectorClass) {
				const container = this.$refs.selector;
				if (!container) {
					return null;
				}
				const selector = new TagSelectorClass({
					multiple: true,
					readonly: true,
					items: this.getTags()
				});
				selector.renderTo(container);
				return selector;
			}
		},
		template: `
		<div
			v-if="isVisible"
			class="biconnector-dataset-import-v2-card__field"
			data-testid="biconnector-dataset-import-v2-table-group-view"
		>
			<span class="biconnector-dataset-import-v2-card__field-label">{{ label }}</span>
			<div ref="selector" role="group" :aria-label="label"/>
		</div>
	`
	});

	const TABLE_GROUP_TAB_ID = 'table-groups';
	const TableGroupField = ui_vue3.defineComponent({
		name: 'BiconnectorDatasetImportV2TableGroupField',
		inject: ['appParams'],
		data() {
			return {
				label: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_TABLE_GROUPS_LABEL') ?? '',
				errorId: `biconnector-dataset-import-v2-table-groups-error-${main_core.Text.getRandom(8)}`,
				requiredMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_BLOCKED_NO_TABLE_GROUPS') ?? '',
				selector: null
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isReadOnly', 'tableGroupIds', 'hasPreview']),
			isVisible() {
				return !this.isReadOnly;
			},
			tableGroups() {
				return this.appParams?.tableGroups ?? [];
			},
			isGroupMissing() {
				return this.isVisible && this.hasPreview && this.tableGroupIds.length === 0;
			}
		},
		watch: {
			isGroupMissing() {
				this.updateSelectorError(false);
			}
		},
		async mounted() {
			if (!this.isVisible) {
				return;
			}
			const {
				TagSelector: TagSelectorClass
			} = await main_core.Runtime.loadExtension('ui.entity-selector');
			this.initSelector(TagSelectorClass);
			this.initSelectorA11y();
		},
		beforeUnmount() {
			announceFieldError(this.errorId, '', false);
			this.selector?.getDialog()?.destroy();
			this.selector = null;
		},
		methods: {
			getSelectorItems() {
				return this.tableGroups.map(group => ({
					id: group.id,
					entityId: TABLE_GROUP_ENTITY_ID,
					title: group.name,
					avatar: getTableGroupAvatar(group),
					avatarOptions: TABLE_GROUP_AVATAR_OPTIONS,
					tabs: TABLE_GROUP_TAB_ID,
					selected: this.tableGroupIds.includes(group.id)
				}));
			},
			initSelector(TagSelectorClass) {
				const container = this.$refs.selector;
				if (!container) {
					return;
				}
				const dialogOptions = {
					id: TABLE_GROUP_ENTITY_ID,
					items: this.getSelectorItems(),
					enableSearch: true,
					dropdownMode: true,
					popupOptions: {
						className: 'biconnector-dataset-entity-selector-popup',
						ariaLabel: this.label
					},
					showAvatars: true,
					multiple: true,
					width: 460,
					height: 320,
					tabs: [{
						id: TABLE_GROUP_TAB_ID,
						stubOptions: {
							title: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_TABLE_GROUP_EMPTY_TITLE') ?? ''
						}
					}],
					entities: [{
						id: TABLE_GROUP_ENTITY_ID
					}]
				};
				const selector = new TagSelectorClass({
					id: TABLE_GROUP_ENTITY_ID,
					multiple: true,
					addButtonCaption: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_SELECT') ?? '',
					addButtonCaptionMore: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_CHANGE') ?? '',
					dialogOptions: dialogOptions,
					events: {
						onTagAdd: () => this.commitSelectedGroups(),
						onTagRemove: () => this.commitSelectedGroups()
					}
				});
				selector.renderTo(container);
				this.selector = ui_vue3.markRaw(selector);
			},
			commitSelectedGroups() {
				const ids = this.selector.getTags().map(tag => Number(tag.getId()));
				this.$store.commit('setTableGroupIds', ids);
			},
			initSelectorA11y() {
				const selector = this.selector;
				if (!selector) {
					return;
				}
				main_core.Dom.attr(selector.getTextBox(), 'aria-label', this.label);
				hideTagAvatars(selector);
				selector.subscribe('onTagAdd', event => {
					main_core.Dom.attr(event.getData().tag.getAvatarContainer(), 'aria-hidden', 'true');
					this.updateSelectorName();
				});
				selector.subscribe('onTagRemove', () => {
					this.updateSelectorName();
					this.updateSelectorError(true);
				});
				this.updateSelectorName();
				this.updateSelectorError(false);
			},
			updateSelectorName() {
				const selector = this.selector;
				if (!selector) {
					return;
				}
				const name = selector.getTags().length > 0 ? main_core.Loc.getMessage('DATASET_IMPORT_V2_TABLE_GROUPS_CHANGE_ARIA') : main_core.Loc.getMessage('DATASET_IMPORT_V2_TABLE_GROUPS_SELECT_ARIA');
				main_core.Dom.attr(selector.getAddButtonLink(), 'aria-label', name);
			},
			updateSelectorError(isEdited) {
				const selector = this.selector;
				if (!selector) {
					return;
				}
				const isMissing = this.isGroupMissing;
				const nodes = [selector.getAddButtonLink(), selector.getTextBox()];
				nodes.forEach(node => {
					main_core.Dom.attr(node, {
						'aria-invalid': isMissing ? 'true' : null,
						'aria-describedby': isMissing ? this.errorId : null
					});
				});
				announceFieldError(this.errorId, isMissing ? this.requiredMessage : '', isEdited);
			}
		},
		template: `
		<div
			v-if="isVisible"
			class="biconnector-dataset-import-v2-card__field"
			data-testid="biconnector-dataset-import-v2-table-group-field"
		>
			<span class="biconnector-dataset-import-v2-card__field-label">{{ label }}</span>
			<div
				ref="selector"
				:class="{ 'biconnector-dataset-import-v2-card__tag-selector--error': isGroupMissing }"
			/>
			<span v-if="isGroupMissing" :id="errorId" class="biconnector-dataset-import-v2-card__field-error">
				{{ requiredMessage }}
			</span>
		</div>
	`
	});

	const DATASET_NAME_MAX_LENGTH = 30;
	const DATASET_NAME_PATTERN = /^[a-z][\d_a-z]*$/;
	function getDatasetNameError(value, reservedNames = []) {
		const trimmed = String(value ?? '').trim();
		if (!trimmed) {
			return 'required';
		}
		if (trimmed.length > DATASET_NAME_MAX_LENGTH) {
			return 'tooLong';
		}
		if (!DATASET_NAME_PATTERN.test(trimmed)) {
			return 'badFormat';
		}
		if (reservedNames.includes(trimmed)) {
			return 'reserved';
		}
		return null;
	}
	function hasDatasetNameError(value, reservedNames = []) {
		return getDatasetNameError(value, reservedNames) !== null;
	}

	let instanceCounter$1 = 0;
	const PropertiesCard = {
		components: {
			CollapsibleCard,
			TableGroupField,
			TableGroupView
		},
		inject: ['appParams'],
		setup() {
			return {
				DATASET_NAME_MAX_LENGTH
			};
		},
		data() {
			return {
				titleMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_TITLE'),
				hintMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_HINT_MSGVER_1'),
				nameLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_LABEL_MSGVER_1'),
				verboseNameLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_VERBOSE_NAME_LABEL'),
				descriptionLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_DESCRIPTION_LABEL'),
				nameError: '',
				isNameFocused: false,
				nameErrorId: `biconnector-dataset-import-v2-table-code-error-${++instanceCounter$1}`,
				nameLabelId: `biconnector-dataset-import-v2-table-code-label-${instanceCounter$1}`
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isEditMode', 'isReadOnly', 'datasetProperties', 'hasPreview']),
			hint() {
				return this.isReadOnly ? '' : this.hintMessage;
			},
			reservedNames() {
				return this.appParams?.reservedNames ?? [];
			},
			name: {
				get() {
					return this.datasetProperties.name ?? '';
				},
				set(value) {
					this.$store.commit('setDatasetProperties', {
						name: value
					});
					this.refreshNameError();
				}
			},
			verboseName: {
				get() {
					return this.datasetProperties.verboseName ?? '';
				},
				set(value) {
					this.$store.commit('setDatasetProperties', {
						verboseName: value
					});
				}
			},
			description: {
				get() {
					return this.datasetProperties.description ?? '';
				},
				set(value) {
					this.$store.commit('setDatasetProperties', {
						description: value
					});
				}
			}
		},
		watch: {
			name: {
				immediate: true,
				handler() {
					this.refreshNameError();
				}
			},
			hasPreview() {
				this.refreshNameError();
			},
			reservedNames() {
				this.refreshNameError();
			},
			nameError: {
				immediate: true,
				handler(text) {
					announceFieldError(this.nameErrorId, text, this.isNameFocused);
				}
			}
		},
		beforeUnmount() {
			announceFieldError(this.nameErrorId, '', false);
		},
		methods: {
			refreshNameError() {
				if (this.isReadOnly || !this.hasPreview) {
					this.nameError = '';
					return;
				}
				this.nameError = this.validateName(this.name);
			},
			validateName(value) {
				const error = getDatasetNameError(value, this.reservedNames);
				if (error === 'required') {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_REQUIRED_MSGVER_1');
				}
				if (error === 'tooLong') {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_TOO_LONG').replace('#MAX#', String(DATASET_NAME_MAX_LENGTH));
				}
				if (error === 'badFormat') {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_BAD_FORMAT');
				}
				if (error === 'reserved') {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_RESERVED_MSGVER_1');
				}
				return '';
			}
		},
		template: `
		<CollapsibleCard
			id="properties"
			:title="titleMessage"
			:hint="hint"
			icon-class="--graphs-settings"
			:disabled="!hasPreview"
		>
			<label class="biconnector-dataset-import-v2-card__field">
				<span :id="nameLabelId" class="biconnector-dataset-import-v2-card__field-label">{{ nameLabel }}</span>
				<input
					type="text"
					class="biconnector-dataset-import-v2-card__input"
					:class="{ 'biconnector-dataset-import-v2-card__input--error': !!nameError }"
					v-model.trim="name"
					:disabled="isReadOnly"
					:maxlength="DATASET_NAME_MAX_LENGTH"
					autocomplete="off"
					:aria-invalid="nameError ? 'true' : undefined"
					:aria-labelledby="nameLabelId"
					:aria-describedby="nameError ? nameErrorId : undefined"
					@focus="isNameFocused = true"
					@blur="isNameFocused = false"
				/>
				<span v-if="nameError" :id="nameErrorId" class="biconnector-dataset-import-v2-card__field-error">
					{{ nameError }}
				</span>
			</label>
			<label class="biconnector-dataset-import-v2-card__field">
				<span class="biconnector-dataset-import-v2-card__field-label">{{ verboseNameLabel }}</span>
				<input
					type="text"
					class="biconnector-dataset-import-v2-card__input"
					v-model.trim="verboseName"
					:disabled="isReadOnly"
					maxlength="255"
					autocomplete="off"
				/>
			</label>
			<TableGroupField/>
			<TableGroupView/>
			<label class="biconnector-dataset-import-v2-card__field">
				<span class="biconnector-dataset-import-v2-card__field-label">{{ descriptionLabel }}</span>
				<textarea
					class="biconnector-dataset-import-v2-card__textarea"
					v-model="description"
					rows="3"
					:disabled="isReadOnly"
				></textarea>
			</label>
		</CollapsibleCard>
	`
	};

	const DataType = {
		string: 'string',
		money: 'money',
		int: 'int',
		double: 'double',
		date: 'date',
		datetime: 'datetime'
	};
	function getDataTypeDescriptions() {
		return {
			[DataType.string]: {
				title: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_TEXT') || 'Text',
				icon: '--formatting'
			},
			[DataType.money]: {
				title: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_MONEY') || 'Money',
				icon: '--money'
			},
			[DataType.int]: {
				title: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_NUMBER') || 'Number',
				icon: '--numbers-123'
			},
			[DataType.double]: {
				title: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_DECIMAL') || 'Decimal',
				icon: '--numbers-05'
			},
			[DataType.date]: {
				title: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_DATE') || 'Date',
				icon: '--calendar-1'
			},
			[DataType.datetime]: {
				title: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_DATETIME') || 'Date & time',
				icon: '--planning-2'
			}
		};
	}

	const MAPPING_HELP_ARTICLE = '24486426';
	const NAME_MAX_LENGTH = 32;
	const NAME_FORMAT_REGEXP = /^[A-Z][A-Z0-9_]*$/;
	const FOCUS_COLUMN_EVENT$1 = 'biconnector:dataset-import-v2:focus-column';
	const FOCUS_FIELD_EVENT$1 = 'biconnector:dataset-import-v2:focus-field';
	let instanceCounter = 0;
	const FieldRowCard = {
		props: {
			index: {
				type: Number,
				required: true
			}
		},
		data() {
			return {
				typeLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_LABEL'),
				nameLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_LABEL'),
				descriptionLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_DESCRIPTION_LABEL'),
				showHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_INCLUDE_SHOW'),
				hideHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_INCLUDE_HIDE'),
				isFocused: false,
				isNameFocused: false,
				nameErrorId: `biconnector-dataset-import-v2-field-name-error-${++instanceCounter}`,
				nameLabelId: `biconnector-dataset-import-v2-field-name-label-${instanceCounter}`
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isEditMode', 'isReadOnly', 'isEditingForbidden', 'fieldNameCounts', 'activeFieldIndex', 'connectionProperties']),
			isActive() {
				return this.index === this.activeFieldIndex;
			},
			isMetaLocked() {
				return Boolean(this.connectionProperties) && this.connectionProperties.connectionIsSupportMapping === false;
			},
			isMetaDisabled() {
				return !this.canEditMeta || this.isMetaLocked;
			},
			showLockHint() {
				return this.isMetaLocked && this.isVisible;
			},
			lockedShortHint() {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_LOCKED_SHORT');
			},
			lockedHintHtml() {
				const hintText = main_core.Text.encode(this.lockedShortHint);
				const linkLabel = main_core.Text.encode(main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_LOCKED_MORE'));
				return `${hintText} <a href="javascript:void(0)">${linkLabel}</a>`;
			},
			field() {
				return this.$store.state.config.fieldsSettings[this.index];
			},
			typeOptions() {
				const map = getDataTypeDescriptions();
				return Object.entries(map).map(([value, descr]) => ({
					value,
					title: descr.title,
					icon: descr.icon
				}));
			},
			selectedTypeIcon() {
				const map = getDataTypeDescriptions();
				return map[this.field?.type]?.icon ?? '--formatting';
			},
			nameValue: {
				get() {
					return this.field?.name ?? '';
				},
				set(value) {
					if (!this.showLockHint) {
						this.commitField({
							name: value
						});
					}
				}
			},
			typeValue: {
				get() {
					return this.field?.type ?? 'string';
				},
				set(value) {
					if (!this.showLockHint) {
						this.commitField({
							type: value
						});
					}
				}
			},
			descriptionValue: {
				get() {
					return this.field?.description ?? '';
				},
				set(value) {
					this.commitField({
						description: value
					});
				}
			},
			nameError() {
				return this.validateName(this.nameValue);
			},
			visibleNameError() {
				return this.nameError && this.isVisible ? this.nameError : '';
			},
			groupLabel() {
				return this.field?.name || this.field?.originalName || '';
			},
			includeAriaLabel() {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_INCLUDE_ARIA', {
					'#NAME#': this.groupLabel
				});
			},
			canEditMeta() {
				return !this.isReadOnly && this.isVisible;
			},
			canEditDescription() {
				return !this.isEditingForbidden && this.isVisible;
			},
			canToggleVisibility() {
				return !this.isEditingForbidden;
			},
			isVisible: {
				get() {
					return this.field?.visible !== false;
				},
				set(value) {
					if (this.field?.visible === value) {
						return;
					}
					this.$store.commit('toggleRowVisibility', this.index);
				}
			}
		},
		watch: {
			visibleNameError: {
				handler(text) {
					announceFieldError(this.nameErrorId, text, this.isNameFocused);
				},
				immediate: true
			},
			showLockHint() {
				this.$nextTick(() => this.syncLockHints());
			}
		},
		mounted() {
			this.onFocusFieldEvent = event => {
				const data = event?.data ?? event;
				const fieldIndex = Array.isArray(data) ? data[0]?.index : data?.index;
				if (fieldIndex !== this.index) {
					return;
				}
				this.$el?.scrollIntoView?.({
					behavior: 'smooth',
					block: 'center'
				});
				const shouldFocus = Array.isArray(data) ? data[0]?.focus : data?.focus;
				if (shouldFocus === true) {
					this.focusName();
				}
			};
			main_core_events.EventEmitter.subscribe(FOCUS_FIELD_EVENT$1, this.onFocusFieldEvent);
			this.syncLockHints();
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(FOCUS_FIELD_EVENT$1, this.onFocusFieldEvent);
			this.unbindLockHints();
			announceFieldError(this.nameErrorId, '', false);
		},
		methods: {
			commitField(patch) {
				this.$store.commit('setFieldRowSettings', {
					index: this.index,
					settings: patch
				});
			},
			syncLockHints() {
				this.unbindLockHints();
				if (!this.showLockHint || !this.$refs.typeSelect || !this.$refs.nameInput) {
					return;
				}
				const onMore = () => this.openMappingHelp();
				this.lockHintUnbinds = [bindFieldHint(this.$refs.typeSelect, this.$refs.typeControl, this.lockedHintHtml, onMore), bindFieldHint(this.$refs.nameInput, this.$refs.nameControl, this.lockedHintHtml, onMore)];
			},
			unbindLockHints() {
				(this.lockHintUnbinds ?? []).forEach(unbind => unbind());
				this.lockHintUnbinds = [];
			},
			openMappingHelp() {
				const helper = window.top?.BX?.Helper ?? window.BX?.Helper;
				helper?.show(`redirect=detail&code=${MAPPING_HELP_ARTICLE}`);
			},
			onLockedTypeKeyDown(event) {
				if (this.showLockHint && !['Tab', 'Enter', 'Escape'].includes(event.key)) {
					event.preventDefault();
				}
			},
			onTypeChange(event) {
				if (this.showLockHint) {
					const select = event.target;
					select.value = this.typeValue;
				}
			},
			validateName(name) {
				if (!name || name.length === 0) {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_REQUIRED');
				}
				if (name.length > NAME_MAX_LENGTH) {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_TOO_LONG').replace('#MAX#', String(NAME_MAX_LENGTH));
				}
				if (!NAME_FORMAT_REGEXP.test(name)) {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_BAD_FORMAT');
				}
				if ((this.fieldNameCounts.get(name) ?? 0) > 1) {
					return main_core.Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_DUPLICATE');
				}
				return '';
			},
			focusName() {
				const input = this.$refs.nameInput;
				const target = input && !input.disabled ? input : this.$el;
				target?.focus?.({
					preventScroll: true
				});
			},
			onFocusIn() {
				if (!this.isVisible) {
					return;
				}
				this.$store.commit('setActiveFieldIndex', this.index);
				main_core_events.EventEmitter.emit(FOCUS_COLUMN_EVENT$1, {
					index: this.index
				});
			},
			onFocusOut(event) {
				if (event.relatedTarget && this.$el.contains(event.relatedTarget)) {
					return;
				}
				this.$store.commit('setActiveFieldIndex', -1);
			},
			onCardMouseDown() {
				if (!this.isVisible) {
					return;
				}
				this.$store.commit('setActiveFieldIndex', this.index);
				main_core_events.EventEmitter.emit(FOCUS_COLUMN_EVENT$1, {
					index: this.index
				});
			},
			onToggleVisibility() {
				if (!this.canToggleVisibility) {
					return;
				}
				this.$store.commit('toggleRowVisibility', this.index);
			}
		},
		template: `
		<div
			v-if="field"
			class="biconnector-dataset-import-v2-field-card"
			role="group"
			:aria-label="groupLabel"
			tabindex="-1"
			:class="{
				'biconnector-dataset-import-v2-field-card--active': isActive,
				'biconnector-dataset-import-v2-field-card--excluded': !isVisible,
			}"
			@focusin="onFocusIn"
			@focusout="onFocusOut"
			@mousedown="onCardMouseDown"
		>
			<button
				v-if="canToggleVisibility"
				type="button"
				class="biconnector-dataset-import-v2-field-card__visibility"
				:class="{ 'biconnector-dataset-import-v2-field-card__visibility--hidden': !isVisible }"
				:title="isVisible ? hideHint : showHint"
				:aria-label="includeAriaLabel"
				:aria-pressed="isVisible ? 'true' : 'false'"
				@mousedown.stop.prevent
				@focusin.stop
				@click.stop="onToggleVisibility"
			>
				<span
					class="biconnector-dataset-import-v2-field-card__visibility-icon ui-icon-set"
					:class="isVisible ? '--o-observer' : '--o-crossed-eye'"
					aria-hidden="true"
				></span>
			</button>

			<div class="biconnector-dataset-import-v2-field-card__row">
				<label
					class="biconnector-dataset-import-v2-field-card__field biconnector-dataset-import-v2-field-card__field--type"
				>
					<span class="biconnector-dataset-import-v2-field-card__field-label">{{ typeLabel }}</span>
					<span
						ref="typeControl"
						class="biconnector-dataset-import-v2-field-card__control"
						data-hint-interactivity
					>
						<select
							ref="typeSelect"
							v-model="typeValue"
							class="biconnector-dataset-import-v2-field-card__select"
							:class="{ 'biconnector-dataset-import-v2-field-card__select--locked': isMetaLocked }"
							:disabled="isMetaDisabled && !showLockHint"
							:aria-disabled="showLockHint ? 'true' : undefined"
							@keydown="onLockedTypeKeyDown"
							@change="onTypeChange"
						>
							<option v-for="opt in typeOptions" :key="opt.value" :value="opt.value">{{ opt.title }}</option>
						</select>
					</span>
				</label>

				<label
					class="biconnector-dataset-import-v2-field-card__field biconnector-dataset-import-v2-field-card__field--name"
				>
					<span
						:id="nameLabelId"
						class="biconnector-dataset-import-v2-field-card__field-label"
					>{{ nameLabel }}</span>
					<span
						ref="nameControl"
						class="biconnector-dataset-import-v2-field-card__control"
						data-hint-interactivity
					>
						<input
							ref="nameInput"
							v-model="nameValue"
							type="text"
							class="biconnector-dataset-import-v2-field-card__input"
							:class="{
								'biconnector-dataset-import-v2-field-card__input--error': nameError && isVisible,
								'biconnector-dataset-import-v2-field-card__input--locked': isMetaLocked,
							}"
							:disabled="isMetaDisabled && !showLockHint"
							:aria-disabled="showLockHint ? 'true' : undefined"
							:readonly="showLockHint"
							:aria-invalid="visibleNameError ? 'true' : undefined"
							:aria-labelledby="nameLabelId"
							:aria-describedby="visibleNameError ? nameErrorId : undefined"
							@focus="isNameFocused = true"
							@blur="isNameFocused = false"
						/>
					</span>
					<span
						v-if="visibleNameError"
						:id="nameErrorId"
						class="biconnector-dataset-import-v2-field-card__field-error"
					>{{ visibleNameError }}</span>
				</label>
			</div>

			<label
				v-if="canEditDescription || descriptionValue"
				class="biconnector-dataset-import-v2-field-card__field biconnector-dataset-import-v2-field-card__field--description"
			>
				<span class="biconnector-dataset-import-v2-field-card__field-label">{{ descriptionLabel }}</span>
				<textarea
					v-model="descriptionValue"
					class="biconnector-dataset-import-v2-field-card__textarea"
					rows="2"
					:disabled="!canEditDescription"
				></textarea>
			</label>
		</div>
	`
	};

	const SYNC_EVENT$1 = 'biconnector:dataset-import-v2:connection-sync';
	const ColumnsCard = {
		components: {
			CollapsibleCard,
			FieldRowCard
		},
		data() {
			return {
				titleMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_COLUMNS_TITLE'),
				hintMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_COLUMNS_HINT'),
				placeholderMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_COLUMNS_PLACEHOLDER'),
				syncLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_COLUMNS_SYNC')
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isEditMode', 'isReadOnly', 'isLockedByRights', 'hasPreview', 'connectionProperties']),
			hint() {
				return this.isReadOnly ? '' : this.hintMessage;
			},
			fieldsSettings() {
				return this.$store.state.config.fieldsSettings;
			},
			showSync() {
				return this.isEditMode && Boolean(this.connectionProperties?.connectionId) && !this.isLockedByRights;
			}
		},
		methods: {
			onSync() {
				main_core_events.EventEmitter.emit(SYNC_EVENT$1, {});
			}
		},
		template: `
		<CollapsibleCard
			id="columns"
			:title="titleMessage"
			:hint="hint"
			icon-class="--o-set-columns"
			:disabled="!hasPreview"
		>
			<template #header-extra>
				<button
					v-if="showSync"
					type="button"
					class="biconnector-dataset-import-v2-card__header-link ui-typography-text-sm"
					@click="onSync"
				>{{ syncLabel }}</button>
			</template>
			<div v-if="!hasPreview" class="biconnector-dataset-import-v2-card__columns-empty">
				{{ placeholderMessage }}
			</div>
			<div v-else class="biconnector-dataset-import-v2-card__columns-list">
				<FieldRowCard
					v-for="(field, index) in fieldsSettings"
					:key="field.id || index"
					:index="index"
				/>
			</div>
		</CollapsibleCard>
	`
	};

	const POPUP_SELECTOR$1 = '.popup-window';
	function isDocumentRoot(node) {
		const doc = node.ownerDocument ?? document;
		return node === doc.body || node === doc.documentElement;
	}
	function captureOpener() {
		const active = document.activeElement;
		if (!(active instanceof HTMLElement) || isDocumentRoot(active)) {
			return null;
		}
		return active;
	}
	function isFocusTarget(node) {
		if (!(node instanceof HTMLElement) || !node.isConnected || isDocumentRoot(node)) {
			return false;
		}
		if (node.hasAttribute('disabled') || node.closest('[inert], [aria-hidden="true"]') !== null) {
			return false;
		}
		return ui_a11y.InteractivityChecker.isVisible(node);
	}
	function getFocusInOtherPopup(ownContainer) {
		const active = document.activeElement;
		if (!(active instanceof HTMLElement)) {
			return null;
		}
		const popup = active.closest(POPUP_SELECTOR$1);
		if (popup === null || ownContainer !== null && ownContainer.contains(popup)) {
			return null;
		}
		return isFocusTarget(active) ? active : null;
	}
	function makeRestoreFocus(opener, fallback, getOwnContainer = () => null) {
		return () => {
			const inOtherPopup = getFocusInOtherPopup(getOwnContainer());
			if (inOtherPopup !== null) {
				return inOtherPopup;
			}
			if (isFocusTarget(opener)) {
				return opener;
			}
			const target = fallback();
			return isFocusTarget(target) ? target : null;
		};
	}

	const RelatedDatasetsCard = {
		components: {
			CollapsibleCard
		},
		inject: ['appParams'],
		data() {
			return {
				titleMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_TITLE'),
				createLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_CREATE'),
				emptyMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_EMPTY'),
				isCreateMenuOpen: false
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['datasetProperties', 'connectionProperties', 'hasPreview']),
			isSupersetReady() {
				return Boolean(this.appParams?.isSupersetReady);
			},
			items() {
				return this.datasetProperties?.externalDatasets ?? [];
			},
			hasItems() {
				return this.items.length > 0;
			},
			createPhysicalDatasetUrl() {
				return this.connectionProperties?.createPhysicalDatasetUrl ?? this.datasetProperties?.createPhysicalDatasetUrl ?? '';
			},
			createVirtualDatasetUrl() {
				return this.connectionProperties?.createVirtualDatasetUrl ?? this.datasetProperties?.createVirtualDatasetUrl ?? '';
			},
			canCreate() {
				return this.isSupersetReady && Boolean(this.createPhysicalDatasetUrl || this.createVirtualDatasetUrl);
			},
			isVisible() {
				return this.hasItems || this.canCreate;
			}
		},
		beforeUnmount() {
			this.createMenu?.destroy?.();
		},
		methods: {
			datasetLabel(item) {
				return item.table_name ?? item.name ?? '';
			},
			datasetUrl(item) {
				return item.url ?? '';
			},
			onCreateClick(event) {
				if (this.createMenu) {
					this.createMenu.toggle();
					return;
				}
				const items = [];
				if (this.createPhysicalDatasetUrl) {
					items.push({
						text: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_CREATE_PHYSICAL'),
						onclick: () => {
							window.open(this.createPhysicalDatasetUrl, '_blank')?.focus();
							this.createMenu.close();
						}
					});
				}
				if (this.createVirtualDatasetUrl) {
					items.push({
						text: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_CREATE_VIRTUAL'),
						onclick: () => {
							window.open(this.createVirtualDatasetUrl, '_blank')?.focus();
							this.createMenu.close();
						}
					});
				}
				const opener = this.$refs.createButton ?? event.currentTarget;
				const getMenuContainer = () => this.createMenu?.getPopupWindow().getPopupContainer() ?? null;
				const restoreToOpener = makeRestoreFocus(opener, () => opener, getMenuContainer);
				this.createMenu = new main_popup.Menu({
					bindElement: event.currentTarget,
					items,
					focusTrap: {
						initialFocus: () => this.createMenu?.getNavigation().focusFirst()?.getContainer() ?? null,
						restoreFocus: () => {
							const active = document.activeElement;
							const container = getMenuContainer();
							if (isFocusTarget(active) && container !== null && !container.contains(active)) {
								return active;
							}
							return restoreToOpener();
						}
					},
					events: {
						onShow: () => {
							this.isCreateMenuOpen = true;
						},
						onClose: () => {
							this.isCreateMenuOpen = false;
							this.returnFocusFromOpeningMenu(getMenuContainer(), restoreToOpener);
						}
					}
				});
				this.createMenu.show();
			},
			returnFocusFromOpeningMenu(container, restoreToOpener) {
				if (this.createMenu?.getFocusTrap()?.isActive() || container === null) {
					return;
				}
				if (container.contains(document.activeElement)) {
					restoreToOpener()?.focus();
				}
			}
		},
		template: `
		<CollapsibleCard
			v-if="isVisible"
			id="related-datasets"
			:title="titleMessage"
			icon-class="--o-links-list"
			:disabled="!hasPreview"
		>
			<template #header-extra>
				<button
					v-if="canCreate"
					ref="createButton"
					type="button"
					class="biconnector-dataset-import-v2-card__header-link ui-typography-text-sm"
					aria-haspopup="menu"
					:aria-expanded="isCreateMenuOpen ? 'true' : 'false'"
					@click="onCreateClick"
				>
					<span
						class="biconnector-dataset-import-v2-card__header-link-icon ui-icon-set --plus-20"
						aria-hidden="true"
					></span>
					<span class="biconnector-dataset-import-v2-card__header-link-text">{{ createLabel }}</span>
				</button>
			</template>
			<div v-if="hasItems" class="biconnector-dataset-import-v2-related__list">
				<a
					v-for="(item, index) in items"
					:key="item.id || index"
					class="biconnector-dataset-import-v2-related__chip"
					:href="datasetUrl(item) || null"
					:target="datasetUrl(item) ? '_blank' : null"
				>{{ datasetLabel(item) }}</a>
			</div>
			<div v-else class="biconnector-dataset-import-v2-related__empty">
				{{ emptyMessage }}
			</div>
		</CollapsibleCard>
	`
	};

	const CardsColumn = {
		components: {
			FileSettingsCard,
			PropertiesCard,
			ColumnsCard,
			RelatedDatasetsCard
		},
		inject: ['sourceId'],
		computed: {
			isCsv() {
				return this.sourceId === 'csv';
			}
		},
		template: `
		<aside class="biconnector-dataset-import-v2__cards-column">
			<FileSettingsCard v-if="isCsv" />
			<PropertiesCard />
			<RelatedDatasetsCard />
			<ColumnsCard />
		</aside>
	`
	};

	const DIALOG_WIDTH = 470;
	const DIALOG_SCREEN_GAP = 48;
	const POPUP_SELECTOR = '.popup-window';
	function getDialogWidth() {
		return Math.min(DIALOG_WIDTH, window.innerWidth - DIALOG_SCREEN_GAP);
	}
	class ConfirmFocus {
		#getConfirmTarget;
		#restoreToOpener;
		#isConfirmed = false;
		#container = null;
		#platformTrap = null;
		constructor(options) {
			const opener = options.opener ?? captureOpener();
			const fallback = options.fallback ?? (() => null);
			this.#getConfirmTarget = options.confirmTarget ?? null;
			this.#restoreToOpener = makeRestoreFocus(opener, fallback, () => this.#container);
		}
		restore = () => {
			if (this.#isConfirmed && main_core.Type.isFunction(this.#getConfirmTarget)) {
				const target = this.#getConfirmTarget();
				return isFocusTarget(target) ? target : this.#restoreToOpener();
			}
			return this.#restoreToOpener();
		};
		markConfirmed() {
			this.#isConfirmed = true;
			if (this.#getConfirmTarget === false) {
				this.#platformTrap?.setRestoreFocus(false);
				return true;
			}
			return false;
		}
		onShow(content) {
			this.#container = content.closest(POPUP_SELECTOR);
		}
		onAfterShow(cancelNode) {
			cancelNode.setAttribute('data-autofocus', 'true');
			const popup = this.#container ? main_popup.PopupManager.getPopupById(this.#container.id) : null;
			this.#platformTrap = popup?.getFocusTrap() ?? null;
			this.#platformTrap?.setRestoreFocus(this.restore);
		}
	}
	function showFileActionConfirm(options, phrases) {
		const focus = new ConfirmFocus(options);
		const message = main_core.Loc.getMessage(phrases.textTemplate, {
			'#FILE_NAME#': `<span class="biconnector-dataset-import-v2-popup__file-name">${main_core.Text.encode(options.fileName)}</span>`
		}) ?? '';
		const content = main_core.Tag.render`<div class="biconnector-dataset-import-v2-popup__message"></div>`;
		content.innerHTML = message;
		const confirmButtonOptions = {
			text: main_core.Loc.getMessage(phrases.confirm) ?? '',
			useAirDesign: true,
			size: ui_buttons.ButtonSize.LARGE,
			style: ui_buttons.AirButtonStyle.FILLED,
			onclick: () => {
				if (focus.markConfirmed()) {
					dialogA11y.skipRestore();
				}
				if (options.confirmFirst) {
					options.onConfirm();
					void ui_vue3.nextTick(() => dialog.hide());
				} else {
					dialog.hide();
					options.onConfirm();
				}
				return {};
			}
		};
		const cancelButtonOptions = {
			text: main_core.Loc.getMessage(phrases.cancel) ?? '',
			useAirDesign: true,
			size: ui_buttons.ButtonSize.LARGE,
			style: ui_buttons.AirButtonStyle.PLAIN,
			onclick: () => {
				dialog.hide();
				options.onCancel?.();
				return {};
			}
		};
		const cancelButton = new ui_buttons.CancelButton(cancelButtonOptions);
		const dialog = new ui_system_dialog.Dialog({
			title: main_core.Loc.getMessage(phrases.title) ?? '',
			content,
			width: getDialogWidth(),
			hasCloseButton: true,
			closeByEsc: true,
			hasOverlay: true,
			centerButtons: [new ui_buttons.Button(confirmButtonOptions), cancelButton]
		});
		dialog.subscribe('onShow', () => focus.onShow(content));
		dialog.subscribe('onAfterShow', () => focus.onAfterShow(cancelButton.render()));
		const dialogA11y = biconnector_dialogA11y.DialogA11y.bind(dialog, content, {
			opener: null,
			initialFocus: () => cancelButton.render(),
			restoreTarget: focus.restore
		});
		dialog.show();
	}
	function showDeleteFileConfirm(options) {
		showFileActionConfirm(options, {
			title: 'DATASET_IMPORT_V2_DELETE_FILE_TITLE',
			textTemplate: 'DATASET_IMPORT_V2_DELETE_FILE_TEXT_TEMPLATE',
			confirm: 'DATASET_IMPORT_V2_DELETE_FILE_CONFIRM',
			cancel: 'DATASET_IMPORT_V2_DELETE_FILE_CANCEL'
		});
	}
	function showReplaceFileConfirm(options) {
		showFileActionConfirm(options, {
			title: 'DATASET_IMPORT_V2_REPLACE_FILE_TITLE',
			textTemplate: 'DATASET_IMPORT_V2_REPLACE_FILE_TEXT_TEMPLATE',
			confirm: 'DATASET_IMPORT_V2_REPLACE_FILE_CONFIRM',
			cancel: 'DATASET_IMPORT_V2_REPLACE_FILE_CANCEL'
		});
	}

	const MASCOT_SRC = '/bitrix/images/biconnector/dataset-import/mascot-animated.mp4';
	const MascotVideo = {
		props: {
			playing: {
				type: Boolean,
				required: false,
				default: false
			}
		},
		data() {
			return {
				src: MASCOT_SRC
			};
		},
		watch: {
			playing(active) {
				this.apply(active);
			}
		},
		mounted() {
			if (this.$refs.video) {
				this.$refs.video.muted = true;
			}
			this.apply(this.playing);
		},
		beforeUnmount() {
			if (this.$refs.video) {
				this.$refs.video.pause();
			}
		},
		methods: {
			apply(active) {
				const video = this.$refs.video;
				if (!video) {
					return;
				}
				if (active) {
					video.play()?.catch(() => {});
				} else {
					video.pause();
					video.currentTime = 0;
				}
			}
		},
		template: `
		<video
			ref="video"
			class="biconnector-dataset-import-v2-mascot"
			:src="src"
			muted
			loop
			playsinline
			preload="metadata"
		></video>
	`
	};

	function isFocusLost$2() {
		const active = document.activeElement;
		return active === null || active === document.body || active === document.documentElement;
	}
	const FileSection = {
		components: {
			MascotVideo
		},
		inject: ['sourceId'],
		emits: ['pick-file', 'remove-file'],
		data() {
			return {
				titleMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_TITLE'),
				emptyHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_EMPTY_HINT'),
				browseLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_BROWSE'),
				replaceLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_REPLACE'),
				removeHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_REMOVE'),
				dragTitle: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_DRAG_TITLE'),
				dragHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_DRAG_HINT'),
				isDragging: false,
				dragCounter: 0
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isEditMode', 'isEditingForbidden', 'isUploading', 'uploadStep']),
			loadingMessage() {
				const step = Math.max(1, Math.min(3, Number(this.uploadStep) || 1));
				return main_core.Loc.getMessage(`DATASET_IMPORT_V2_FILE_SECTION_LOADING_${step}`);
			},
			fileProperties() {
				return this.$store.state.config.fileProperties;
			},
			hasLocalFile() {
				return Boolean(this.fileProperties.fileToken) || Boolean(this.fileProperties.fileName);
			},
			hasFile() {
				return this.hasLocalFile || this.isEditMode;
			},
			fileName() {
				return this.fileProperties.fileName || '';
			},
			removeAriaLabel() {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_REMOVE_FILE_ARIA', {
					'#FILE_NAME#': this.fileName
				});
			},
			isCsv() {
				return this.sourceId === 'csv';
			},
			canReplaceFile() {
				return !this.isEditingForbidden;
			},
			canRemoveFile() {
				return !this.isEditMode || Boolean(this.fileProperties.fileToken);
			}
		},
		watch: {
			hasFile(isFilled) {
				if (!isFilled) {
					return;
				}

				const browse = this.$refs.browse ?? null;
				if (isFocusLost$2() || browse !== null && document.activeElement === browse) {
					void this.$nextTick(() => this.focusReplace());
				}
			}
		},
		methods: {
			focusBrowse() {
				this.$refs.browse?.focus();
			},
			focusReplace() {
				(this.$refs.replace ?? this.$refs.remove)?.focus();
			},
			getReplaceTarget() {
				return this.$refs.replace ?? null;
			},
			getBrowseTarget() {
				return this.$refs.browse ?? null;
			},
			onBrowse() {
				if (this.isUploading) {
					return;
				}
				this.onPick();
			},
			onPick() {
				if (this.canReplaceFile && this.$refs.input) {
					this.$refs.input.click();
				}
			},
			onReplace() {
				if (!this.hasLocalFile) {
					this.onPick();
					return;
				}
				showReplaceFileConfirm({
					fileName: this.fileName,
					opener: this.getReplaceTarget(),
					fallback: () => this.getReplaceTarget(),
					confirmTarget: () => this.getReplaceTarget(),
					onConfirm: () => this.onPick()
				});
			},
			onRemove(event) {
				if (event) {
					event.preventDefault();
					event.stopPropagation();
				}
				if (this.isEditMode) {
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
					}
				});
			},
			onInputChange(event) {
				const file = event.target.files?.[0];
				if (file) {
					this.$emit('pick-file', file);
				}
				event.target.value = '';
			},
			hasDraggedFiles(event) {
				const types = event?.dataTransfer?.types;
				if (!types) {
					return false;
				}
				for (let i = 0; i < types.length; i++) {
					if (types[i] === 'Files') {
						return true;
					}
				}
				return false;
			},
			onDragEnter(event) {
				if (!this.hasDraggedFiles(event)) {
					return;
				}
				event.preventDefault();
				this.dragCounter += 1;
				this.isDragging = true;
			},
			onDragOver(event) {
				if (!this.hasDraggedFiles(event)) {
					return;
				}
				event.preventDefault();
			},
			onDragLeave(event) {
				if (!this.hasDraggedFiles(event)) {
					return;
				}
				event.preventDefault();
				this.dragCounter = Math.max(0, this.dragCounter - 1);
				if (this.dragCounter === 0) {
					this.isDragging = false;
				}
			},
			onDrop(event) {
				event.preventDefault();
				this.dragCounter = 0;
				this.isDragging = false;
				const file = event.dataTransfer?.files?.[0];
				if (!file || !this.canReplaceFile || this.isUploading && !this.hasFile) {
					return;
				}
				if (this.hasLocalFile) {
					showReplaceFileConfirm({
						fileName: this.fileName,
						fallback: () => this.getReplaceTarget(),
						confirmTarget: () => this.getReplaceTarget(),
						onConfirm: () => this.$emit('pick-file', file)
					});
					return;
				}
				this.$emit('pick-file', file);
			}
		},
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
	`
	};

	const CREATE_MORE_KEY = 'biconnector.dataset-import-v2.create-more-by-keyboard';
	const SLIDER_LOAD_EVENT = 'SidePanel.Slider:onLoad';
	function rememberCreateMoreByKeyboard() {
		try {
			window.sessionStorage.setItem(CREATE_MORE_KEY, 'Y');
		} catch {
		}
	}
	function takeCreateMoreByKeyboard() {
		try {
			const value = window.sessionStorage.getItem(CREATE_MORE_KEY);
			window.sessionStorage.removeItem(CREATE_MORE_KEY);
			return value === 'Y';
		} catch {
			return false;
		}
	}
	function focusAfterSliderLoad(focus) {
		focus();
		main_core_events.EventEmitter.subscribeOnce(SLIDER_LOAD_EVENT, () => focus());
	}

	const CONNECTION_ENTITY_ID = 'biconnector-external-connection';
	const TABLE_ENTITY_ID = 'biconnector-external-table';
	const CONNECTION_SLIDER = '/bitrix/components/bitrix/biconnector.externalconnection/slider.php';
	function isFocusLost$1() {
		const active = document.activeElement;
		return active === null || active === document.body || active === document.documentElement;
	}
	function hideTagAvatar(event) {
		const {
			tag
		} = event.getData();
		main_core.Dom.attr(tag.getAvatarContainer(), 'aria-hidden', 'true');
	}
	const ConnectionSection = {
		components: {
			MascotVideo
		},
		inject: ['appParams'],
		emits: ['continue', 'replace'],
		props: {
			isEditing: {
				type: Boolean,
				required: false,
				default: false
			},
			isReselect: {
				type: Boolean,
				required: false,
				default: false
			}
		},
		data() {
			return {
				titleMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_SECTION_TITLE'),
				emptyHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_SECTION_EMPTY_HINT'),
				continueLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_SECTION_CONTINUE'),
				replaceLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_REPLACE'),
				connectionLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_FIELD'),
				tableLabel: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_TABLE_FIELD')
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['isEditMode', 'connectionProperties', 'datasetProperties']),
			connections() {
				return this.appParams?.connections ?? [];
			},
			selectedConnectionId() {
				return this.connectionProperties?.connectionId ?? 0;
			},
			selectedConnectionType() {
				return this.connectionProperties?.connectionType ?? '';
			},
			selectedConnectionName() {
				return this.connectionProperties?.connectionName ?? '';
			},
			selectedTableName() {
				return this.connectionProperties?.tableName ?? '';
			},
			datasetName() {
				return this.datasetProperties?.name ?? '';
			},
			headerTitle() {
				if (this.showSummary && !this.showSelectors && this.datasetName) {
					return this.datasetName;
				}
				return this.titleMessage;
			},
			selectedConnectionAvatar() {
				const id = this.selectedConnectionId;
				if (id > 0) {
					const connection = this.connections.find(item => parseInt(item.ID, 10) === id);
					if (connection && connection.AVATAR) {
						return connection.AVATAR;
					}
				}
				return `/bitrix/images/biconnector/database-connections/${this.selectedConnectionType}.svg`;
			},
			hasSelectedTable() {
				return this.selectedConnectionId > 0 && this.selectedTableName !== '';
			},
			showSelectors() {
				return !this.isEditMode && this.isEditing;
			},
			showSummary() {
				return this.isEditMode || this.hasSelectedTable;
			},
			canContinue() {
				return this.hasSelectedTable;
			},
			actionLabel() {
				return this.isReselect ? this.replaceLabel : this.continueLabel;
			}
		},
		watch: {
			selectedConnectionId(newConnectionId) {
				if (!this.tableSelector) {
					return;
				}
				this.tableSelector.removeTags();
				this.tableSelector.getDialog().removeItems();
				if (!newConnectionId) {
					this.tableSelector.setLocked(true);
					return;
				}
				this.tableSelector.getDialog().getEntity(TABLE_ENTITY_ID).options.connectionId = newConnectionId;
				this.tableSelector.setLocked(false);
			}
		},
		created() {
			this.connectionSelector = null;
			this.tableSelector = null;
		},
		async mounted() {
			this.onSliderMessage = event => this.handleSliderMessage(event);
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onMessage', this.onSliderMessage);
			if (!this.isEditMode) {
				const {
					TagSelector
				} = await main_core.Runtime.loadExtension('ui.entity-selector');
				this.TagSelector = TagSelector;
				this.initConnectionSelector();
				this.initTableSelector();
				if (takeCreateMoreByKeyboard()) {
					focusAfterSliderLoad(() => this.focusConnectionSelector());
				}
			}
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onMessage', this.onSliderMessage);
		},
		methods: {
			preparedConnectionItems() {
				return this.connections.map(item => {
					const options = {
						id: item.ID,
						title: item.TITLE,
						entityId: CONNECTION_ENTITY_ID,
						tabs: 'connections',
						link: `${CONNECTION_SLIDER}?sourceId=${item.ID}&closeAfterCreate=Y`,
						linkTitle: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_ABOUT'),
						customData: {
							connectionType: item.TYPE,
							isSupportMapping: item.IS_SUPPORT_MAPPING ?? false
						}
					};
					if (item.AVATAR) {
						options.avatar = item.AVATAR;
					}
					if (this.selectedConnectionId) {
						options.selected = item.ID === String(this.selectedConnectionId);
					}
					return options;
				});
			},
			initConnectionSelector() {
				if (!this.$refs.connectionSelector) {
					return;
				}
				const selector = new this.TagSelector({
					id: CONNECTION_ENTITY_ID,
					multiple: false,
					addButtonCaption: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_SELECT'),
					addButtonCaptionMore: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_CHANGE'),
					dialogOptions: {
						id: CONNECTION_ENTITY_ID,
						items: this.preparedConnectionItems(),
						enableSearch: true,
						dropdownMode: true,
						popupOptions: {
							className: 'biconnector-dataset-entity-selector-popup',
							ariaLabel: this.connectionLabel
						},
						showAvatars: true,
						compactView: false,
						multiple: false,
						width: 460,
						height: 420,
						tabs: [{
							id: 'connections',
							stubOptions: {
								title: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_EMPTY_TITLE'),
								subtitle: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_EMPTY_SUBTITLE')
							}
						}],
						entities: [{
							id: CONNECTION_ENTITY_ID
						}]
					},
					events: {
						onTagAdd: event => {
							hideTagAvatar(event);
							this.onConnectionSelected(event);
							this.updateConnectionSelectorName(event.getTarget());
						},
						onTagRemove: event => {
							this.onConnectionDeselected();
							this.updateConnectionSelectorName(event.getTarget());
						}
					}
				});
				main_core.Dom.addClass(selector.getDialog().getContainer(), 'biconnector-dataset-entity-selector');
				selector.renderTo(this.$refs.connectionSelector);
				main_core.Dom.attr(selector.getTextBox(), 'aria-label', this.connectionLabel);
				this.updateConnectionSelectorName(selector);
				const footer = main_core.Tag.render`
				<button type="button" class="ui-selector-footer-link ui-selector-footer-link-add">
					${main_core.Text.encode(main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_CREATE'))}
				</button>
			`;
				main_core.Event.bind(footer, 'click', () => this.openConnectionSlider(0));
				selector.getDialog().getTab('connections').setFooter(footer);
				this.connectionSelector = selector;
			},
			initTableSelector() {
				if (!this.$refs.tableSelector) {
					return;
				}
				const selector = new this.TagSelector({
					id: TABLE_ENTITY_ID,
					multiple: false,
					addButtonCaption: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_SELECT'),
					addButtonCaptionMore: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_CHANGE'),
					dialogOptions: {
						id: TABLE_ENTITY_ID,
						enableSearch: true,
						dropdownMode: true,
						popupOptions: {
							className: 'biconnector-dataset-entity-selector-popup',
							ariaLabel: this.tableLabel
						},
						showAvatars: false,
						compactView: true,
						multiple: false,
						dynamicLoad: true,
						width: 460,
						height: 420,
						tabs: [{
							id: 'tables',
							stub: true,
							stubOptions: {
								title: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_TABLE_STUB_TITLE'),
								subtitle: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_TABLE_STUB_SUBTITLE')
							}
						}],
						entities: [{
							id: TABLE_ENTITY_ID,
							dynamicLoad: false,
							dynamicSearch: true,
							options: {
								...(this.selectedConnectionId && {
									connectionId: this.selectedConnectionId
								})
							}
						}]
					},
					events: {
						onTagAdd: event => {
							hideTagAvatar(event);
							this.onTableSelected(event);
							this.updateTableSelectorName(event.getTarget());
						},
						onTagRemove: event => {
							this.onTableDeselected();
							this.updateTableSelectorName(event.getTarget());
						}
					}
				});
				main_core.Dom.addClass(selector.getDialog().getContainer(), 'biconnector-dataset-entity-selector');
				selector.setLocked(this.selectedConnectionId <= 0);
				selector.renderTo(this.$refs.tableSelector);
				main_core.Dom.attr(selector.getTextBox(), 'aria-label', this.tableLabel);
				this.updateTableSelectorName(selector);
				this.tableSelector = selector;
			},
			updateConnectionSelectorName(selector) {
				const name = selector.getTags().length > 0 ? main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_CHANGE_CONNECTION_ARIA') : main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_SELECT_CONNECTION_ARIA');
				main_core.Dom.attr(selector.getAddButtonLink(), 'aria-label', name);
			},
			updateTableSelectorName(selector) {
				const name = selector.getTags().length > 0 ? main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_CHANGE_TABLE_ARIA') : main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_SELECT_TABLE_ARIA');
				main_core.Dom.attr(selector.getAddButtonLink(), 'aria-label', name);
			},
			focusConnectionSelector() {
				this.connectionSelector?.getAddButtonLink().focus();
			},
			onConnectionSelected(event) {
				const tag = event.data.tag;
				const dialogItems = event.target.getDialog().getItems();
				dialogItems.forEach(item => {
					if (item.getId() === tag.getId()) {
						tag.customData = item.getCustomData();
					}
				});
				const connectionId = parseInt(tag.getId(), 10);
				this.$store.commit('setConnectionProperties', {
					connectionId,
					connectionType: tag.getCustomData().get('connectionType'),
					connectionName: tag.getTitle(),
					connectionIsSupportMapping: Boolean(tag.getCustomData().get('isSupportMapping')),
					tableName: ''
				});
			},
			onConnectionDeselected() {
				this.$store.commit('setConnectionProperties', {
					connectionId: 0,
					connectionType: '',
					connectionName: '',
					connectionIsSupportMapping: false,
					tableName: ''
				});
			},
			onTableSelected(event) {
				const tag = event.data.tag;
				const dialogItems = event.target.getDialog().getItems();
				dialogItems.forEach(item => {
					if (item.getId() === tag.getId()) {
						tag.customData = item.getCustomData();
					}
				});
				this.$store.commit('setConnectionProperties', {
					...this.connectionProperties,
					tableName: tag.getTitle()
				});
				this.$store.commit('setDatasetProperties', {
					id: 0,
					name: tag.getCustomData().get('datasetName') ?? '',
					externalCode: tag.getId(),
					externalName: tag.getTitle()
				});
			},
			onTableDeselected() {
				this.$store.commit('setConnectionProperties', {
					...this.connectionProperties,
					tableName: ''
				});
				this.$store.commit('setDatasetProperties', {
					id: 0,
					name: '',
					externalCode: '',
					externalName: ''
				});
				this.$store.commit('setFieldsSettings', []);
				this.$store.commit('setPreviewData', []);
			},
			onContinue() {
				if (!this.canContinue) {
					return;
				}
				this.$emit('continue');
				void this.$nextTick(() => this.$refs.replaceButton?.focus());
			},
			onReplace() {
				this.$emit('replace');
				void this.$nextTick(() => this.focusConnectionSelector());
			},
			openConnectionSlider(connectionId) {
				const opener = captureOpener();
				const link = connectionId ? `${CONNECTION_SLIDER}?sourceId=${connectionId}&closeAfterCreate=Y` : `${CONNECTION_SLIDER}?closeAfterCreate=Y`;
				ui_sidepanel.SidePanel.Instance.open(link, {
					width: 564,
					allowChangeHistory: false,
					cacheable: false,
					events: {
						onCloseComplete: () => this.restoreFocusAfterConnectionSlider(opener)
					}
				});
			},
			restoreFocusAfterConnectionSlider(opener) {
				if (!isFocusLost$1()) {
					return;
				}

				const target = [opener, this.connectionSelector?.getAddButtonLink()].find(node => isFocusTarget(node));
				target?.focus();
			},
			handleSliderMessage(event) {
				const [messageEvent] = event.getData();
				if (messageEvent.getEventId() !== 'BIConnector:ExternalConnection:onConnectionSave') {
					return;
				}
				const connection = messageEvent.data?.connection;
				if (!connection) {
					return;
				}
				const dialog = this.connectionSelector?.getDialog();
				if (!dialog) {
					return;
				}
				const connectionId = String(connection.id);
				const connectionName = main_core.Text.decode(connection.name ?? '');
				let item = dialog.getItem({
					id: connectionId,
					entityId: CONNECTION_ENTITY_ID
				});
				if (item) {
					item.setTitle({
						text: connectionName,
						type: 'text'
					});
					if (item.isSelected()) {
						this.connectionSelector.removeTags();
						item.deselect();
						item.select();
					}
				} else {
					item = dialog.addItem({
						id: connectionId,
						title: connectionName,
						entityId: CONNECTION_ENTITY_ID,
						tabs: 'connections',
						link: `${CONNECTION_SLIDER}?sourceId=${connectionId}&closeAfterCreate=Y`,
						linkTitle: main_core.Loc.getMessage('DATASET_IMPORT_V2_CARD_CONNECTION_ABOUT'),
						avatar: connection.avatar ?? `/bitrix/images/biconnector/database-connections/${connection.type}.svg`,
						customData: {
							connectionType: connection.type ?? '',
							isSupportMapping: Boolean(connection.isSupportMapping ?? false)
						}
					});
					item.select();
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DATASET_IMPORT_V2_CONNECTION_CREATED_ARIA', {
						'#NAME#': connectionName
					}), 'polite');
				}
				dialog.hide();
			}
		},
		template: `
		<section
			class="biconnector-dataset-import-v2-connection-section"
			:class="{
				'biconnector-dataset-import-v2-connection-section--empty': showSelectors,
			}"
		>
			<header class="biconnector-dataset-import-v2-connection-section__header">
				<span class="biconnector-dataset-import-v2-connection-section__header-icon ui-icon-set --o-link-settings" aria-hidden="true"></span>
				<span
					class="biconnector-dataset-import-v2-connection-section__header-title ui-typography-text-md"
					role="heading"
					aria-level="2"
				>{{ headerTitle }}</span>
				<template v-if="showSummary && !showSelectors">
					<button
						type="button"
						class="biconnector-dataset-import-v2-connection-section__chip"
						@click="openConnectionSlider(selectedConnectionId)"
					>
						<span
							class="biconnector-dataset-import-v2-connection-section__chip-avatar"
							aria-hidden="true"
							:style="{ backgroundImage: 'url(' + selectedConnectionAvatar + ')' }"
						></span>
						<span class="biconnector-dataset-import-v2-connection-section__chip-name ui-typography-text-sm">{{ selectedConnectionName }}</span>
					</button>
					<span
						v-if="!isEditMode"
						class="biconnector-dataset-import-v2-connection-section__divider"
					></span>
					<button
						v-if="!isEditMode"
						ref="replaceButton"
						type="button"
						class="biconnector-dataset-import-v2-connection-section__replace ui-typography-text-sm"
						@click="onReplace"
					>{{ replaceLabel }}</button>
				</template>
			</header>

			<div
				v-show="showSelectors"
				class="biconnector-dataset-import-v2-connection-section__body"
			>
				<MascotVideo v-if="showSelectors" :playing="false" aria-hidden="true" />
				<p class="biconnector-dataset-import-v2-connection-section__empty-text ui-typography-text-sm">{{ emptyHint }}</p>
				<div class="biconnector-dataset-import-v2-connection-section__form">
					<label class="biconnector-dataset-import-v2-connection-section__field">
						<span class="biconnector-dataset-import-v2-connection-section__field-label ui-typography-text-sm">{{ connectionLabel }}</span>
						<div ref="connectionSelector" class="biconnector-dataset-import-v2-connection-section__selector"></div>
					</label>
					<label class="biconnector-dataset-import-v2-connection-section__field">
						<span class="biconnector-dataset-import-v2-connection-section__field-label ui-typography-text-sm">{{ tableLabel }}</span>
						<div
							ref="tableSelector"
							class="biconnector-dataset-import-v2-connection-section__selector"
							:inert="selectedConnectionId <= 0"
						></div>
					</label>
				</div>
				<button
					type="button"
					class="biconnector-dataset-import-v2-connection-section__continue"
					:disabled="!canContinue"
					@click="onContinue"
				>{{ actionLabel }}</button>
			</div>
		`
	};

	const FOCUS_COLUMN_EVENT = 'biconnector:dataset-import-v2:focus-column';
	const FOCUS_FIELD_EVENT = 'biconnector:dataset-import-v2:focus-field';
	const CONNECTION_LOAD_EVENT = 'biconnector:dataset-import-v2:connection-load';
	const CONNECTION_SECTION = '.biconnector-dataset-import-v2-connection-section';
	const SECTION_REPLACE_SELECTOR = `${CONNECTION_SECTION}__replace`;
	const SECTION_CHIP_SELECTOR = `${CONNECTION_SECTION}__chip`;
	function isFocusLost() {
		const active = document.activeElement;
		return active === null || active === document.body || active === document.documentElement;
	}
	const PreviewSection = {
		inject: ['sourceId'],
		data() {
			return {
				titleMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_TITLE'),
				emptyMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_EMPTY'),
				allHiddenMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_ALL_HIDDEN'),
				systemEmptyMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SYSTEM_EMPTY'),
				scrollNextHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SCROLL_NEXT'),
				scrollPrevHint: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SCROLL_PREV'),
				invalidFormatMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_INVALID_FORMAT'),
				invalidFormatBadge: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_INVALID_FORMAT_BADGE'),
				validatingMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_VALIDATING'),
				reloadingMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_RELOADING'),
				connectionLoadingMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_LOADING'),
				sourceEmptyMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_SOURCE_EMPTY'),
				retryMessage: main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_RETRY'),
				showScrollNext: false,
				showScrollPrev: false,
				highlight: {
					left: 0,
					top: 0,
					width: 0,
					height: 0
				}
			};
		},
		beforeUnmount() {
			this.stopAutoScroll();
			this.unbindColumnHints();
			window.removeEventListener('resize', this.onResize);
			main_core_events.EventEmitter.unsubscribe(FOCUS_COLUMN_EVENT, this.onFocusColumnEvent);
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['hasData', 'isSystem', 'activeFieldIndex', 'isValidating', 'isReloadingPreview', 'validationErrorsByField', 'validationErrorCellSet', 'validationErrors', 'previewState', 'connectionLoadErrorHtml']),
			showLoader() {
				return this.isValidating || this.isReloadingPreview;
			},
			loaderMessage() {
				return this.isReloadingPreview ? this.reloadingMessage : this.validatingMessage;
			},
			totalErrorCount() {
				return this.visibleColumns.reduce((sum, column) => sum + column.errorCount, 0);
			},
			hasErrors() {
				return this.totalErrorCount > 0;
			},
			fieldsSettings() {
				return this.$store.state.config.fieldsSettings;
			},
			previewRows() {
				return this.$store.state.previewData.rows;
			},
			visibleColumns() {
				const errorCounts = this.validationErrorsByField;
				const columns = [];
				this.fieldsSettings.forEach((field, index) => {
					if (field.visible) {
						columns.push({
							field,
							index,
							errorCount: errorCounts[index] ?? 0
						});
					}
				});
				return columns;
			},
			isTableShown() {
				return !['loading', 'error', 'empty'].includes(this.externalPreviewState) && this.hasData && this.visibleFields.length > 0;
			},
			columnHintsKey() {
				return this.visibleColumns.map(column => `${column.field.id || column.index}:${column.field.description ?? ''}`).join('\n');
			},
			visibleFields() {
				return this.visibleColumns.map(column => column.field);
			},
			previewEmptyMessage() {
				if (this.isSystem && !this.hasData) {
					return this.systemEmptyMessage;
				}
				if (this.hasData && this.visibleFields.length === 0) {
					return this.allHiddenMessage;
				}
				return this.emptyMessage;
			},
			isExternalConnection() {
				return this.sourceId !== 'csv' && this.sourceId !== 'system';
			},
			externalPreviewState() {
				return this.isExternalConnection ? this.previewState : null;
			},
			previewNoticeMessage() {
				if (this.hasData && (this.isSystem || this.isExternalConnection)) {
					return this.systemEmptyMessage;
				}
				return '';
			},
			activeVisibleColumnIndex() {
				const idx = this.activeFieldIndex;
				if (idx < 0) {
					return -1;
				}
				return this.visibleColumns.findIndex(column => column.index === idx);
			}
		},
		watch: {
			isReloadingPreview(isReloading, wasReloading) {
				if (isReloading && !wasReloading) {
					ui_a11y.LiveAnnouncer.announce(this.reloadingMessage, 'polite');
				}
			},
			externalPreviewState(state, previousState) {
				if (state === 'loading' && previousState !== 'loading') {
					this.announceConnectionLoading();
				}
				if (state === 'error') {
					this.$nextTick(() => this.announceLoadError());
				}
				if (previousState === 'loading' && state !== 'loading' && this.isRetryPending) {
					this.isRetryPending = false;
					this.$nextTick(() => this.restoreFocusAfterRetry());
				}
			},
			activeVisibleColumnIndex(value) {
				if (value < 0) {
					return;
				}
				this.$nextTick(() => {
					this.scrollColumnIntoView(value);
					this.updateHighlight();
				});
			},
			visibleColumns() {
				this.$nextTick(() => {
					this.updateScrollState();
					this.updateHighlight();
					this.renameColumnHints();
				});
			},
			columnHintsKey() {
				this.$nextTick(() => this.refreshHints());
			},
			isTableShown(isShown) {
				if (isShown) {
					this.$nextTick(() => this.refreshHints());
				}
			},
			previewRows() {
				this.$nextTick(() => {
					this.updateScrollState();
					this.updateHighlight();
				});
			}
		},
		mounted() {
			this.onResize = () => this.updateHighlight();
			window.addEventListener('resize', this.onResize);
			this.onFocusColumnEvent = event => {
				const data = event?.data ?? event;
				const fieldIndex = Array.isArray(data) ? data[0]?.index : data?.index;
				if (typeof fieldIndex !== 'number') {
					return;
				}
				const visibleIndex = this.visibleColumns.findIndex(column => column.index === fieldIndex);
				if (visibleIndex < 0) {
					return;
				}
				this.$nextTick(() => this.scrollColumnIntoView(visibleIndex));
			};
			main_core_events.EventEmitter.subscribe(FOCUS_COLUMN_EVENT, this.onFocusColumnEvent);
			if (this.externalPreviewState === 'loading') {
				this.announceConnectionLoading();
			}
			this.$nextTick(() => {
				this.updateScrollState();
				this.updateHighlight();
				this.refreshHints();
			});
		},
		methods: {
			refreshHints() {
				if (!this.$el || typeof this.$el.querySelectorAll !== 'function') {
					return;
				}
				this.$el.querySelectorAll('[data-hint-init]').forEach(node => {
					node.removeAttribute('data-hint-init');
				});
				ui_hint.Hint.init(this.$el);
				this.bindColumnHints();
			},
			bindColumnHints() {
				this.unbindColumnHints();
				const holders = this.$el.querySelectorAll('.biconnector-dataset-import-v2-preview__col-hint');
				this.columnHintUnbinds = [...holders].map(holder => {
					return bindFocusHint(holder, holder.dataset.hintOwner ?? '');
				});
			},
			renameColumnHints() {
				this.$el?.querySelectorAll?.('.biconnector-dataset-import-v2-preview__col-hint').forEach(holder => {
					nameFocusHint(holder, holder.dataset.hintOwner ?? '');
				});
			},
			unbindColumnHints() {
				this.columnHintUnbinds?.forEach(unbind => unbind());
				this.columnHintUnbinds = [];
			},
			getColumnErrorsLabel(count) {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_COLUMN_ERRORS_ARIA').replace('#COUNT#', count);
			},
			formatCell(value) {
				if (value === null || value === undefined) {
					return '';
				}
				return String(value);
			},
			cellHasError(rowIndex, fieldIndex) {
				return this.validationErrorCellSet.has(`${rowIndex}_${fieldIndex}`);
			},
			updateScrollState() {
				const scroll = this.$refs.scroll;
				if (!scroll) {
					this.showScrollNext = false;
					this.showScrollPrev = false;
					return;
				}
				this.showScrollPrev = scroll.scrollLeft > 4;
				this.showScrollNext = scroll.scrollWidth - scroll.clientWidth - scroll.scrollLeft > 4;
			},
			onScroll() {
				this.updateScrollState();
			},
			startAutoScroll(direction) {
				this.stopAutoScroll();
				const stepPx = 6;
				const tick = () => {
					const scroll = this.$refs.scroll;
					if (!scroll) {
						return;
					}
					scroll.scrollLeft += direction * stepPx;
					this.updateScrollState();
					const canContinue = direction > 0 ? this.showScrollNext : this.showScrollPrev;
					if (canContinue) {
						this.scrollRafId = requestAnimationFrame(tick);
					} else {
						this.scrollRafId = null;
					}
				};
				this.scrollRafId = requestAnimationFrame(tick);
			},
			stopAutoScroll() {
				if (this.scrollRafId) {
					cancelAnimationFrame(this.scrollRafId);
					this.scrollRafId = null;
				}
			},
			scrollColumnIntoView(visibleIndex) {
				const scroll = this.$refs.scroll;
				if (!scroll) {
					return;
				}
				const th = scroll.querySelectorAll('.biconnector-dataset-import-v2-preview__th')[visibleIndex];
				if (!th) {
					return;
				}
				const colLeft = th.offsetLeft;
				const colRight = colLeft + th.offsetWidth;
				const viewLeft = scroll.scrollLeft;
				const viewRight = viewLeft + scroll.clientWidth;
				let target = null;
				if (colLeft < viewLeft) {
					target = colLeft;
				} else if (colRight > viewRight) {
					target = colRight - scroll.clientWidth;
				}
				if (target !== null) {
					scroll.scrollTo({
						left: target,
						behavior: 'smooth'
					});
				}
			},
			onRetryClick() {
				this.isRetryPending = true;
				main_core_events.EventEmitter.emit(CONNECTION_LOAD_EVENT);
			},
			announceConnectionLoading() {
				ui_a11y.LiveAnnouncer.announce(this.connectionLoadingMessage, 'polite');
			},
			announceLoadError() {
				const text = this.$refs.loadErrorText?.textContent.trim() ?? '';
				if (text !== '') {
					ui_a11y.LiveAnnouncer.announce(text, 'polite');
				}
			},
			restoreFocusAfterRetry() {
				if (!isFocusLost()) {
					return;
				}

				const target = [this.$refs.retryButton, document.querySelector(SECTION_REPLACE_SELECTOR), document.querySelector(SECTION_CHIP_SELECTOR)].find(node => isFocusTarget(node));
				target?.focus();
			},
			onColumnClick(fieldIndex) {
				this.$store.commit('setActiveFieldIndex', fieldIndex);
				main_core_events.EventEmitter.emit(FOCUS_FIELD_EVENT, {
					index: fieldIndex
				});
			},
			onColumnButtonClick(fieldIndex, event) {
				this.$store.commit('setActiveFieldIndex', fieldIndex);
				main_core_events.EventEmitter.emit(FOCUS_FIELD_EVENT, {
					index: fieldIndex,
					focus: event.detail === 0
				});
			},
			getColumnTitle(field) {
				return field.name || field.originalName || '';
			},
			getColumnSetupLabel(field) {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_COLUMN_SETUP_ARIA', {
					'#NAME#': this.getColumnTitle(field)
				});
			},
			updateHighlight() {
				const visibleIndex = this.activeVisibleColumnIndex;
				if (visibleIndex < 0) {
					return;
				}
				const scroll = this.$refs.scroll;
				if (!scroll) {
					return;
				}
				const th = scroll.querySelectorAll('.biconnector-dataset-import-v2-preview__th')[visibleIndex];
				const table = scroll.querySelector('.biconnector-dataset-import-v2-preview__table');
				if (!th || !table) {
					return;
				}
				const next = {
					left: th.offsetLeft,
					top: table.offsetTop,
					width: th.offsetWidth,
					height: table.offsetHeight
				};
				if (next.left === this.highlight.left && next.top === this.highlight.top && next.width === this.highlight.width && next.height === this.highlight.height) {
					return;
				}
				this.highlight = next;
			}
		},
		template: `
		<section class="biconnector-dataset-import-v2-preview">
			<header class="biconnector-dataset-import-v2-preview__header">
				<span
					class="biconnector-dataset-import-v2-preview__icon ui-icon-set --o-graphs-diagram"
					aria-hidden="true"
				></span>
				<span
					class="biconnector-dataset-import-v2-preview__title ui-typography-text-md"
					role="heading"
					aria-level="2"
				>{{ titleMessage }}</span>
				<span
					v-if="hasErrors"
					class="biconnector-dataset-import-v2-preview__header-badge"
				>
					<span
						class="biconnector-dataset-import-v2-preview__header-badge-icon ui-icon-set --o-alert-accent"
						aria-hidden="true"
					></span>
					<span class="biconnector-dataset-import-v2-preview__header-badge-text ui-typography-text-sm">{{ invalidFormatBadge }}</span>
					<span class="biconnector-dataset-import-v2-preview__header-badge-count">{{ totalErrorCount }}</span>
				</span>
			</header>
			<div
				v-if="previewNoticeMessage"
				class="biconnector-dataset-import-v2-preview__subtitle ui-typography-text-sm"
			>{{ previewNoticeMessage }}</div>

			<div v-if="externalPreviewState === 'loading'" class="biconnector-dataset-import-v2-preview__empty">
				<div
					class="biconnector-dataset-import-v2-preview__loader-indicator biconnector-dataset-import-v2-preview__loader-indicator--inline"
				>
					<span class="biconnector-dataset-import-v2-preview__loader-spinner"></span>
					<span class="biconnector-dataset-import-v2-preview__loader-text ui-typography-text-sm">{{ connectionLoadingMessage }}</span>
				</div>
			</div>

			<div
				v-else-if="externalPreviewState === 'error'"
				class="biconnector-dataset-import-v2-preview__empty biconnector-dataset-import-v2-preview__empty--error"
				data-testid="dataset-import-preview-error"
			>
				<span class="biconnector-dataset-import-v2-preview__error-icon ui-icon-set --o-alert-accent" aria-hidden="true"></span>
				<span
					ref="loadErrorText"
					class="biconnector-dataset-import-v2-preview__error-text ui-typography-text-sm"
					v-html="connectionLoadErrorHtml"
				></span>
				<button
					ref="retryButton"
					type="button"
					class="biconnector-dataset-import-v2-preview__retry ui-typography-text-sm"
					data-testid="dataset-import-preview-retry-btn"
					@click="onRetryClick"
				>{{ retryMessage }}</button>
			</div>

			<div v-else-if="externalPreviewState === 'empty'" class="biconnector-dataset-import-v2-preview__empty">
				{{ sourceEmptyMessage }}
			</div>

			<div v-else-if="!hasData || visibleFields.length === 0" class="biconnector-dataset-import-v2-preview__empty">
				{{ previewEmptyMessage }}
			</div>

			<div v-else class="biconnector-dataset-import-v2-preview__scroll-wrapper">
				<template v-if="showLoader">
					<div class="biconnector-dataset-import-v2-preview__loader-bg"></div>
					<div class="biconnector-dataset-import-v2-preview__sticky-anchor">
						<div
							class="biconnector-dataset-import-v2-preview__loader-indicator"
						>
							<span class="biconnector-dataset-import-v2-preview__loader-spinner"></span>
							<span class="biconnector-dataset-import-v2-preview__loader-text ui-typography-text-sm">{{ loaderMessage }}</span>
						</div>
					</div>
				</template>
				<div
					v-if="showScrollPrev || showScrollNext"
					class="biconnector-dataset-import-v2-preview__sticky-anchor"
					aria-hidden="true"
				>
					<div
						v-if="showScrollPrev"
						class="biconnector-dataset-import-v2-preview__scroll-ear biconnector-dataset-import-v2-preview__scroll-ear--prev"
						:title="scrollPrevHint"
						@mouseenter="startAutoScroll(-1)"
						@mouseleave="stopAutoScroll"
					>
						<span class="ui-icon-set --chevron-left"></span>
					</div>
					<div
						v-if="showScrollNext"
						class="biconnector-dataset-import-v2-preview__scroll-ear biconnector-dataset-import-v2-preview__scroll-ear--next"
						:title="scrollNextHint"
						@mouseenter="startAutoScroll(1)"
						@mouseleave="stopAutoScroll"
					>
						<span class="ui-icon-set --chevron-right"></span>
					</div>
				</div>
				<div
					ref="scroll"
					class="biconnector-dataset-import-v2-preview__scroll"
					tabindex="0"
					role="region"
					:aria-label="titleMessage"
					@scroll="onScroll"
				>
					<div
						class="biconnector-dataset-import-v2-preview__column-highlight"
						:class="{ 'biconnector-dataset-import-v2-preview__column-highlight--visible': activeVisibleColumnIndex >= 0 }"
						:style="{ left: highlight.left + 'px', top: highlight.top + 'px', width: highlight.width + 'px', height: highlight.height + 'px' }"
					></div>
					<table class="biconnector-dataset-import-v2-preview__table">
						<thead>
							<tr class="biconnector-dataset-import-v2-preview__head-row">
								<th
									v-for="column in visibleColumns"
									:key="column.field.id || column.index"
									class="biconnector-dataset-import-v2-preview__th"
									@click="onColumnClick(column.index)"
								>
									<div class="biconnector-dataset-import-v2-preview__th-content">
										<button
											type="button"
											class="biconnector-dataset-import-v2-preview__col-name ui-typography-text-sm"
											:aria-label="getColumnSetupLabel(column.field)"
											@click.stop="onColumnButtonClick(column.index, $event)"
										>{{ column.field.name }}</button>
										<span
											v-if="column.errorCount > 0"
											class="biconnector-dataset-import-v2-preview__col-badge"
										>
											<span aria-hidden="true">{{ column.errorCount }}</span>
											<span
												class="biconnector-dataset-import-v2-preview__sr-only"
											>{{ getColumnErrorsLabel(column.errorCount) }}</span>
										</span>
										<span
											v-if="column.field.description"
											class="biconnector-dataset-import-v2-preview__col-hint"
											tabindex="0"
											role="button"
											:data-hint="column.field.description"
											:data-hint-owner="getColumnTitle(column.field)"
											data-hint-outline
										></span>
									</div>
								</th>
							</tr>
						</thead>
						<tbody>
							<tr
								v-for="(row, rowIndex) in previewRows"
								:key="rowIndex"
								class="biconnector-dataset-import-v2-preview__tr"
							>
								<td
									v-for="column in visibleColumns"
									:key="column.field.id || column.index"
									class="biconnector-dataset-import-v2-preview__td ui-typography-text-sm"
									:class="{ 'biconnector-dataset-import-v2-preview__td--error': cellHasError(rowIndex, column.index) }"
									:title="cellHasError(rowIndex, column.index) ? invalidFormatMessage : null"
									@click="onColumnClick(column.index)"
								>{{ formatCell(row[column.index]) }}<span
									v-if="cellHasError(rowIndex, column.index)"
									class="biconnector-dataset-import-v2-preview__sr-only"
								> {{ invalidFormatMessage }}</span></td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		</section>
	`
	};

	function showErrorPopup(error, title, fallbackHtml, focus) {
		const opener = focus?.opener ?? captureOpener();
		const fallback = focus?.fallback ?? (() => null);
		const safeTitle = title ?? main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE') ?? '';
		const messageHtml = biconnector_errorMessage.resolveErrorHtml(error, fallbackHtml ?? main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_ERROR'));
		const content = main_core.Tag.render`
		<div class="biconnector-dataset-import-v2-error-popup" data-testid="dataset-import-error-popup">
			<div class="biconnector-dataset-import-v2-error-popup__body">
				<div class="biconnector-dataset-import-v2-error-popup__mascot" aria-hidden="true"></div>
				<div class="biconnector-dataset-import-v2-error-popup__text">
					<h3 class="biconnector-dataset-import-v2-error-popup__title" id="biconnector-dataset-import-v2-error-popup-title">${main_core.Text.encode(safeTitle)}</h3>
					<div class="biconnector-dataset-import-v2-error-popup__description">${messageHtml}</div>
				</div>
			</div>
			<div class="biconnector-dataset-import-v2-error-popup__actions"></div>
		</div>
	`;
		const popup = new main_popup.Popup({
			id: 'biconnector-import-v2-save-error',
			content,
			className: 'biconnector-dataset-import-v2-error-popup',
			width: 400,
			padding: 0,
			autoHide: false,
			fixed: true,
			overlay: true,
			closeIcon: false,
			closeByEsc: true,
			cacheable: false,
			ariaLabelledBy: 'biconnector-dataset-import-v2-error-popup-title',
			focusTrap: {
				initialFocus: 'first-tabbable',
				restoreFocus: makeRestoreFocus(opener, fallback, () => popup.getPopupContainer())
			}
		});
		const closeButton = main_core.Tag.render`
		<button
			type="button"
			class="biconnector-dataset-import-v2-error-popup__close"
			aria-label="${main_core.Loc.getMessage('DATASET_IMPORT_V2_POPUP_CLOSE')}"
			data-testid="dataset-import-error-popup-close-btn"
		></button>
	`;
		const closeIcon = new ui_iconSet_api_core.Icon({
			icon: ui_iconSet_api_core.Outline.CROSS_L,
			size: 28
		}).render();
		closeIcon.setAttribute('aria-hidden', 'true');
		closeButton.append(closeIcon);
		closeButton.addEventListener('click', () => popup.close());
		content.prepend(closeButton);
		const okButtonOptions = {
			useAirDesign: true,
			text: main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_OK') ?? '',
			style: ui_buttons.AirButtonStyle.FILLED,
			size: ui_buttons.ButtonSize.LARGE,
			onclick: () => {
				popup.close();
				return {};
			}
		};
		const okButton = new ui_buttons.Button(okButtonOptions);
		okButton.render().dataset.testid = 'dataset-import-error-popup-ok-btn';
		content.querySelector('.biconnector-dataset-import-v2-error-popup__actions')?.append(okButton.render());
		popup.show();
	}

	const DEBOUNCE_MS$1 = 1500;
	const PREVIEW_ROWS_LIMIT = 300;
	const TRIGGER_MUTATIONS = new Set(['setFieldRowSettings', 'setFieldsSettings', 'setDataFormats', 'setFileProperties']);
	const FILE_UPLOADED_EVENT = 'biconnector:dataset-import-v2:file-uploaded';
	class ValidationController {
		store;
		sourceCode;
		unsubscribe = null;
		debounceTimer = null;
		currentRequestId = 0;
		isFirstAfterUpload = false;
		lastErrorCount = null;
		constructor(store, options) {
			this.store = store;
			this.sourceCode = options.sourceCode;
			this.onFileUploaded = this.onFileUploaded.bind(this);
		}
		attach() {
			main_core_events.EventEmitter.subscribe(FILE_UPLOADED_EVENT, this.onFileUploaded);
			this.unsubscribe = this.store.subscribe(mutation => {
				if (!TRIGGER_MUTATIONS.has(mutation.type)) {
					return;
				}
				if (mutation.type === 'setFieldRowSettings' && this.isDescriptionOnly(mutation.payload)) {
					return;
				}
				this.scheduleValidate();
			});
			this.scheduleValidate();
		}
		isDescriptionOnly(payload) {
			const settings = payload?.settings;
			if (!settings) {
				return false;
			}
			const keys = Object.keys(settings);
			return keys.length > 0 && keys.every(key => key === 'description');
		}
		onFileUploaded() {
			this.isFirstAfterUpload = true;
		}
		detach() {
			main_core_events.EventEmitter.unsubscribe(FILE_UPLOADED_EVENT, this.onFileUploaded);
			if (this.unsubscribe) {
				this.unsubscribe();
				this.unsubscribe = null;
			}
			if (this.debounceTimer !== null) {
				clearTimeout(this.debounceTimer);
				this.debounceTimer = null;
			}
		}
		cancelScheduled() {
			if (this.debounceTimer !== null) {
				clearTimeout(this.debounceTimer);
				this.debounceTimer = null;
			}
		}
		scheduleValidate() {
			this.cancelScheduled();
			this.debounceTimer = setTimeout(() => {
				this.debounceTimer = null;
				this.validate();
			}, DEBOUNCE_MS$1);
		}
		async validate() {
			const state = this.store.state.config;
			const hasFile = Boolean(state.fileProperties.fileToken) || state.datasetProperties.id > 0;
			if (this.sourceCode !== 'csv' || state.fieldsSettings.length === 0 || !hasFile) {
				this.store.commit('setValidationErrors', []);
				this.store.commit('setValidationLoading', false);
				return;
			}
			const requestId = ++this.currentRequestId;
			const requestFileToken = state.fileProperties.fileToken;
			this.store.commit('setValidationLoading', true);
			try {
				const response = await main_core.ajax.runAction('biconnector.externalsource.dataset.checkFile', {
					data: {
						type: this.sourceCode,
						rowsLimit: PREVIEW_ROWS_LIMIT,
						fields: {
							fileProperties: state.fileProperties,
							datasetProperties: state.datasetProperties,
							fieldsSettings: state.fieldsSettings,
							dataFormats: state.dataFormats
						}
					}
				});
				if (requestId !== this.currentRequestId || state.fileProperties.fileToken !== requestFileToken) {
					return;
				}
				const raw = response?.data?.checkFileErrors ?? {};
				const firstLineHeader = Boolean(state.fileProperties.firstLineHeader);
				const offset = firstLineHeader ? 2 : 1;
				const errors = [];
				Object.entries(raw).forEach(([line, errs]) => {
					const rowIndex = Number(line) - offset;
					(errs || []).forEach(e => {
						errors.push({
							rowIndex,
							fieldIndex: e?.customData?.field ?? -1,
							message: e?.message ?? ''
						});
					});
				});
				this.store.commit('setValidationErrors', errors);
				this.announceResult(errors);
			} catch {
				if (requestId === this.currentRequestId && state.fileProperties.fileToken === requestFileToken) {
					this.store.commit('setValidationErrors', []);
				}
			} finally {
				if (requestId === this.currentRequestId) {
					this.store.commit('setValidationLoading', false);
				}
			}
		}
		announceResult(errors) {
			const visibleIndexes = new Set();
			this.store.state.config.fieldsSettings.forEach((field, index) => {
				if (field.visible) {
					visibleIndexes.add(index);
				}
			});
			const count = errors.filter(error => visibleIndexes.has(error.fieldIndex)).length;
			const isAnnounced = this.isFirstAfterUpload || this.lastErrorCount !== null && count !== this.lastErrorCount;
			this.isFirstAfterUpload = false;
			this.lastErrorCount = count;
			if (!isAnnounced) {
				return;
			}
			const text = count > 0 ? (main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_VALIDATION_ERRORS_ARIA') ?? '').replace('#COUNT#', String(count)) : main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_VALIDATION_OK_ARIA');
			if (text) {
				ui_a11y.LiveAnnouncer.announce(text, 'polite');
			}
		}
	}

	const PARSING_SETTINGS_ERROR_CODES = new Set(['DIFFERENT_COUNT_FIELDS', 'EMPTY_DATA']);
	function isParsingSettingsError(error) {
		const errors = error?.errors ?? [];
		return errors.length > 0 && errors.every(({
			code
		}) => code && PARSING_SETTINGS_ERROR_CODES.has(code));
	}
	function requestDatasetView(store, sourceCode, options = {}) {
		const state = store.state.config;
		const datasetProperties = options.skipExistingSchemaCheck ? {
			...state.datasetProperties,
			id: 0
		} : state.datasetProperties;
		return main_core.ajax.runAction('biconnector.externalsource.dataset.view', {
			data: {
				type: sourceCode,
				fields: {
					fileProperties: state.fileProperties,
					datasetProperties,
					fieldsSettings: state.fieldsSettings,
					dataFormats: state.dataFormats
				}
			}
		});
	}
	function mapHeadersToFieldsSettings(headers, currentFields = []) {
		return headers.map((header, index) => {
			const currentField = currentFields[index];
			const isExistingField = (currentField?.id ?? 0) > 0;
			return {
				id: currentField?.id ?? 0,
				visible: true,
				type: isExistingField ? currentField.type : header.type,
				name: isExistingField ? currentField.name : header.name && header.name.length > 0 ? header.name : `FIELD_${index}`,
				originalName: header.externalCode,
				externalCode: header.externalCode,
				description: header.description ?? ''
			};
		});
	}
	function extractPreviewRows(response) {
		return response?.data?.data ?? [];
	}
	function hasPreviewSchemaMismatch(store, response) {
		return store.getters.isEditMode && (response?.data?.headers?.length ?? 0) !== store.state.config.fieldsSettings.length;
	}

	const STEP_FILE = 1;
	const STEP_PARSE = 2;
	const STEP_REPORT = 3;
	const STEP_3_HOLD_MS = 600;
	const MAX_FILE_SIZE = 60 * 1024 * 1024;
	const FILE_BROWSE_SELECTOR = '.biconnector-dataset-import-v2-file-section__browse';
	const FILE_REPLACE_SELECTOR = '.biconnector-dataset-import-v2-file-section__replace';
	const FILE_SECTION_SELECTOR = '.biconnector-dataset-import-v2-file-section';
	const PREVIEW_SECTION_SELECTOR = '.biconnector-dataset-import-v2-preview';
	const FORMATS_LINK_SELECTOR$1 = '.biconnector-dataset-import-v2-card[data-card-id="file-settings"]' + ' .biconnector-dataset-import-v2-card__header-link';
	class UploadController {
		store;
		sourceCode;
		uploader = null;
		currentUploadId = 0;
		unbindWindowFocus = null;
		constructor(store, options) {
			this.store = store;
			this.sourceCode = options.sourceCode;
		}
		destroy() {
			this.cancelPending();
			this.disposeUploader();
		}
		cancelPending() {
			this.currentUploadId++;
			this.stopWaitingWindowFocus();
		}
		async upload(file) {
			const uploadId = ++this.currentUploadId;
			this.stopWaitingWindowFocus();
			const focus = this.makeErrorFocus(captureOpener());
			this.announceReplacement();
			this.store.commit('setUploadStatus', {
				isUploading: true,
				step: STEP_FILE
			});
			try {
				const {
					token,
					name
				} = await this.runUpload(file);
				if (uploadId !== this.currentUploadId) {
					return;
				}
				this.store.commit('setFileProperties', {
					fileToken: token,
					fileName: name
				});
				const datasetName = this.store.state.config.datasetProperties.name;
				if (!datasetName || datasetName.length === 0) {
					const autoName = this.makeDatasetName(name);
					if (autoName) {
						this.store.commit('setDatasetProperties', {
							name: autoName
						});
					}
				}
				this.store.commit('setUploadStatus', {
					step: STEP_PARSE
				});
				const parsingProperties = this.getParsingProperties();
				let response;
				try {
					response = await requestDatasetView(this.store, this.sourceCode, {
						skipExistingSchemaCheck: true
					});
				} catch (error) {
					if (uploadId !== this.currentUploadId) {
						return;
					}
					if (!isParsingSettingsError(error) || !this.store.getters.isEditMode) {
						throw error;
					}
					if (this.areParsingPropertiesCurrent(parsingProperties)) {
						this.store.commit('setPreviewData', []);
						this.store.commit('setPreviewSchemaMismatch', false);
					}
					return;
				}
				if (uploadId !== this.currentUploadId || !this.areParsingPropertiesCurrent(parsingProperties)) {
					return;
				}
				this.store.commit('setUploadStatus', {
					step: STEP_REPORT
				});
				if (this.store.getters.isEditMode) {
					await this.applyEditResponse(response, parsingProperties, uploadId, focus);
				} else {
					this.applyResponse(response);
					main_core_events.EventEmitter.emit(FILE_UPLOADED_EVENT);
					await this.focusAfterUpload(uploadId);
				}
				await new Promise(resolve => setTimeout(resolve, STEP_3_HOLD_MS));
			} catch (error) {
				if (uploadId === this.currentUploadId) {
					showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_UPLOAD'), null, focus);
				}
			} finally {
				if (uploadId === this.currentUploadId) {
					this.store.commit('setUploadStatus', {
						isUploading: false,
						step: 0
					});
				}
			}
		}
		announceReplacement() {
			const {
				fileToken,
				fileName
			} = this.store.state.config.fileProperties;
			const hasFile = Boolean(fileToken) || Boolean(fileName) || this.store.getters.isEditMode;
			if (hasFile) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_SECTION_LOADING_1') ?? '', 'polite');
			}
		}
		async applyEditResponse(response, parsingProperties, uploadId, focus) {
			const hasMismatch = hasPreviewSchemaMismatch(this.store, response);
			this.store.commit('setPreviewSchemaMismatch', hasMismatch);
			this.store.commit('setPreviewData', hasMismatch ? [] : extractPreviewRows(response));
			if (hasMismatch) {
				await this.showSchemaMismatchError(parsingProperties, uploadId, focus);
				return;
			}
			main_core_events.EventEmitter.emit(FILE_UPLOADED_EVENT);
			await this.focusAfterUpload(uploadId);
		}
		async focusAfterUpload(uploadId) {
			await ui_vue3.nextTick();
			if (uploadId !== this.currentUploadId) {
				return;
			}
			this.moveFocusLeftToUpload();
			if (!document.hasFocus()) {
				this.waitWindowFocus(() => this.moveFocusLeftToUpload());
			}
		}
		moveFocusLeftToUpload() {
			if (!this.isFocusLeftToUpload()) {
				return;
			}
			const target = [FORMATS_LINK_SELECTOR$1, FILE_REPLACE_SELECTOR].map(selector => document.querySelector(selector)).find(node => isFocusTarget(node));
			target?.focus();
		}
		waitWindowFocus(callback) {
			this.stopWaitingWindowFocus();
			const onFocus = () => {
				this.stopWaitingWindowFocus();
				callback();
			};
			main_core.Event.bind(window, 'focus', onFocus);
			this.unbindWindowFocus = () => main_core.Event.unbind(window, 'focus', onFocus);
		}
		stopWaitingWindowFocus() {
			this.unbindWindowFocus?.();
			this.unbindWindowFocus = null;
		}
		isFocusLeftToUpload() {
			const active = document.activeElement;
			if (active === null || active === document.body || active === document.documentElement) {
				return true;
			}
			return active.closest(`${FILE_SECTION_SELECTOR}, ${PREVIEW_SECTION_SELECTOR}`) !== null;
		}
		async showSchemaMismatchError(parsingProperties, uploadId, focus) {
			try {
				await requestDatasetView(this.store, this.sourceCode);
			} catch (error) {
				if (uploadId === this.currentUploadId && this.areParsingPropertiesCurrent(parsingProperties)) {
					showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_UPLOAD'), null, focus);
				}
			}
		}
		makeErrorFocus(opener) {
			return {
				opener,
				fallback: () => document.querySelector(FILE_REPLACE_SELECTOR) ?? document.querySelector(FILE_BROWSE_SELECTOR)
			};
		}
		getParsingProperties() {
			const {
				fileToken,
				encoding,
				separator,
				firstLineHeader
			} = this.store.state.config.fileProperties;
			return {
				fileToken,
				encoding,
				separator,
				firstLineHeader
			};
		}
		areParsingPropertiesCurrent(properties) {
			const current = this.getParsingProperties();
			return Object.keys(properties).every(key => {
				const property = key;
				return properties[property] === current[property];
			});
		}
		async runUpload(file) {
			const {
				Uploader
			} = await main_core.Runtime.loadExtension('ui.uploader.core');
			this.disposeUploader();
			return new Promise((resolve, reject) => {
				const uploader = new Uploader({
					controller: 'biconnector.integration.ui.fileUploaderController.datasetUploaderController',
					controllerOptions: {},
					multiple: false,
					autoUpload: true,
					maxFileSize: MAX_FILE_SIZE,
					acceptedFileTypes: ['.csv'],
					events: {
						'File:onUploadComplete': () => {
							const f = uploader.getFiles()[0];
							if (f && (!f.isComplete || f.isComplete())) {
								resolve({
									token: f.getServerFileId(),
									name: f.getName()
								});
							}
						},
						'File:onError': event => {
							reject(this.normalizeError(event));
						},
						onError: event => {
							reject(this.normalizeError(event));
						}
					}
				});
				this.uploader = uploader;
				uploader.addFiles([file]);
			});
		}
		disposeUploader() {
			this.uploader?.destroy();
			this.uploader = null;
		}
		applyResponse(response) {
			const headers = response?.data?.headers ?? [];
			const currentFields = this.store.state.config.fieldsSettings;
			this.store.commit('setFieldsSettings', mapHeadersToFieldsSettings(headers, currentFields));
			this.store.commit('setPreviewData', extractPreviewRows(response));
		}
		normalizeError(event) {
			const data = event?.getData?.()?.[0];
			const message = data?.message || event?.message || main_core.Loc.getMessage('DATASET_IMPORT_V2_UPLOAD_ERROR') || '';
			return new Error(message);
		}
		makeDatasetName(fileName) {
			const base = String(fileName ?? '').replace(/\.[^./\\]+$/, '');
			const cleaned = base.replace(/[^A-Za-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
			if (cleaned.length === 0) {
				return '';
			}
			const prefixed = /^[A-Za-z]/.test(cleaned) ? cleaned : `D_${cleaned}`;
			return prefixed.slice(0, 30).toLowerCase();
		}
	}

	const LOAD_EVENT$1 = 'biconnector:dataset-import-v2:connection-load';
	const DataPanel = {
		inject: ['sourceId'],
		components: {
			FileSection,
			ConnectionSection,
			PreviewSection
		},
		data() {
			return {
				connectionReselect: false
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['hasFile', 'isSystem', 'isEditingForbidden', 'connectionEditing']),
			isCsv() {
				return this.sourceId === 'csv';
			},
			isExternalConnection() {
				return this.sourceId !== 'csv' && this.sourceId !== 'system';
			},
			showPreview() {
				if (this.isCsv) {
					return this.hasFile;
				}
				if (this.isExternalConnection) {
					return !this.connectionEditing;
				}
				return this.isSystem;
			}
		},
		mounted() {
			this.initialCsvState = {
				fileProperties: {
					...this.$store.state.config.fileProperties
				},
				dataFormats: {
					...this.$store.state.config.dataFormats
				},
				previewRows: this.$store.state.previewData.rows.map(row => [...row])
			};
			this.uploadController = new UploadController(this.$store, {
				sourceCode: this.sourceId
			});
			if (this.isCsv && takeCreateMoreByKeyboard()) {
				focusAfterSliderLoad(() => this.$refs.fileSection?.focusBrowse());
			}
		},
		beforeUnmount() {
			this.uploadController?.destroy();
			this.uploadController = null;
		},
		methods: {
			onConnectionContinue() {
				this.connectionReselect = false;
				this.$store.commit('setConnectionEditing', false);
				main_core_events.EventEmitter.emit(LOAD_EVENT$1, {});
			},
			onConnectionReplace() {
				this.connectionReselect = true;
				this.$store.commit('setConnectionEditing', true);
				this.$store.commit('setFieldsSettings', []);
				this.$store.commit('setPreviewData', []);
			},
			onPickFile(file) {
				if (!this.uploadController || this.isEditingForbidden) {
					return;
				}
				this.uploadController.upload(file);
			},
			onRemoveFile() {
				this.uploadController?.cancelPending();
				this.$store.commit('setUploadStatus', {
					isUploading: false,
					step: 0
				});
				this.$store.commit('setValidationLoading', false);
				if (this.$store.getters.isEditMode && this.initialCsvState) {
					this.$store.commit('setFileProperties', {
						...this.initialCsvState.fileProperties
					});
					this.$store.commit('setDataFormats', {
						...this.initialCsvState.dataFormats
					});
					this.$store.commit('setPreviewData', this.initialCsvState.previewRows.map(row => [...row]));
					this.$store.commit('setPreviewSchemaMismatch', false);
					this.$store.commit('setValidationErrors', []);
					return;
				}
				this.$store.commit('setFileProperties', {
					fileName: '',
					fileToken: ''
				});
				this.$store.commit('setFieldsSettings', []);
				this.$store.commit('setPreviewData', []);
			}
		},
		template: `
		<section class="biconnector-dataset-import-v2__data-panel">
			<FileSection
				v-if="isCsv"
				ref="fileSection"
				@pick-file="onPickFile"
				@remove-file="onRemoveFile"
			/>
			<ConnectionSection
				v-if="isExternalConnection"
				:is-editing="connectionEditing"
				:is-reselect="connectionReselect"
				@continue="onConnectionContinue"
				@replace="onConnectionReplace"
			/>
			<PreviewSection v-if="showPreview" />
		</section>
	`
	};

	class Analytics {
		sourceCode;
		constructor(sourceCode) {
			this.sourceCode = sourceCode;
		}
		send(params) {
			if (!this.sourceCode) {
				return;
			}
			ui_analytics.sendData({
				tool: 'BI_Builder',
				c_section: 'BI_Builder',
				category: this.sourceCode.toUpperCase(),
				...params
			});
		}
	}

	const SAVE_EVENT$1 = 'biconnector:dataset-import-v2:save';
	const DATASET_SAVED_MESSAGE = 'BIConnector.dataset-import:onDatasetCreated';
	const MAX_DISPLAYED_ERRORS = 200;
	const ERRORS_HELP_ARTICLE = '23779844';
	const SAVE_BUTTON_SELECTOR$1 = '.biconnector-dataset-import-v2-save-btn';
	const EXPORT_FILE_BUTTON_SELECTOR = '.biconnector-dataset-import-v2-export-file-btn';
	const REPLACE_FILE_BUTTON_SELECTOR = '.biconnector-dataset-import-v2-file-section__replace';
	const SLIDER_CLOSE_COMPLETE_EVENT = 'SidePanel.Slider:onCloseComplete';
	function findButton(selector) {
		return () => document.querySelector(selector);
	}
	const STEP_BY_MUTATION = {
		setFileProperties: 'step_1',
		setDatasetProperties: 'step_2',
		setFieldRowSettings: 'step_3',
		setFieldsSettings: 'step_3',
		toggleRowVisibility: 'step_3',
		setAllRowsVisible: 'step_3',
		setAllRowsInvisible: 'step_3',
		setDataFormats: 'step_3'
	};
	class SaveController {
		store;
		sourceCode;
		isSupersetReady;
		analytics;
		isChanged = false;
		isSaved = false;
		isSaveAnnounced = false;
		isConfirmedClose = false;
		lastReportedStep = '';
		ignoreFileErrors = false;
		fileErrorsPopup = null;
		reportDownloadLink = null;
		isLogRequestPending = false;
		mutationUnsubscribe = null;
		sliderCloseHandler = null;
		helperCloseUnsubscribe = null;
		constructor(store, options) {
			this.store = store;
			this.sourceCode = options.sourceCode;
			this.isSupersetReady = Boolean(options.isSupersetReady);
			this.analytics = new Analytics(this.sourceCode);
		}
		attach() {
			this.mutationUnsubscribe = this.store.subscribe(mutation => {
				if (mutation.type === 'setSectionsConfig' || mutation.type === 'resetSectionsConfig') {
					return;
				}
				this.isChanged = true;
				this.resetErrorLog();
				this.reportStepChange(mutation.type);
			});
			const slider = main_sidepanel.SidePanel?.Instance?.getTopSlider?.();
			if (slider) {
				this.sliderCloseHandler = event => {
					this.onSliderClose(event.getData()?.[0] ?? {});
				};
				main_core_events.EventEmitter.subscribe(slider, 'SidePanel.Slider:onClose', this.sliderCloseHandler);
			}
		}
		detach() {
			if (this.mutationUnsubscribe) {
				this.mutationUnsubscribe();
				this.mutationUnsubscribe = null;
			}
			const slider = main_sidepanel.SidePanel?.Instance?.getTopSlider?.();
			if (slider && this.sliderCloseHandler) {
				main_core_events.EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onClose', this.sliderCloseHandler);
				this.sliderCloseHandler = null;
			}
			this.closeFileErrorsPopup();
			this.resetErrorLog();
		}
		resetErrorLog() {
			if (this.reportDownloadLink) {
				window.URL.revokeObjectURL(this.reportDownloadLink);
				this.reportDownloadLink = null;
			}
		}
		canSave() {
			return this.getSaveBlockReason() === null;
		}
		getSaveBlockReason() {
			const state = this.store.state.config;
			const hasConnectionSource = Boolean(state.connectionProperties?.connectionId && state.connectionProperties?.tableName);
			if (!state.fileProperties.fileToken && !state.datasetProperties.id && !hasConnectionSource) {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_BLOCKED_NO_FILE') ?? '';
			}
			if (this.store.state.ui.connectionLoad.status === 'loading') {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_PREVIEW_LOADING') ?? '';
			}
			if (state.fieldsSettings.length === 0) {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_BLOCKED_NO_FIELDS') ?? '';
			}
			if (state.fieldsSettings.every(row => !row.visible)) {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_BLOCKED_NO_VISIBLE_FIELDS') ?? '';
			}
			if (!state.datasetProperties.name || state.datasetProperties.name.length === 0) {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_BLOCKED_NO_NAME_MSGVER_1') ?? '';
			}
			if (this.isTableGroupRequired() && state.tableGroupIds.length === 0) {
				return main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_BLOCKED_NO_TABLE_GROUPS') ?? '';
			}
			return null;
		}
		isTableGroupRequired() {
			return !this.store.getters.isReadOnly;
		}
		async checkFile() {
			const state = this.store.state.config;
			try {
				const response = await main_core.ajax.runAction('biconnector.externalsource.dataset.checkFile', {
					data: {
						type: this.sourceCode,
						fields: {
							fileProperties: state.fileProperties,
							datasetProperties: state.datasetProperties,
							fieldsSettings: state.fieldsSettings,
							dataFormats: state.dataFormats
						}
					}
				});
				const errors = this.normalizeCheckErrors(response.data?.checkFileErrors);
				if (errors.length === 0) {
					this.showInfoPopup(main_core.Loc.getMessage('DATASET_IMPORT_V2_CHECK_OK_TITLE') ?? '', main_core.Loc.getMessage('DATASET_IMPORT_V2_CHECK_OK_TEXT') ?? '');
				} else {
					this.showCheckErrorsPopup(errors);
				}
			} catch (error) {
				showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_CHECK'));
			}
		}
		async exportFile(opener = captureOpener()) {
			const datasetId = this.store.state.config.datasetProperties.id;
			const title = this.store.state.config.datasetProperties.name || 'dataset';
			if (!datasetId) {
				return;
			}
			try {
				await biconnector_fileExport.FileExport.getInstance().download({
					id: datasetId,
					title
				});
			} catch (error) {
				showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_EXPORT'), null, {
					opener,
					fallback: findButton(EXPORT_FILE_BUTTON_SELECTOR)
				});
			}
		}
		async save(opener = captureOpener()) {
			if (this.isSaved) {
				return;
			}
			const blockReason = this.getSaveBlockReason();
			if (blockReason !== null) {
				this.notify(blockReason);
				return;
			}
			const ignoreFileErrors = this.ignoreFileErrors;
			this.ignoreFileErrors = false;
			if (this.sourceCode === 'csv' && this.store.state.config.fileProperties.fileToken && !ignoreFileErrors) {
				const fileErrors = await this.collectFileErrors(opener);
				if (fileErrors === null) {
					return;
				}
				if (fileErrors.length > 0) {
					this.showFileErrorsPopup(fileErrors, opener);
					return;
				}
			}
			const isEditMode = this.store.getters.isEditMode;
			const action = isEditMode ? 'biconnector.externalsource.dataset.update' : 'biconnector.externalsource.dataset.add';
			const payload = {
				fileProperties: this.store.state.config.fileProperties,
				datasetProperties: this.store.state.config.datasetProperties,
				fieldsSettings: this.store.state.config.fieldsSettings,
				dataFormats: this.store.state.config.dataFormats
			};
			const connection = this.store.state.config.connectionProperties;
			if (connection) {
				payload.connectionSettings = connection;
			}
			const sourceType = connection?.connectionType || this.sourceCode;
			const data = {
				type: sourceType,
				fields: payload
			};
			if (isEditMode) {
				data.id = this.store.state.config.datasetProperties.id;
			} else if (this.store.state.config.tableGroupIds.length > 0) {
				data.tableGroupIds = [...this.store.state.config.tableGroupIds];
			}
			try {
				const response = await main_core.ajax.runAction(action, {
					data
				});
				this.isSaved = true;
				this.isChanged = false;
				this.isConfirmedClose = true;
				this.analytics.send({
					event: isEditMode ? 'edit_end' : 'creation_end',
					status: 'success',
					p1: `datasetName_${(this.store.state.config.datasetProperties.name || '').replaceAll('_', '')}`
				});
				if (isEditMode) {
					this.closeAfterSave();
					return;
				}
				const datasetId = Number(response?.data?.id ?? this.store.state.config.datasetProperties.id);
				const title = response?.data?.name || this.store.state.config.datasetProperties.name || '';
				const fileName = this.store.state.config.fileProperties.fileName ?? '';
				this.showSuccessPopup(datasetId, title, fileName);
			} catch (error) {
				this.analytics.send({
					event: isEditMode ? 'edit_end' : 'creation_end',
					status: 'error'
				});
				showErrorPopup(error, isEditMode ? main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_EDIT') : undefined, null, {
					opener,
					fallback: findButton(SAVE_BUTTON_SELECTOR$1)
				});
			}
		}
		notify(message) {
			const center = window.BX?.UI?.Notification?.Center;
			if (center) {
				center.notify({
					content: message
				});
			}
		}
		reportStepChange(mutationType) {
			const step = STEP_BY_MUTATION[mutationType];
			if (!step || step === this.lastReportedStep) {
				return;
			}
			this.lastReportedStep = step;
			const isEditMode = this.store.getters.isEditMode;
			const params = {
				event: isEditMode ? 'edit_start' : 'creation_start',
				c_element: step
			};
			if (isEditMode) {
				const name = this.store.state.config.datasetProperties.name || '';
				params.p1 = `datasetName_${name.replaceAll('_', '')}`;
			}
			this.analytics.send(params);
		}
		onSliderClose(event) {
			if (this.isSaved) {
				this.announceSaved();
				return;
			}
			if (this.isConfirmedClose || this.store.getters.isEditMode) {
				return;
			}
			const fileName = this.store.state.config.fileProperties.fileName || '';
			if (!fileName) {
				this.analytics.send({
					event: this.store.getters.isEditMode ? 'edit_end' : 'creation_end',
					status: 'error'
				});
				return;
			}
			const opener = captureOpener();
			event.denyAction?.();
			showDeleteFileConfirm({
				fileName,
				opener,
				fallback: findButton(REPLACE_FILE_BUTTON_SELECTOR),
				confirmTarget: false,
				onConfirm: () => {
					this.isConfirmedClose = true;
					this.isChanged = false;
					this.analytics.send({
						event: this.store.getters.isEditMode ? 'edit_end' : 'creation_end',
						status: 'error'
					});
					this.closeSlider();
				}
			});
		}
		announceSaved() {
			if (!this.isSaved || this.isSaveAnnounced) {
				return;
			}
			this.isSaveAnnounced = true;
			main_sidepanel.SidePanel?.Instance?.postMessage(window, DATASET_SAVED_MESSAGE, {});
		}
		closeAfterSave() {
			this.announceSaved();
			this.closeSlider();
		}
		reloadPage() {
			window.location.reload();
		}
		closeSlider() {
			const slider = main_sidepanel.SidePanel?.Instance?.getTopSlider?.();
			if (slider) {
				slider.close();
			}
		}
		normalizeCheckErrors(raw) {
			if (!raw || typeof raw !== 'object') {
				return [];
			}
			const fields = this.store.state.config.fieldsSettings;
			const result = [];
			Object.entries(raw).forEach(([lineNumber, errs]) => {
				(errs || []).forEach(e => {
					const fieldIdx = e?.customData?.field ?? -1;
					result.push({
						lineNumber: String(e?.customData?.line ?? lineNumber),
						columnName: fields[fieldIdx]?.name ?? '',
						errorMessage: e?.message ?? '',
						value: e?.customData?.value ?? ''
					});
				});
			});
			return result;
		}
		async collectFileErrors(opener) {
			const state = this.store.state.config;
			try {
				const response = await main_core.ajax.runAction('biconnector.externalsource.dataset.checkFile', {
					data: {
						type: this.sourceCode,
						fields: {
							fileProperties: state.fileProperties,
							datasetProperties: state.datasetProperties,
							fieldsSettings: state.fieldsSettings,
							dataFormats: state.dataFormats
						}
					}
				});
				return this.normalizeCheckErrors(response.data?.checkFileErrors);
			} catch (error) {
				showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_CHECK'), null, {
					opener,
					fallback: findButton(SAVE_BUTTON_SELECTOR$1)
				});
				return null;
			}
		}
		continueSaveIgnoringErrors() {
			this.ignoreFileErrors = true;
			this.closeFileErrorsPopup();
			main_core_events.EventEmitter.emit(SAVE_EVENT$1, {});
		}
		closeFileErrorsPopup() {
			if (this.fileErrorsPopup) {
				this.fileErrorsPopup.destroy();
				this.fileErrorsPopup = null;
			}
		}
		downloadErrorLog(button) {
			if (this.reportDownloadLink) {
				this.triggerLogDownload();
				return;
			}
			if (this.isLogRequestPending) {
				return;
			}
			this.setLogButtonWaiting(button, true);
			const state = this.store.state.config;
			main_core.ajax.runAction('biconnector.externalsource.dataset.logErrorsIntoFile', {
				data: {
					type: this.sourceCode,
					fields: state
				}
			}).then(response => {
				this.setLogButtonWaiting(button, false);
				const blob = new Blob([response?.data ?? ''], {
					type: 'text/html'
				});
				this.reportDownloadLink = window.URL.createObjectURL(blob);
				this.triggerLogDownload();
			}).catch(error => {
				this.setLogButtonWaiting(button, false);
				showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_EXPORT'), null, {
					opener: button.render()
				});
			});
		}
		setLogButtonWaiting(button, isWaiting) {
			this.isLogRequestPending = isWaiting;
			button.setState(isWaiting ? ui_buttons.ButtonState.WAITING : null);
			if (isWaiting) {
				button.render().setAttribute('aria-disabled', 'true');
			} else {
				button.render().removeAttribute('aria-disabled');
			}
		}
		showErrorsHelp(link) {
			const helper = window.top?.BX?.Helper;
			if (!helper) {
				return;
			}
			this.focusLinkAfterHelper(link);
			helper.show(`redirect=detail&code=${ERRORS_HELP_ARTICLE}`);
		}
		focusLinkAfterHelper(link) {
			const emitter = window.top?.BX?.Event?.EventEmitter;
			if (!emitter) {
				return;
			}
			this.helperCloseUnsubscribe?.();
			const onCloseComplete = () => {
				this.helperCloseUnsubscribe?.();
				const active = document.activeElement;
				const isFocusLost = active === null || active === document.body || active === document.documentElement;
				if (isFocusLost && link.isConnected) {
					link.focus();
				}
			};
			emitter.subscribe(emitter.GLOBAL_TARGET, SLIDER_CLOSE_COMPLETE_EVENT, onCloseComplete);
			this.helperCloseUnsubscribe = () => {
				emitter.unsubscribe(emitter.GLOBAL_TARGET, SLIDER_CLOSE_COMPLETE_EVENT, onCloseComplete);
				this.helperCloseUnsubscribe = null;
			};
		}
		triggerLogDownload() {
			if (!this.reportDownloadLink) {
				return;
			}
			const link = document.createElement('a');
			link.href = this.reportDownloadLink;
			link.download = `${this.store.state.config.datasetProperties.name || 'csv_table'}_errors.html`;
			document.body.appendChild(link);
			link.click();
			link.remove();
		}
		renderFileErrorsContent(errors) {
			const displayed = errors.slice(0, MAX_DISPLAYED_ERRORS);
			const countText = errors.length > MAX_DISPLAYED_ERRORS ? `${MAX_DISPLAYED_ERRORS}+` : String(errors.length);
			const title = (main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_TITLE') ?? '').replace('#COUNT#', countText);
			const content = main_core.Tag.render`
			<div class="biconnector-dataset-import-v2-file-errors" data-testid="dataset-import-file-errors-popup">
				<div class="biconnector-dataset-import-v2-file-errors__header">
					<div class="biconnector-dataset-import-v2-file-errors__graphic" aria-hidden="true"></div>
					<div class="biconnector-dataset-import-v2-file-errors__header-body">
						<h3 class="biconnector-dataset-import-v2-file-errors__title" id="biconnector-dataset-import-v2-file-errors-title">${title}</h3>
						<div class="biconnector-dataset-import-v2-file-errors__description">
							<span class="biconnector-dataset-import-v2-file-errors__description-text">${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_DESCRIPTION')}</span>
							<a
								class="biconnector-dataset-import-v2-file-errors__more"
								href="#"
								aria-label="${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_MORE_LABEL')}"
								data-testid="dataset-import-file-errors-help-link"
							>${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_MORE')}</a>
						</div>
					</div>
				</div>
				<div class="biconnector-dataset-import-v2-file-errors__table" data-testid="dataset-import-file-errors-table">
					<div
						class="biconnector-dataset-import-v2-file-errors__scroll"
						role="table"
						aria-label="${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_TABLE_LABEL')}"
					>
						<div class="biconnector-dataset-import-v2-file-errors__row biconnector-dataset-import-v2-file-errors__row--head" role="row">
							<div class="biconnector-dataset-import-v2-file-errors__cell biconnector-dataset-import-v2-file-errors__cell--head" role="columnheader">
								<span class="biconnector-dataset-import-v2-file-errors__cell-text">${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_COL_PROBLEM')}</span>
							</div>
							<div class="biconnector-dataset-import-v2-file-errors__cell biconnector-dataset-import-v2-file-errors__cell--head" role="columnheader">
								<span class="biconnector-dataset-import-v2-file-errors__cell-text">${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_COL_VALUE')}</span>
							</div>
							<div class="biconnector-dataset-import-v2-file-errors__cell biconnector-dataset-import-v2-file-errors__cell--head" role="columnheader">
								<span class="biconnector-dataset-import-v2-file-errors__cell-text">${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_COL_ROW')}</span>
							</div>
							<div class="biconnector-dataset-import-v2-file-errors__cell biconnector-dataset-import-v2-file-errors__cell--head" role="columnheader">
								<span class="biconnector-dataset-import-v2-file-errors__cell-text">${main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_COL_COLUMN')}</span>
							</div>
						</div>
						<div class="biconnector-dataset-import-v2-file-errors__tbody" role="rowgroup"></div>
					</div>
				</div>
				<div class="biconnector-dataset-import-v2-file-errors__actions"></div>
			</div>
		`;
			const tbody = content.querySelector('.biconnector-dataset-import-v2-file-errors__tbody');
			displayed.forEach(error => {
				tbody?.appendChild(main_core.Tag.render`
				<div class="biconnector-dataset-import-v2-file-errors__row" role="row">
					<div class="biconnector-dataset-import-v2-file-errors__cell" role="cell">
						<span class="biconnector-dataset-import-v2-file-errors__cell-text">${main_core.Text.encode(error.errorMessage)}</span>
					</div>
					<div class="biconnector-dataset-import-v2-file-errors__cell biconnector-dataset-import-v2-file-errors__cell--value" role="cell">
						<span class="biconnector-dataset-import-v2-file-errors__cell-text">${error.value ? main_core.Text.encode(error.value) : '—'}</span>
					</div>
					<div class="biconnector-dataset-import-v2-file-errors__cell biconnector-dataset-import-v2-file-errors__cell--muted" role="cell">
						<span class="biconnector-dataset-import-v2-file-errors__cell-text">${main_core.Text.encode(error.lineNumber)}</span>
					</div>
					<div class="biconnector-dataset-import-v2-file-errors__cell biconnector-dataset-import-v2-file-errors__cell--muted" role="cell">
						<span class="biconnector-dataset-import-v2-file-errors__cell-text" title="${main_core.Text.encode(error.columnName)}">${main_core.Text.encode(error.columnName)}</span>
					</div>
				</div>
			`);
			});
			const moreLink = content.querySelector('.biconnector-dataset-import-v2-file-errors__more');
			if (moreLink) {
				main_core.Event.bind(moreLink, 'click', event => {
					event.preventDefault();
					this.showErrorsHelp(moreLink);
				});
			}
			return content;
		}
		renderFileErrorsCloseButton() {
			const closeButton = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-dataset-import-v2-file-errors__close"
				aria-label="${main_core.Loc.getMessage('DATASET_IMPORT_V2_POPUP_CLOSE')}"
				data-testid="dataset-import-file-errors-close-btn"
			></button>
		`;
			const closeIcon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CROSS_L,
				size: 28
			}).render();
			closeIcon.setAttribute('aria-hidden', 'true');
			closeButton.append(closeIcon);
			closeButton.addEventListener('click', () => this.closeFileErrorsPopup());
			return closeButton;
		}
		showFileErrorsPopup(errors, opener) {
			this.closeFileErrorsPopup();
			const content = this.renderFileErrorsContent(errors);
			const closeButton = this.renderFileErrorsCloseButton();
			content.querySelector('.biconnector-dataset-import-v2-file-errors__header')?.append(closeButton);
			const downloadButtonOptions = {
				useAirDesign: true,
				text: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_DOWNLOAD') ?? '',
				style: ui_buttons.AirButtonStyle.PLAIN,
				size: ui_buttons.ButtonSize.LARGE,
				onclick: () => {
					this.downloadErrorLog(downloadButton);
					return {};
				}
			};
			const downloadButton = new ui_buttons.Button(downloadButtonOptions);
			downloadButton.render().dataset.testid = 'dataset-import-file-errors-download-btn';
			const continueButtonOptions = {
				useAirDesign: true,
				text: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_CONTINUE') ?? '',
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.LARGE,
				onclick: () => {
					this.continueSaveIgnoringErrors();
					return {};
				}
			};
			const continueButton = new ui_buttons.Button(continueButtonOptions);
			continueButton.render().dataset.testid = 'dataset-import-file-errors-continue-btn';
			const stopButtonOptions = {
				useAirDesign: true,
				text: main_core.Loc.getMessage('DATASET_IMPORT_V2_FILE_ERRORS_STOP') ?? '',
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.LARGE,
				onclick: () => {
					this.closeFileErrorsPopup();
					return {};
				}
			};
			const stopButton = new ui_buttons.Button(stopButtonOptions);
			stopButton.render().dataset.testid = 'dataset-import-file-errors-stop-btn';
			const actions = content.querySelector('.biconnector-dataset-import-v2-file-errors__actions');
			actions?.append(downloadButton.render(), continueButton.render(), stopButton.render());
			const popup = new main_popup.Popup({
				id: 'biconnector-import-v2-file-errors',
				content,
				className: 'biconnector-dataset-import-v2-file-errors-popup',
				width: 1072,
				padding: 0,
				autoHide: false,
				fixed: true,
				overlay: true,
				closeIcon: false,
				closeByEsc: true,
				cacheable: false,
				ariaLabelledBy: 'biconnector-dataset-import-v2-file-errors-title',
				focusTrap: {
					initialFocus: 'first-tabbable',
					restoreFocus: makeRestoreFocus(opener, findButton(SAVE_BUTTON_SELECTOR$1), () => popup.getPopupContainer())
				},
				events: {
					onPopupClose: () => {
						this.fileErrorsPopup = null;
					}
				}
			});
			this.fileErrorsPopup = popup;
			popup.show();
		}
		getSuccessDescription(fileName) {
			const {
				connectionProperties,
				fileProperties
			} = this.store.state.config;
			const tableName = connectionProperties?.tableName ?? '';
			if (tableName && !fileProperties.fileToken) {
				return (main_core.Loc.getMessage('DATASET_IMPORT_V2_SUCCESS_DESCRIPTION_SOURCE') ?? '').replace('#TABLE_NAME#', main_core.Text.encode(tableName));
			}
			return (main_core.Loc.getMessage('DATASET_IMPORT_V2_SUCCESS_DESCRIPTION') ?? '').replace('#FILE_NAME#', main_core.Text.encode(fileName));
		}
		showSuccessPopup(datasetId, title, fileName) {
			const header = main_core.Loc.getMessage('DATASET_IMPORT_V2_SUCCESS_TITLE', {
				'#NAME#': main_core.Text.encode(title)
			}) ?? '';
			const description = this.getSuccessDescription(fileName);
			const titleId = 'biconnector-dataset-import-v2-success-title';
			const content = main_core.Tag.render`
			<div class="biconnector-dataset-import-v2-success">
				<div class="biconnector-dataset-import-v2-success__body">
					<div class="biconnector-dataset-import-v2-success__mascot" aria-hidden="true"></div>
					<div class="biconnector-dataset-import-v2-success__text">
						<h3 class="biconnector-dataset-import-v2-success__title" id="${titleId}">${header}</h3>
						<div class="biconnector-dataset-import-v2-success__description">${description}</div>
					</div>
				</div>
				<div class="biconnector-dataset-import-v2-success__actions"></div>
			</div>
		`;
			const actions = content.querySelector('.biconnector-dataset-import-v2-success__actions');
			const closeButton = this.renderSuccessCloseButton();
			content.prepend(closeButton);
			const popup = new main_popup.Popup({
				id: 'biconnector-import-v2-success',
				content,
				className: 'biconnector-dataset-import-v2-success-popup',
				cacheable: false,
				width: 400,
				padding: 0,
				autoHide: false,
				fixed: true,
				overlay: true,
				closeIcon: false,
				closeByEsc: true,
				ariaLabelledBy: titleId,
				focusTrap: {
					initialFocus: () => closeButton,
					restoreFocus: false
				},
				events: {
					onPopupClose: () => this.closeAfterSave()
				}
			});
			main_core.Event.bind(closeButton, 'click', () => popup.close());
			main_core.Event.bind(popup.getPopupContainer(), 'keydown', event => {
				if (event.key === 'Escape' && popup.isShown()) {
					event.stopPropagation();
					popup.close();
				}
			});
			const createMoreBtn = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-dataset-import-v2-success__btn biconnector-dataset-import-v2-success__btn--secondary"
			>
				${main_core.Loc.getMessage('DATASET_IMPORT_V2_SUCCESS_CREATE_MORE')}
			</button>
		`;
			main_core.Event.bind(createMoreBtn, 'click', event => {
				if (event.detail === 0) {
					rememberCreateMoreByKeyboard();
				}
				this.announceSaved();
				this.reloadPage();
			});
			actions?.append(createMoreBtn);
			if (this.isSupersetReady) {
				const createDatasetBtn = this.renderCreateDatasetButton(datasetId, popup);
				actions?.append(createDatasetBtn);
			}
			popup.show();
		}
		renderSuccessCloseButton() {
			const closeButton = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-dataset-import-v2-success__close"
				aria-label="${main_core.Loc.getMessage('DATASET_IMPORT_V2_POPUP_CLOSE')}"
			></button>
		`;
			const closeIcon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CROSS_L,
				size: 28
			}).render();
			closeIcon.setAttribute('aria-hidden', 'true');
			closeButton.append(closeIcon);
			return closeButton;
		}
		renderCreateDatasetButton(datasetId, popup) {
			const createDatasetBtn = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-dataset-import-v2-success__btn biconnector-dataset-import-v2-success__btn--primary"
			>
				${main_core.Loc.getMessage('DATASET_IMPORT_V2_SUCCESS_CREATE_DATASET')}
			</button>
		`;
			let isCreatingDataset = false;
			main_core.Event.bind(createDatasetBtn, 'click', () => {
				if (isCreatingDataset) {
					return;
				}
				isCreatingDataset = true;
				createDatasetBtn.setAttribute('aria-disabled', 'true');
				main_core.ajax.runAction('biconnector.externalsource.dataset.getCreateUrl', {
					data: {
						id: datasetId
					}
				}).then(response => {
					const link = response?.data;
					if (link) {
						window.open(link, '_blank')?.focus();
					}
					popup.close();
				}).catch(() => {
					isCreatingDataset = false;
					createDatasetBtn.removeAttribute('aria-disabled');
					popup.close();
				});
			});
			return createDatasetBtn;
		}
		showInfoPopup(title, text) {
			const popup = new main_popup.Popup({
				id: 'biconnector-import-v2-info',
				content: main_core.Tag.render`
				<div class="biconnector-dataset-import-v2-popup">
					<h3 class="biconnector-dataset-import-v2-popup__header">${main_core.Text.encode(title)}</h3>
					<div class="biconnector-dataset-import-v2-popup__content">${main_core.Text.encode(text)}</div>
				</div>
			`,
				width: 440,
				autoHide: true,
				fixed: true,
				overlay: false,
				closeIcon: true
			});
			popup.show();
		}
		showCheckErrorsPopup(errors) {
			const list = errors.map(e => main_core.Tag.render`
			<li class="biconnector-dataset-import-v2-popup__error-item">
				<span class="biconnector-dataset-import-v2-popup__error-line">#${main_core.Text.encode(e.lineNumber)}</span>
				<span class="biconnector-dataset-import-v2-popup__error-col">${main_core.Text.encode(e.columnName)}</span>
				<span class="biconnector-dataset-import-v2-popup__error-msg">${main_core.Text.encode(e.errorMessage)}</span>
			</li>
		`);
			const wrapper = main_core.Tag.render`
			<div class="biconnector-dataset-import-v2-popup">
				<h3 class="biconnector-dataset-import-v2-popup__header">
					${main_core.Loc.getMessage('DATASET_IMPORT_V2_CHECK_ERRORS_TITLE')}
				</h3>
				<ul class="biconnector-dataset-import-v2-popup__error-list"></ul>
			</div>
		`;
			const ulNode = wrapper.querySelector('.biconnector-dataset-import-v2-popup__error-list');
			list.forEach(li => ulNode?.appendChild(li));
			const popup = new main_popup.Popup({
				id: 'biconnector-import-v2-check-errors',
				content: wrapper,
				width: 520,
				autoHide: true,
				fixed: true,
				overlay: false,
				closeIcon: true
			});
			popup.show();
		}
	}

	const DEBOUNCE_MS = 400;
	const COLUMN_TRIGGER_KEYS = ['encoding', 'separator', 'firstLineHeader'];
	const FORMATS_LINK_SELECTOR = '.biconnector-dataset-import-v2-card[data-card-id="file-settings"]' + ' .biconnector-dataset-import-v2-card__header-link';
	const FIELD_CARD_SELECTOR$1 = '.biconnector-dataset-import-v2-field-card[tabindex]';
	class PreviewReloadController {
		store;
		sourceCode;
		onReloadStart;
		onReloadFinish;
		unsubscribe = null;
		debounceTimer = null;
		currentRequestId = 0;
		pendingRebuildColumns = false;
		constructor(store, options) {
			this.store = store;
			this.sourceCode = options.sourceCode;
			this.onReloadStart = options.onReloadStart ?? null;
			this.onReloadFinish = options.onReloadFinish ?? null;
		}
		attach() {
			this.unsubscribe = this.store.subscribe(mutation => {
				const mode = this.resolveReloadMode(mutation);
				if (mode === null) {
					return;
				}
				if (mode === 'columns') {
					this.pendingRebuildColumns = true;
				}
				this.schedule();
			});
		}
		detach() {
			this.currentRequestId++;
			if (this.unsubscribe) {
				this.unsubscribe();
				this.unsubscribe = null;
			}
			if (this.debounceTimer !== null) {
				clearTimeout(this.debounceTimer);
				this.debounceTimer = null;
			}
		}
		resolveReloadMode(mutation) {
			switch (mutation.type) {
				case 'setFileProperties':
					if (!this.hasColumnTriggerKey(mutation.payload)) {
						return null;
					}
					return this.store.getters.isEditMode ? 'preview' : 'columns';
				case 'setDataFormats':
					return 'preview';
				case 'setFieldRowSettings':
					return this.isTypeChange(mutation.payload) ? 'preview' : null;
				default:
					return null;
			}
		}
		hasColumnTriggerKey(payload) {
			const patch = payload;
			if (!patch) {
				return false;
			}
			return COLUMN_TRIGGER_KEYS.some(key => key in patch);
		}
		isTypeChange(payload) {
			const settings = payload?.settings;
			return Boolean(settings) && 'type' in settings;
		}
		schedule() {
			if (this.debounceTimer !== null) {
				clearTimeout(this.debounceTimer);
			}
			this.debounceTimer = setTimeout(() => {
				this.debounceTimer = null;
				this.reload();
			}, DEBOUNCE_MS);
		}
		async reload() {
			const rebuildColumns = this.pendingRebuildColumns;
			this.pendingRebuildColumns = false;
			const state = this.store.state.config;
			if (this.sourceCode !== 'csv' || !state.fileProperties.fileToken) {
				return;
			}
			const requestId = ++this.currentRequestId;
			const focus = this.makeErrorFocus(captureOpener());
			const requestFileToken = state.fileProperties.fileToken;
			this.store.commit('setPreviewReloading', true);
			this.onReloadStart?.();
			try {
				const response = await requestDatasetView(this.store, this.sourceCode, {
					skipExistingSchemaCheck: true
				});
				if (requestId !== this.currentRequestId || !this.isCurrentFile(requestFileToken)) {
					return;
				}
				if (rebuildColumns) {
					this.store.commit('setFieldsSettings', mapHeadersToFieldsSettings(response?.data?.headers ?? []));
				}
				const hasMismatch = hasPreviewSchemaMismatch(this.store, response);
				this.store.commit('setPreviewSchemaMismatch', hasMismatch);
				this.store.commit('setPreviewData', hasMismatch ? [] : extractPreviewRows(response));
				if (hasMismatch) {
					await this.showSchemaMismatchError(requestId, requestFileToken, focus);
				}
			} catch (error) {
				if (requestId === this.currentRequestId && this.isCurrentFile(requestFileToken)) {
					this.store.commit('setPreviewData', []);
					if (!isParsingSettingsError(error)) {
						showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_LOAD'), null, focus);
					}
				}
			} finally {
				if (requestId === this.currentRequestId) {
					this.onReloadFinish?.();
					this.store.commit('setPreviewReloading', false);
				}
			}
		}
		isCurrentFile(fileToken) {
			return this.store.state.config.fileProperties.fileToken === fileToken;
		}
		async showSchemaMismatchError(requestId, fileToken, focus) {
			try {
				await requestDatasetView(this.store, this.sourceCode);
			} catch (error) {
				if (requestId === this.currentRequestId && this.isCurrentFile(fileToken)) {
					showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_LOAD'), null, focus);
				}
			}
		}
		makeErrorFocus(opener) {
			return {
				opener,
				fallback: () => {
					const formatsLink = document.querySelector(FORMATS_LINK_SELECTOR);
					return isFocusTarget(formatsLink) ? formatsLink : document.querySelector(FIELD_CARD_SELECTOR$1);
				}
			};
		}
	}

	const LOAD_EVENT = 'biconnector:dataset-import-v2:connection-load';
	const SYNC_EVENT = 'biconnector:dataset-import-v2:connection-sync';
	const FIELD_CARD_SELECTOR = '.biconnector-dataset-import-v2-field-card[tabindex]';
	const SYNC_BUTTON_SELECTOR = '.biconnector-dataset-import-v2-card[data-card-id="columns"]' + ' .biconnector-dataset-import-v2-card__header-link';
	class ConnectionController {
		store;
		sourceCode;
		isLoading = false;
		loadHandler = null;
		syncHandler = null;
		constructor(store, options) {
			this.store = store;
			this.sourceCode = options.sourceCode;
		}
		attach() {
			this.loadHandler = () => {
				void this.load();
			};
			main_core_events.EventEmitter.subscribe(LOAD_EVENT, this.loadHandler);
			this.syncHandler = () => {
				void this.sync();
			};
			main_core_events.EventEmitter.subscribe(SYNC_EVENT, this.syncHandler);
			const connection = this.store.state.config.connectionProperties;
			if (connection?.connectionId && connection?.tableName && !this.store.getters.hasData) {
				void this.load();
			}
		}
		detach() {
			if (this.loadHandler) {
				main_core_events.EventEmitter.unsubscribe(LOAD_EVENT, this.loadHandler);
				this.loadHandler = null;
			}
			if (this.syncHandler) {
				main_core_events.EventEmitter.unsubscribe(SYNC_EVENT, this.syncHandler);
				this.syncHandler = null;
			}
		}
		async sync() {
			const datasetId = this.store.state.config.datasetProperties.id;
			if (!datasetId || this.isLoading || this.store.getters.isLockedByRights) {
				return;
			}
			const opener = captureOpener();
			this.isLoading = true;
			this.store.commit('setValidationLoading', true);
			const previousConnectionLoad = this.store.state.ui.connectionLoad;
			this.store.commit('setConnectionLoading');
			try {
				const response = await main_core.ajax.runAction('biconnector.externalsource.dataset.syncField', {
					data: {
						id: datasetId
					}
				});
				const responseData = response.data;
				if (responseData) {
					const headers = (responseData.headers ?? []).map((header, index) => this.prepareHeader(header, index));
					this.store.commit('setFieldsSettings', headers);
					this.store.commit('setPreviewData', responseData.data ?? []);
				}
				this.store.commit('setConnectionLoaded');
			} catch (error) {
				this.store.commit('setConnectionLoad', previousConnectionLoad);
				showErrorPopup(error, main_core.Loc.getMessage('DATASET_IMPORT_V2_ERROR_POPUP_TITLE_SYNC'), this.resolveLoadErrorHtml(error), {
					opener,
					fallback: () => this.resolveSyncFallback()
				});
			} finally {
				this.isLoading = false;
				this.store.commit('setValidationLoading', false);
			}
		}
		async load() {
			const config = this.store.state.config;
			const connection = config.connectionProperties;
			if (!connection?.connectionId || !connection?.tableName || this.isLoading) {
				return;
			}
			this.isLoading = true;
			this.store.commit('setValidationLoading', true);
			this.store.commit('setConnectionLoading');
			try {
				const response = await main_core.ajax.runAction('biconnector.externalsource.dataset.view', {
					data: {
						type: connection.connectionType || this.sourceCode,
						fields: {
							datasetProperties: config.datasetProperties,
							fieldsSettings: config.fieldsSettings,
							dataFormats: config.dataFormats,
							tableName: connection.tableName,
							connectionType: connection.connectionType
						},
						sourceId: connection.connectionId
					}
				});
				const responseData = response.data;
				if (responseData) {
					const headers = (responseData.headers ?? []).map((header, index) => this.prepareHeader(header, index));
					this.store.commit('setFieldsSettings', headers);
					this.store.commit('setPreviewData', responseData.data ?? []);
				}
				this.store.commit('setConnectionLoaded');
			} catch (error) {
				if (!this.store.getters.isEditMode) {
					this.store.commit('setFieldsSettings', []);
					this.store.commit('setPreviewData', []);
				}
				this.store.commit('setConnectionLoadFailed', this.resolveLoadErrorHtml(error));
			} finally {
				this.isLoading = false;
				this.store.commit('setValidationLoading', false);
			}
		}
		resolveSyncFallback() {
			const firstCard = document.querySelector(FIELD_CARD_SELECTOR);
			if (isFocusTarget(firstCard)) {
				return firstCard;
			}
			return document.querySelector(SYNC_BUTTON_SELECTOR);
		}
		resolveLoadErrorHtml(error) {
			const serverErrorHtml = biconnector_errorMessage.getServerErrorHtml(error);
			if (serverErrorHtml !== null) {
				return serverErrorHtml;
			}
			const phraseCode = biconnector_errorMessage.isNetworkError(error) ? 'DATASET_IMPORT_V2_PREVIEW_NETWORK_ERROR' : 'DATASET_IMPORT_V2_PREVIEW_LOAD_ERROR';
			return main_core.Text.encode(main_core.Loc.getMessage(phraseCode) ?? '');
		}
		prepareHeader(header, index) {
			return {
				id: header.id ?? 0,
				visible: header.visible ?? true,
				type: header.type ?? 'string',
				name: header.name && header.name.length > 0 ? header.name : `FIELD_${index}`,
				originalName: header.externalCode ?? '',
				externalCode: header.externalCode ?? '',
				description: header.description ?? ''
			};
		}
	}

	function isSaveShortcut(event) {
		return event.key === 'Enter' && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !event.isComposing;
	}
	function isModalPopupShown() {
		return main_popup.PopupManager.getPopups().some(popup => popup.isShown() && popup.hasOverlay());
	}
	function isUnderNestedSlider() {
		const manager = main_sidepanel.SidePanel?.Instance;
		const ownSlider = manager?.getSliderByWindow?.(window) ?? null;
		return ownSlider !== null && ownSlider !== manager.getTopSlider();
	}
	function bindSaveShortcut(options) {
		const onKeyDown = event => {
			if (event.defaultPrevented || !isSaveShortcut(event)) {
				return;
			}
			const button = options.getButton();
			if (!button || button.disabled || options.isSaving() || isModalPopupShown() || isUnderNestedSlider()) {
				return;
			}
			event.preventDefault();
			options.save();
		};
		main_core.Event.bind(document, 'keydown', onKeyDown);
		return () => {
			main_core.Event.unbind(document, 'keydown', onKeyDown);
		};
	}
	function declareSaveShortcut(button) {
		const previousTitle = button.getAttribute('title');
		const text = button.textContent?.trim() ?? '';
		button.setAttribute('title', main_core.Loc.getMessage('DATASET_IMPORT_V2_SAVE_BUTTON_SHORTCUT_TITLE', {
			'#BUTTON_TEXT#': text
		}) ?? text);
		return () => {
			if (previousTitle === null) {
				button.removeAttribute('title');
			} else {
				button.setAttribute('title', previousTitle);
			}
		};
	}

	const SAVE_EVENT = 'biconnector:dataset-import-v2:save';
	const CHECK_FILE_EVENT = 'biconnector:dataset-import-v2:check-file';
	const EXPORT_FILE_EVENT = 'biconnector:dataset-import-v2:export-file';
	const DATA_FORMATS_SAVE_EVENT = 'BIConnector.DatasetImportV2.DataFormats:onSave';
	const SLIDER_MESSAGE_EVENT = 'SidePanel.Slider:onMessage';
	const SAVE_BUTTON_SELECTOR = '.biconnector-dataset-import-v2-save-btn';
	const READONLY_CHIP_SELECTOR = '.biconnector-dataset-import-v2-readonly-chip';
	const READONLY_CHIP_TEXT_SELECTOR = '.biconnector-dataset-import-v2-readonly-chip__text';
	const RootLayout = {
		components: {
			CardsColumn,
			DataPanel
		},
		inject: ['appParams'],
		props: {
			sourceId: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				isSaving: false
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['hasFile', 'areNoRowsVisible', 'hasFieldNameErrors', 'isSystem', 'isEditingForbidden', 'isEditMode', 'isReadOnly', 'datasetProperties', 'connectionProperties', 'connectionEditing', 'hasPreviewSchemaMismatch', 'tableGroupIds', 'isConnectionLoading']),
			isExternalConnection() {
				return this.sourceId !== 'csv' && this.sourceId !== 'system';
			},
			hasSource() {
				return this.hasFile || Boolean(this.connectionProperties?.connectionId && this.connectionProperties?.tableName);
			},
			reservedNames() {
				return this.appParams?.reservedNames ?? [];
			},
			hasDatasetNameErrors() {
				if (this.isEditMode || this.isSystem) {
					return false;
				}
				return hasDatasetNameError(this.datasetProperties?.name, this.reservedNames);
			},
			isSaveEnabled() {
				return this.hasSource && (!this.isExternalConnection || !this.connectionEditing) && !this.areNoRowsVisible && !this.hasDatasetNameErrors && !this.hasFieldNameErrors && !this.hasPreviewSchemaMismatch && !this.isConnectionLoading && !this.isEditingForbidden && !this.isTableGroupMissing;
			},
			isTableGroupMissing() {
				return !this.isReadOnly && this.tableGroupIds.length === 0;
			}
		},
		watch: {
			isSaveEnabled: {
				immediate: true,
				handler(value) {
					this.$nextTick(() => this.syncSaveButton(Boolean(value)));
				}
			}
		},
		created() {
			this.onSaveClick = () => this.handleSave();
			this.onCheckFileClick = () => this.saveController?.checkFile();
			this.onExportFileClick = () => this.saveController?.exportFile(captureOpener());
			this.onDataFormatsSaved = event => {
				const [messageEvent] = event?.getData?.() ?? [];
				if (messageEvent?.getEventId?.() !== DATA_FORMATS_SAVE_EVENT) {
					return;
				}
				const data = messageEvent.data;
				if (data && typeof data === 'object') {
					this.$store.commit('setDataFormats', data);
				}
			};
			main_core_events.EventEmitter.subscribe(SAVE_EVENT, this.onSaveClick);
			main_core_events.EventEmitter.subscribe(CHECK_FILE_EVENT, this.onCheckFileClick);
			main_core_events.EventEmitter.subscribe(EXPORT_FILE_EVENT, this.onExportFileClick);
			main_core_events.EventEmitter.subscribe(SLIDER_MESSAGE_EVENT, this.onDataFormatsSaved);
		},
		mounted() {
			this.saveController = new SaveController(this.$store, {
				sourceCode: this.sourceId,
				isSupersetReady: Boolean(this.appParams?.isSupersetReady)
			});
			this.saveController.attach();
			this.validationController = new ValidationController(this.$store, {
				sourceCode: this.sourceId
			});
			this.validationController.attach();
			this.previewReloadController = new PreviewReloadController(this.$store, {
				sourceCode: this.sourceId,
				onReloadStart: () => this.validationController.cancelScheduled(),
				onReloadFinish: () => {
					void this.validationController.validate();
				}
			});
			this.previewReloadController.attach();
			this.connectionController = new ConnectionController(this.$store, {
				sourceCode: this.sourceId
			});
			this.connectionController.attach();
			this.syncSaveButton(this.isSaveEnabled);
			this.bindReadonlyChipHint();
			this.bindSaveShortcut();
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(SAVE_EVENT, this.onSaveClick);
			main_core_events.EventEmitter.unsubscribe(CHECK_FILE_EVENT, this.onCheckFileClick);
			main_core_events.EventEmitter.unsubscribe(EXPORT_FILE_EVENT, this.onExportFileClick);
			main_core_events.EventEmitter.unsubscribe(SLIDER_MESSAGE_EVENT, this.onDataFormatsSaved);
			this.saveController?.detach();
			this.validationController?.detach();
			this.previewReloadController?.detach();
			this.connectionController?.detach();
			this.unbindReadonlyChipHint?.();
			this.unbindReadonlyChipHint = null;
			this.unbindSaveShortcut?.();
			this.unbindSaveShortcut = null;
		},
		methods: {
			bindReadonlyChipHint() {
				const chip = document.querySelector(READONLY_CHIP_SELECTOR);
				const holder = chip?.querySelector('[data-hint]');
				if (!holder) {
					return;
				}
				const ownerText = chip.querySelector(READONLY_CHIP_TEXT_SELECTOR)?.textContent?.trim() ?? '';
				this.unbindReadonlyChipHint = bindFocusHint(holder, ownerText);
			},
			bindSaveShortcut() {
				const button = document.querySelector(SAVE_BUTTON_SELECTOR);
				if (!button) {
					return;
				}
				const undeclare = declareSaveShortcut(button);
				const unbind = bindSaveShortcut({
					getButton: () => document.querySelector(SAVE_BUTTON_SELECTOR),
					isSaving: () => this.isSaving,
					save: () => {
						void this.handleSave();
					}
				});
				this.unbindSaveShortcut = () => {
					unbind();
					undeclare();
				};
			},
			async handleSave() {
				if (!this.saveController || this.isSaving || !this.isSaveEnabled) {
					return;
				}
				const opener = captureOpener();
				this.isSaving = true;
				this.setSaveButtonWaiting(true);
				try {
					await this.saveController.save(opener);
				} finally {
					this.isSaving = false;
					this.setSaveButtonWaiting(false);
				}
			},
			syncSaveButton(enabled) {
				const btn = document.querySelector(SAVE_BUTTON_SELECTOR);
				if (!btn || this.isSaving) {
					return;
				}
				btn.disabled = !enabled;
				btn.classList.toggle('ui-btn-disabled', !enabled);
			},
			setSaveButtonWaiting(isWaiting) {
				const btn = document.querySelector(SAVE_BUTTON_SELECTOR);
				if (!btn) {
					return;
				}
				btn.classList.toggle('ui-btn-wait', isWaiting);
				if (isWaiting) {
					btn.setAttribute('aria-disabled', 'true');
				} else {
					btn.removeAttribute('aria-disabled');
					btn.disabled = !this.isSaveEnabled;
					btn.classList.toggle('ui-btn-disabled', !this.isSaveEnabled);
				}
			}
		},
		template: `
		<div class="biconnector-dataset-import-v2">
			<div class="biconnector-dataset-import-v2__body">
				<CardsColumn />
				<DataPanel />
			</div>
		</div>
	`
	};

	const defaultConfig = () => ({
		fileProperties: {
			encoding: 'utf-8',
			separator: ',',
			firstLineHeader: true,
			fileToken: '',
			fileName: ''
		},
		dataFormats: {
			money: '',
			date: '',
			datetime: '',
			double: '',
			timezone: ''
		},
		datasetProperties: {
			id: 0,
			name: '',
			verboseName: '',
			description: '',
			externalCode: '',
			externalName: '',
			externalDatasets: []
		},
		fieldsSettings: [],
		sectionsConfig: {},
		tableGroupIds: []
	});
	const defaultPreview = () => ({
		rows: []
	});
	function mergeInitialState(initial) {
		const config = defaultConfig();
		const initialConfig = initial?.config ?? {};
		if (initialConfig.fileProperties) {
			config.fileProperties = {
				...config.fileProperties,
				...initialConfig.fileProperties
			};
		}
		if (initialConfig.dataFormats) {
			config.dataFormats = {
				...config.dataFormats,
				...initialConfig.dataFormats
			};
		}
		if (initialConfig.datasetProperties) {
			config.datasetProperties = {
				...config.datasetProperties,
				...initialConfig.datasetProperties
			};
		}
		if (initialConfig.connectionProperties) {
			config.connectionProperties = {
				...initialConfig.connectionProperties
			};
		}
		if (Array.isArray(initialConfig.fieldsSettings)) {
			config.fieldsSettings = initialConfig.fieldsSettings.map(f => ({
				...f
			}));
		}
		if (initialConfig.sectionsConfig) {
			config.sectionsConfig = {
				...initialConfig.sectionsConfig
			};
		}
		if (Array.isArray(initialConfig.tableGroupIds)) {
			config.tableGroupIds = initialConfig.tableGroupIds.map(Number);
		}
		const preview = defaultPreview();
		const initialRows = initial?.previewData?.rows;
		if (Array.isArray(initialRows)) {
			preview.rows = initialRows;
		}
		const hasConnectionTable = Boolean(config.connectionProperties?.connectionId && config.connectionProperties?.tableName);
		return {
			config,
			previewData: preview,
			upload: {
				isUploading: false,
				step: 0
			},
			ui: {
				activeFieldIndex: -1,
				validation: {
					isValidating: false,
					errors: []
				},
				isReloadingPreview: false,
				hasPreviewSchemaMismatch: false,
				connectionEditing: !(config.datasetProperties.id > 0) && !hasConnectionTable,
				connectionLoad: {
					status: 'idle',
					errorHtml: '',
					loaded: false
				}
			}
		};
	}
	function buildStore(initialData) {
		const initial = mergeInitialState(initialData);
		return ui_vue3_vuex.createStore({
			state() {
				return initial;
			},
			mutations: {
				setFileProperties(state, payload) {
					state.config.fileProperties = {
						...state.config.fileProperties,
						...payload
					};
				},
				setConnectionProperties(state, payload) {
					state.config.connectionProperties = {
						...payload
					};
				},
				setDatasetProperties(state, payload) {
					state.config.datasetProperties = {
						...state.config.datasetProperties,
						...payload
					};
				},
				toggleRowVisibility(state, rowIndex) {
					const row = state.config.fieldsSettings[rowIndex];
					if (row) {
						row.visible = !row.visible;
						if (!row.visible && state.ui.activeFieldIndex === rowIndex) {
							state.ui.activeFieldIndex = -1;
						}
					}
				},
				setAllRowsVisible(state) {
					state.config.fieldsSettings.forEach(row => {
						row.visible = true;
					});
				},
				setAllRowsInvisible(state) {
					state.config.fieldsSettings.forEach(row => {
						row.visible = false;
					});
					state.ui.activeFieldIndex = -1;
				},
				setFieldRowSettings(state, payload) {
					const current = state.config.fieldsSettings[payload.index];
					if (current) {
						state.config.fieldsSettings[payload.index] = {
							...current,
							...payload.settings
						};
					}
				},
				setDataFormats(state, payload) {
					state.config.dataFormats = {
						...state.config.dataFormats,
						...payload
					};
				},
				setPreviewData(state, rows) {
					state.previewData.rows = rows;
				},
				setFieldsSettings(state, fields) {
					state.config.fieldsSettings = fields.map(f => ({
						...f
					}));
				},
				setSectionsConfig(state, payload) {
					state.config.sectionsConfig = {
						...payload
					};
				},
				resetSectionsConfig(state) {
					state.config.sectionsConfig = {};
				},
				setUploadStatus(state, payload) {
					state.upload = {
						...state.upload,
						...payload
					};
				},
				setActiveFieldIndex(state, index) {
					state.ui.activeFieldIndex = index;
				},
				setValidationLoading(state, isValidating) {
					state.ui.validation = {
						...state.ui.validation,
						isValidating
					};
				},
				setValidationErrors(state, errors) {
					state.ui.validation = {
						...state.ui.validation,
						errors
					};
				},
				setPreviewReloading(state, isReloading) {
					state.ui.isReloadingPreview = isReloading;
				},
				setPreviewSchemaMismatch(state, hasMismatch) {
					state.ui.hasPreviewSchemaMismatch = hasMismatch;
				},
				setConnectionEditing(state, isEditing) {
					state.ui.connectionEditing = isEditing;
				},
				setTableGroupIds(state, ids) {
					state.config.tableGroupIds = ids;
				},
				setConnectionLoading(state) {
					state.ui.connectionLoad = {
						...state.ui.connectionLoad,
						status: 'loading',
						errorHtml: ''
					};
				},
				setConnectionLoaded(state) {
					state.ui.connectionLoad = {
						...state.ui.connectionLoad,
						status: 'idle',
						loaded: true
					};
				},
				setConnectionLoadFailed(state, errorHtml) {
					state.ui.connectionLoad = {
						status: 'error',
						errorHtml,
						loaded: false
					};
				},
				setConnectionLoad(state, connectionLoad) {
					state.ui.connectionLoad = connectionLoad;
				}
			},
			getters: {
				isEditMode: state => state.config.datasetProperties.id > 0,
				isSystem: state => Boolean(state.config.datasetProperties.isSystem),
				isReadOnly: state => state.config.datasetProperties.id > 0 || Boolean(state.config.datasetProperties.isSystem),
				isLockedByRights: state => state.config.datasetProperties.id > 0 && state.config.datasetProperties.canEdit === false,
				isEditingForbidden: (state, getters) => getters.isSystem || getters.isLockedByRights,
				tableGroupIds: state => state.config.tableGroupIds,
				hasFile: state => Boolean(state.config.fileProperties.fileToken) || Boolean(state.config.fileProperties.fileName) || state.config.datasetProperties.id > 0,
				hasPreview: state => state.config.fieldsSettings.length > 0,
				activeFieldIndex: state => state.ui.activeFieldIndex,
				isValidating: state => state.ui.validation.isValidating,
				isReloadingPreview: state => state.ui.isReloadingPreview,
				hasPreviewSchemaMismatch: state => state.ui.hasPreviewSchemaMismatch,
				validationErrors: state => state.ui.validation.errors,
				fieldNameCounts: state => {
					const counters = new Map();
					state.config.fieldsSettings.forEach(field => {
						const name = field.name ?? '';
						counters.set(name, (counters.get(name) ?? 0) + 1);
					});
					return counters;
				},
				hasFieldNameErrors: (state, getters) => {
					const nameFormat = /^[A-Z][A-Z0-9_]*$/;
					return state.config.fieldsSettings.some(field => {
						if (field.visible === false) {
							return false;
						}
						const name = field.name ?? '';
						if (name.length === 0 || name.length > 32) {
							return true;
						}
						if (!nameFormat.test(name)) {
							return true;
						}
						return (getters.fieldNameCounts.get(name) ?? 0) > 1;
					});
				},
				validationErrorsByField: state => {
					const map = {};
					state.ui.validation.errors.forEach(e => {
						map[e.fieldIndex] = (map[e.fieldIndex] ?? 0) + 1;
					});
					return map;
				},
				validationErrorCellSet: state => {
					const set = new Set();
					state.ui.validation.errors.forEach(e => set.add(`${e.rowIndex}_${e.fieldIndex}`));
					return set;
				},
				isUploading: state => state.upload.isUploading,
				uploadStep: state => state.upload.step,
				areAllRowsVisible: state => state.config.fieldsSettings.length > 0 && state.config.fieldsSettings.every(row => row.visible),
				areNoRowsVisible: state => state.config.fieldsSettings.length > 0 && state.config.fieldsSettings.every(row => !row.visible),
				areSomeRowsVisible: (state, getters) => !getters.areAllRowsVisible && !getters.areNoRowsVisible,
				columnVisibilityMap: state => state.config.fieldsSettings.map(row => row.visible),
				hasData: state => state.previewData.rows.length > 0,
				datasetProperties: state => state.config.datasetProperties,
				connectionProperties: state => state.config.connectionProperties,
				connectionEditing: state => state.ui.connectionEditing,
				isConnectionLoading: state => state.ui.connectionLoad.status === 'loading',
				connectionLoadErrorHtml: state => state.ui.connectionLoad.errorHtml,
				previewState: state => {
					const {
						status,
						loaded
					} = state.ui.connectionLoad;
					if (status === 'loading' || status === 'error') {
						return status;
					}
					if (state.previewData.rows.length > 0) {
						return 'data';
					}
					if (loaded && state.config.fieldsSettings.length > 0) {
						return 'empty';
					}
					return 'idle';
				},
				getSectionConfig: state => (sectionName, property) => {
					const section = state.config.sectionsConfig[sectionName];
					if (section && property in section) {
						return Boolean(section[property]);
					}
					return true;
				}
			}
		});
	}

	class AppFactory {
		static getApp(sourceId, initialData = {}, appParams = {}, extra = {}) {
			const store = buildStore(initialData);
			const app = ui_vue3.BitrixVue.createApp({
				name: 'DatasetImportV2',
				components: {
					RootLayout
				},
				data() {
					return {
						sourceId,
						appParams,
						extra
					};
				},
				template: `
				<RootLayout :source-id="sourceId" />
			`
			});
			app.use(store);
			app.provide('appParams', appParams);
			app.provide('extra', extra);
			app.provide('sourceId', sourceId);
			return app;
		}
	}

	const COMPONENT_LINK = '/bitrix/components/bitrix/biconnector.dataset.import.v2/slider.php';
	class Slider {
		static open(sourceId, datasetId = 0, connection = {}, sectionsConfig = {}, options = {}) {
			const params = {
				sourceId
			};
			if (datasetId) {
				params.datasetId = String(datasetId);
			}
			const query = Object.entries(params).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
			if (connection && typeof connection === 'object' && Object.keys(connection).length > 0) {
				Object.entries(connection).forEach(([key, value]) => {
					query.push(`${encodeURIComponent(`connection[${key}]`)}=${encodeURIComponent(String(value))}`);
				});
			}
			if (sectionsConfig && typeof sectionsConfig === 'object' && Object.keys(sectionsConfig).length > 0) {
				Object.entries(sectionsConfig).forEach(([section, config]) => {
					Object.entries(config).forEach(([property, value]) => {
						const key = `sectionsConfig[${section}][${property}]`;
						query.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
					});
				});
			}
			const url = query.length > 0 ? `${COMPONENT_LINK}?${query.join('&')}` : COMPONENT_LINK;
			const getReturnTarget = options?.onCloseComplete;
			main_sidepanel.SidePanel.Instance.open(url, {
				allowChangeHistory: false,
				cacheable: false,
				customLeftBoundary: 0,
				...(main_core.Type.isFunction(getReturnTarget) ? {
					events: {
						onCloseComplete: () => Slider.restoreFocus(getReturnTarget())
					}
				} : {})
			});
		}
		static restoreFocus(target) {
			if (!target || !target.isConnected || ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'pointer') {
				return;
			}
			const active = target.ownerDocument.activeElement;
			const isLost = !active || active === target.ownerDocument.body || !active.isConnected;
			if (isLost) {
				target.focus();
			}
		}
	}

	exports.AppFactory = AppFactory;
	exports.Slider = Slider;

})(this.BX.BIConnector.DatasetImportV2 = this.BX.BIConnector.DatasetImportV2 || {}, BX.Vue3, BX.Event, BX.Vue3.Vuex, BX, BX, BX.UI, BX.BIConnector, BX.UI.Accessibility, BX.Main, BX.UI.System, BX.UI, BX.BIConnector, BX.UI.IconSet, BX.BIConnector, BX.SidePanel, BX.BIConnector.FileExport, BX.UI.Analytics);
//# sourceMappingURL=dataset-import-v2.bundle.js.map
