/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, ui_vue3, ui_vue3_pinia, disk_documentHeader, ui_analytics, ui_system_typography_vue, ui_iconSet_api_core, ui_iconSet_outline, ui_vue3_components_button, main_loader, ui_iconSet_api_vue, ui_vue3_directives_hint, ui_iconSet_main, ui_a11y, ui_notificationPanel) {
	'use strict';

	const HeaderTestId = Object.freeze({
		Root: 'disk-document-header',
		Logo: 'disk-document-header-logo',
		Name: 'disk-document-header-name',
		NameField: 'disk-document-header-name-field',
		NameSubmit: 'disk-document-header-name-submit',
		ContentWarning: 'disk-document-header-content-warning',
		SaveStatus: 'disk-document-header-save-status',
		SaveStatusRetry: 'disk-document-header-save-status-retry',
		Boost: 'disk-document-header-boost',
		Edit: 'disk-document-header-edit',
		EditMenu: 'disk-document-header-edit-menu',
		EditRefusal: 'disk-document-header-edit-refusal',
		View: 'disk-document-header-view',
		Presence: 'disk-document-header-presence',
		PresenceTrigger: 'disk-document-header-presence-trigger',
		PresenceAvatar: 'disk-document-header-presence-avatar',
		PresenceList: 'disk-document-header-presence-list',
		PresenceItem: 'disk-document-header-presence-item',
		BitrixGpt: 'disk-document-header-bitrix-gpt',
		Access: 'disk-document-header-access',
		CopyLink: 'disk-document-header-copy-link',
		Download: 'disk-document-header-download',
		Presentation: 'disk-document-header-presentation'
	});

	const useCompositionStore = ui_vue3_pinia.defineStore('diskDocumentHeaderComposition', {
		state: () => ({
			composition: null
		}),
		getters: {
			hasElement: state => element => {
				if (element === disk_documentHeader.HeaderElement.BitrixGpt) {
					const fileId = state.composition?.fileChat?.fileId;
					if (!Number.isSafeInteger(fileId) || (fileId ?? 0) <= 0) {
						return false;
					}
				}
				return state.composition?.elements.includes(element) ?? false;
			}
		},
		actions: {
			setComposition(composition) {
				this.composition = composition;
			},
			setObjectName(name) {
				if (this.composition !== null) {
					this.composition.object.name = name;
				}
			},
			setDownloadUrl(url) {
				if (this.composition !== null) {
					this.composition.urls.download = url;
				}
			}
		}
	});

	const NoSessionError$1 = {
		code: disk_documentHeader.HeaderErrorCode.NoDocumentSession,
		message: ''
	};
	async function loadComposition(documentSessionHash, unifiedLinkSignature, shortLinkCode) {
		if (!main_core.Type.isStringFilled(documentSessionHash)) {
			return {
				success: false,
				error: NoSessionError$1
			};
		}
		const result = await disk_documentHeader.documentHeaderService.getComposition(documentSessionHash, unifiedLinkSignature, shortLinkCode);
		if (!result.success) {
			return {
				success: false,
				error: result.error
			};
		}
		useCompositionStore().setComposition(result.data);
		return {
			success: true
		};
	}
	function applyComposition(response) {
		const composition = disk_documentHeader.mapCompositionDtoToModel(response);
		if (composition === null) {
			return false;
		}
		useCompositionStore().setComposition(composition);
		return true;
	}

	const InvalidNameErrorCode = 'INVALID_NAME';
	async function renameObject(documentSessionHash, newName) {
		if (!main_core.Type.isStringFilled(documentSessionHash)) {
			return {
				success: false,
				refusal: disk_documentHeader.RenameRefusal.Refused,
				message: ''
			};
		}
		const store = useCompositionStore();
		const previousName = store.composition?.object.name ?? '';
		const extension = store.composition?.object.extension ?? '';
		const name = newName.trim();
		if (!main_core.Type.isStringFilled(name)) {
			return {
				success: false,
				refusal: disk_documentHeader.RenameRefusal.InvalidName,
				message: main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_RENAME_EMPTY_NAME_ERROR') ?? ''
			};
		}
		if (name === disk_documentHeader.toEditableName(previousName, extension)) {
			return {
				success: true,
				name: previousName,
				editorSynchronized: true
			};
		}
		store.setObjectName(disk_documentHeader.toStoredName(name, extension));
		const result = await disk_documentHeader.documentHeaderService.rename(documentSessionHash, name);
		if (!result.success) {
			store.setObjectName(previousName);
			return refuse(result.error);
		}
		store.setObjectName(result.data.name);
		return {
			success: true,
			name: result.data.name,
			editorSynchronized: result.data.editorSynchronized
		};
	}
	function refuse(error) {
		return {
			success: false,
			refusal: error.code === InvalidNameErrorCode ? disk_documentHeader.RenameRefusal.InvalidName : disk_documentHeader.RenameRefusal.Refused,
			message: main_core.Type.isStringFilled(error.message) ? error.message : main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_RENAME_ERROR') ?? ''
		};
	}

	function isOwnChannelAlive(state) {
		return state.selfHeardAt > 0 && state.checkedAt - state.selfHeardAt <= state.confirmationTtl;
	}
	const usePresenceStore = ui_vue3_pinia.defineStore('diskDocumentHeaderPresence', {
		state: () => ({
			participants: [],
			revision: 0,
			isAvailable: false,
			scope: '',
			heardAt: {},
			selfId: 0,
			selfHeardAt: 0,
			confirmationTtl: 0,
			checkedAt: 0,
			sentEchoes: {}
		}),
		getters: {
			guest: state => {
				return state.participants.find(participant => participant.isGuest) ?? null;
			},
			hasNeighbours: state => {
				return state.participants.some(participant => !participant.isGuest && participant.id !== state.selfId);
			},
			judgesBySilence: state => {
				return state.confirmationTtl > 0 && state.participants.length > 0;
			},
			isOwnEcho: state => (echo, heardAt) => {
				const sentAt = state.sentEchoes[echo];
				return echo !== '' && sentAt !== undefined && heardAt >= sentAt && heardAt - sentAt <= state.confirmationTtl;
			},
			visibleParticipants: state => {
				if (state.confirmationTtl <= 0 || !isOwnChannelAlive(state)) {
					return state.participants;
				}
				return state.participants.filter(participant => {
					const heardAt = state.heardAt[participant.id];
					return participant.isGuest || !participant.isConfirming || heardAt === undefined || state.checkedAt - heardAt <= state.confirmationTtl;
				});
			}
		},
		actions: {
			setParticipants(participants) {
				this.participants = participants;
				const heardAt = {};
				participants.forEach(participant => {
					const heard = this.heardAt[participant.id];
					if (heard !== undefined) {
						heardAt[participant.id] = heard;
					}
				});
				this.heardAt = heardAt;
			},
			markHeard(participantId, heardAt) {
				if (!this.participants.some(participant => participant.id === participantId)) {
					return;
				}
				this.heardAt = {
					...this.heardAt,
					[participantId]: heardAt
				};
				this.checkedAt = Math.max(this.checkedAt, heardAt);
			},
			markSelfHeard(heardAt) {
				this.selfHeardAt = Math.max(this.selfHeardAt, heardAt);
			},
			noteConfirmationSent(echo, sentAt) {
				const sentEchoes = {
					[echo]: sentAt
				};
				Object.entries(this.sentEchoes).forEach(([token, moment]) => {
					if (sentAt - moment <= this.confirmationTtl) {
						sentEchoes[token] = moment;
					}
				});
				this.sentEchoes = sentEchoes;
			},
			setSelfId(selfId) {
				this.selfId = selfId;
			},
			setConfirmationTtl(confirmationTtl) {
				this.confirmationTtl = confirmationTtl;
			},
			setCheckedAt(checkedAt) {
				this.checkedAt = checkedAt;
			},
			setRevision(revision) {
				this.revision = revision;
			},
			setAvailable(isAvailable) {
				this.isAvailable = isAvailable;
			},
			setScope(scope) {
				this.scope = scope;
			}
		}
	});

	const NoSessionError = {
		code: disk_documentHeader.HeaderErrorCode.NoDocumentSession,
		message: ''
	};
	async function loadInitialPresence(documentSessionHash, unifiedLinkSignature) {
		if (!main_core.Type.isStringFilled(documentSessionHash)) {
			return {
				success: false,
				error: NoSessionError
			};
		}
		const store = usePresenceStore();
		const result = await disk_documentHeader.documentHeaderService.getPresence(documentSessionHash, unifiedLinkSignature);
		if (!result.success) {
			store.setAvailable(false);
			return {
				success: false,
				error: result.error
			};
		}
		if (result.data.revision >= store.revision) {
			store.setParticipants(result.data.participants);
			store.setRevision(result.data.revision);
		}
		store.setAvailable(true);
		return {
			success: true
		};
	}
	function applyPresenceConfig(config, participantId = 0) {
		const store = usePresenceStore();
		const isUsable = main_core.Type.isPlainObject(config) && config.enabled === true && config.moduleId === disk_documentHeader.PresencePullContract.moduleId && config.command === disk_documentHeader.PresencePullContract.command && main_core.Type.isStringFilled(config.scope);
		store.setScope(isUsable ? config.scope : '');
		store.setSelfId(isUsable && isParticipantId(participantId) ? participantId : 0);
		store.setConfirmationTtl(isUsable && isConfirmationTtl(config.confirmationTtl) ? config.confirmationTtl : 0);
		return isUsable;
	}
	function confirmPresenceFromPull(payload) {
		const confirmation = readConfirmationEvent(payload);
		if (confirmation === null) {
			return;
		}
		const store = usePresenceStore();
		if (store.scope === '' || confirmation.scope !== store.scope) {
			return;
		}
		const heardAt = Date.now();
		if (store.isOwnEcho(confirmation.echo, heardAt)) {
			store.markSelfHeard(heardAt);
			store.markHeard(store.selfId, heardAt);
			return;
		}
		if (store.selfId > 0 && confirmation.participantId === store.selfId) {
			return;
		}
		store.markHeard(confirmation.participantId, heardAt);
	}
	function refreshPresenceVisibility() {
		const store = usePresenceStore();
		if (!store.judgesBySilence) {
			return;
		}
		store.setCheckedAt(Date.now());
	}
	function syncPresenceFromPull(payload) {
		const roster = readRosterEvent(payload);
		if (roster === null) {
			return;
		}
		const store = usePresenceStore();
		if (store.scope === '' || roster.scope !== store.scope || roster.revision <= store.revision) {
			return;
		}
		const guest = store.guest;
		const named = roster.participants.filter(participant => participant.id > 0);
		store.setParticipants(guest === null ? named : [guest, ...named]);
		store.setRevision(roster.revision);
	}
	function readRosterEvent(payload) {
		if (!main_core.Type.isPlainObject(payload)) {
			return null;
		}
		const event = payload;
		if (!main_core.Type.isStringFilled(event.scope) || !isRevision(event.revision) || !main_core.Type.isArray(event.participants)) {
			return null;
		}
		const participants = [];
		for (const item of event.participants) {
			const participant = readParticipant(item);
			if (participant === null) {
				return null;
			}
			participants.push(participant);
		}
		return {
			scope: event.scope,
			revision: event.revision,
			participants
		};
	}
	function readParticipant(item) {
		if (!main_core.Type.isPlainObject(item)) {
			return null;
		}
		const participant = item;
		if (!main_core.Type.isNumber(participant.id) || !main_core.Type.isStringFilled(participant.name)) {
			return null;
		}
		const avatar = participant.avatar;
		if (!main_core.Type.isString(avatar) && !main_core.Type.isNil(avatar)) {
			return null;
		}
		return {
			id: participant.id,
			name: participant.name,
			avatar: main_core.Type.isString(avatar) ? avatar : '',
			isGuest: false,
			isConfirming: participant.isConfirming === true
		};
	}
	function readConfirmationEvent(payload) {
		if (!main_core.Type.isPlainObject(payload)) {
			return null;
		}
		const event = payload;
		if (!main_core.Type.isStringFilled(event.scope) || !isParticipantId(event.participantId)) {
			return null;
		}
		return {
			scope: event.scope,
			participantId: event.participantId,
			echo: main_core.Type.isStringFilled(event.echo) ? event.echo : ''
		};
	}
	function isParticipantId(value) {
		return main_core.Type.isNumber(value) && Number.isInteger(value) && value > 0;
	}
	function isConfirmationTtl(value) {
		return main_core.Type.isNumber(value) && Number.isFinite(value) && value > 0;
	}
	function isRevision(value) {
		return main_core.Type.isNumber(value) && Number.isFinite(value) && value >= 0;
	}

	function reportTimeToActions(objectType) {
		const elapsed = Math.round(performance.now());
		ui_analytics.sendData({
			tool: 'docs',
			category: 'docs',
			event: 'header_time_to_actions',
			type: `objectType_${objectType}`,
			p1: `ms_${elapsed}`
		});
		return elapsed;
	}

	class ButtonSpinner {
		#loader = null;
		showOver(target) {
			this.#loader ??= new main_loader.Loader({
				size: 20,
				color: 'var(--ui-color-accent-main-primary)',
				strokeWidth: 2
			});
			void this.#loader.show(target);
		}
		destroy() {
			this.#loader?.destroy();
			this.#loader = null;
		}
	}

	const PublicDomainHostname = 'bitrix24public.com';
	function resolvePageUrl(url, location = window.location) {
		if (location.hostname !== PublicDomainHostname || !url.startsWith('/') || url.startsWith('//')) {
			return url;
		}
		const portalSegment = location.pathname.split('/')[1] ?? '';
		if (portalSegment === '') {
			return url;
		}
		const portalPrefix = `/${portalSegment}`;
		return url.startsWith(`${portalPrefix}/`) ? url : `${portalPrefix}${url}`;
	}

	const AllowedLinkSchemes = new Set(['http:', 'https:']);
	function isFollowableUrl(url) {
		if (url.trim() === '') {
			return false;
		}
		try {
			return AllowedLinkSchemes.has(new URL(url, document.baseURI).protocol);
		} catch {
			return false;
		}
	}
	const ActionDescriptors = [{
		element: disk_documentHeader.HeaderElement.BitrixGpt,
		icon: ui_iconSet_api_core.Outline.AI_STARS,
		style: ui_vue3_components_button.AirButtonStyle.FILLED_BITRIX_GPT,
		buttonClass: 'ui-btn-round',
		phraseCode: 'DISK_DOCUMENT_HEADER_BITRIX_GPT_ACTION',
		ariaPhraseCode: 'DISK_DOCUMENT_HEADER_BITRIX_GPT_ACTION_ARIA',
		testId: HeaderTestId.BitrixGpt,
		hasCaption: false,
		isAvailable: context => context.fileChatAdapter !== null,
		run: (composition, context) => context.fileChatAdapter?.run()
	}, {
		element: disk_documentHeader.HeaderElement.Access,
		icon: ui_iconSet_api_core.Outline.THREE_PERSONS,
		phraseCode: 'DISK_DOCUMENT_HEADER_ACCESS_ACTION',
		testId: HeaderTestId.Access,
		hasCaption: true,
		run: composition => {
			return disk_documentHeader.openAccess(composition);
		}
	}, {
		element: disk_documentHeader.HeaderElement.CopyLink,
		icon: ui_iconSet_api_core.Outline.LINK,
		phraseCode: 'DISK_DOCUMENT_HEADER_COPY_LINK_ACTION',
		testId: HeaderTestId.CopyLink,
		hasCaption: false,
		run: composition => {
			void disk_documentHeader.copyLink(composition.urls.unifiedLink);
		}
	}, {
		element: disk_documentHeader.HeaderElement.Download,
		icon: ui_iconSet_api_core.Outline.DOWNLOAD,
		phraseCode: 'DISK_DOCUMENT_HEADER_DOWNLOAD_ACTION',
		testId: HeaderTestId.Download,
		hasCaption: true,
		linkUrl: composition => resolvePageUrl(composition.urls.download)
	}, {
		element: disk_documentHeader.HeaderElement.Presentation,
		icon: ui_iconSet_api_core.Outline.EXPAND_M,
		phraseCode: 'DISK_DOCUMENT_HEADER_PRESENTATION_ACTION',
		testId: HeaderTestId.Presentation,
		hasCaption: false,
		isAvailable: context => context.presentationAdapter !== null,
		run: (composition, context) => {
			context.presentationAdapter?.enter();
		}
	}];
	const ActionBar = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderActionBar',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			chatOnly: Boolean,
			excludeChat: Boolean,
			showCaptions: {
				type: Boolean,
				default: true
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				fileChatAdapter: ui_vue3.inject(disk_documentHeader.FileChatAdapterInjectionKey, null),
				presentationAdapter: ui_vue3.inject(disk_documentHeader.PresentationAdapterInjectionKey, null)
			};
		},
		data() {
			return {
				waitingElement: null,
				spinner: null,
				isPresentationActive: false,
				unsubscribeFromPresentation: null,
				isChatExpanded: false,
				unsubscribeFromChat: null
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['composition', 'hasElement']),
			actionContext() {
				return {
					presentationAdapter: this.presentationAdapter,
					fileChatAdapter: this.fileChatAdapter
				};
			},
			actions() {
				const composition = this.composition;
				if (composition === null) {
					return [];
				}
				const actions = [];
				for (const descriptor of ActionDescriptors) {
					const isChat = descriptor.element === disk_documentHeader.HeaderElement.BitrixGpt;
					if (this.chatOnly && !isChat || this.excludeChat && isChat) {
						continue;
					}
					if (!this.hasElement(descriptor.element) || !(descriptor.isAvailable?.(this.actionContext) ?? true)) {
						continue;
					}
					const linkUrl = descriptor.linkUrl?.(composition);
					if (linkUrl !== undefined && !isFollowableUrl(linkUrl)) {
						continue;
					}
					actions.push(this.createAction(descriptor, composition, linkUrl ?? ''));
				}
				return actions;
			}
		},
		watch: {
			waitingElement() {
				this.syncButtonAttributes();
				this.syncSpinner();
			},
			isChatExpanded() {
				this.syncButtonAttributes();
			},
			isPresentationActive: {
				flush: 'sync',
				handler(isActive) {
					if (!isActive) {
						this.focusAction(disk_documentHeader.HeaderElement.Presentation);
					}
				}
			}
		},
		mounted() {
			if (!this.chatOnly) {
				this.subscribeToPresentation();
			}
			if (!this.excludeChat) {
				this.subscribeToChat();
			}
			this.syncButtonAttributes();
			this.syncSpinner();
		},
		updated() {
			this.syncButtonAttributes();
			this.syncSpinner();
		},
		beforeUnmount() {
			this.unsubscribeFromPresentation?.();
			this.unsubscribeFromPresentation = null;
			this.unsubscribeFromChat?.();
			this.unsubscribeFromChat = null;
			this.destroySpinner();
		},
		methods: {
			subscribeToChat() {
				const adapter = this.fileChatAdapter;
				if (adapter?.isExpanded === undefined || adapter.subscribeToState === undefined) {
					return;
				}
				this.isChatExpanded = adapter.isExpanded();
				this.unsubscribeFromChat = adapter.subscribeToState(isExpanded => {
					this.isChatExpanded = isExpanded;
				});
			},
			subscribeToPresentation() {
				const adapter = this.presentationAdapter;
				if (adapter === null) {
					return;
				}
				this.isPresentationActive = adapter.isActive();
				this.unsubscribeFromPresentation = adapter.subscribeToState(isActive => {
					this.isPresentationActive = isActive;
				});
			},
			createAction(descriptor, composition, linkUrl) {
				const {
					element,
					icon,
					style,
					buttonClass,
					phraseCode,
					ariaPhraseCode,
					hasCaption,
					testId,
					run
				} = descriptor;
				const caption = main_core.Loc.getMessage(phraseCode) ?? '';
				const context = this.actionContext;
				return {
					element,
					icon,
					style: style ?? ui_vue3_components_button.AirButtonStyle.OUTLINE,
					buttonClass,
					caption,
					accessibleName: main_core.Loc.getMessage(ariaPhraseCode ?? phraseCode) ?? caption,
					text: hasCaption && this.showCaptions ? caption : '',
					linkUrl,
					dataset: {
						headerAction: element,
						testid: testId
					},
					run: run === undefined ? null : () => run(composition, context)
				};
			},
			focusAction(element) {
				this.findActionNode(element)?.focus();
			},
			findActionNode(element) {
				const bar = this.$el;
				if (!(bar instanceof HTMLElement)) {
					return null;
				}
				const node = bar.querySelector(`[data-header-action="${element}"]`);
				return node instanceof HTMLElement ? node : null;
			},
			async handleAction(action) {
				if (action.run === null) {
					return;
				}
				if (this.waitingElement !== null) {
					return;
				}
				const work = action.run();
				if (!(work instanceof Promise)) {
					return;
				}
				this.waitingElement = action.element;
				try {
					await work;
				} catch (error) {
					if (action.element !== disk_documentHeader.HeaderElement.BitrixGpt) {
						throw error;
					}
				} finally {
					this.waitingElement = null;
				}
			},
			syncButtonAttributes() {
				this.actions.forEach(action => {
					const node = this.findActionNode(action.element);
					if (node === null) {
						return;
					}
					const isWaiting = action.element === this.waitingElement;
					main_core.Dom.attr(node, 'aria-label', action.accessibleName);
					if (action.element === disk_documentHeader.HeaderElement.BitrixGpt) {
						const adapter = this.fileChatAdapter;
						const isToggle = adapter?.isExpanded !== undefined && adapter.subscribeToState !== undefined;
						main_core.Dom.attr(node, 'aria-expanded', isToggle ? String(this.isChatExpanded) : null);
					}
					main_core.Dom.attr(node, 'download', action.linkUrl === '' ? null : '');
					if (action.linkUrl !== '') {
						main_core.Dom.attr(node, 'href', action.linkUrl);
					}
					main_core.Dom.attr(node, 'aria-busy', String(isWaiting));
					main_core.Dom.attr(node, 'aria-disabled', isWaiting ? 'true' : null);
				});
			},
			syncSpinner() {
				if (this.waitingElement === null) {
					this.destroySpinner();
					return;
				}
				const target = this.findActionNode(this.waitingElement);
				if (target === null) {
					return;
				}
				this.spinner ??= ui_vue3.markRaw(new ButtonSpinner());
				this.spinner.showOver(target);
			},
			destroySpinner() {
				this.spinner?.destroy();
				this.spinner = null;
			}
		},
		template: `
		<div v-if="actions.length > 0" class="disk-document-header-action-bar">
			<UiButton
				v-for="action in actions"
				:key="action.element"
				:text="action.text"
				:leftIcon="action.icon"
				:dataset="action.dataset"
				:link="action.linkUrl"
				:size="ButtonSize.MEDIUM"
				:style="action.style"
				:class="action.buttonClass"
				@click="handleAction(action)"
			/>
		</div>
	`
	});

	const BoostSlot = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderBoostSlot',
		props: {
			containerId: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				HeaderTestId
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['hasElement']),
			isPresent() {
				return this.hasElement(disk_documentHeader.HeaderElement.Boost);
			}
		},
		template: `
		<div
			v-if="isPresent"
			:id="containerId"
			class="disk-document-header-boost-slot"
			:data-testid="HeaderTestId.Boost"
		></div>
	`
	});

	function showHint(event) {
		dispatchHintEvent(event.currentTarget, 'mouseenter');
	}
	function hideHint(event) {
		dispatchHintEvent(event.currentTarget, 'mouseleave');
	}
	function dispatchHintEvent(target, eventName) {
		if (target instanceof HTMLElement) {
			target.dispatchEvent(new MouseEvent(eventName));
		}
	}

	const IconSize$2 = 24;
	const ContentWarning = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderContentWarning',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		setup() {
			return {
				HeaderTestId,
				IconSize: IconSize$2,
				WarningIcon: ui_iconSet_api_core.Outline.ALERT
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['hasElement']),
			isPresent() {
				return this.hasElement(disk_documentHeader.HeaderElement.ContentWarning);
			},
			warningText() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_CONTENT_WARNING') ?? '';
			},
			hintParams() {
				return {
					text: this.warningText,
					popupOptions: {
						zIndexOptions: {
							alwaysOnTop: true
						}
					}
				};
			}
		},
		methods: {
			showHint,
			hideHint
		},
		template: `
		<span
			v-if="isPresent"
			v-hint="hintParams"
			class="disk-document-header-content-warning"
			:data-testid="HeaderTestId.ContentWarning"
			role="img"
			tabindex="0"
			:aria-label="warningText"
			@focus="showHint"
			@blur="hideHint"
			@keydown.esc="hideHint"
		>
			<BIcon
				:name="WarningIcon"
				:size="IconSize"
				color="var(--ui-color-accent-main-warning)"
			/>
		</span>
	`
	});

	const EditControl = 'edit';
	const EditorsControl = 'editors';
	const ViewControl = 'view';
	const RefusalClass = 'disk-document-header-edit-refusal';
	const ReopenGuard = 250;
	const EditAction = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderEditAction',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			showCaption: {
				type: Boolean,
				default: true
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				EditControl,
				EditIcon: ui_iconSet_api_core.Outline.EDIT_L,
				EditorsControl,
				HeaderTestId,
				ViewControl,
				ViewIcon: ui_iconSet_api_core.Outline.OBSERVER,
				editUrl: ui_vue3.inject(disk_documentHeader.EditUrlInjectionKey, ''),
				editForm: ui_vue3.inject(disk_documentHeader.EditFormInjectionKey, null) ?? undefined,
				editModeAdapter: ui_vue3.inject(disk_documentHeader.EditModeAdapterInjectionKey, null),
				shouldShowPromoImmediately: ui_vue3.inject(disk_documentHeader.ShowPromoImmediatelyInjectionKey, false)
			};
		},
		data() {
			return {
				isMenuOpen: false,
				anchor: null,
				closedAt: 0,
				menuComponent: null,
				isMenuLoading: false,
				spinner: null,
				editModeState: null,
				unsubscribeFromEditMode: null,
				modeSpinner: null
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['composition', 'hasElement']),
			isPresent() {
				if (this.editModeState === null) {
					return this.hasElement(disk_documentHeader.HeaderElement.Edit);
				}
				return this.isViewOffered || this.editModeState.canEdit;
			},
			isViewOffered() {
				return this.editModeState?.isActive === true;
			},
			isBusy() {
				return this.editModeState?.isBusy === true;
			},
			editors() {
				return this.composition?.editors ?? [];
			},
			hasMenu() {
				return this.editModeState === null && this.editors.length > 0;
			},
			caption() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_EDIT_ACTION') ?? '';
			},
			viewCaption() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_VIEW_ACTION') ?? '';
			},
			menuLabel() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_EDIT_MENU_ACTION') ?? '';
			},
			menuOptions() {
				return {
					bindElement: this.anchor,
					items: this.editors.map(editor => this.createMenuItem(editor))
				};
			}
		},
		watch: {
			isBusy: {
				flush: 'post',
				handler() {
					this.syncModeBusy();
				}
			}
		},
		created() {
			if (this.editModeAdapter === null) {
				return;
			}
			this.editModeState = {
				...this.editModeAdapter.getState()
			};
			const unsubscribe = this.editModeAdapter.subscribeToState(state => {
				void this.applyEditModeState(state);
			});
			this.unsubscribeFromEditMode = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
		},
		mounted() {
			this.syncButtonAttributes();
			this.syncModeBusy();
			void this.showPromoOverButton();
		},
		updated() {
			this.syncButtonAttributes();
			this.syncSpinner();
			this.syncModeBusy();
		},
		beforeUnmount() {
			this.unsubscribeFromEditMode?.();
			this.unsubscribeFromEditMode = null;
			this.destroySpinner();
			this.destroyModeSpinner();
		},
		methods: {
			async applyEditModeState(state) {
				const wasActive = this.editModeState?.isActive === true;
				const pressed = this.control(wasActive ? ViewControl : EditControl);
				const hadFocus = pressed !== null && document.activeElement === pressed;
				const isLeaving = wasActive && !state.isActive;
				const shouldMoveFocus = hadFocus && wasActive !== state.isActive;
				const isRefusal = !state.isActive && !state.canEdit;
				const area = this.$el instanceof HTMLElement ? this.$el.parentElement : null;
				this.editModeState = {
					...state
				};
				if (!shouldMoveFocus && !(hadFocus && isRefusal) && !isLeaving) {
					return;
				}
				await this.$nextTick();
				if (!hadFocus && !this.isFocusLost()) {
					return;
				}
				if (isRefusal) {
					area?.querySelector(`.${RefusalClass}`)?.focus();
					return;
				}
				this.control(state.isActive ? ViewControl : EditControl)?.focus();
			},
			isFocusLost() {
				const active = document.activeElement;
				return active === null || active === document.body || !active.isConnected;
			},
			handleView() {
				if (this.editModeAdapter === null || this.isBusy) {
					return;
				}
				this.editModeAdapter.exit();
			},
			createMenuItem(editor) {
				return {
					id: editor.code,
					title: editor.name,
					onClick: () => {
						void this.startEditing(editor.code);
					}
				};
			},
			handleEdit() {
				if (this.editModeAdapter === null) {
					void this.startEditing('');
					return;
				}
				if (!this.isBusy) {
					this.editModeAdapter.enter();
				}
			},
			showPromoOverButton() {
				if (!this.shouldShowPromoImmediately) {
					return Promise.resolve();
				}
				return disk_documentHeader.showPromo(this.control(EditControl));
			},
			async toggleMenu() {
				const anchor = this.control(EditorsControl);
				if (anchor === null || performance.now() - this.closedAt < ReopenGuard || this.isMenuLoading) {
					return;
				}
				if (this.isMenuOpen) {
					this.isMenuOpen = false;
					return;
				}
				this.anchor = ui_vue3.markRaw(anchor);
				if (this.menuComponent === null) {
					this.isMenuLoading = true;
					this.syncSpinner();
					const component = await disk_documentHeader.loadMenu();
					this.isMenuLoading = false;
					this.menuComponent = component === null ? null : ui_vue3.markRaw(component);
				}
				if (this.menuComponent !== null) {
					this.isMenuOpen = true;
				}
			},
			closeMenu() {
				this.isMenuOpen = false;
				this.closedAt = performance.now();
			},
			syncSpinner() {
				const control = this.control(EditorsControl);
				if (control === null) {
					return;
				}
				main_core.Dom.attr(control, 'aria-busy', String(this.isMenuLoading));
				if (this.isMenuLoading) {
					this.spinner ??= ui_vue3.markRaw(new ButtonSpinner());
					this.spinner.showOver(control);
					return;
				}
				this.destroySpinner();
			},
			destroySpinner() {
				this.spinner?.destroy();
				this.spinner = null;
			},
			syncModeBusy() {
				if (this.editModeState === null) {
					return;
				}
				const control = this.control(this.isViewOffered ? ViewControl : EditControl);
				if (control === null) {
					this.destroyModeSpinner();
					return;
				}
				main_core.Dom.attr(control, 'aria-busy', String(this.isBusy));
				if (this.isBusy) {
					this.modeSpinner ??= ui_vue3.markRaw(new ButtonSpinner());
					this.modeSpinner.showOver(control);
					return;
				}
				this.destroyModeSpinner();
			},
			destroyModeSpinner() {
				this.modeSpinner?.destroy();
				this.modeSpinner = null;
			},
			async startEditing(editorCode) {
				const composition = this.composition;
				if (composition === null) {
					return;
				}
				await disk_documentHeader.startEdit({
					editorCode,
					editUrl: this.editUrl,
					editForm: this.editForm,
					composition,
					trigger: this.control(EditControl)
				});
			},
			control(name) {
				const node = this.$el instanceof HTMLElement ? this.$el.querySelector(`[data-header-action="${name}"]`) : null;
				return node instanceof HTMLElement ? node : null;
			},
			syncButtonAttributes() {
				main_core.Dom.attr(this.control(EditControl), 'aria-label', this.caption);
				main_core.Dom.attr(this.control(ViewControl), 'aria-label', this.viewCaption);
				const editors = this.control(EditorsControl);
				main_core.Dom.attr(editors, 'aria-label', this.menuLabel);
				main_core.Dom.attr(editors, 'aria-haspopup', 'menu');
				main_core.Dom.attr(editors, 'aria-expanded', this.isMenuOpen ? 'true' : 'false');
			}
		},
		template: `
		<div v-if="isPresent" class="disk-document-header-edit-action">
			<UiButton
				v-if="isViewOffered"
				key="view"
				:text="showCaption ? viewCaption : ''"
				:leftIcon="ViewIcon"
				:dataset="{ headerAction: ViewControl, testid: HeaderTestId.View }"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.OUTLINE"
				@click="handleView"
			/>
			<UiButton
				v-else
				key="edit"
				:text="showCaption ? caption : ''"
				:leftIcon="EditIcon"
				:dataset="{ headerAction: EditControl, testid: HeaderTestId.Edit }"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.FILLED"
				:removeRightCorners="hasMenu"
				@click="handleEdit"
			/>
			<UiButton
				v-if="hasMenu"
				class="disk-document-header-edit-action__menu"
				:dataset="{ headerAction: EditorsControl, testid: HeaderTestId.EditMenu }"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.FILLED"
				removeLeftCorners
				dropdown
				@click="toggleMenu"
			/>
			<component :is="menuComponent" v-if="isMenuOpen" :options="menuOptions" @close="closeMenu"/>
		</div>
	`
	});

	const IconSize$1 = 24;
	const EditRefusal = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderEditRefusal',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		setup() {
			return {
				HeaderTestId,
				IconSize: IconSize$1,
				LockIcon: ui_iconSet_api_core.Main.LOCK,
				editModeAdapter: ui_vue3.inject(disk_documentHeader.EditModeAdapterInjectionKey, null)
			};
		},
		data() {
			return {
				editModeState: null,
				unsubscribeFromEditMode: null
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['composition']),
			refusal() {
				if (this.editModeState !== null) {
					return this.editModeState.refusal ?? null;
				}
				return this.composition?.editRefusal ?? null;
			},
			isPresent() {
				if (this.editModeState !== null) {
					return this.refusal !== null && !this.editModeState.isActive;
				}
				return this.refusal !== null && this.composition?.mode === 'view';
			},
			message() {
				return this.refusal?.message ?? '';
			},
			hintParams() {
				return {
					text: this.message,
					popupOptions: {
						zIndexOptions: {
							alwaysOnTop: true
						}
					}
				};
			}
		},
		created() {
			if (this.editModeAdapter === null) {
				return;
			}
			this.editModeState = {
				...this.editModeAdapter.getState()
			};
			const unsubscribe = this.editModeAdapter.subscribeToState(state => {
				this.editModeState = {
					...state
				};
			});
			this.unsubscribeFromEditMode = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
		},
		beforeUnmount() {
			this.unsubscribeFromEditMode?.();
			this.unsubscribeFromEditMode = null;
		},
		methods: {
			showHint,
			hideHint
		},
		template: `
		<span
			v-if="isPresent"
			v-hint="hintParams"
			class="disk-document-header-edit-refusal"
			:data-testid="HeaderTestId.EditRefusal"
			role="img"
			tabindex="0"
			:aria-label="message"
			@focus="showHint"
			@blur="hideHint"
			@keydown.esc="hideHint"
		>
			<BIcon
				:name="LockIcon"
				:size="IconSize"
				color="var(--ui-color-base-50)"
			/>
		</span>
	`
	});

	const PencilSize = 20;
	const CheckSize = 24;
	const FieldSelector = '.disk-document-header-object-name__field';
	let refusalPanel = null;
	const ObjectName = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderObjectName',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextLg: ui_system_typography_vue.TextLg
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			documentSessionHash: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				shouldRenderNameAsPageHeading: ui_vue3.inject(disk_documentHeader.NameAsPageHeadingInjectionKey, false),
				HeaderTestId,
				CheckIcon: ui_iconSet_api_core.Outline.CHECK_L,
				CheckSize,
				PencilIcon: ui_iconSet_api_core.Outline.EDIT_L,
				PencilSize
			};
		},
		data() {
			return {
				draft: '',
				errorMessage: '',
				fieldWidth: 0,
				composingDraft: null,
				isEditing: false,
				isSaving: false,
				isShortened: false,
				unobserve: null,
				field: null,
				isFieldLoading: false,
				spinner: null,
				errorId: `disk-document-header-name-error-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['composition', 'hasElement']),
			isPresent() {
				return this.hasElement(disk_documentHeader.HeaderElement.Name);
			},
			canRename() {
				return this.hasElement(disk_documentHeader.HeaderElement.Rename);
			},
			nameTag() {
				return this.shouldRenderNameAsPageHeading ? 'h1' : 'span';
			},
			triggerTag() {
				return this.shouldRenderNameAsPageHeading ? 'div' : 'span';
			},
			extension() {
				return this.composition?.object.extension ?? '';
			},
			displayName() {
				return disk_documentHeader.toEditableName(this.composition?.object.name ?? '', this.extension);
			},
			triggerLabel() {
				return this.canRename ? main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_RENAME_ACTION', {
					'#NAME#': this.displayName
				}) ?? '' : null;
			},
			fieldLabel() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_NAME_FIELD_LABEL') ?? '';
			},
			submitLabel() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_RENAME_SUBMIT') ?? '';
			},
			measurementText() {
				const text = this.composingDraft ?? this.draft;
				return text === '' ? '\u00A0' : text;
			},
			hintParams() {
				return this.isShortened ? {
					text: this.displayName,
					popupOptions: {
						zIndexOptions: {
							alwaysOnTop: true
						}
					}
				} : null;
			}
		},
		watch: {
			draft() {
				this.errorMessage = '';
				void this.$nextTick(() => this.syncFieldWidth());
			},
			composingDraft() {
				void this.$nextTick(() => this.syncFieldWidth());
			},
			errorMessage() {
				void this.$nextTick(() => this.syncFieldError());
			},
			displayName() {
				void this.$nextTick(() => this.measureName());
			},
			isEditing() {
				void this.$nextTick(() => {
					this.measureName();
					this.syncFieldWidth();
				});
			}
		},
		mounted() {
			this.observeWidth();
		},
		beforeUnmount() {
			this.unobserve?.();
			this.unobserve = null;
			this.destroySpinner();
			hideRefusalPanel();
		},
		methods: {
			observeWidth() {
				if (!(this.$el instanceof HTMLElement)) {
					return;
				}
				const observer = new ResizeObserver(() => this.measureName());
				observer.observe(this.$el);
				this.unobserve = () => observer.disconnect();
			},
			measureName() {
				const node = resolveNode(this.$refs.text);
				this.isShortened = node !== null && node.scrollWidth > node.clientWidth;
			},
			syncFieldWidth() {
				const measure = resolveNode(this.$refs.fieldMeasure);
				if (measure !== null) {
					this.fieldWidth = Math.ceil(measure.getBoundingClientRect().width) + 2;
				}
			},
			async startRename() {
				if (!this.canRename || this.isEditing || this.isFieldLoading) {
					return;
				}
				if (this.field === null) {
					this.isFieldLoading = true;
					this.syncSpinner();
					const field = await disk_documentHeader.loadInput();
					this.isFieldLoading = false;
					this.field = field === null ? null : ui_vue3.markRaw(field);
					this.syncSpinner();
				}
				if (this.field === null) {
					return;
				}
				this.draft = this.displayName;
				this.errorMessage = '';
				this.isEditing = true;
			},
			closeField() {
				const holdsFocus = this.holdsFocus();
				this.isEditing = false;
				this.errorMessage = '';
				this.composingDraft = null;
				if (holdsFocus) {
					void this.$nextTick(() => resolveNode(this.$refs.trigger)?.focus());
				}
			},
			holdsFocus() {
				const active = document.activeElement;
				return active === null || active === document.body || this.$el instanceof HTMLElement && this.$el.contains(active);
			},
			handleFieldBlur(event) {
				if (!this.isEditing) {
					return;
				}
				const nextTarget = event.relatedTarget;
				if (nextTarget instanceof Node && this.$el instanceof HTMLElement && this.$el.contains(nextTarget)) {
					return;
				}
				void this.submitRename();
			},
			handleFieldInput(event) {
				if (event.isComposing && event.target instanceof HTMLInputElement) {
					this.composingDraft = event.target.value;
				}
			},
			handleCompositionEnd() {
				this.composingDraft = null;
			},
			handleFieldEnter(event) {
				if (event.isComposing || this.composingDraft !== null) {
					return;
				}
				void this.submitRename();
			},
			async submitRename() {
				if (this.isSaving) {
					return;
				}
				this.isSaving = true;
				const result = await renameObject(this.documentSessionHash, this.draft);
				this.isSaving = false;
				if (result.success) {
					this.closeField();
					return;
				}
				if (result.refusal === disk_documentHeader.RenameRefusal.InvalidName) {
					this.errorMessage = result.message;
					ui_a11y.LiveAnnouncer.announce(result.message, 'assertive');
					return;
				}
				showRefusalPanel(result.message);
			},
			syncFieldError() {
				const field = this.fieldNode();
				if (field === null) {
					return;
				}
				const input = field.querySelector('input, textarea');
				if (!(input instanceof HTMLElement)) {
					return;
				}
				const message = this.errorMessage === '' ? null : messageNode(field, this.errorMessage);
				if (message !== null) {
					main_core.Dom.attr(message, 'id', this.errorId);
				}
				main_core.Dom.attr(input, 'aria-invalid', this.errorMessage === '' ? null : 'true');
				main_core.Dom.attr(input, 'aria-describedby', message === null ? null : this.errorId);
				main_core.Dom.attr(input, 'aria-errormessage', message === null ? null : this.errorId);
			},
			fieldNode() {
				const node = this.$el instanceof HTMLElement ? this.$el.querySelector(FieldSelector) : null;
				return node instanceof HTMLElement ? node : null;
			},
			syncSpinner() {
				const trigger = resolveNode(this.$refs.trigger);
				if (trigger === null) {
					return;
				}
				main_core.Dom.attr(trigger, 'aria-busy', String(this.isFieldLoading));
				if (this.isFieldLoading) {
					this.spinner ??= ui_vue3.markRaw(new ButtonSpinner());
					this.spinner.showOver(trigger);
					return;
				}
				this.destroySpinner();
			},
			destroySpinner() {
				this.spinner?.destroy();
				this.spinner = null;
			},
			showHint,
			hideHint
		},
		template: `
		<div
			v-if="isPresent"
			class="disk-document-header-object-name"
			:class="{ '--editing': isEditing }"
			@input="handleFieldInput"
			@compositionend="handleCompositionEnd"
		>
			<component
				:is="field?.component"
				v-if="isEditing"
				v-model="draft"
				class="disk-document-header-object-name__field"
				:data-testid="HeaderTestId.NameField"
				:style="{ width: fieldWidth + 'px' }"
				:size="field.size"
				:design="field.design"
				:error="errorMessage"
				:ariaLabel="fieldLabel"
				active
				@keydown.enter="handleFieldEnter"
				@keydown.esc="closeField"
				@blur="handleFieldBlur"
			/>
			<span
				v-if="isEditing"
				ref="fieldMeasure"
				aria-hidden="true"
				class="disk-document-header-object-name__measure"
			>{{ measurementText }}</span>
			<button
				v-if="isEditing"
				type="button"
				class="disk-document-header-object-name__submit"
				:data-testid="HeaderTestId.NameSubmit"
				:aria-label="submitLabel"
				:aria-busy="isSaving ? 'true' : 'false'"
				:aria-disabled="isSaving ? 'true' : null"
				@mousedown.prevent
				@click="submitRename"
			>
				<BIcon
					:name="CheckIcon"
					:size="CheckSize"
					color="var(--ui-color-accent-main-primary)"
				/>
			</button>
			<component
				:is="triggerTag"
				v-else
				ref="trigger"
				v-hint="hintParams"
				class="disk-document-header-object-name__trigger"
				:class="{ '--renamable': canRename }"
				:data-testid="HeaderTestId.Name"
				:tabindex="canRename ? 0 : null"
				:role="canRename ? 'button' : null"
				:aria-label="triggerLabel"
				@click="startRename"
				@keydown.enter="startRename"
				@keydown.space.prevent="startRename"
				@keydown.esc="hideHint"
				@focus="showHint"
				@blur="hideHint"
			>
				<TextLg
					ref="text"
					:tag="nameTag"
					class="disk-document-header-object-name__text"
					wrap="truncate"
				>{{ displayName }}</TextLg>
				<BIcon
					v-if="canRename"
					class="disk-document-header-object-name__pencil"
					:name="PencilIcon"
					:size="PencilSize"
				/>
			</component>
		</div>
	`
	});
	function resolveNode(reference) {
		const node = reference?.$el ?? reference;
		return node instanceof HTMLElement ? node : null;
	}
	function messageNode(field, message) {
		const drawn = [...field.querySelectorAll('*')].findLast(node => node.childElementCount === 0 && (node.textContent ?? '').trim() === message);
		return drawn instanceof HTMLElement ? drawn : null;
	}
	function showRefusalPanel(message) {
		hideRefusalPanel();
		const text = main_core.Type.isStringFilled(message) ? message : main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_RENAME_ERROR') ?? '';
		ui_a11y.LiveAnnouncer.announce(text, 'assertive');
		const panel = new ui_notificationPanel.NotificationPanel({
			id: null,
			styleClass: '',
			content: main_core.Text.encode(text),
			backgroundColor: 'var(--ui-color-accent-main-alert)',
			textColor: 'var(--ui-color-base-white-fixed)',
			crossColor: 'var(--ui-color-base-white-fixed)',
			leftIcon: new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Main.WARNING_ALARM,
				color: 'var(--ui-color-base-white-fixed)'
			}),
			rightButtons: [],
			showCloseIcon: true,
			zIndex: null,
			events: null
		});
		panel.subscribe('onHide', () => {
			if (refusalPanel === panel) {
				refusalPanel = null;
			}
		});
		refusalPanel = panel;
		panel.show();
	}
	function hideRefusalPanel() {
		if (refusalPanel !== null) {
			refusalPanel.hide();
			refusalPanel = null;
		}
	}

	const VisibleCount = 3;
	const StackAvatarSize = 28;
	const ListAvatarSize = 24;
	const ListOffset = 8;
	const ListSelector = '.disk-document-header-presence-list';
	const ListFocusFrames = 60;
	const AvatarAttempts = 3;
	const PresenceStack = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderPresenceStack',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		setup() {
			return {
				HeaderTestId,
				ListAvatarSize,
				StackAvatarSize
			};
		},
		data() {
			return {
				isOpen: false,
				anchor: null,
				closedAt: 0,
				popover: null,
				isPopoverLoading: false,
				avatar: null,
				isAvatarLoading: false,
				avatarAttempts: 0,
				spinner: null
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['hasElement']),
			...ui_vue3_pinia.mapState(usePresenceStore, ['isAvailable']),
			...ui_vue3_pinia.mapState(usePresenceStore, {
				participants: 'visibleParticipants'
			}),
			hasRoster() {
				return this.hasElement(disk_documentHeader.HeaderElement.Presence) && this.isAvailable && this.participants.length > 0;
			},
			isPresent() {
				return this.hasRoster && this.avatar !== null;
			},
			isAwaited() {
				return this.hasRoster && this.avatar === null && this.avatarAttempts < AvatarAttempts;
			},
			stackParticipants() {
				return this.participants.slice(0, VisibleCount);
			},
			hiddenCount() {
				return Math.max(this.participants.length - VisibleCount, 0);
			},
			triggerLabel() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_PRESENCE_ACTION') ?? '';
			},
			listLabel() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_PRESENCE_LIST') ?? '';
			},
			stackSizeStyle() {
				return {
					'--disk-document-header-presence-stack-avatar-size': `${StackAvatarSize}px`
				};
			},
			popoverOptions() {
				if (this.popover === null) {
					return null;
				}
				return {
					target: this.anchor,
					positioning: {
						position: this.popover.position,
						alignment: this.popover.alignment,
						offset: ListOffset
					}
				};
			}
		},
		watch: {
			hasRoster: {
				immediate: true,
				handler() {
					void this.loadFaces();
				}
			},
			participants: {
				handler() {
					void this.loadFaces();
				}
			}
		},
		beforeUnmount() {
			this.isOpen = false;
			this.destroySpinner();
		},
		methods: {
			async loadFaces() {
				if (!this.hasRoster || this.avatar !== null || this.isAvatarLoading) {
					return;
				}
				if (this.avatarAttempts >= AvatarAttempts) {
					return;
				}
				this.isAvatarLoading = true;
				const avatar = await disk_documentHeader.loadAvatar();
				this.isAvatarLoading = false;
				this.avatarAttempts += 1;
				this.avatar = avatar === null ? null : ui_vue3.markRaw(avatar);
			},
			avatarOptions(participant, size) {
				return {
					size,
					userName: participant.name,
					userpicPath: participant.avatar
				};
			},
			async toggleList(event) {
				const trigger = this.$refs.trigger;
				if (event.timeStamp <= this.closedAt || !(trigger instanceof HTMLElement) || this.isPopoverLoading) {
					return;
				}
				if (this.isOpen) {
					this.hideList();
					return;
				}
				this.anchor = ui_vue3.markRaw(trigger);
				if (this.popover === null) {
					this.isPopoverLoading = true;
					this.syncSpinner(trigger);
					const popover = await disk_documentHeader.loadPopover();
					this.isPopoverLoading = false;
					this.popover = popover === null ? null : ui_vue3.markRaw(popover);
					this.syncSpinner(trigger);
				}
				if (this.popover !== null) {
					this.isOpen = true;
					await this.$nextTick();
					await this.focusList();
				}
			},
			closeList() {
				this.hideList();
				this.closedAt = performance.now();
			},
			hideList() {
				const holdsFocus = this.listHoldsFocus();
				this.isOpen = false;
				if (holdsFocus && this.$refs.trigger instanceof HTMLElement) {
					ui_a11y.FocusNavigator.focusTarget(this.$refs.trigger);
				}
			},
			async focusList() {
				for (let frame = 0; frame < ListFocusFrames; frame++) {
					if (!this.isOpen || !this.focusWaitsOnStack()) {
						return;
					}
					const list = this.listNode();
					if (list !== null) {
						ui_a11y.FocusNavigator.focusContainer(list);
						if (this.listHoldsFocus()) {
							return;
						}
					}
					await nextFrame();
				}
			},
			focusWaitsOnStack() {
				const active = ui_a11y.FocusNavigator.getActiveElement();
				return active === null || active === document.body || active === this.$refs.trigger;
			},
			listHoldsFocus() {
				const list = this.listNode();
				const active = ui_a11y.FocusNavigator.getActiveElement();
				return list !== null && active !== null && list.contains(active);
			},
			listNode() {
				const node = document.querySelector(ListSelector);
				return node instanceof HTMLElement ? node : null;
			},
			syncSpinner(trigger) {
				main_core.Dom.attr(trigger, 'aria-busy', String(this.isPopoverLoading));
				if (this.isPopoverLoading) {
					this.spinner ??= ui_vue3.markRaw(new ButtonSpinner());
					this.spinner.showOver(trigger);
					return;
				}
				this.destroySpinner();
			},
			destroySpinner() {
				this.spinner?.destroy();
				this.spinner = null;
			}
		},
		template: `
		<div
			v-if="isPresent"
			class="disk-document-header-presence-stack"
			:style="stackSizeStyle"
			:data-testid="HeaderTestId.Presence"
		>
			<button
				ref="trigger"
				type="button"
				class="disk-document-header-presence-stack__trigger"
				:data-testid="HeaderTestId.PresenceTrigger"
				aria-haspopup="dialog"
				:aria-expanded="isOpen ? 'true' : 'false'"
				:aria-label="triggerLabel"
				@click="toggleList"
			>
				<component
					:is="avatar"
					v-for="participant in stackParticipants"
					:key="participant.id"
					class="disk-document-header-presence-stack__avatar"
					:data-testid="HeaderTestId.PresenceAvatar"
					:options="avatarOptions(participant, StackAvatarSize)"
				/>
				<TextXs v-if="hiddenCount > 0" class="disk-document-header-presence-stack__counter" accent>
					+{{ hiddenCount }}
				</TextXs>
			</button>
			<component
				:is="popover?.component"
				v-if="isOpen"
				class="disk-document-header-presence-list"
				:data-testid="HeaderTestId.PresenceList"
				role="dialog"
				tabindex="-1"
				:aria-label="listLabel"
				:options="popoverOptions"
				@keydown.esc="closeList"
				@hide="closeList"
			>
				<div
					v-for="participant in participants"
					:key="participant.id"
					class="disk-document-header-presence-list__row"
					:data-testid="HeaderTestId.PresenceItem + '-' + participant.id"
				>
					<component :is="avatar" :options="avatarOptions(participant, ListAvatarSize)"/>
					<TextSm class="disk-document-header-presence-list__name">{{ participant.name }}</TextSm>
				</div>
			</component>
		</div>
		<div
			v-else-if="isAwaited"
			class="disk-document-header-presence-stack disk-document-header-presence-stack--awaited"
			:style="stackSizeStyle"
			aria-hidden="true"
		>
			<span
				v-for="participant in stackParticipants"
				:key="participant.id"
				class="disk-document-header-presence-stack__avatar"
			></span>
			<TextXs v-if="hiddenCount > 0" class="disk-document-header-presence-stack__counter" accent>
				+{{ hiddenCount }}
			</TextXs>
		</div>
	`
	});
	function nextFrame() {
		return new Promise(resolve => {
			requestAnimationFrame(() => resolve());
		});
	}

	const IconSize = 18;
	const RetryControl = 'save-retry';
	const SaveStatusIndicator = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderSaveStatus',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				HeaderTestId,
				IconSize,
				RetryControl,
				adapter: ui_vue3.inject(disk_documentHeader.EditorAdapterInjectionKey, null),
				editsInPlace: ui_vue3.inject(disk_documentHeader.EditModeAdapterInjectionKey, null) !== null,
				status: ui_vue3.inject(disk_documentHeader.SaveStatusInjectionKey, {
					state: 'neutral'
				})
			};
		},
		data() {
			return {
				spinner: null,
				isRetrying: false,
				retrySpinner: null
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['hasElement']),
			state() {
				return this.status.state;
			},
			isPresent() {
				return this.hasElement(disk_documentHeader.HeaderElement.SaveStatus) && this.state !== 'neutral';
			},
			isSaving() {
				return this.state === 'saving';
			},
			isFailed() {
				return this.state === 'failed';
			},
			isAutosave() {
				return this.state === 'autosave';
			},
			icon() {
				return this.isFailed ? ui_iconSet_api_core.Main.WARNING_ALARM : ui_iconSet_api_core.Outline.CIRCLE_CHECK;
			},
			iconColor() {
				return this.isFailed ? 'var(--ui-color-accent-main-alert)' : 'var(--ui-color-accent-main-success)';
			},
			hasIcon() {
				return !this.isSaving;
			},
			message() {
				if (this.isSaving) {
					return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_SAVING') ?? '';
				}
				if (this.isAutosave) {
					return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_AUTOSAVE') ?? '';
				}
				if (!this.isFailed) {
					return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_SAVED') ?? '';
				}
				if (this.editsInPlace) {
					return this.failedLabel;
				}
				return main_core.Type.isStringFilled(this.status.errorMessage) ? this.status.errorMessage : this.failedLabel;
			},
			failedLabel() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_SAVE_STATUS_FAILED') ?? '';
			},
			reason() {
				if (!this.isFailed || !this.editsInPlace || !main_core.Type.isStringFilled(this.status.errorMessage)) {
					return '';
				}
				return this.status.errorMessage;
			},
			announcement() {
				return this.reason === '' ? this.message : `${this.message}. ${this.reason}`;
			},
			canRetry() {
				return this.isFailed && this.adapter?.canRetrySave() === true;
			},
			retryCaption() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_RETRY_BUTTON') ?? '';
			}
		},
		watch: {
			state() {
				this.announceOutcome();
			}
		},
		mounted() {
			this.syncSpinner();
		},
		updated() {
			this.syncSpinner();
			this.syncRetrySpinner();
		},
		beforeUnmount() {
			this.spinner?.destroy();
			this.spinner = null;
			this.destroyRetrySpinner();
		},
		methods: {
			handleRetry() {
				void this.retry();
			},
			async retry() {
				if (this.isRetrying || this.adapter === null) {
					return;
				}
				this.isRetrying = true;
				this.syncRetrySpinner();
				try {
					await this.adapter.retrySave();
				} finally {
					this.isRetrying = false;
					this.syncRetrySpinner();
				}
			},
			syncRetrySpinner() {
				const control = this.$el instanceof HTMLElement ? this.$el.querySelector(`[data-header-action="${RetryControl}"]`) : null;
				if (!(control instanceof HTMLElement)) {
					this.destroyRetrySpinner();
					return;
				}
				main_core.Dom.attr(control, 'aria-busy', String(this.isRetrying));
				if (this.isRetrying) {
					this.retrySpinner ??= ui_vue3.markRaw(new ButtonSpinner());
					this.retrySpinner.showOver(control);
					return;
				}
				this.destroyRetrySpinner();
			},
			destroyRetrySpinner() {
				this.retrySpinner?.destroy();
				this.retrySpinner = null;
			},
			announceOutcome() {
				if (this.state === 'neutral' || this.isSaving || this.isAutosave) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(this.announcement, this.isFailed ? 'assertive' : 'polite');
			},
			syncSpinner() {
				const target = this.$refs.spinnerBox;
				if (!(target instanceof HTMLElement)) {
					this.spinner?.hide();
					return;
				}
				this.spinner ??= ui_vue3.markRaw(new main_loader.Loader({
					size: IconSize,
					mode: 'inline'
				}));
				this.spinner.show(target);
			}
		},
		template: `
		<div
			v-if="isPresent"
			class="disk-document-header-save-status"
			:class="{ '--failed': isFailed }"
			:data-testid="HeaderTestId.SaveStatus"
		>
			<div v-if="isSaving" ref="spinnerBox" class="disk-document-header-save-status__spinner"></div>
			<BIcon
				v-if="hasIcon"
				class="disk-document-header-save-status__icon"
				:name="icon"
				:color="iconColor"
				:size="IconSize"
			/>
			<TextXs class="disk-document-header-save-status__text">{{ message }}</TextXs>
			<TextXs
				v-if="reason !== ''"
				class="disk-document-header-save-status__text disk-document-header-save-status__reason"
			>{{ reason }}</TextXs>
			<UiButton
				v-if="canRetry"
				class="disk-document-header-save-status__retry"
				:text="retryCaption"
				:dataset="{ headerAction: RetryControl, testid: HeaderTestId.SaveStatusRetry }"
				:size="ButtonSize.EXTRA_SMALL"
				:style="AirButtonStyle.PLAIN_ACCENT"
				@click="handleRetry"
			/>
		</div>
	`
	});

	const Header = ui_vue3.defineComponent({
		name: 'DiskDocumentHeader',
		components: {
			ActionBar,
			BoostSlot,
			ContentWarning,
			EditAction,
			EditRefusal,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			ObjectName,
			PresenceStack,
			SaveStatusIndicator
		},
		props: {
			documentSessionHash: {
				type: String,
				default: ''
			},
			boostContainerId: {
				type: String,
				required: true
			},
			logoUrl: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				HeaderTestId
			};
		},
		data() {
			return {
				adaptation: disk_documentHeader.resolveAdaptation(0),
				unobserve: null
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useCompositionStore, ['composition', 'hasElement']),
			isView() {
				return this.composition?.mode === 'view';
			},
			hasLogo() {
				return this.hasElement(disk_documentHeader.HeaderElement.Logo);
			},
			logoTag() {
				return this.logoUrl === '' ? 'div' : 'a';
			},
			logoAttributes() {
				return this.logoUrl === '' ? {
					role: 'img'
				} : {
					href: this.logoUrl,
					target: '_blank',
					rel: 'noopener'
				};
			},
			logoLabel() {
				return main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_LOGO_LABEL') ?? '';
			},
			isCompact() {
				return this.adaptation.level === disk_documentHeader.HeaderWidthLevel.Essential;
			}
		},
		mounted() {
			if (this.$el instanceof HTMLElement) {
				this.unobserve = disk_documentHeader.observeContainerWidth(this.$el, adaptation => {
					this.adaptation = adaptation;
				});
			}
		},
		beforeUnmount() {
			this.unobserve?.();
			this.unobserve = null;
		},
		template: `
		<div
			class="disk-document-header"
			:class="{ '--compact': isCompact }"
			:data-testid="HeaderTestId.Root"
		>
			<div class="disk-document-header__start">
				<template v-if="hasLogo">
					<component
						:is="logoTag"
						v-bind="logoAttributes"
						class="disk-document-header__logo"
						:data-testid="HeaderTestId.Logo"
						:aria-label="logoLabel"
					>
						<HeadlineMd
							v-if="adaptation.showLogoName"
							tag="span"
							class="disk-document-header__logo-name"
						>{{ logoLabel }}</HeadlineMd>
						<span class="disk-document-header__logo-clock" aria-hidden="true"></span>
					</component>
					<div class="disk-document-header__divider"></div>
				</template>
				<ObjectName :documentSessionHash="documentSessionHash"/>
				<ContentWarning/>
				<SaveStatusIndicator/>
			</div>
			<div class="disk-document-header__end">
				<BoostSlot :containerId="boostContainerId"/>
				<EditRefusal/>
				<ActionBar v-if="isView" chatOnly/>
				<EditAction :showCaption="adaptation.showEditCaption"/>
				<PresenceStack/>
				<ActionBar :showCaptions="adaptation.showButtonCaptions" :excludeChat="isView"/>
			</div>
		</div>
	`
	});

	const App = ui_vue3.defineComponent({
		name: 'DiskDocumentHeaderApp',
		components: {
			DocumentHeaderView: Header
		},
		props: {
			documentSessionHash: {
				type: String,
				default: ''
			},
			boostContainerId: {
				type: String,
				required: true
			},
			logoUrl: {
				type: String,
				default: ''
			}
		},
		template: `
		<DocumentHeaderView
			:documentSessionHash="documentSessionHash"
			:boostContainerId="boostContainerId"
			:logoUrl="logoUrl"
		/>
	`
	});

	const FailureEvent = Object.freeze({
		Composition: 'composition'
	});
	class HeaderApplication {
		#container;
		#context;
		#pinia = null;
		#app = null;
		#unsubscribeFromAdapter = null;
		#unsubscribeFromEditMode = null;
		#saveStatus = ui_vue3.reactive({
			state: 'neutral'
		});
		#isUnmounted = false;
		constructor(container, context) {
			this.#container = container;
			this.#context = context;
			void this.#start();
		}
		unmount() {
			this.#isUnmounted = true;
			this.#unsubscribeFromAdapter?.();
			this.#unsubscribeFromAdapter = null;
			this.#unsubscribeFromEditMode?.();
			this.#unsubscribeFromEditMode = null;
			this.#app?.unmount();
			this.#app = null;
			this.#pinia = null;
		}
		async rename(newName) {
			if (this.#pinia === null) {
				return {
					success: false,
					refusal: disk_documentHeader.RenameRefusal.Refused,
					message: ''
				};
			}
			ui_vue3_pinia.setActivePinia(this.#pinia);
			return renameObject(this.#context.documentSessionHash, newName);
		}
		async #start() {
			const pinia = ui_vue3_pinia.createPinia();
			ui_vue3_pinia.setActivePinia(pinia);
			this.#pinia = pinia;
			if (!applyComposition(this.#context.composition)) {
				const loaded = await loadComposition(this.#context.documentSessionHash, this.#context.unifiedLinkSignature, this.#context.shortLinkCode);
				if (!loaded.success) {
					reportFailure(FailureEvent.Composition, `${loaded.error.code} ${loaded.error.message}`.trim());
					return;
				}
				if (this.#isUnmounted) {
					return;
				}
			}
			const store = useCompositionStore();
			if (store.composition?.objectType === 'document' && !this.#editsInPlace()) {
				this.#saveStatus.state = 'saved';
			}
			this.#subscribeToAdapter();
			this.#subscribeToEditMode();
			this.#mount(pinia);
			reportTimeToActions(store.composition?.objectType ?? '');
			if (store.hasElement(disk_documentHeader.HeaderElement.Presence)) {
				void loadInitialPresence(this.#context.documentSessionHash, this.#context.unifiedLinkSignature);
			}
			if (store.hasElement(disk_documentHeader.HeaderElement.Boost)) {
				void disk_documentHeader.showBoost({
					containerId: this.#context.boostContainerId,
					sessionBoost: this.#context.sessionBoost,
					isCancelled: () => this.#isUnmounted
				});
			}
		}
		#mount(pinia) {
			const app = ui_vue3.BitrixVue.createApp(App, {
				documentSessionHash: this.#context.documentSessionHash,
				boostContainerId: this.#context.boostContainerId,
				logoUrl: this.#context.logoUrl
			});
			app.use(pinia);
			app.provide(disk_documentHeader.SaveStatusInjectionKey, this.#saveStatus);
			app.provide(disk_documentHeader.EditorAdapterInjectionKey, this.#context.adapter);
			app.provide(disk_documentHeader.EditUrlInjectionKey, this.#context.editUrl);
			app.provide(disk_documentHeader.EditFormInjectionKey, main_core.Type.isPlainObject(this.#context.editForm) ? this.#context.editForm : undefined);
			app.provide(disk_documentHeader.FileChatAdapterInjectionKey, this.#context.fileChatAdapter ?? null);
			app.provide(disk_documentHeader.PresentationAdapterInjectionKey, this.#context.presentationAdapter ?? null);
			app.provide(disk_documentHeader.EditModeAdapterInjectionKey, this.#context.editModeAdapter ?? null);
			app.provide(disk_documentHeader.ShowPromoImmediatelyInjectionKey, this.#context.shouldShowPromoImmediately);
			app.provide(disk_documentHeader.NameAsPageHeadingInjectionKey, this.#context.shouldRenderNameAsPageHeading === true);
			const hadFocus = this.#container.contains(document.activeElement);
			app.mount(this.#container);
			if (hadFocus) {
				this.#container.querySelector(`[data-testid="${HeaderTestId.Logo}"]`)?.focus();
			}
			this.#app = app;
		}
		#subscribeToAdapter() {
			const unsubscribe = this.#context.adapter.subscribeToSaveStatus(status => {
				const objectType = useCompositionStore().composition?.objectType;
				const readsAsSaved = objectType === 'document' && !this.#editsInPlace();
				this.#saveStatus.state = status.state === 'neutral' && readsAsSaved ? 'saved' : status.state;
				this.#saveStatus.errorMessage = status.errorMessage;
			});
			this.#unsubscribeFromAdapter = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
		}
		#subscribeToEditMode() {
			const adapter = this.#context.editModeAdapter;
			if (adapter === undefined) {
				return;
			}
			const applyState = state => {
				if (main_core.Type.isStringFilled(state?.downloadUrl)) {
					useCompositionStore(this.#pinia ?? undefined).setDownloadUrl(state.downloadUrl);
				}
			};
			const unsubscribe = adapter.subscribeToState(applyState);
			this.#unsubscribeFromEditMode = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
			applyState(adapter.getState());
		}
		#editsInPlace() {
			return this.#context.editModeAdapter !== undefined;
		}
	}
	function reportFailure(event, detail) {
		console.error(`[disk.document-header] ${event} failed: ${detail}`);
	}

	class PresenceConfirmationPullHandler {
		getSubscriptionType() {
			return disk_documentHeader.PresenceConfirmationSubscriptionType;
		}
		getModuleId() {
			return disk_documentHeader.PresenceConfirmationContract.moduleId;
		}
		getMap() {
			return {
				[disk_documentHeader.PresenceConfirmationContract.command]: confirmPresenceFromPull
			};
		}
	}

	class PresencePullHandler {
		getModuleId() {
			return disk_documentHeader.PresencePullContract.moduleId;
		}
		getMap() {
			return {
				[disk_documentHeader.PresencePullContract.command]: this.#handleRoster
			};
		}
		#handleRoster = payload => {
			syncPresenceFromPull(payload);
		};
	}

	const StopReason = 'Document header presence stopped';
	const TerminalErrorCodes = new Set(['ACCESS_DENIED', 'PRESENCE_CONTEXT_INVALID']);
	const MillisecondsInSecond = 1000;
	const AjaxEndpoint = '/bitrix/services/main/ajax.php';
	const SessionTokenMessageId = 'bitrix_sessid';
	const RequestTimeoutMargin = 1;
	const RequestTimeoutLimit = 30;
	const EchoTokenLength = 32;
	class PresenceChannel {
		#componentName;
		#pageClient;
		#config = null;
		#handler = new PresencePullHandler();
		#confirmationHandler = new PresenceConfirmationPullHandler();
		#client = null;
		#confirmationClient = null;
		#transport = null;
		#ownsClient = false;
		#unsubscribe = null;
		#confirmationUnsubscribe = null;
		#heartbeatTimer = null;
		#deferredBeatTimer = null;
		#prolongedAt = null;
		#shownBeforeAnswerAt = null;
		#isBeatAwaitingAnswer = false;
		#confirmationTimer = null;
		#pageHideHandler = null;
		#visibilityHandler = null;
		#isStopped = false;
		#isRegistered = false;
		#hasLeft = false;
		#isPageGoingAway = false;
		#request = null;
		#claimsConfirming = false;
		#isConnectingConfirmation = false;
		#confirmationChannelId = '';
		#participantId = 0;
		constructor(componentName, pageClient = null) {
			this.#componentName = componentName;
			this.#pageClient = pageClient;
		}
		async start(config) {
			const participantId = readParticipantId();
			if (this.#config !== null || this.#isStopped || !describesLiveChannel(config) || !applyPresenceConfig(config, participantId)) {
				return false;
			}
			this.#config = config;
			this.#confirmationChannelId = describesConfirmations(config) ? readConfirmationChannelId(config) : '';
			this.#participantId = participantId;
			this.#bindPageHide();
			this.#bindVisibility();
			if (!document.hidden) {
				this.#armHeartbeat();
			}
			this.#confirmationTimer = setInterval(() => {
				void this.#confirm();
			}, this.#confirmationChannelId === '' ? config.heartbeatInterval : config.confirmationInterval);
			const registration = this.#register();
			const isOpen = await this.#connect();
			await this.#syncConfirmationChannel();
			await registration;
			return isOpen;
		}
		stop() {
			if (this.#isStopped) {
				return;
			}
			this.#isStopped = true;
			this.#pauseHeartbeat();
			if (this.#confirmationTimer !== null) {
				clearInterval(this.#confirmationTimer);
				this.#confirmationTimer = null;
			}
			if (this.#pageHideHandler !== null) {
				main_core.Event.unbind(window, 'pagehide', this.#pageHideHandler);
				this.#pageHideHandler = null;
			}
			if (this.#visibilityHandler !== null) {
				main_core.Event.unbind(document, 'visibilitychange', this.#visibilityHandler);
				this.#visibilityHandler = null;
			}
			this.#disposeClient();
			this.#disposeConfirmationClient();
			this.#leave();
		}
		async #connect() {
			if (this.#isStopped || this.#client !== null) {
				return false;
			}
			if (this.#pageClient !== null) {
				this.#client = this.#pageClient;
				this.#unsubscribe = this.#pageClient.subscribe(this.#handler);
				return !this.#isStopped;
			}
			this.#transport ??= await disk_documentHeader.loadPullClient();
			const PullClient = this.#transport;
			if (PullClient === null || this.#isStopped || this.#client !== null) {
				return false;
			}
			const client = new PullClient({
				skipStorageInit: true
			});
			this.#client = client;
			this.#ownsClient = true;
			this.#unsubscribe = client.subscribe(this.#handler);
			const started = await this.#startClient(client, this.#config?.pullConfig);
			if (this.#client !== client) {
				client.stop(PullClient.CloseReasons.MANUAL, StopReason);
				return false;
			}
			if (started !== true) {
				this.#disposeClient();
				return false;
			}
			return !this.#isStopped;
		}
		async #syncConfirmationChannel() {
			if (usePresenceStore().hasNeighbours) {
				await this.#connectConfirmationChannel();
				return;
			}
			this.#releaseConfirmationChannel();
		}
		async #connectConfirmationChannel() {
			if (this.#isStopped || this.#confirmationClient !== null || this.#confirmationChannelId === '') {
				return;
			}
			this.#transport ??= await disk_documentHeader.loadPullClient();
			const PullClient = this.#transport;
			if (PullClient === null || this.#isStopped || this.#confirmationClient !== null) {
				return;
			}
			const client = new PullClient({
				skipStorageInit: true
			});
			this.#confirmationClient = client;
			this.#confirmationUnsubscribe = client.subscribe(this.#confirmationHandler);
			this.#isConnectingConfirmation = true;
			try {
				await this.#startClient(client, this.#config?.confirmationChannel);
			} finally {
				this.#isConnectingConfirmation = false;
			}
			if (this.#confirmationClient !== client) {
				client.stop(PullClient.CloseReasons.MANUAL, StopReason);
			}
		}
		#releaseConfirmationChannel() {
			if (this.#confirmationClient?.isConnected() !== true) {
				return;
			}
			this.#disposeConfirmationClient();
		}
		#startClient(client, pullConfig) {
			let timer = null;
			const connected = client.start(pullConfig).catch(() => false);
			const expired = new Promise(resolve => {
				timer = setTimeout(() => resolve(false), this.#requestTimeout() * MillisecondsInSecond);
			});
			return Promise.race([connected, expired]).then(started => {
				if (timer !== null) {
					clearTimeout(timer);
				}
				return started === true;
			});
		}
		async #beat() {
			if (this.#isStopped) {
				return;
			}
			if (this.#request !== null) {
				this.#isBeatAwaitingAnswer = true;
				return;
			}
			await this.#register();
		}
		async #confirm() {
			if (this.#isStopped) {
				return;
			}
			refreshPresenceVisibility();
			if (this.#client === null) {
				await this.#connect();
			}
			await this.#syncConfirmationChannel();
			this.#sendConfirmation();
			await this.#correctConfirmingClaim();
		}
		async #correctConfirmingClaim() {
			if (!this.#claimsConfirming || this.#isConfirming() || this.#isConnectingConfirmation || !usePresenceStore().hasNeighbours || !this.#isRegistered || this.#request !== null) {
				return;
			}
			await this.#register();
		}
		#sendConfirmation() {
			const store = usePresenceStore();
			const client = this.#confirmationClient;
			if (client === null
			|| !this.#isConfirming() || !this.#isRegistered || this.#config === null || !store.hasNeighbours) {
				return;
			}
			const echo = createConfirmationEcho();
			const confirmation = {
				scope: this.#config.scope,
				participantId: this.#participantId,
				echo
			};
			store.noteConfirmationSent(echo, Date.now());
			try {
				void client.sendMessageToChannels([this.#confirmationChannelId], disk_documentHeader.PresenceConfirmationContract.moduleId, disk_documentHeader.PresenceConfirmationContract.command, confirmation).catch(() => {});
			} catch {
			}
		}
		async #register() {
			const actions = this.#config?.actions;
			if (!actions) {
				return;
			}
			await this.#send(this.#isRegistered ? actions.heartbeat : actions.enter);
		}
		async #send(action) {
			if (this.#isStopped || this.#request !== null) {
				return;
			}
			if (action === this.#config?.actions.enter) {
				this.#isRegistered = true;
			}
			const sentAt = Date.now();
			const request = this.#run(action);
			this.#request = request;
			let isProlonged = false;
			try {
				isProlonged = await request;
				if (isProlonged && !this.#isStopped) {
					this.#prolongedAt = sentAt;
				}
			} finally {
				this.#request = null;
				this.#resumeAfterRequest(isProlonged);
			}
		}
		async #run(action) {
			const isConfirming = action === this.#config?.actions.enter ? this.#intendsToConfirm() : this.#isConfirming();
			this.#claimsConfirming = isConfirming;
			try {
				const response = await main_core.ajax.runComponentAction(this.#componentName, action, {
					mode: 'ajax',
					timeout: this.#requestTimeout(),
					json: {
						presenceContext: this.#config?.presenceContext,
						clientRevision: usePresenceStore().revision,
						isConfirming
					}
				});
				if (this.#isStopped) {
					return false;
				}
				if (response.status === 'success') {
					syncPresenceFromPull(response.data);
					return readsAsProlonged(response.data);
				}
				this.#stopOnTerminalRefusal(response);
			} catch (error) {
				this.#stopOnTerminalRefusal(error);
			}
			return false;
		}
		#intendsToConfirm() {
			return this.#confirmationChannelId !== '' && this.#participantId > 0;
		}
		#isConfirming() {
			return this.#intendsToConfirm() && this.#confirmationClient?.isConnected() === true;
		}
		#requestTimeout() {
			const interval = Math.floor((this.#config?.heartbeatInterval ?? 0) / MillisecondsInSecond);
			return Math.min(RequestTimeoutLimit, Math.max(RequestTimeoutMargin, interval - RequestTimeoutMargin));
		}
		#leave() {
			const action = this.#config?.actions.leave;
			if (!action || !this.#isRegistered || this.#hasLeft) {
				return;
			}
			this.#hasLeft = true;
			if (this.#isPageGoingAway) {
				if (!this.#sendLeaveBeacon(action)) {
					this.#sendLeave(action);
				}
				return;
			}
			const pending = this.#request;
			if (pending === null) {
				this.#sendLeave(action);
			} else {
				const send = () => this.#sendLeave(action);
				pending.then(send, send).catch(() => {});
			}
		}
		#sendLeave(action) {
			void main_core.ajax.runComponentAction(this.#componentName, action, {
				mode: 'ajax',
				json: this.#leavePayload()
			}).catch(() => {});
		}
		#sendLeaveBeacon(action) {
			if (!main_core.Type.isFunction(navigator?.sendBeacon)) {
				return false;
			}
			const url = main_core.Uri.addParam(AjaxEndpoint, {
				mode: 'ajax',
				c: this.#componentName,
				action,
				sessid: main_core.Loc.getMessage(SessionTokenMessageId) ?? ''
			});
			const payload = new Blob([JSON.stringify(this.#leavePayload())], {
				type: 'application/json'
			});
			try {
				return navigator.sendBeacon(url, payload) === true;
			} catch {
				return false;
			}
		}
		#leavePayload() {
			return {
				presenceContext: this.#config?.presenceContext,
				clientRevision: usePresenceStore().revision
			};
		}
		#stopOnTerminalRefusal(response) {
			if (hasTerminalError(response)) {
				this.stop();
			}
		}
		#disposeClient() {
			const unsubscribe = this.#unsubscribe;
			this.#unsubscribe = null;
			unsubscribe?.();
			const client = this.#client;
			const ownsClient = this.#ownsClient;
			this.#client = null;
			this.#ownsClient = false;
			if (ownsClient) {
				client?.stop(this.#transport?.CloseReasons.MANUAL, StopReason);
			}
		}
		#disposeConfirmationClient() {
			const unsubscribe = this.#confirmationUnsubscribe;
			this.#confirmationUnsubscribe = null;
			unsubscribe?.();
			const client = this.#confirmationClient;
			this.#confirmationClient = null;
			client?.stop(this.#transport?.CloseReasons.MANUAL, StopReason);
		}
		#bindPageHide() {
			this.#pageHideHandler = () => {
				this.#isPageGoingAway = true;
				this.stop();
			};
			main_core.Event.bind(window, 'pagehide', this.#pageHideHandler);
		}
		#bindVisibility() {
			this.#visibilityHandler = () => {
				if (this.#isStopped) {
					return;
				}
				if (document.hidden) {
					this.#pauseHeartbeat();
					return;
				}
				this.#resumeHeartbeat();
			};
			main_core.Event.bind(document, 'visibilitychange', this.#visibilityHandler);
		}
		#armHeartbeat() {
			if (this.#heartbeatTimer !== null || this.#isStopped || this.#config === null) {
				return;
			}
			this.#heartbeatTimer = setInterval(() => {
				void this.#beat();
			}, this.#config.heartbeatInterval);
		}
		#resumeHeartbeat(shownAt = Date.now()) {
			if (this.#isStopped || this.#config === null || this.#heartbeatTimer !== null || this.#deferredBeatTimer !== null || this.#shownBeforeAnswerAt !== null) {
				return;
			}
			const interval = this.#config.heartbeatInterval;
			const prolongedAt = this.#prolongedAt;
			if (prolongedAt === null || Date.now() - prolongedAt >= interval) {
				if (this.#request !== null) {
					this.#shownBeforeAnswerAt = shownAt;
					return;
				}
				void this.#beat();
				this.#armHeartbeat();
				return;
			}
			const delay = Math.min(prolongedAt, shownAt) + interval - Date.now();
			this.#deferredBeatTimer = setTimeout(() => {
				this.#deferredBeatTimer = null;
				void this.#beat();
				this.#armHeartbeat();
			}, delay);
		}
		#resumeAfterRequest(isProlonged) {
			const isBeatAwaitingAnswer = this.#isBeatAwaitingAnswer;
			this.#isBeatAwaitingAnswer = false;
			const shownAt = this.#shownBeforeAnswerAt;
			if (shownAt !== null) {
				this.#shownBeforeAnswerAt = null;
				this.#resumeHeartbeat(shownAt);
				return;
			}
			if (isBeatAwaitingAnswer && !isProlonged) {
				void this.#beat();
			}
		}
		#pauseHeartbeat() {
			this.#shownBeforeAnswerAt = null;
			this.#isBeatAwaitingAnswer = false;
			if (this.#heartbeatTimer !== null) {
				clearInterval(this.#heartbeatTimer);
				this.#heartbeatTimer = null;
			}
			if (this.#deferredBeatTimer !== null) {
				clearTimeout(this.#deferredBeatTimer);
				this.#deferredBeatTimer = null;
			}
		}
	}
	function describesLiveChannel(config) {
		if (!main_core.Type.isPlainObject(config) || !main_core.Type.isPlainObject(config.pullConfig)) {
			return false;
		}
		return main_core.Type.isStringFilled(config.presenceContext) && main_core.Type.isNumber(config.heartbeatInterval) && Number.isFinite(config.heartbeatInterval) && config.heartbeatInterval > 0 && main_core.Type.isPlainObject(config.actions) && config.actions.enter === disk_documentHeader.PresenceActionContract.enter && config.actions.heartbeat === disk_documentHeader.PresenceActionContract.heartbeat && config.actions.leave === disk_documentHeader.PresenceActionContract.leave;
	}
	function describesConfirmations(config) {
		return config.confirmationCommand === disk_documentHeader.PresenceConfirmationContract.command && main_core.Type.isNumber(config.confirmationInterval) && Number.isFinite(config.confirmationInterval) && config.confirmationInterval > 0 && main_core.Type.isNumber(config.confirmationTtl) && Number.isFinite(config.confirmationTtl) && config.confirmationTtl > 0;
	}
	function readConfirmationChannelId(config) {
		if (!main_core.Type.isPlainObject(config.confirmationChannel)) {
			return '';
		}
		const channels = config.confirmationChannel.channels;
		const publicId = channels?.private?.public_id;
		return main_core.Type.isStringFilled(publicId) ? publicId : '';
	}
	function createConfirmationEcho() {
		const randomSource = globalThis.crypto;
		if (!main_core.Type.isFunction(randomSource?.getRandomValues)) {
			return main_core.Text.getRandom(EchoTokenLength);
		}
		const bytes = randomSource.getRandomValues(new Uint8Array(EchoTokenLength / 2));
		return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
	}
	function readParticipantId() {
		const participantId = Number.parseInt(String(main_core.Loc.getMessage('USER_ID') ?? ''), 10);
		return Number.isInteger(participantId) && participantId > 0 ? participantId : 0;
	}
	function readsAsProlonged(data) {
		return !(main_core.Type.isPlainObject(data) && data.isProlonged === false);
	}
	function hasTerminalError(response) {
		const container = response;
		let errors = [response];
		if (main_core.Type.isArray(container?.errors)) {
			errors = container?.errors;
		} else if (main_core.Type.isArray(response)) {
			errors = response;
		}
		return errors.some(error => TerminalErrorCodes.has(error?.code ?? ''));
	}

	exports.ActionBar = ActionBar;
	exports.BoostSlot = BoostSlot;
	exports.ContentWarning = ContentWarning;
	exports.EditAction = EditAction;
	exports.EditRefusal = EditRefusal;
	exports.Header = Header;
	exports.HeaderApplication = HeaderApplication;
	exports.ObjectName = ObjectName;
	exports.PresenceChannel = PresenceChannel;
	exports.PresenceStack = PresenceStack;
	exports.SaveStatusIndicator = SaveStatusIndicator;
	exports.applyComposition = applyComposition;
	exports.applyPresenceConfig = applyPresenceConfig;
	exports.loadComposition = loadComposition;
	exports.loadInitialPresence = loadInitialPresence;
	exports.renameObject = renameObject;
	exports.syncPresenceFromPull = syncPresenceFromPull;
	exports.useCompositionStore = useCompositionStore;
	exports.usePresenceStore = usePresenceStore;

})(this.BX.Disk.DocumentHeaderInternal = this.BX.Disk.DocumentHeaderInternal || {}, BX, BX.Vue3, BX.Vue3.Pinia, BX.Disk, BX.UI.Analytics, BX.UI.System.Typography.Vue, BX.UI.IconSet, window, BX.Vue3.Components, BX, BX.UI.IconSet, BX.Vue3.Directives, window, BX.UI.Accessibility, BX.UI);
//# sourceMappingURL=header.bundle.js.map
