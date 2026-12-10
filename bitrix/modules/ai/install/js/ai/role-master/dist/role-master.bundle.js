/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_vue3_components_hint, ui_alerts, ui_buttons, ui_layoutForm, ui_uploader_core, ui_iconSet_api_vue, ui_notification, ui_iconSet_main, ui_iconSet_actions, main_popup, ui_entitySelector, main_loader, ui_iconSet_api_core) {
	'use strict';

	function normalizeRoleText(text = '')
	{
		return text.replaceAll('\r\n', '\n');
	}

	function countRoleText(text = '')
	{
		return [...normalizeRoleText(text)].length;
	}

	function formatRoleTextLimit(limit, numberFormat = null)
	{
		if (
			main_core.Type.isPlainObject(numberFormat)
			&& main_core.Type.isString(numberFormat.decimalSeparator)
			&& main_core.Type.isString(numberFormat.thousandsSeparator)
		)
		{
			return BX.util.number_format(limit, 0, numberFormat.decimalSeparator, numberFormat.thousandsSeparator);
		}

		return BX.util.number_format(limit, 0);
	}

	const RoleMasterEditor = {
		props: {
			text: String,
			maxTextLength: Number,
			minTextLength: {
				type: Number,
				required: false,
				default: 5
			},
			placeholder: String,
			unicodeLength: {
				type: Boolean,
				default: false
			},
			errorText: String,
			ariaLabel: String
		},
		emits: ['update:text'],
		data() {
			return {
				errorId: `role-master-text-error-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			textLength() {
				if (this.unicodeLength) {
					return countRoleText(this.text || '');
				}
				return this.text?.length || 0;
			},
			isTextLengthValid() {
				return this.textLength >= this.minTextLength && this.textLength <= this.maxTextLength;
			}
		},
		methods: {
			handleInput(e) {
				const text = e.target.value;
				this.$emit('update:text', this.unicodeLength ? normalizeRoleText(text) : text);
			}
		},
		mounted() {
			requestAnimationFrame(() => {
				this.$refs.textField.focus();
			});
		},
		template: `
		<div class="ai__role-master_editor ui-ctl-textarea">
			<textarea
				ref="textField"
				:value="text"
				:maxlength="unicodeLength ? null : maxTextLength"
				:minlength="unicodeLength ? null : minTextLength"
				:aria-label="ariaLabel"
				:aria-invalid="unicodeLength ? !isTextLengthValid : null"
				:aria-describedby="unicodeLength && errorText ? errorId : null"
				:placeholder="placeholder"
				@input="handleInput"
				class="ai__role-master_editor-text-field ui-ctl-element"
			></textarea>
			<div class="ai__role-master_editor-character-counter">
				{{ textLength }}/{{ maxTextLength }}
			</div>
			<div v-if="unicodeLength && errorText" :id="errorId" role="alert">
				{{ errorText }}
			</div>
		</div>
	`
	};

	const RoleMasterProgress = {
		props: {
			current: Number
		},
		computed: {
			total() {
				return 2;
			}
		},
		methods: {
			getProgressStepClassname(isActive) {
				return {
					'ai__role-master_progress-step': true,
					'--active': isActive
				};
			}
		},
		template: `
		<div class="ai__role-master_progress">
			<span
				v-for="index in total"
				:class="getProgressStepClassname(index <= current)"
			>
			</span>
		</div>
	`
	};

	const RoleMasterWarning = {
		props: {
			text: String
		},
		computed: {
			alertHtmlString() {
				const alert = new ui_alerts.Alert({
					inline: true,
					text: this.text,
					color: ui_alerts.Alert.Color.WARNING,
					animated: false,
					icon: ui_alerts.Alert.Icon.INFO,
					size: ui_alerts.Alert.Size.XS,
					closeBtn: false
				});
				alert.show();
				return alert.render().outerHTML;
			}
		},
		template: `
		<div v-html="alertHtmlString"></div>
	`
	};

	const RoleMasterStep = {
		name: 'RoleMasterStep',
		components: {
			RoleMasterProgress,
			RoleMasterWarning,
			Hint: ui_vue3_components_hint.Hint
		},
		props: {
			title: String,
			titleHint: String,
			stepNumber: Number,
			warningText: String
		},
		template: `
		<div class="ai__role-master_step">
			<div class="ai__role-master_step-header">
				<div class="ai__role-master_step-title-with-hint">
					<h4 class="ai__role-master_step-title">{{ title }}</h4>
					<span v-if="titleHint" class="ai__role-master_step-title-hint">
						<Hint :text="titleHint"></Hint>
					</span>
				</div>
				<div class="ai__role-master_step-progress">
					<RoleMasterProgress
						:current="stepNumber"
					/>
				</div>
				<div v-if="warningText" class="ai__role-master_step-warning">
					<RoleMasterWarning :text="warningText" />
				</div>
			</div>
			<div class="ai__role-master_step-content">
				<slot></slot>
			</div>
		</div>
	`
	};

	const RoleMasterTextStep = {
		props: {
			roleText: String,
			stepNumber: Number,
			maxTextLength: Number,
			minTextLength: Number,
			warningText: String,
			errorText: String
		},
		components: {
			RoleMasterStep,
			RoleMasterEditor
		},
		methods: {
			handleRoleTextUpdate(value) {
				this.$emit('update:role-text', value);
			}
		},
		template: `
		<RoleMasterStep
			:title="$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_TEXT_STEP_TITLE')"
			:title-hint="$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_TEXT_STEP_TITLE_HINT')"
			:warningText="warningText"
			:step-number="stepNumber"
		>
			<slot>
				<RoleMasterEditor
					:text="roleText"
					@update:text="handleRoleTextUpdate"
					:max-text-length="maxTextLength"
					:min-text-length="minTextLength"
					:unicode-length="true"
					:error-text="errorText"
					:aria-label="$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_TEXT_FIELD_ARIA')"
					:placeholder="$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_TEXT_FIELD_PLACEHOLDER')"
				></RoleMasterEditor>
			</slot>
		</RoleMasterStep>
	`
	};

	const RoleMasterBtn = {
		props: {
			text: String,
			state: {
				type: String,
				required: false,
				default: null
			},
			color: {
				type: String,
				required: false,
				default: ui_buttons.Button.Color.AI
			}
		},
		computed: {
			buttonOuterHtmlString() {
				const button = new ui_buttons.Button({
					text: this.text,
					state: this.state,
					color: this.color,
					round: true
				});
				if (this.state === ui_buttons.ButtonState.DISABLED) {
					button.setDisabled();
					button.render().setAttribute('aria-disabled', 'true');
				}
				return button.render().outerHTML;
			},
			ButtonState() {
				return ui_buttons.ButtonState;
			}
		},
		methods: {
			handleClick(e) {
				if (this.state === ui_buttons.ButtonState.DISABLED) {
					e.preventDefault();
					e.stopImmediatePropagation();
					return false;
				}
				return true;
			}
		},
		template: '<div @click="handleClick" v-html="buttonOuterHtmlString"></div>'
	};

	const RoleMasterAvatarUploader = {
		name: 'RoleMasterAvatarUploader',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			avatarUrl: ''
		},
		emits: ['uploadAvatarFile', 'removeAvatarFile', 'selectAvatar', 'generateAvatar'],
		data() {
			return {
				isDraggingFile: false
			};
		},
		computed: {
			avatarUploaderStyle() {
				return {
					backgroundImage: this.avatarUrl ? `url(${this.avatarUrl})` : null
				};
			},
			IconSet() {
				return ui_iconSet_api_vue.Set;
			}
		},
		methods: {
			handleDragElementEnterDocument() {
				this.isDraggingFile = true;
			},
			handleDragElementLeaveDocument(event) {
				if (event.relatedTarget === null) {
					this.isDraggingFile = false;
				}
			},
			handleDropFile() {
				this.isDraggingFile = false;
			},
			handleDragOverFile(event) {
				event.preventDefault();
			},
			showNotification(message) {
				const id = String(Math.random() * 1000);
				ui_notification.UI.Notification.Center.notify({
					id,
					content: message
				});
			},
			removeUploadedFile() {
				const files = this.uploader.getFiles();
				if (files.length > 0) {
					this.uploader.removeFiles();
					this.$emit('removeAvatarFile');
				}
				this.$refs.uploaderContainer.click();
			}
		},
		mounted() {
			this.uploader = new ui_uploader_core.Uploader({
				dropElement: this.$refs.dropArea,
				browseElement: this.$refs.uploaderContainer,
				assignServerFile: false,
				allowReplaceSingle: true,
				assignAsFile: true,
				acceptOnlyImages: true,
				acceptedFileTypes: ['image/jpeg', 'image/png'],
				maxFileSize: 1_048_076,
				multiple: false,
				events: {
					[ui_uploader_core.UploaderEvent.FILE_LOAD_COMPLETE]: event => {
						this.$emit('uploadAvatarFile', event.getData().file);
						this.$refs.uploaderContainer.blur();
					},
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: event => {
						const error = event.getData().error;
						this.showNotification(error.getMessage());
						this.$refs.uploaderContainer.blur();
					},
					[ui_uploader_core.UploaderEvent.FILE_REMOVE]: () => {
						// TODO don't work this event
						this.$emit('removeAvatarFile');
						this.$refs.uploaderContainer.blur();
					}
				}
			});
			main_core.bind(document, 'dragenter', this.handleDragElementEnterDocument);
			main_core.bind(document, 'dragleave', this.handleDragElementLeaveDocument);
			main_core.bind(document, 'drop', this.handleDropFile);
			main_core.bind(document, 'dragover', this.handleDragOverFile);
		},
		unmounted() {
			main_core.unbind(document, 'dragenter', this.handleDragElementEnterDocument);
			main_core.unbind(document, 'dragleave', this.handleDragElementLeaveDocument);
			main_core.unbind(document, 'drop', this.handleDropFile);
			main_core.unbind(document, 'dragover', this.handleDragOverFile);
		},
		template: `
		<div
			class="ai__role-master_avatar-uploader-wrapper"
			:style="avatarUploaderStyle"
		>
			<div
				v-show="!avatarUrl"
				ref="uploaderContainer"
				class="ai__role-master_avatar-uploader"
				:tabindex="0"
				@keyup.enter="$event.target.click()"
			>
				<div class="ai__role-master_avatar-uploader-icon">
					<BIcon
						v-if="!avatarUrl"
						:size="28"
						:name="IconSet.CAMERA"
					></BIcon>
				</div>
				<div class="ai__role-master_avatar-uploader-hover">
					<BIcon
						v-if="isDraggingFile === false"
						:size="24"
						:name="IconSet.EDIT_PENCIL"
					></BIcon>
				</div>
				<teleport to=".ai__role-master-app-container main">
					<transition name="ai-role-master-drop-area-fade">
						<div
							ref="dropArea"
							v-show="isDraggingFile"
							class="ai__role-master_avatar-uploader-drop-area"
						>
							<div class="ai__role-master_avatar-uploader-drop-area-icon">
								<BIcon
									:size="64"
									:name="IconSet.FILE_UPLOAD"
								></BIcon>

							</div>
							<span class="ai__role-master_avatar-uploader-drop-area-text">
						{{ $Bitrix.Loc.getMessage('ROLE_MASTER_FILE_DROPAREA_TEXT') }}
					</span>
						</div>
					</transition>
				</teleport>
			</div>
			<div
				class="ai__role-master_avatar-uploader"
				v-if="isDraggingFile === false && avatarUrl"
				@click="removeUploadedFile"
			>
				<div class="ai__role-master_avatar-uploader-hover">
					<BIcon
						:size="24"
						:name="IconSet.EDIT_PENCIL"
					></BIcon>
				</div>
			</div>
		</div>
	`
	};

	const clickableHint = {
		beforeMount(bindElement, bindings) {
			let popup = null;
			let isMouseOnHintPopup = false;
			const destroyPopup = () => {
				popup?.destroy();
				popup = null;
				isMouseOnHintPopup = false;
			};
			main_core.Event.bind(bindElement, 'mouseenter', () => {
				if (popup === null) {
					popup = createHintPopup(bindElement, bindings.value);
					popup.show();
					main_core.Event.bind(popup.getPopupContainer(), 'mouseenter', () => {
						isMouseOnHintPopup = true;
					});
				}
			});
			main_core.Event.bind(bindElement, 'mouseleave', () => {
				const popupContainer = popup?.getPopupContainer();
				setTimeout(() => {
					if (isMouseOnHintPopup) {
						main_core.bind(popupContainer, 'mouseleave', e => {
							if (bindElement.contains(e.relatedTarget) === false) {
								destroyPopup();
							}
						});
					} else {
						destroyPopup();
					}
				}, 100);
			});
		}
	};
	function createHintPopup(bindElement, html) {
		const bindElementPosition = main_core.Dom.getPosition(bindElement);
		return new main_popup.Popup({
			bindElement: {
				top: bindElementPosition.top + 10,
				left: bindElementPosition.left + bindElementPosition.width / 2
			},
			className: 'ai__role-master_hint-popup',
			darkMode: true,
			content: html,
			maxWidth: 266,
			maxHeight: 300,
			animation: 'fading-slide',
			angle: true,
			bindOptions: {
				position: 'top'
			}
		});
	}

	const RoleMasterUserSelector = {
		directives: {
			clickableHint
		},
		events: ['update:selected-items'],
		props: {
			selectedItems: {
				type: Array,
				required: false,
				default: () => {
					return [];
				}
			},
			maxCirclesInInput: {
				type: Number,
				required: false,
				default: 8
			},
			undeselectedItems: {
				type: Array,
				required: false,
				default: () => {
					return [];
				}
			}
		},
		data() {
			return {
				etcItemHint: null,
				cursorOnEtcItem: false,
				selectedItemsWithData: [],
				dataIsLoaded: false
			};
		},
		computed: {
			preselectedItems() {
				return this.typedSelectedItems.map(item => {
					return item;
				});
			},
			typedSelectedItems() {
				return this.selectedItems;
			},
			etcItemHintContent() {
				const titles = this.selectedItemsWithData.slice(this.maxCirclesInInput).map(item => this.getEncodedString(item.title));
				const titlesText = titles.join('<br>');
				return `<div>${titlesText}</div>`;
			},
			etcSelectedItemsCount() {
				return this.selectedItems.slice(this.maxCirclesInInput).length;
			},
			etcSelectedItemsCircleNumber() {
				return this.etcSelectedItemsCount < 100 ? this.etcSelectedItemsCount : 99;
			}
		},
		methods: {
			updateSelectedItemsWithData() {
				const selectedItems = this.getUserSelectorDialog().getSelectedItems();
				if (selectedItems.length === this.selectedItemsWithData.length) {
					return;
				}
				this.selectedItemsWithData = selectedItems.map(item => {
					return this.getSelectedItemsWithDataFromDialogItem(item);
				});
			},
			getSelectedItemsWithDataFromDialogItem(item) {
				return {
					id: item.id,
					avatar: item.avatar,
					entityId: item.entityId,
					title: item.title.text
				};
			},
			getUserSelectorDialog() {
				const existingDialog = ui_entitySelector.Dialog.getById('ai-role-master-user-selector');
				if (existingDialog) {
					existingDialog.setTargetNode(this.$refs.userSelector);
					return existingDialog;
				}
				return new ui_entitySelector.Dialog({
					id: 'ai-role-master-user-selector',
					targetNode: this.$refs.userSelector,
					width: 400,
					height: 300,
					dropdownMode: false,
					showAvatars: true,
					compactView: true,
					multiple: true,
					preload: true,
					enableSearch: true,
					entities: [{
						id: 'user',
						options: {
							inviteEmployeeLink: false
						}
					}, {
						id: 'department',
						options: {
							selectMode: 'usersAndDepartments'
						}
					}, {
						id: 'meta-user',
						options: {
							'all-users': true
						}
					}, {
						id: 'project'
					}],
					preselectedItems: this.preselectedItems,
					undeselectedItems: this.undeselectedItems,
					events: {
						'Item:onSelect': event => {
							this.selectItem(event.getData().item);
						},
						'Item:onDeselect': event => {
							this.deselectItem(event.getData().item);
						},
						onLoad: () => {
							this.dataIsLoaded = true;
							this.updateSelectedItemsWithData();
						},
						onHide: () => {
							this.$refs.addBtn.focus();
						}
					}
				});
			},
			showUserSelector() {
				const dialog = this.getUserSelectorDialog();
				dialog.show();
			},
			selectItem(item) {
				this.$emit('update:selected-items', this.getDialogSelectedItems());
			},
			deselectItem(item) {
				this.$emit('update:selected-items', this.getDialogSelectedItems());
			},
			getDialogSelectedItems() {
				return this.getUserSelectorDialog().getSelectedItems().map(item => {
					return [item.entityId, item.getId()];
				});
			},
			getSelectedItemStyle(item, index) {
				const backgroundImage = `url('${this.getAvatarFromItem(item)}')`;
				return {
					backgroundImage,
					left: `${index > 0 ? 24 * index : 0}px`
				};
			},
			getAvatarFromItem(item) {
				if (item.avatar) {
					return item.avatar;
				}
				if (item.entityId === 'user') {
					return '/bitrix/js/socialnetwork/entity-selector/src/images/default-user.svg';
				}
				if (item.entityId === 'meta-user') {
					return '/bitrix/js/socialnetwork/entity-selector/src/images/meta-user-all.svg';
				}
				return '';
			},
			getDepartmentFirstLetter(title) {
				return title.split(' ')[0][0].toUpperCase();
			},
			showEtcItemsHint() {
				this.cursorOnEtcItem = true;
				if (this.etcItemHint) {
					return;
				}
				this.etcItemHint = new main_popup.Popup({
					bindElement: this.$refs.etcItem,
					darkMode: true,
					content: this.etcItemHintContent,
					autoHide: true,
					maxHeight: 300,
					bindOptions: {
						position: 'top'
					},
					animation: 'fading-slide',
					angle: true
				});
				this.etcItemHint.setOffset({
					offsetTop: -10,
					offsetLeft: 16
				});
				this.etcItemHint.show();
			},
			closeEtcItemsHint() {
				this.cursorOnEtcItem = false;
				setTimeout(() => {
					const hoveredItems = document.querySelectorAll(':hover');
					const lastHoveredItem = hoveredItems[hoveredItems.length - 1];
					const popupContainer = this.etcItemHint.getPopupContainer();
					const isHintPopupUnderCursor = popupContainer.contains(lastHoveredItem);
					if (isHintPopupUnderCursor === false) {
						this.destroyEtcItemsHint();
						return;
					}
					main_core.bind(popupContainer, 'mouseleave', () => {
						setTimeout(() => {
							if (this.cursorOnEtcItem === false) {
								this.destroyEtcItemsHint();
							}
						}, 100);
					});
				}, 100);
			},
			destroyEtcItemsHint() {
				this.etcItemHint?.destroy();
				this.etcItemHint = null;
			},
			getEncodedString(str) {
				return main_core.Text.encode(str);
			}
		},
		watch: {
			'selectedItems.length': function () {
				this.updateSelectedItemsWithData();
			}
		},
		mounted() {
			this.updateSelectedItemsWithData();
		},
		unmounted() {
			this.getUserSelectorDialog().destroy();
		},
		template: `
		<div class="ai__role-master_user-selector">
			<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
				<div
					type="text"
					class="ui-ctl-element"
				>
					<div ref="userSelector" class="ai__role-master_user-selector_inner">
						<ul class="ai__role-master-user-selector_users">
							<li
								v-for="(item, index) in selectedItemsWithData.slice(0, maxCirclesInInput)"
								:style="getSelectedItemStyle(item, index)"
								v-clickable-hint="getEncodedString(item.title)"
								class="ai__role-master-user-selector_user"
							>
								<span v-if="item.entityId === 'department'">
									{{ getDepartmentFirstLetter(item.title) }}
								</span>
							</li>
							<li
								v-if="etcSelectedItemsCount > 0"
								ref="etcItem"
								class="ai__role-master-user-selector_etc-item"
								@mouseenter="showEtcItemsHint"
								@mouseleave="closeEtcItemsHint"
								:style="{left: 24 * this.maxCirclesInInput - 8 + 'px'}"
							>
								<span class="ai__role-master-user-selector_etc-item-plus">+</span>
								<span>{{ etcSelectedItemsCircleNumber }}</span>
							</li>
						</ul>
						<button ref="addBtn" @click="showUserSelector" class="ai__role-master-user-selector_add">
							<span class="ai__role-master-user-selector_add-text">
								{{ $Bitrix.Loc.getMessage('ROLE_MASTER_USER_SELECTOR_ADD_BTN') }}
							</span>
						</button>
					</div>
				</div>
			</div>
			<div v-if="getUserSelectorDialog().getItems().length === 99999" class="ai__role-master_user-selector-loader">
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					<div
						type="text"
						class="ui-ctl-element"
					>
						<div class="ai__role-master_user-selector_inner">
							<ul class="ai__role-master-user-selector_users">
								<li
									v-for="(item, index) in selectedItems.slice(0, maxCirclesInInput)"
									:style="getSelectedItemStyle(item, index)"
									class="ai__role-master-user-selector_user"
								>
								<span v-if="item.entityId === 'department'">
									{{ getDepartmentFirstLetter(item.title) }}
								</span>
								</li>
								<li
									v-if="etcSelectedItemsCount > 0"
									class="ai__role-master-user-selector_etc-item"
									:style="{left: 24 * this.maxCirclesInInput - 8 + 'px'}"
								>
									<span class="ai__role-master-user-selector_etc-item-plus">+</span>
									<span>{{ etcSelectedItemsCircleNumber }}</span>
								</li>
							</ul>
						</div>
					</div>
				</div>
			</div>
		</div>
	`
	};

	const RoleMasterMainStep = {
		components: {
			RoleMasterStep,
			RoleMasterUserSelector,
			RoleMasterAvatarUploader,
			RoleMasterEditor
		},
		emits: ['uploadAvatarFile', 'removeAvatarFile', 'update:name', 'update:description', 'update:items-with-access'],
		props: {
			stepNumber: Number,
			avatar: String,
			name: String,
			description: String,
			itemsWithAccess: {
				type: Array,
				required: false,
				default: () => {
					return [];
				}
			},
			undeselectedItemsWithAccess: {
				type: Array,
				required: false,
				default: () => {
					return [];
				}
			}
		},
		methods: {
			handleAvatarFileUpload(file) {
				this.$emit('uploadAvatarFile', file);
			},
			handleAvatarFileRemove() {
				this.$emit('removeAvatarFile');
			}
		},
		mounted() {
			requestAnimationFrame(() => {
				this.$refs.roleNameInput.focus();
			});
		},
		template: `
		<RoleMasterStep
			:title="$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_MAIN_STEP_TITLE')"
			:step-number="stepNumber"
		>
			<slot>
				<div class="ai__role-master_main-step">
					<div class="ui-form">
						<div class="ui-form-row-inline">
							<div class="ui-form-row">
								<div class="ui-form-label">
									<div class="ui-ctl-label-text">
										{{ $Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_AVATAR_AND_NAME_FIELD') }}
									</div>
								</div>
								<div class="ui-form-content">
									<div class="ui-ctl">
										<RoleMasterAvatarUploader
											:avatar-url="avatar"
											@upload-avatar-file="handleAvatarFileUpload"
											@remove-avatar-file="handleAvatarFileRemove"
										/>
									</div>
									<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
										<input
											ref="roleNameInput"
											:value="name"
											@input="$emit('update:name', $event.target.value)"
											type="text"
											:minlength="1"
											:maxlength="70"
											class="ui-ctl-element"
											:placeholder="$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_AVATAR_AND_NAME_FIELD_PLACEHOLDER')"
										/>
									</div>
								</div>
							</div>
						</div>
						<div class="ui-form-row">
							<div class="ui-form-label">
								<div class="ui-ctl-label-text">
									{{ $Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_USERS_WITH_ACCESS_FIELD') }}
								</div>
							</div>
							<div class="ui-form-content">
								<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
									<RoleMasterUserSelector
										:selected-items="itemsWithAccess"
										:undeselected-items="undeselectedItemsWithAccess"
										@update:selected-items="items => $emit('update:items-with-access', items)"
									/>
								</div>
							</div>
						</div>
						<div class="ui-form-row --with-textarea">
							<div class="ui-form-label">
								<div class="ui-ctl-label-text">
									{{ $Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_DESCRIPTION_FIELD') }}
								</div>
							</div>
							<div class="ui-form-content">
								<div class="ui-ctl ui-ctl-textarea ui-ctl-w100 ui-ctl-no-resize">
									<RoleMasterEditor
										:min-text-length="0"
										:max-text-length="150"
										:text="description"
										:placeholder="$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_DESCRIPTION_FIELD_PLACEHOLDER')"
										@update:text="$emit('update:description', $event)"
									/>
								</div>
							</div>
						</div>
					</div>
				</div>
			</slot>
		</RoleMasterStep>
	`
	};

	const RoleMasterSavingStatus = {
		props: {
			status: String
		},
		emits: ['repeat-request', 'back-to-editor', 'close-master'],
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			RoleMasterBtn
		},
		computed: {
			savingStatus() {
				return RoleSavingStatus;
			},
			IconSet() {
				return ui_iconSet_api_vue.Set;
			},
			ButtonColor() {
				return ui_buttons.ButtonColor;
			}
		},
		methods: {
			showLoader() {
				const loader = new main_loader.Loader({
					size: 80,
					color: getComputedStyle(document.body).getPropertyValue('--ui-color-copilot-primary') ?? '#8e52ec',
					strokeWidth: 4
				});
				loader.show(this.$refs.loaderContainer);
			}
		},
		mounted() {
			if (this.status === RoleSavingStatus.SAVING) {
				this.showLoader();
			}
		},
		updated() {
			if (this.status === RoleSavingStatus.SAVING) {
				this.showLoader();
			}
		},
		template: `
		<div class="ai__role-master_saving-status">
			<div v-if="status === savingStatus.SAVING" class="ai__role-master_saving-loading">
				<div ref="loaderContainer" class="ai__role-master_saving-loader"></div>
				<div class="ai__role-master_saving-loading-text">
					{{ $Bitrix.Loc.getMessage('ROLE_MASTER_LOADER_TEXT') }}
				</div>
			</div>
			<div v-else-if="status === savingStatus.SAVING_SUCCESS" class="ai__role-master_saving-success">
				<div class="ai__role-master_saving-success-top">
					<div class="ai__role-master_saving-success-icon">
						<BIcon
							:name="IconSet.CHECK"
							:size="58"
						/>
					</div>
					<div class="ai__role-master_saving-success-text">
						{{ $Bitrix.Loc.getMessage('ROLE_MASTER_SAVING_DONE') }}
					</div>
				</div>
				<div class="ai__role-master_saving-success-bottom">
					<RoleMasterBtn
						@click="$emit('close-master')"
						:text="$Bitrix.Loc.getMessage('ROLE_MASTER_CLOSE_BTN')"
						:color="ButtonColor.LIGHT_BORDER"
					/>
				</div>
			</div>
			<div v-else-if="status === savingStatus.SAVING_ERROR" class="ai__role-master_saving-error">
				<div class="ai__role-master_saving-error-center">
					<div class="ai__role-master_saving-error-icon">
						<BIcon
							:name="IconSet.NOTE_CIRCLE"
							:size="66"
						/>
					</div>
					<div class="ai__role-master_saving-error-status-text">
						{{ $Bitrix.Loc.getMessage('ROLE_MASTER_SAVE_PROMPT_ON_ERROR_SHORT_TEXT') }}
					</div>
					<RoleMasterBtn
						@click="$emit('repeat-request')"
						:text="$Bitrix.Loc.getMessage('ROLE_MASTER_REPEAT_REQUEST_BTN')"
						:color="ButtonColor.LIGHT_BORDER"
					/>
				</div>
				<div class="ai__role-master_saving-error-bottom">
					<p class="ai__role-master_saving-error-description-text">
						{{ $Bitrix.Loc.getMessage('ROLE_MASTER_SAVE_PROMPT_ON_ERROR_TEXT') }}
					</p>
					<button
						@click="$emit('back-to-editor')"
						class="ai__role-master_back-to-editor-btn"
					>
						<BIcon
							:size="16"
							:name="IconSet.CHEVRON_LEFT"
						/>
						<span class="ai__role-master_back-to-editor-btn-text">
							{{ $Bitrix.Loc.getMessage('ROLE_MASTER_BACK_TO_EDITOR_BTN') }}
						</span>
					</button>
				</div>
			</div>
		</div>
	`
	};

	const settings = main_core.Extension.getSettings('ai.role-master');
	const currentUserId = settings.get('currentUserId');
	const configuredMaxTextLength = settings.get('maxRoleTextLength');
	const maxRoleTextLength = Number.isInteger(configuredMaxTextLength) && configuredMaxTextLength > 0 ? configuredMaxTextLength : 2000;
	const RoleSavingStatus = Object.freeze({
		NONE: 'none',
		SAVING: 'saving',
		SAVING_ERROR: 'saving-error',
		SAVING_SUCCESS: 'saving-success'
	});
	const RoleMaster$1 = {
		name: 'RoleMaster',
		components: {
			RoleMasterTextStep,
			RoleMasterMainStep,
			RoleMasterSavingStatus,
			RoleMasterBtn,
			RoleMasterWarning,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		setup() {
			return {
				uploadedAvatarFile: ui_vue3.shallowRef(null)
			};
		},
		props: {
			id: {
				type: String,
				required: false,
				default: ''
			},
			authorId: String,
			text: String,
			name: String,
			avatar: String,
			description: String,
			avatarUrl: String,
			itemsWithAccess: {
				type: Array,
				required: false,
				default: () => []
			}
		},
		data() {
			return {
				currentStepNumber: 1,
				roleText: this.text,
				roleName: this.name,
				roleAvatar: this.avatar,
				roleAvatarUrl: this.avatarUrl,
				roleDescription: this.description,
				roleItemsWithAccess: this.itemsWithAccess.length > 0 ? this.itemsWithAccess : [['user', currentUserId]],
				roleSavingStatus: RoleSavingStatus.NONE
			};
		},
		computed: {
			isEditRoleMode() {
				return this.id;
			},
			maxTextLength() {
				return maxRoleTextLength;
			},
			minTextLength() {
				return 1;
			},
			isEditMode() {
				return false;
			},
			uploadedAvatarFilePreview() {
				return this.uploadedAvatarFile?.getPreviewUrl() ?? null;
			},
			RoleSavingStatus() {
				return RoleSavingStatus;
			},
			ButtonState() {
				return ui_buttons.ButtonState;
			},
			isRoleTextValid() {
				const length = countRoleText(this.roleText);
				return length >= this.minTextLength && length <= this.maxTextLength;
			},
			roleTextError() {
				if (countRoleText(this.roleText) <= this.maxTextLength) {
					return '';
				}
				if (this.maxTextLength === 2000 && countRoleText(this.text) > this.maxTextLength) {
					return this.$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_TEXT_UPDATE_REQUIRED');
				}
				return this.$Bitrix.Loc.getMessage('ROLE_MASTER_ROLE_TEXT_LIMIT_EXCEEDED', {
					'#LIMIT#': formatRoleTextLimit(this.maxTextLength, settings.get('roleTextNumberFormat'))
				});
			},
			isRoleNameValid() {
				return this.roleName.length > 0 && this.roleName.length <= 70;
			},
			isRoleDescriptionValid() {
				return this.roleDescription.length > 0 && this.roleDescription.length <= 150;
			},
			isRoleDataValid() {
				return this.isRoleTextValid && this.isRoleNameValid && this.isRoleDescriptionValid && this.roleItemsWithAccess.length > 0;
			},
			nextStepBtnState() {
				return this.isRoleTextValid ? '' : this.ButtonState.DISABLED;
			},
			saveBtnState() {
				if (this.isRoleDataValid === false) {
					return ui_buttons.ButtonState.DISABLED;
				}
				if (this.roleSavingStatus === RoleSavingStatus.SAVING) {
					return ui_buttons.ButtonState.CLOCKING;
				}
				return '';
			},
			backIconProps() {
				return {
					size: 16,
					icon: ui_iconSet_api_core.Actions.CHEVRON_LEFT
				};
			},
			warningText() {
				return this.isEditRoleMode && this.itemsWithAccess.length > 1 ? this.$Bitrix.Loc.getMessage('ROLE_MASTER_EDIT_WARNING_TEXT') : '';
			},
			undeselectedItemsWithAccess() {
				if (this.isEditRoleMode) {
					return [['user', this.authorId]];
				}
				return [['user', currentUserId]];
			}
		},
		methods: {
			async saveRole() {
				if (!this.isRoleDataValid) {
					return;
				}
				const action = this.isEditRoleMode ? 'change' : 'create';
				let isLoadFinished = false;
				try {
					setTimeout(() => {
						if (isLoadFinished === false) {
							this.roleSavingStatus = RoleSavingStatus.SAVING;
						}
					}, 100);
					const roleAvatar = await this.getAvatarFile();
					const data = {
						roleText: normalizeRoleText(this.roleText),
						roleTitle: this.roleName,
						roleAvatar,
						roleDescription: this.roleDescription,
						accessCodes: this.roleItemsWithAccess
					};
					if (action === 'change') {
						data.roleCode = this.id;
					}
					await main_core.ajax.runAction(`ai.shareRole.${action}`, {
						data: main_core.Http.Data.convertObjectToFormData(data)
					});
					this.roleSavingStatus = RoleSavingStatus.SAVING_SUCCESS;
					main_core_events.EventEmitter.emit('AI.RoleMasterApp:Save-success', data);
				} catch (e) {
					console.error(e);
					this.roleSavingStatus = RoleSavingStatus.SAVING_ERROR;
					main_core_events.EventEmitter.emit('AI.RoleMasterApp:Save-failed');
				} finally {
					isLoadFinished = true;
				}
			},
			async getAvatarFile() {
				if (!this.uploadedAvatarFile) {
					return null;
				}
				return this.uploadedAvatarFile.getBinary();
			},
			handleAvatarFileUpload(file) {
				this.uploadedAvatarFile = ui_vue3.toRaw(file);
			},
			handleAvatarFileRemove() {
				this.uploadedAvatarFile = null;
				this.roleAvatar = null;
			},
			closeMaster() {
				main_core_events.EventEmitter.emit('AI.RoleMasterApp:Close');
			},
			backToEditor() {
				this.roleSavingStatus = RoleSavingStatus.NONE;
			},
			openHelpdeskSlider() {
				const articleCode = '23184474';
				const Helper = main_core.Reflection.getClass('top.BX.Helper');
				if (Helper) {
					Helper.show(`redirect=detail&code=${articleCode}`);
				}
			}
		},
		template: `
		<div>
			<header></header>
			<main>
				<RoleMasterTextStep
					v-if="currentStepNumber === 1"
					:step-number="1"
					:role-text="roleText"
					:warning-text="warningText"
					:error-text="roleTextError"
					@update:role-text="roleText = $event"
					:max-text-length="maxTextLength"
					:min-text-length="minTextLength"
				/>
				<RoleMasterMainStep
					v-if="currentStepNumber === 2"
					:step-number="2"
					:name="roleName"
					:description="roleDescription"
					:avatar="uploadedAvatarFilePreview || roleAvatarUrl"
					:items-with-access="roleItemsWithAccess"
					:undeselected-items-with-access="undeselectedItemsWithAccess"
					@upload-avatar-file="handleAvatarFileUpload"
					@remove-avatar-file="handleAvatarFileRemove"
					@update:name="roleName = $event"
					@update:description="roleDescription = $event"
					@update:avatar="roleAvatar = $event"
					@update:items-with-access="roleItemsWithAccess = $event"
				/>
			</main>
			<footer class="ai__role-master-app_footer">
				<a
					v-if="currentStepNumber === 1"
					@click="openHelpdeskSlider"
					class="ai__role-master_about-link"
					href="#"
				>
					{{ $Bitrix.Loc.getMessage('ROLE_MASTER_ABOUT_ROLE_MASTER_LINK') }}
				</a>
				<button
					v-if="currentStepNumber > 1"
					@click="currentStepNumber -= 1"
					class="ai__role-master_back-btn"
				>
					<BIcon
						:size="backIconProps.size"
						:name="backIconProps.icon"
					/>
					{{ $Bitrix.Loc.getMessage('ROLE_MASTER_PREV_BUTTON') }}
				</button>
				<RoleMasterBtn
					v-if="currentStepNumber < 2"
					@click="currentStepNumber += 1"
					:state="nextStepBtnState"
					:text="$Bitrix.Loc.getMessage('ROLE_MASTER_NEXT_BUTTON')"
				/>
				<RoleMasterBtn
					v-else
					@click="saveRole"
					:state="saveBtnState"
					:text="$Bitrix.Loc.getMessage('ROLE_MASTER_SAVE_BUTTON')"
				/>
			</footer>

			<div v-if="roleSavingStatus !== RoleSavingStatus.NONE" class="ai__role-master_saving-status-container">
				<RoleMasterSavingStatus
					:status="roleSavingStatus"
					@close-master="closeMaster"
					@back-to-editor="backToEditor"
					@repeat-request="saveRole"
				/>
			</div>
		</div>
	`
	};

	const RoleMasterEvents = {
		CLOSE: 'close',
		SAVE_SUCCESS: 'save-success'
	};
	class RoleMaster extends main_core_events.EventEmitter {
		#roleMasterOptions;
		#app;
		constructor(options) {
			super(options);
			this.setEventNamespace('AI.RoleMaster');
			this.#roleMasterOptions = options;
		}
		render() {
			main_core_events.EventEmitter.subscribe('AI.RoleMasterApp:Close', () => {
				this.emit(RoleMasterEvents.CLOSE);
			});
			main_core_events.EventEmitter.subscribe('AI.RoleMasterApp:Save-success', event => {
				this.emit(RoleMasterEvents.SAVE_SUCCESS, event.getData());
			});
			const appContainer = main_core.Tag.render`<div class="ai__role-master-app-container"></div>`;
			this.#app = ui_vue3.BitrixVue.createApp(RoleMaster$1, {
				id: this.#roleMasterOptions.id ?? '',
				authorId: this.#roleMasterOptions.authorId ?? '',
				name: this.#roleMasterOptions.name ?? '',
				text: this.#roleMasterOptions.text ?? '',
				description: this.#roleMasterOptions?.description ?? '',
				avatarUrl: this.#roleMasterOptions?.avatarUrl ?? '',
				itemsWithAccess: this.#roleMasterOptions?.itemsWithAccess ?? []
			});
			this.#app.mount(appContainer);
			return appContainer;
		}
		destroy() {
			this.#app?.unmount();
		}
		static validateOptions(options) {
			if (!options) {
				return;
			}
			if (options && main_core.Type.isObject(options) === false) {
				throw new Error('AI.RoleMaster: options must be the object');
			}
			if (options.id && main_core.Type.isStringFilled(options.id) === false) {
				throw new Error('AI.RoleMaster: id option must be the filled string');
			}
			if (options.text && main_core.Type.isStringFilled(options.text) === false) {
				throw new Error('AI.RoleMaster: roleText option must be the filled string');
			}
			if (options.avatarUrl && main_core.Type.isStringFilled(options.avatarUrl) === false) {
				throw new Error('AI.RoleMaster: avatar option must be the url string');
			}
			if (options.description && main_core.Type.isStringFilled(options.description) === false) {
				throw new Error('AI.RoleMaster: description option must be the filled string');
			}
			if (options.name && main_core.Type.isStringFilled(options.name) === false) {
				throw new Error('AI.RoleMaster: name option must be the filled string');
			}
			if (options.itemsWithAccess && main_core.Type.isArrayFilled(options.itemsWithAccess) === false) {
				throw new Error('AI.RoleMaster: users option must be the array.');
			}
		}
	}

	const RoleMasterPopupEvents = Object.freeze({
		OPEN: 'open',
		CANCEL: 'cancel',
		SAVE_SUCCESS: 'role-save-success',
		SAVE_FAILED: 'role-save-success'
	});
	class RoleMasterPopup extends main_core.Event.EventEmitter {
		#roleMasterOptions;
		#popup = null;
		#roleMaster;
		#cancelledRoleSavingHandler;
		constructor(options = {}) {
			super(options);
			this.setEventNamespace('AI.RoleMaster');
			this.#validateOptions(options);
			this.#roleMasterOptions = options.roleMaster || {};
		}
		async sendAnalytics(event) {
			try {
				const {
					sendData
				} = await main_core.Runtime.loadExtension('ui.analytics');
				const sendDataOptions = {
					event,
					status: 'success',
					tool: 'ai',
					category: 'roles_saving'
				};
				sendData(sendDataOptions);
			} catch (e) {
				console.error('AI: RolesDialog: Can\'t send analytics', e);
			}
		}
		show() {
			if (!this.#popup) {
				this.#popup = this.#initPopup();
			}
			this.sendAnalytics(RoleMasterPopupEvents.OPEN);
			this.#cancelledRoleSavingHandler = this.#cancelRoleSavingAnalyticEvent.bind(this);
			main_core.bind(this.#popup.closeIcon, 'click', this.#cancelledRoleSavingHandler);
			this.#popup.show();
		}
		hide() {
			this.#popup?.close();
		}
		#initPopup() {
			return new main_popup.Popup({
				id: 'role-master-popup',
				width: 360,
				minHeight: 592,
				content: this.#renderPopupContent(),
				cacheable: false,
				closeIcon: true,
				overlay: true,
				padding: 17,
				borderRadius: '12px',
				events: {
					onPopupClose: () => {
						this.#popup = null;
						this.#roleMaster.unsubscribeAll(RoleMasterEvents.CLOSE);
						this.#roleMaster.unsubscribeAll(RoleMasterEvents.SAVE_SUCCESS);
						this.#roleMaster.destroy();
					}
				}
			});
		}
		#cancelRoleSavingAnalyticEvent() {
			this.sendAnalytics(RoleMasterPopupEvents.CANCEL);
		}
		#renderPopupContent() {
			this.#roleMaster = new RoleMaster({
				...this.#roleMasterOptions
			});
			this.#roleMaster.subscribeOnce(RoleMasterEvents.CLOSE, () => {
				this.#popup.close();
			});
			this.#roleMaster.subscribeOnce(RoleMasterEvents.SAVE_SUCCESS, event => {
				this.emit(RoleMasterPopupEvents.SAVE_SUCCESS, event.getData());
			});
			const headerText = this.#roleMasterOptions.id === undefined ? main_core.Loc.getMessage('ROLE_MASTER_POPUP_TITLE') : main_core.Loc.getMessage('ROLE_MASTER_POPUP_TITLE_EDIT_MODE');
			return main_core.Tag.render`
			<div class="ai__role-master-popup-content">
				<header class="ai__role-master-popup-content-header">
					${headerText}
				</header>
				<div class="ai__role-master-popup-content-main">
					${this.#roleMaster.render()}
				</div>
			</div>
		`;
		}
		#validateOptions(options) {
			RoleMaster.validateOptions(options.roleMaster);
		}
	}

	exports.RoleMaster = RoleMaster;
	exports.RoleMasterPopup = RoleMasterPopup;
	exports.RoleMasterPopupEvents = RoleMasterPopupEvents;

})(this.BX.AI = this.BX.AI || {}, BX, BX.Event, BX.Vue3, BX.Vue3.Components, BX.UI, BX.UI, BX.UI, BX.UI.Uploader, BX.UI.IconSet, BX.UI.Notification, window, window, BX.Main, BX.UI.EntitySelector, BX, BX.UI.IconSet);
//# sourceMappingURL=role-master.bundle.js.map
