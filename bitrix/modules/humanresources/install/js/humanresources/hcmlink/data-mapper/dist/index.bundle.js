/* eslint-disable */
this.BX = this.BX || {};
this.BX.Humanresources = this.BX.Humanresources || {};
(function (exports, main_core_events, ui_vue3, humanresources_hcmlink_api, main_core, ui_alerts, ui_iconSet_actions, ui_entitySelector, ui_avatar, ui_iconSet_api_core, main_popup, im_v2_lib_dateFormatter, ui_buttons, ui_iconSet_api_vue, ui_dialogs_messagebox, ui_a11y, ui_sidepanel_layout) {
	'use strict';

	const Separator = {
		name: 'Separator',
		props: {
			hasLink: {
				required: true,
				type: Boolean
			},
			mode: {
				type: String,
				required: true
			}
		},
		computed: {
			styleObject() {
				return {
					'--ui-icon-set__icon-color': this.hasLink ? '#FFC34D' : '#D5D7DB'
				};
			},
			iconClasses() {
				return {
					'--arrow-right': this.hasLink,
					'--delete-hyperlink': !this.hasLink,
					'--color-orange': this.hasLink && this.mode === 'direct',
					'--color-blue': this.hasLink && this.mode === 'reverse'
				};
			}
		},
		template: `
		<div class="hr-hcmlink-separator__container" ref="container">
			<div
				class="ui-icon-set hr-hcmlink-separator__container-icon"
				:class="iconClasses"
			></div>
		</div>
	`
	};

	const PersonItem = {
		name: 'PersonItem',
		props: {
			config: {
				required: true,
				type: {
					companyId: Number,
					mode: String,
					isHideInfoAlert: Boolean
				}
			},
			mappedUserIds: {
				required: true,
				type: Array
			},
			suggestId: {
				required: false,
				type: [Number, null]
			}
		},
		data() {
			return {
				isBorderedEmployee: this.config.mode === 'direct'
			};
		},
		emits: ['addEntity', 'removeEntity'],
		mounted() {
			const selector = this.config.mode === 'direct' ? this.getPersonTagSelector() : this.getUserTagSelector();
			selector.renderTo(this.$refs.container);
		},
		methods: {
			getUserTagSelector() {
				let preselectedItem = [];
				if (main_core.Type.isNumber(this.suggestId)) {
					preselectedItem = ['user', this.suggestId];
					this.$emit('addEntity', {
						id: this.suggestId
					});
				}
				const selector = new ui_entitySelector.TagSelector({
					multiple: false,
					events: {
						onTagRemove: event => {
							const {
								tag
							} = event.getData();
							this.handleItemRemove(tag);
						},
						onTagAdd: event => {
							const {
								tag
							} = event.getData();
							this.handleItemSelect(tag);
						}
					},
					addButtonCaption: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SELECTOR_BUTTON_CAPTION'),
					showCreateButton: false,
					dialogOptions: {
						id: 'hcmlink-user-dialog',
						width: 380,
						searchOptions: {
							allowCreateItem: false
						},
						entities: [{
							id: 'user',
							options: {
								'!userId': this.mappedUserIds,
								inviteEmployeeLink: false,
								intranetUsersOnly: true,
								nameTemplate: '#LAST_NAME# #NAME# #SECOND_NAME#',
								activeUsers: null
							}
						}],
						preselectedItems: [preselectedItem],
						tabs: [{
							id: 'user',
							title: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_DIALOG_TAB_TITLE_USER')
						}],
						recentTabOptions: {
							visible: false
						}
					}
				});
				main_core.Dom.addClass(selector.getOuterContainer(), 'hr-hcmlink-item-employee__user-container');
				return selector;
			},
			getPersonTagSelector() {
				let preselectedItem = [];
				if (main_core.Type.isNumber(this.suggestId)) {
					preselectedItem = ['hcmlink-person-data', this.suggestId];
					this.$emit('addEntity', {
						id: this.suggestId
					});
				}
				const selector = new ui_entitySelector.TagSelector({
					multiple: false,
					events: {
						onTagRemove: event => {
							const {
								tag
							} = event.getData();
							this.handleItemRemove(tag);
						},
						onTagAdd: event => {
							const {
								tag
							} = event.getData();
							this.handleItemSelect(tag);
						}
					},
					addButtonCaption: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SELECTOR_BUTTON_CAPTION'),
					showCreateButton: false,
					tagTextColor: '#333',
					tagBgColor: '#FFF1D6',
					tagFontWeight: '400',
					dialogOptions: {
						id: 'hcmlink-person-dialog',
						enableSearch: true,
						width: 380,
						searchOptions: {
							allowCreateItem: false
						},
						entities: [{
							id: 'hcmlink-person-data',
							options: {
								companyId: this.config.companyId,
								inviteEmployeeLink: false,
								nameTemplate: '#LAST_NAME# #FIRST_NAME# #PATRONYMIC_NAME#'
							},
							dynamicLoad: true,
							dynamicSearch: true,
							enableSearch: true,
							searchFields: [{
								name: 'snils'
							}, {
								name: 'subtitle',
								searchable: false,
								system: true
							}]
						}],
						preselectedItems: [preselectedItem],
						tabs: [{
							id: 'persons',
							title: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_DIALOG_TAB_TITLE_PERSON')
						}],
						recentTabOptions: {
							visible: false
						}
					}
				});
				main_core.Dom.addClass(selector.getOuterContainer(), 'hr-hcmlink-item-employee__person-container');
				return selector;
			},
			handleItemRemove(tag) {
				this.$emit('removeEntity', {
					id: tag.id
				});
			},
			handleItemSelect(tag) {
				this.$emit('addEntity', {
					id: tag.id
				});
			}
		},
		template: `
		<div 
			class="hr-hcmlink-item-employee__container"
			ref="container"
		></div>
	`
	};

	const MODE_DIRECT = 'direct';
	const idleState = Object.freeze({
		excluded: false,
		legalDataMissing: false,
		canExclude: false,
		canRemoveFromSigning: false
	});

	/**
	 * What a row of the document preparation window shows beside the participant. Everything here comes
	 * from the server answer and from the parameters the window was opened with: the window neither
	 * guesses the state of the exclusion list nor reads the profile of the participant.
	 */
	function resolveUserRowState(userId, mode, preparation) {
		// The mode "from 1C" addresses persons instead of users and stays as it was.
		if (mode !== MODE_DIRECT) {
			return idleState;
		}
		const excluded = includesId(preparation.excludedUserIds, userId);
		return {
			excluded,
			// A window opened without the set knows nothing about legal data and says nothing about it.
			legalDataMissing: excluded && Array.isArray(preparation.filledLegalDataUserIds) && !includesId(preparation.filledLegalDataUserIds, userId),
			// Matching is never lost from this window: a matched participant gets no action at all.
			canExclude: preparation.canManageExclusions === true && !excluded && !includesId(preparation.matchedUserIds, userId),
			// Removal belongs to a document, so a window opened outside of one cannot offer it.
			canRemoveFromSigning: isFilledString(preparation.documentUid) && isFilledString(preparation.removeFromSigningLabel)
		};
	}
	function includesId(ids, userId) {
		return Array.isArray(ids) && ids.some(id => Number(id) === Number(userId));
	}
	function isFilledString(value) {
		return main_core.Type.isStringFilled(value);
	}

	const UserItem = {
		name: 'UserItem',
		props: {
			item: {
				type: Object,
				required: true
			},
			mode: {
				type: String,
				required: true
			},
			// What the window of document preparation knows about the participants beside the rows: the sets
			// answered by the server and the parameters the window was opened with.
			documentPreparation: {
				type: Object,
				required: false,
				default: () => ({})
			}
		},
		emits: ['excludeUser', 'removeFromSigning'],
		mounted() {
			if (this.mode === 'direct') {
				this.getUserAvatarEntity().renderTo(this.$refs.avatarContainer);
			}
		},
		watch: {
			// The exclusion takes the action that carried it away with the state of the row, and a focus left
			// on a removed node falls through to the body.
			rowState(state, previous) {
				const excludeActionGone = previous.canExclude && !state.canExclude;
				if (excludeActionGone && this.$refs.excludeAction === document.activeElement) {
					this.moveFocusOffExcludeAction();
				}
			}
		},
		methods: {
			getUserAvatarEntity() {
				return new ui_avatar.AvatarRound({
					size: 36,
					userName: this.item.name,
					baseColor: '#FF7C78',
					userpicPath: this.item.avatarLink
				});
			},
			onExclude() {
				this.$emit('excludeUser', this.item.id);
			},
			onRemoveFromSigning() {
				this.$emit('removeFromSigning', this.item.id);
			},
			/**
			 * The neighbouring action outlives the change of state, so it takes the focus while the button
			 * that held it is still on the screen. A row without a neighbour keeps the focus on its own
			 * status, which appears with the very render that removes the button.
			 */
			moveFocusOffExcludeAction() {
				if (this.$refs.removeAction) {
					this.$refs.removeAction.focus();
					return;
				}
				this.$nextTick(() => {
					this.$refs.status?.focus();
				});
			}
		},
		computed: {
			displayName() {
				return this.item.fullName ?? this.item.name;
			},
			rowState() {
				return resolveUserRowState(this.item.id, this.mode, this.documentPreparation);
			},
			excludedText() {
				return main_core.Loc.getMessage('HCMLINK_MAPPER_EXCLUDED_STATUS');
			},
			noLegalDataText() {
				return main_core.Loc.getMessage('HCMLINK_MAPPER_EXCLUDED_NO_DATA');
			},
			excludeActionText() {
				return main_core.Loc.getMessage('HCMLINK_MAPPER_EXCLUDE_ACTION');
			},
			// The phrase belongs to sign: the action is about the document, and the window only shows it.
			removeFromSigningText() {
				return this.documentPreparation.removeFromSigningLabel;
			},
			// Both actions read the same in every row, so each of them is named by its own text plus the
			// name of the participant it belongs to. One row per participant, so the id holds within the list.
			nameId() {
				return `hr-hcmlink-item-user-name-${this.mode}-${this.item.id}`;
			},
			excludeActionId() {
				return `hr-hcmlink-item-user-exclude-${this.mode}-${this.item.id}`;
			},
			removeFromSigningActionId() {
				return `hr-hcmlink-item-user-remove-${this.mode}-${this.item.id}`;
			},
			// One row per participant, so the row of a participant is addressed by their identifier.
			rowTestId() {
				return `hr-hcmlink-mapper-user-${this.item.id}`;
			}
		},
		template: `
		<div
			class="hr-hcmlink-item-user__container"
			:class="{'hr-hcmlink-item-user__container_person': mode === 'reverse'}"
			:data-testid="rowTestId"
			ref="container"
		>
			<div v-if="this.mode === 'direct'" class="hr-hcmlink-item-user__avatar" ref="avatarContainer"></div>
			<div class="hr-hcmlink-item-user_info">
				<div class="hr-hcmlink-item-user__info-name" :id="nameId" :title="displayName">{{ displayName }}</div>
				<div class="hr-hcmlink-item-user__info-position" :title="item.position">{{ item.position }}</div>
				<div
					v-if="rowState.excluded"
					ref="status"
					class="hr-hcmlink-item-user__status"
					data-testid="hr-hcmlink-mapper-user-excluded"
					tabindex="-1"
				>
					<span class="hr-hcmlink-item-user__status-value">{{ excludedText }}</span>
					<span
						v-if="rowState.legalDataMissing"
						class="hr-hcmlink-item-user__status-note"
						data-testid="hr-hcmlink-mapper-user-no-legal-data"
					>{{ noLegalDataText }}</span>
				</div>
				<div v-if="rowState.canExclude || rowState.canRemoveFromSigning" class="hr-hcmlink-item-user__actions">
					<button
						v-if="rowState.canExclude"
						:id="excludeActionId"
						type="button"
						class="hr-hcmlink-item-user__action"
						data-testid="hr-hcmlink-mapper-user-exclude"
						ref="excludeAction"
						:aria-labelledby="excludeActionId + ' ' + nameId"
						@click="onExclude"
					>{{ excludeActionText }}</button>
					<button
						v-if="rowState.canRemoveFromSigning"
						:id="removeFromSigningActionId"
						type="button"
						class="hr-hcmlink-item-user__action"
						data-testid="hr-hcmlink-mapper-user-remove-from-signing"
						ref="removeAction"
						:aria-labelledby="removeFromSigningActionId + ' ' + nameId"
						@click="onRemoveFromSigning"
					>{{ removeFromSigningText }}</button>
				</div>
			</div>
		</div>
	`
	};

	const MoreOptions = {
		name: 'MoreOption',
		methods: {
			showMenu() {
				const popupMenu = main_popup.PopupMenu.create({
					id: 'humanresources-mapper-menu-line-option',
					autoHide: true,
					bindElement: this.$refs.container,
					items: [{
						text: 'first',
						onclick: (event, item) => {
							item.menuWindow.close();
						}
					}, {
						text: 'second',
						onclick: (event, item) => {
							item.menuWindow.close();
						}
					}]
				});
				popupMenu.show();
			}
		},
		mounted() {
			new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Main.MORE_INFORMATION,
				size: 24,
				color: getComputedStyle(document.body).getPropertyValue('--ui-color-palette-gray-30')
			}).renderTo(this.$refs.container);
		},
		template: `
		<div class="hr-hcmlink-more-options__container">
			<span 
				ref="container"
				@click="showMenu"
			></span>
		</div>
	`
	};

	const Line = {
		name: 'Line',
		props: {
			item: {
				type: Object,
				required: true
			},
			mappedUserIds: {
				type: Array,
				required: true
			},
			documentPreparation: {
				type: Object,
				required: false,
				default: () => ({})
			},
			config: {
				required: true,
				type: {
					companyId: Number,
					mode: String,
					isHideInfoAlert: Boolean
				}
			}
		},
		data() {
			return {
				hasLink: false
			};
		},
		emits: ['createLink', 'removeLink', 'excludeUser', 'removeFromSigning'],
		components: {
			PersonItem,
			UserItem,
			Separator,
			MoreOptions
		},
		methods: {
			onAddEntity(options) {
				if (this.config.mode === 'direct') {
					this.$emit('createLink', {
						userId: this.item.id,
						personId: options.id
					});
					this.hasLink = true;
				} else {
					this.$emit('createLink', {
						userId: options.id,
						personId: this.item.id
					});
					this.hasLink = true;
				}
			},
			onRemoveEntity(options) {
				const userId = this.config.mode === 'direct' ? this.item.id : options.id;
				this.$emit('removeLink', {
					userId
				});
				this.hasLink = false;
			},
			onExcludeUser(userId) {
				this.$emit('excludeUser', userId);
			},
			onRemoveFromSigning(userId) {
				this.$emit('removeFromSigning', userId);
			}
		},
		template: `
		<div class="hr-hcmlink-sync__line-container">
			<div class="hr-hcmlink-sync__line-left-container">
				<UserItem
					:item=item
						:mode="config.mode"
					:documentPreparation=documentPreparation
					@excludeUser="onExcludeUser"
					@removeFromSigning="onRemoveFromSigning"
				></UserItem>
				<Separator
					:hasLink=hasLink
					:mode="config.mode"
				></Separator>
			</div>
			<div class="hr-hcmlink-sync__line-right-container" :class="this.config.mode === 'direct' ? '--person' : '--user'">
				<PersonItem
					:config=config
					:suggestId="item.suggestId"
					:mappedUserIds=mappedUserIds
					@addEntity="onAddEntity"
					@removeEntity="onRemoveEntity"
				></PersonItem>
			</div>
		</div>
	`
	};

	const ColumnTitle = {
		name: 'ColumnTitle',
		props: {
			mode: {
				type: String,
				required: true
			}
		},
		template: `
		<template v-if="mode === 'direct'">
			<div class="hr-hcmlink-sync__column-title-container">
				<div>
					{{ $Bitrix.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_COLUMN_TITLE_BITRIX') }}
				</div>
				<div>
					{{ $Bitrix.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_COLUMN_TITLE_ZUP') }}
				</div>
			</div>
		</template>
		<template v-else>
			<div class="hr-hcmlink-sync__column-title-container">
				<div>
					{{ $Bitrix.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_COLUMN_TITLE_ZUP') }}
				</div>
				<div>
					{{ $Bitrix.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_COLUMN_TITLE_BITRIX') }}
				</div>
			</div>
		</template>
	`
	};

	const EventList = Object.freeze({
		HR_DATA_MAPPER_FOOTER_DISPLAY: 'hr-data-mapper-footer-display',
		HR_DATA_MAPPER_FORCE_SYNC: 'hr-data-mapper-force-sync',
		HR_DATA_MAPPER_DATA_WAS_SAVED: 'hr-data-mapper-data-was-saved',
		HR_DATA_MAPPER_CLEAR_SEARCH_INPUT: 'hr-data-mapper-clear-search-input',
		HR_DATA_MAPPER_DONE: 'hr-data-mapper-done'
	});
	const Status = Object.freeze({
		done: 'done',
		pending: 'pending',
		loading: 'loading',
		salaryDone: 'salaryDone',
		searchNotFound: 'searchNotFound'
	});

	// EVENT-01: the only way the document preparation window asks to remove a participant from the
	// document. The window publishes it, the banner of sign that opened the window handles it.
	const MEMBER_REMOVE_REQUESTED_EVENT = 'BX.Humanresources.HcmLink.DataMapper:onMemberRemoveRequested';

	const Counter = {
		name: 'Counter',
		props: {
			countAllPersonsForMap: {
				required: true,
				type: Number
			},
			countMappedPersons: {
				required: true,
				type: Number
			},
			countUnmappedPersons: {
				required: true,
				type: Number
			},
			mode: {
				required: true,
				type: String
			},
			lastJobFinishedAt: {
				required: false,
				type: Date,
				default: null
			}
		},
		computed: {
			leftCounterPhrase() {
				return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_PAGE_UNMAPPED_TITLE_MSGVER_1', {
					'[SPAN]': '<span class="hr-hcmlink-sync__counter_count-accent">',
					'[/SPAN]': '</span>',
					'#COUNT#': main_core.Text.encode(this.countUnmappedPersons)
				});
			},
			formatDate() {
				if (this.lastJobFinishedAt) {
					return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_COUNTER_RIGHT', {
						'#FORMATTED_DATE#': im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(this.lastJobFinishedAt, im_v2_lib_dateFormatter.DateTemplate.messageReadStatus)
					});
				}
				return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_COUNTER_RIGHT', {
					'#FORMATTED_DATE#': main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_COUNTER_RIGHT_DATE_NEVER')
				});
			}
		},
		methods: {
			forceSync() {
				main_core_events.EventEmitter.emit(EventList.HR_DATA_MAPPER_FORCE_SYNC);
			}
		},
		template: `
		<div v-html="leftCounterPhrase" class="hr-hcmlink-sync__toolbar-bubble hr-hcmlink-sync__counter_container-left"/>
		<div class="hr-hcmlink-sync__toolbar-bubble hr-hcmlink-sync__counter_container-right">
			<div class="hr-hcmlink-sync__toolbar-format-date">{{formatDate}}</div>
			<div class="hr-hcmlink-sync__toolbar-separator"></div>
			<div 
				class="hr-hcmlink-sync__toolbar-update-button"
				@click="forceSync"
			>
				{{ $Bitrix.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_COUNTER_RIGHT_UPDATE_BUTTON') }}
			</div>
		</div>
	`
	};

	const StateScreen = {
		name: 'StateScreen',
		props: {
			status: {
				required: true,
				type: String
			},
			isBlock: {
				type: Boolean,
				default: false
			},
			mode: {
				required: true,
				type: String
			}
		},
		emits: ['completeMapping', 'abortSync'],
		mounted() {
			this.getCloseButton().renderTo(this.$refs.buttonContainer);
			this.getAbortSyncButton().renderTo(this.$refs.abortSyncButtonContainer);
		},
		methods: {
			getCloseButton() {
				const text = this.status === Status.done ? main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_BUTTON_CLOSE') : main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_BUTTON_SALARY_CLOSE');
				return new ui_buttons.Button({
					color: ui_buttons.Button.Color.LIGHT_BORDER,
					round: true,
					size: ui_buttons.Button.Size.LARGE,
					text,
					onclick: () => {
						this.$emit('completeMapping');
						BX.SidePanel.Instance.getTopSlider().close();
					}
				});
			},
			getAbortSyncButton() {
				return new ui_buttons.Button({
					color: ui_buttons.Button.Color.LIGHT_BORDER,
					round: true,
					size: ui_buttons.Button.Size.LARGE,
					text: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_ABORT_LOAD_BUTTON'),
					onclick: () => {
						this.$emit('abortSync');
					}
				});
			}
		},
		computed: {
			title() {
				switch (this.status) {
					case Status.loading:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_TITLE_STATUS_LOADING');
					case Status.pending:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_TITLE_STATUS_PENDING');
					case Status.done:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_TITLE_STATUS_DONE');
					case Status.salaryDone:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_TITLE_STATUS_SALARY_DONE');
					case Status.searchNotFound:
						return this.mode === 'direct' ? main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_TITLE_STATUS_SEARCH_NOT_FOUND_DIRECT') : main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_TITLE_STATUS_SEARCH_NOT_FOUND_REVERSE');
					default:
						return '';
				}
			},
			description() {
				switch (this.status) {
					case Status.loading:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_DESCRIPTION_STATUS_LOADING');
					case Status.pending:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_DESCRIPTION_STATUS_PENDING_MSGVER_1');
					case Status.done:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_DESCRIPTION_STATUS_DONE');
					case Status.salaryDone:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_DESCRIPTION_STATUS_SALARY_DONE');
					case Status.searchNotFound:
						return main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_STATE_DESCRIPTION_STATUS_SEARCH_NOT_FOUND');
					default:
						return '';
				}
			},
			stateClassList() {
				return {
					'--done': this.isDoneState,
					'--pending': this.isPendingState,
					'--search-not-found': this.status === Status.searchNotFound,
					'--block': this.isBlock,
					'--flex': !this.isBlock
				};
			},
			isDoneState() {
				return [Status.done, Status.salaryDone].includes(this.status);
			},
			isPendingState() {
				return [Status.pending, Status.loading].includes(this.status);
			}
		},
		template: `
		<div class="hr-hcmlink-mapping-person__state-screen" :class="stateClassList">
			<div class="hr-hcmlink-mapping-person__state-screen_icon"></div>
			<div 
				class="hr-hcmlink-mapping-person__state-screen_title"
				v-html="title"
			>
			</div>
			<div 
				class="hr-hcmlink-mapping-person__state-screen_desc"
				v-html="description"
			>
			</div>
			<div 
				v-if="isDoneState"
				class="hr-hcmlink-mapping-person__state-screen_close-button" ref="closeButtonContainer"
			></div>
			<div 
				v-if="status === 'pending'"
				class="hr-hcmlink-mapping-person__state-screen_abort-sync-button" ref="abortSyncButtonContainer"
			></div>
		</div>
	`
	};

	const SearchBar = {
		name: 'SearchBar',
		props: {
			placeholder: {
				required: false,
				type: String
			},
			// how many milliseconds passes before emitting 'onSearch' event after input
			debounceWait: {
				required: false,
				default: 0
			}
		},
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			focus: {
				mounted(el) {
					el.focus();
				}
			}
		},
		data() {
			return {
				showSearchBar: false,
				searchQuery: '',
				debounceTimer: null
			};
		},
		mounted() {
			this.$Bitrix.eventEmitter.subscribe(EventList.HR_DATA_MAPPER_DATA_WAS_SAVED, this.clearInput);
			this.$Bitrix.eventEmitter.subscribe(EventList.HR_DATA_MAPPER_CLEAR_SEARCH_INPUT, this.clearInput);
		},
		unmounted() {
			this.$Bitrix.eventEmitter.unsubscribe(EventList.HR_DATA_MAPPER_DATA_WAS_SAVED, this.clearInput);
			this.$Bitrix.eventEmitter.unsubscribe(EventList.HR_DATA_MAPPER_CLEAR_SEARCH_INPUT, this.clearInput);
		},
		emits: ['search'],
		computed: {
			IconSet() {
				return ui_iconSet_api_vue.Set;
			}
		},
		methods: {
			onBlur() {
				if (this.searchQuery.length === 0) {
					this.searchQuery = '';
					this.hideSearchbar();
				}
			},
			clearInput() {
				this.searchQuery = '';
			},
			toggleSearchbar() {
				if (this.showSearchBar) {
					this.showSearchBar = false;
					this.searchQuery = '';
					return;
				}
				this.showSearchBar = true;
			},
			onAfterEnter() {
				if (this.$refs.searchNameInput) {
					this.$refs.searchNameInput.focus();
				}
			},
			hideSearchbar() {
				this.showSearchBar = false;
			},
			clearSearch() {
				if (this.$refs.searchNameInput) {
					this.searchQuery = '';
					this.$refs.searchNameInput.focus();
				}
			}
		},
		watch: {
			searchQuery(query) {
				if (this.debounceTimer) {
					clearTimeout(this.debounceTimer);
				}
				this.debounceTimer = setTimeout(() => {
					this.$emit('search', query);
				}, this.debounceWait);
			}
		},
		template: `
		<div
			class="hr-hcmlink-sync__content-search-container"
		>
			<transition
				name="hr-hcmlink-sync__search-transition"
				@after-enter="onAfterEnter"
				mode="out-in"
			>
				<div
					class="hr-hcmlink-sync__content-search-block__search"
					@click="toggleSearchbar"
					key="searchIcon"
					v-if="!showSearchBar"
				>
					<BIcon :name="IconSet.SEARCH_2" :size="24" class="hr-hcmlink-sync__search-icon"></BIcon>
				</div>
				<div
					class="hr-hcmlink-sync__content-search-block__search-bar"
					key="searchBar"
					v-else
				>
					<input
						ref="searchNameInput"
						v-model="searchQuery"
						v-focus
						type="text"
						:placeholder="!searchQuery ? placeholder : ''"
						class="hr-hcmlink-sync__content-search-block__search-input"
						@blur="onBlur"
					>
					<div
						@click="clearSearch"
						class="hr-hcmlink-sync__content-search-block__search-reset"
					>
						<div class="hr-hcmlink-sync__content-search-block__search-cursor"></div>
						<BIcon
							:name="IconSet.CROSS_30"
							:size="24"
							color="#959ca4"
						></BIcon>
					</div>
				</div>
			</transition>
		</div>
	`
	};

	const HELPDESK_CODE = '23343056';
	const Page = {
		name: 'Page',
		props: {
			collection: {
				required: true,
				type: Array
			},
			mappedUserIds: {
				required: true,
				type: Array
			},
			documentPreparation: {
				required: false,
				type: Object,
				default: () => ({})
			},
			config: {
				required: true,
				type: {
					companyId: Number,
					isHideInfoAlert: Boolean,
					mode: 'direct' | 'reverse'
				}
			},
			searchActive: {
				required: true,
				type: Boolean
			},
			dataLoading: {
				required: true,
				type: Boolean
			}
		},
		components: {
			Line,
			ColumnTitle,
			Counter,
			StateScreen,
			SearchBar
		},
		emits: ['createLink', 'removeLink', 'closeAlert', 'search', 'excludeUser', 'removeFromSigning'],
		mounted() {
			if (!this.config.isHideInfoAlert) {
				this.createAlert();
			}
		},
		computed: {
			isSearchResultEmpty() {
				return this.collection.length === 0 && this.searchActive;
			},
			searchPlaceholder() {
				return this.config.mode === 'direct' ? main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_USERS_SEARCH_PLACEHOLDER_DIRECT') : main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_USERS_SEARCH_PLACEHOLDER_REVERSE');
			}
		},
		methods: {
			createAlert() {
				const moreButton = main_core.Tag.render`<span class="hr-hcmlink-mapping-alert-container__more-button">${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SHOW_MORE_BUTTON')}</span>`;
				const alert = new ui_alerts.Alert({
					text: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_ALERT_INFO'),
					color: ui_alerts.Alert.Color.PRIMARY,
					size: ui_alerts.Alert.Size.MD,
					closeBtn: true,
					animated: true,
					customClass: 'hr-hcmlink-mapping-alert-container',
					afterMessageHtml: moreButton
				});
				alert.renderTo(this.$refs.alertContainer);
				main_core.Event.bind(alert.getCloseBtn(), 'click', this.onCloseAlertButton);
				main_core.Event.bind(moreButton, 'click', this.showDocumentation);
			},
			showDocumentation(event) {
				if (top.BX.Helper) {
					event.preventDefault();
					top.BX.Helper.show(`redirect=detail&code=${HELPDESK_CODE}`);
				}
			},
			onCloseAlertButton() {
				this.$emit('closeAlert');
			},
			onCreateLink(options) {
				this.$emit('createLink', options);
			},
			onRemoveLink(options) {
				this.$emit('removeLink', options);
			},
			onSearchPersonName(query) {
				this.$emit('search', query);
			},
			onExcludeUser(userId) {
				this.$emit('excludeUser', userId);
			},
			onRemoveFromSigning(userId) {
				this.$emit('removeFromSigning', userId);
			}
		},
		template: `
		<div 
			class="hr-hcmlink-sync__page-subtitle-box"
			:class="{'--alert-hidden': config.isHideInfoAlert}"
		>
			<div class="hr-hcmlink-sync__page-subtitle">
				{{ $Bitrix.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_DIALOG_PAGE_TITLE') }}
			</div>
			<div class="hr-hcmlink-sync__search-container">
				<SearchBar
					:placeholder="searchPlaceholder"
					:debounceWait="500"
					@search="onSearchPersonName"
				/>
			</div>
		</div>
		<div
			ref="alertContainer"
			class="hr-hcmlink-mapping-alert"
			:class="{'--hide': config.isHideInfoAlert}"
		></div>
		<div  v-if="isSearchResultEmpty" class="hr-hcmlink-mapping-page-state-container">
			<StateScreen
				status="searchNotFound"
				:isBlock="true"
				:mode=config.mode
			></StateScreen>
		</div>
		<div v-if="!isSearchResultEmpty && !dataLoading" class="hr-hcmlink-mapping-page-container" ref="container">
			<div class="hr-hcmlink-mapping-page-container__wrapper">
				<ColumnTitle
					:mode=config.mode
				></ColumnTitle>
				<div
					v-for="item in collection"
					:key="item.id"
				>
					<Line
						:item=item
						:config=config
						:mappedUserIds=mappedUserIds
						:documentPreparation=documentPreparation
						@createLink="onCreateLink"
						@removeLink="onRemoveLink"
						@excludeUser="onExcludeUser"
						@removeFromSigning="onRemoveFromSigning"
					></Line>
				</div>
			</div>
			<div class="hr-hcmlink-mapping-page-person-wrapper hr-hcmlink-mapping-page-person-wrapper_right"
				 ref="person_wrapper" :class="[this.config.mode === 'direct' ? '--person' : '--user']"></div>
			<div class="hr-hcmlink-mapping-page-person-wrapper hr-hcmlink-mapping-page-person-wrapper_left"
				 ref="person_wrapper" :class="[this.config.mode === 'direct' ? '--user' : '--person']"></div>
		</div>
	`
	};

	const Loader = {
		name: 'Loader',
		props: {
			size: {
				type: Number,
				default: 70
			},
			color: {
				type: String,
				default: '#2fc6f6'
			},
			offset: {
				type: Object,
				default: null
			},
			mode: {
				type: String,
				default: ''
			}
		},
		created() {
			this.loader = null;
		},
		async mounted() {
			// eslint-disable-next-line no-shadow
			const {
				Loader
			} = await main_core.Runtime.loadExtension('main.loader');
			this.loader = new Loader({
				target: this.$refs.container,
				size: this.size,
				color: this.color,
				offset: this.offset,
				mode: this.mode
			});
			this.loader.show();
		},
		beforeUnmount() {
			if (this.loader) {
				this.loader.destroy();
				this.loader = null;
			}
		},
		template: '<span ref="container"></span>'
	};

	/**
	 * The excluded take no part in the matching, so they leave the denominator: kept there, they would
	 * make 100% unreachable for every company that excluded anybody. Nobody left to match reads as done,
	 * which also keeps the empty set away from a division by zero.
	 */
	function calcMappedPercent(countMappedPersons, countUnmappedPersons, excludedCount = 0) {
		const countToMap = countMappedPersons + countUnmappedPersons - excludedCount;
		if (countToMap <= 0) {
			return 100;
		}
		return Math.min(100, Math.round(countMappedPersons / countToMap * 100));
	}

	const Toolbar = {
		name: 'Toolbar',
		components: {
			Counter
		},
		emits: ['search'],
		props: {
			showCounters: {
				required: true,
				type: Boolean
			},
			mode: {
				required: true,
				type: String
			},
			countAllPersonsForMap: {
				required: true,
				type: Number
			},
			countMappedPersons: {
				required: true,
				type: Number
			},
			countUnmappedPersons: {
				required: true,
				type: Number
			},
			excludedCount: {
				required: false,
				type: Number,
				default: 0
			},
			lastJobFinishedAt: {
				required: false,
				type: Date,
				default: null
			}
		},
		computed: {
			searchPlaceholder() {
				return this.mode === 'direct' ? main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_USERS_SEARCH_PLACEHOLDER_DIRECT') : main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_USERS_SEARCH_PLACEHOLDER_REVERSE');
			},
			mappedPercent() {
				return calcMappedPercent(this.countMappedPersons, this.countUnmappedPersons, this.excludedCount);
			},
			isDone() {
				return this.mappedPercent === 100;
			}
		},
		methods: {
			onSearchPersonName(query) {
				this.$emit('search', query);
			}
		},
		template: `
		<div class="hr-hcmlink-sync__toolbar-row">
			<div class="hr-hcmlink-sync__title-wrapper">
				<div class="hr-hcmlink-sync__title-box">
					<span class="hr-hcmlink-sync__title-item">${main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_TITLE')}</span>
				</div>
			</div>
			<div class="hr-hcmlink-sync__search-container">
				<div v-if="showCounters"
					class="hr-hcmlink-sync__toolbar-bubble hr-hcmlink-sync__toolbar-bubble-right"
					:class="[isDone ? '--done' : '--not-done']"
					data-testid="hr-hcmlink-mapper-sync-percent"
				>
					{{
						$Bitrix.Loc.getMessage(
							'HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_PAGE_MAPPED_TITLE',
							{ '#PERCENT#': mappedPercent }
						)
					}}
				</div>
			</div>
		</div>
		<div v-if="showCounters" class="hr-hcmlink-sync__toolbar-row hr-hcmlink-sync__toolbar-row-counter">
			<Counter
				:countAllPersonsForMap=countAllPersonsForMap
				:countMappedPersons=countMappedPersons
				:countUnmappedPersons=countUnmappedPersons
				:lastJobFinishedAt=lastJobFinishedAt
				:mode=mode
			></Counter>
		</div>
	`
	};

	const HumanresourcesHcmlinkMapper = {
		name: 'HumanresourcesHcmlinkMapper',
		props: {
			companyId: {
				required: true,
				type: Number
			},
			mode: {
				required: true,
				type: String
			},
			userIdCollection: {
				required: true,
				type: Array
			},
			toolbarContainer: {
				required: true,
				type: String
			},
			api: {
				required: true,
				type: humanresources_hcmlink_api.Api
			},
			documentUid: {
				required: false,
				type: String,
				default: ''
			},
			// Excluded participants whose legal data is already filled in. The set is read in sign and comes
			// here as a parameter: null means the window was not told and shows the mark to nobody.
			filledLegalDataUserIds: {
				required: false,
				type: Array,
				default: null
			},
			removeFromSigningLabel: {
				required: false,
				type: String,
				default: ''
			}
		},
		components: {
			Page,
			Loader,
			StateScreen,
			Toolbar
		},
		data() {
			return {
				loading: false,
				isHideInfoAlert: true,
				pageCount: 0,
				mappingEntityCollection: [],
				userMappingSet: {},
				isJobResolved: false,
				isDone: false,
				countAllPersonsForMap: 0,
				countMappedPersons: 0,
				countUnmappedPersons: 0,
				isReadyToolbar: false,
				mappedUserIds: [],
				excludedUserIds: [],
				matchedUserIds: [],
				canManageExclusions: false,
				searchName: null,
				searchActive: false,
				lastJobFinishedAt: null
			};
		},
		created() {
			this.jobId = null;
			this.updateJobStatusInterval = null;
			this.forceSyncPointer = this.forceSync.bind(this); // for correct sub/unsub
			this.pullUnsubscrubeCallback = null; // BX.PULL unsubscribe function

			this.createUpdateEmployeeListJob();
			main_core_events.EventEmitter.subscribe(EventList.HR_DATA_MAPPER_FORCE_SYNC, this.forceSyncPointer);
		},
		computed: {
			isJobPending() {
				return !this.isJobResolved && !this.isDone;
			},
			isMappingReady() {
				return this.isJobResolved && !this.isDone;
			},
			isMappingDone() {
				return this.isJobResolved && this.isDone;
			},
			isSearchEmpty() {
				return this.mappingEntityCollection.length === 0 && Boolean(this.searchName);
			},
			completedStatus() {
				return this.mode === 'direct' ? Status.done : Status.salaryDone;
			},
			documentPreparation() {
				return {
					excludedUserIds: this.excludedUserIds,
					matchedUserIds: this.matchedUserIds,
					canManageExclusions: this.canManageExclusions,
					filledLegalDataUserIds: this.filledLegalDataUserIds,
					documentUid: this.documentUid,
					removeFromSigningLabel: this.removeFromSigningLabel
				};
			}
		},
		watch: {
			pageCount() {
				this.loadConfig();
			},
			isMappingReady(value) {
				if (value) {
					this.footerDisplay(true);
				}
			},
			isMappingDone(value) {
				if (value) {
					this.footerDisplay(false);
					this.$Bitrix.eventEmitter.emit(EventList.HR_DATA_MAPPER_DONE);
				}
			},
			isSearchEmpty(value) {
				this.footerDisplay(!value);
			}
		},
		mounted() {
			this.countAllPersonsForMap = this.userIdCollection.length;
			this.$nextTick(() => {
				this.isReadyToolbar = true;
			});
		},
		unmounted() {
			this.clearJobListeners();
			main_core_events.EventEmitter.unsubscribe(EventList.HR_DATA_MAPPER_FORCE_SYNC, this.forceSyncPointer);
		},
		methods: {
			// <editor-fold desc="External functions. Called by Mapper">
			prepareNextUsers() {
				this.$Bitrix.eventEmitter.emit(EventList.HR_DATA_MAPPER_DATA_WAS_SAVED);
				this.searchName = null;
				this.userMappingSet = {};
				this.pageCount++;
			},
			getUserMappingSet() {
				return this.userMappingSet;
			},
			// </editor-fold>
			onCreateLink(options) {
				this.userMappingSet[options.userId] = options;
			},
			onRemoveLink(options) {
				if (this.userMappingSet[options.userId] !== undefined) {
					delete this.userMappingSet[options.userId];
				}
			},
			onCloseAlert() {
				this.api.closeInfoAlert();
			},
			/**
			 * The exclusion holds for every future document of the company, so the warning comes first and the
			 * contract is called only after the user agreed. Matching is never lost here: the action does not
			 * reach a matched participant at all.
			 */
			async onExcludeUser(userId) {
				if (!(await this.confirmExclusion())) {
					return;
				}
				try {
					const {
						excludedUserIds
					} = await this.api.addExclusions({
						companyId: this.companyId,
						userIds: [userId]
					}, true);
					this.excludedUserIds = [...new Set([...this.excludedUserIds, ...excludedUserIds])];

					// The only sign of success is the state the row is redrawn in, and a redrawn row is silent.
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('HCMLINK_MAPPER_EXCLUDED_STATUS'));
				} catch (error) {
					// The transport has already named the reason; the row keeps the state it had. The reason is
					// shown in a balloon, and a balloon says nothing to a screen reader.
					ui_a11y.LiveAnnouncer.announce(error?.errors?.[0]?.message ?? error?.message ?? '', 'assertive');
				}
			},
			confirmExclusion() {
				return new Promise(resolve => {
					ui_dialogs_messagebox.MessageBox.create({
						title: main_core.Loc.getMessage('HCMLINK_EXCLUSION_CONFIRM_TITLE'),
						message: main_core.Loc.getMessage('HCMLINK_MAPPER_EXCLUDE_WARNING'),
						buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
						popupOptions: {
							closeByEsc: true,
							// A question closed without an answer means the same as a refusal: the promise has to
							// settle anyway, or the attempt hangs on an await nobody will resolve.
							events: {
								onPopupClose: () => resolve(false)
							}
						},
						// The answer is given before the box is closed: closing it settles the promise too, and
						// a promise already settled with the refusal would swallow the agreement.
						onOk: box => {
							resolve(true);
							box.close();
						},
						onCancel: box => {
							resolve(false);
							box.close();
						}
					}).show();
				});
			},
			// Removal belongs to the document, not to the integration, so the window only asks for it: the
			// side of sign that opened the window rewrites the composition of participants itself.
			onRemoveFromSigning(userId) {
				main_core_events.EventEmitter.emit(MEMBER_REMOVE_REQUESTED_EVENT, {
					userId,
					companyId: this.companyId,
					documentUid: this.documentUid
				});
			},
			onCompleteMapping() {
				this.api.createCompleteMappingEmployeeListJob({
					companyId: this.companyId
				});
			},
			onSearchPersonName(query) {
				if (!this.isDone && query !== this.searchName) {
					this.searchName = query || null;
					this.userMappingSet = {};
					this.searchActive = Boolean(query);
					this.loadConfig();
				}
			},
			/**
			 * On abort sync from state screen
			 *
			 * @returns {Promise<void>}
			 */
			async onAbortSync() {
				this.loading = true;
				const jobData = await this.api.getLastJob({
					companyId: this.companyId
				});
				await this.syncJobDone(jobData);
			},
			async loadConfig() {
				this.loading = true;
				const {
					items,
					countMappedPersons,
					countUnmappedPersons,
					isHideInfoAlert,
					mappedUserIds,
					excludedUserIds,
					matchedUserIds,
					canManageExclusions
				} = await this.api.loadMapperConfig({
					companyId: this.companyId,
					userIds: this.userIdCollection,
					mode: this.mode,
					searchName: this.searchName
				});
				this.isHideInfoAlert = isHideInfoAlert;
				this.countUnmappedPersons = countUnmappedPersons;
				this.countMappedPersons = countMappedPersons;
				this.mappingEntityCollection = main_core.Type.isArray(items) ? items : [];
				this.mappedUserIds = mappedUserIds;

				// The mode "from 1C" does not answer these keys at all, and must not start to.
				this.excludedUserIds = main_core.Type.isArray(excludedUserIds) ? excludedUserIds : [];
				this.matchedUserIds = main_core.Type.isArray(matchedUserIds) ? matchedUserIds : [];
				this.canManageExclusions = canManageExclusions === true;
				this.isDone = this.mappingEntityCollection.length === 0 && !this.searchName;
				this.loading = false;
			},
			async forceSync() {
				this.$Bitrix.eventEmitter.emit(EventList.HR_DATA_MAPPER_CLEAR_SEARCH_INPUT);
				this.searchName = null;
				this.footerDisplay(false);
				this.isJobResolved = false;
				this.isDone = false;
				await this.api.cancelJob({
					jobId: this.jobId,
					companyId: this.companyId
				});
				this.createUpdateEmployeeListJob(true);
			},
			async syncJobDone(jobData) {
				this.clearJobListeners();
				this.lastJobFinishedAt = jobData.finishedAt ? new Date(jobData.finishedAt) : null;
				await this.loadConfig();
				this.isJobResolved = true;
			},
			async createUpdateEmployeeListJob(isForced = false) {
				this.footerDisplay(false);
				this.isJobResolved = false;
				const data = await this.api.createUpdateEmployeeListJob({
					companyId: this.companyId,
					isForced
				});
				this.jobId = data.jobId;
				if (data.status === 3) {
					// if we got a job with status 'DONE', load data immediately
					await this.syncJobDone(data);
					return;
				}
				this.clearJobListeners();
				this.updateJobStatusInterval = setInterval(this.updateJobStatus.bind(this), 30000);
				if (BX.PULL) {
					this.pullUnsubscrubeCallback = BX.PULL.subscribe({
						type: BX.PullClient.SubscriptionType.Server,
						moduleId: 'humanresources',
						command: 'external_employee_list_updated',
						callback: async function (params) {
							if (params.jobId === this.jobId) {
								await this.processJobStatus(params);
							}
						}.bind(this)
					});
					BX.PULL.extendWatch('humanresources_person_mapping');
				}
			},
			async updateJobStatus() {
				const {
					params
				} = await this.api.getJobStatus({
					jobId: this.jobId
				});
				await this.processJobStatus(params);
			},
			footerDisplay(show) {
				main_core_events.EventEmitter.emit(EventList.HR_DATA_MAPPER_FOOTER_DISPLAY, show);
			},
			async processJobStatus(params) {
				if (params.status === 3) {
					// load data if job is complete
					await this.syncJobDone(params);
				} else if (params.status === 5 || params.status === 4) {
					// make a new job if last job was canceled or expired
					this.clearJobListeners();
					this.jobId = null;
					this.createUpdateEmployeeListJob();
				}
			},
			clearJobListeners() {
				clearInterval(this.updateJobStatusInterval);
				if (this.pullUnsubscrubeCallback) {
					this.pullUnsubscrubeCallback();
				}
				this.pullUnsubscrubeCallback = null;
			}
		},
		template: `
		<Teleport v-if="isReadyToolbar" :to="toolbarContainer">
			<Toolbar
				:showCounters="isJobResolved"
				:countAllPersonsForMap=countAllPersonsForMap
				:countMappedPersons=countMappedPersons
				:countUnmappedPersons=countUnmappedPersons
				:excludedCount=excludedUserIds.length
				:lastJobFinishedAt=lastJobFinishedAt
				:mode=mode
			/>
		</Teleport>
		<template v-if="isJobPending">
			<StateScreen
				:status="loading ? 'loading' : 'pending'"
				:mode=mode
				@abortSync="onAbortSync"
			></StateScreen>
		</template>
		<template v-if="isMappingReady">
			<Loader v-if="loading"></Loader>
			<Page
				:dataLoading=loading
				:collection=mappingEntityCollection
				:mappedUserIds=mappedUserIds
				:documentPreparation=documentPreparation
				:searchActive=searchActive
				:config="{ mode, isHideInfoAlert, companyId }"
				@createLink="onCreateLink"
				@removeLink="onRemoveLink"
				@closeAlert="onCloseAlert"
				@search="onSearchPersonName"
				@excludeUser="onExcludeUser"
				@removeFromSigning="onRemoveFromSigning"
			></Page>
		</template>
		<template v-if="isMappingDone">
			<StateScreen
				:status=completedStatus
				:mode=mode
				@completeMapping='onCompleteMapping'
			></StateScreen>
		</template>
	`
	};

	const closeOnDoneDelay = 1000;

	/**
	 * An entry point of data-mapper
	 */
	class Mapper extends main_core_events.EventEmitter {
		#container;
		#application = null;
		static MODE_DIRECT = 'direct';
		static MODE_REVERSE = 'reverse';
		constructor(options) {
			super();
			this.setEventNamespace('Humanresources.HcmLink.DataMapper.Mapper');
			this.api = new humanresources_hcmlink_api.Api();
			this.options = options;
			this.footerDisplayPointer = this.footerDisplay.bind(this); // for correct sub/unsub

			if (main_core.Type.isNil(this.options.userIds)) {
				this.options.userIds = new Set();
			}
		}
		static openSlider(options, sliderOptions) {
			let closure = null;
			BX.SidePanel.Instance.open('humanresources:mapper', {
				width: 800,
				loader: 'default-loader',
				cacheable: false,
				contentCallback: () => {
					return top.BX.Runtime.loadExtension('humanresources.hcmlink.data-mapper').then(exports => {
						closure = new exports.Mapper(options);
						return closure.getLayout();
					});
				},
				events: {
					onClose: () => {
						sliderOptions?.onCloseHandler();
						closure.unmount();
					},
					onLoad: event => {
						if (options.mode === 'direct' && event.slider && closure) {
							closure.subscribe(EventList.HR_DATA_MAPPER_DONE, () => {
								setTimeout(() => event?.slider?.close(), closeOnDoneDelay);
							});
						}
						// Here we need to get rid of title to replace the entire toolbar with our own markup
						// Why we just don't pass the title at all? If we don't pass it, then toolbar will not render too
						main_core.Dom.remove(closure.layout.getContainer().querySelector('.ui-sidepanel-layout-title'));
						// Add a class to differentiate this layout from other layouts
						main_core.Dom.addClass(closure.layout.getContainer().querySelector('.ui-sidepanel-layout-header'), 'hr-hcmlink-sync__toolbar');
					}
				}
			});
		}
		renderTo(container) {
			main_core.Dom.append(this.render(), container);
		}
		render() {
			this.#container = document.createElement('div');
			if (this.#application === null) {
				this.#application = ui_vue3.BitrixVue.createApp(HumanresourcesHcmlinkMapper, {
					companyId: this.options.companyId,
					mode: this.options.mode,
					userIdCollection: [...this.options.userIds],
					documentUid: this.options.documentUid ?? '',
					// An absent set is not an empty one: a window that was told nothing about legal data must
					// say nothing about it.
					filledLegalDataUserIds: main_core.Type.isNil(this.options.filledLegalDataUserIds) ? null : [...this.options.filledLegalDataUserIds],
					removeFromSigningLabel: this.options.removeFromSigningLabel ?? '',
					toolbarContainer: '.hr-hcmlink-sync__toolbar .ui-sidepanel-layout-toolbar',
					api: this.api
				});
				main_core_events.EventEmitter.subscribe(EventList.HR_DATA_MAPPER_FOOTER_DISPLAY, this.footerDisplayPointer);
				main_core.Dom.style(this.#container, 'height', '100%');
				this.component = this.#application.mount(this.#container);
				this.component.$Bitrix.eventEmitter.subscribe(EventList.HR_DATA_MAPPER_DONE, () => {
					this.emit(EventList.HR_DATA_MAPPER_DONE);
				});
			}
			return this.#container;
		}
		unmount() {
			main_core_events.EventEmitter.unsubscribe(EventList.HR_DATA_MAPPER_FOOTER_DISPLAY, this.footerDisplayPointer);
			this.#application.unmount();
		}
		async getLayout() {
			const getContentLayout = function () {
				return this.render();
			}.bind(this);
			const saveAction = async function () {
				const collection = Object.values(this.component.getUserMappingSet());
				return this.api.saveMapping({
					collection,
					companyId: this.options.companyId
				});
			}.bind(this);
			const prepareNextUsers = async function () {
				this.component.prepareNextUsers();
			}.bind(this);
			this.layout = await ui_sidepanel_layout.Layout.createLayout({
				extensions: ['humanresources.hcmlink.data-mapper', 'ui.entity-selector', 'ui.icon-set.actions', 'ui.select', 'popup'],
				title: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_TITLE'),
				toolbar() {
					// We need to pass at least empty array for ui-sidepanel-layout-toolbar to appear
					return [];
				},
				content() {
					return getContentLayout();
				},
				buttons({
					cancelButton,
					SaveButton
				}) {
					return [new SaveButton({
						text: main_core.Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_BUTTON_SAVE_AND_CONTINUE'),
						async onclick() {
							const result = await saveAction();
							if (result) {
								await prepareNextUsers();
							}
						},
						round: true
					}), cancelButton];
				}
			});
			return this.layout.render();
		}
		footerDisplay(showEvent) {
			if (!this.layout) {
				return;
			}
			if (this.layout.getFooterContainer()) {
				main_core.Dom.style(this.layout.getFooterContainer(), 'display', showEvent.data ? 'block' : 'none');
			}
			const footerAnchor = this.layout.getContainer()?.getElementsByClassName('ui-sidepanel-layout-footer-anchor')[0];
			if (footerAnchor) {
				main_core.Dom.style(footerAnchor, 'display', showEvent.data ? 'block' : 'none');
			}
		}
	}

	exports.MEMBER_REMOVE_REQUESTED_EVENT = MEMBER_REMOVE_REQUESTED_EVENT;
	exports.Mapper = Mapper;

})(this.BX.Humanresources.Hcmlink = this.BX.Humanresources.Hcmlink || {}, BX.Event, BX.Vue3, BX.Humanresources.Hcmlink, BX, BX.UI, window, BX.UI.EntitySelector, BX.UI, BX.UI.IconSet, BX.Main, BX.Messenger.v2.Lib, BX.UI, BX.UI.IconSet, BX.UI.Dialogs, BX.UI.Accessibility, BX.UI.SidePanel);
//# sourceMappingURL=index.bundle.js.map
