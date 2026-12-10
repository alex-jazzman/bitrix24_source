/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, note_client, main_core, main_date, note_ui_notify, main_popup, ui_buttons, ui_system_dialog, ui_vue3, note_ui_themeContext, ui_hint, ui_iconSet_api_vue, ui_iconSet_outline, ui_vue3_components_button, note_ui_actionMenu, note_ui_loader, note_ui_avatarStack, note_ui_excerpt) {
	'use strict';

	const CONTROLLER = 'note.infrastructure.TemplateController';
	function uniqueIds(ids) {
		const valid = ids.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
		return [...new Set(valid)].sort((left, right) => left - right);
	}
	function assetsOf(snapshot) {
		return JSON.stringify({
			fileIds: uniqueIds(snapshot.fileIds),
			diskObjectIds: uniqueIds(snapshot.diskObjectIds)
		});
	}
	class TemplateService {
		#client;
		constructor(client = null) {
			this.#client = client ?? note_client.getNoteClient();
		}
		list(scope, query = '', cursor = null) {
			const data = {
				scope
			};
			const search = String(query ?? '').trim();
			if (search !== '') {
				data.query = search;
			}
			if (cursor !== null) {
				data.cursor = {
					updatedAt: String(cursor.updatedAt),
					id: Number(cursor.id)
				};
			}
			return this.#client.run(`${CONTROLLER}.list`, data);
		}
		async get(templateId) {
			const answer = await this.#client.run(`${CONTROLLER}.get`, {
				templateId: Number(templateId)
			});
			return answer?.template ?? null;
		}
		save(payload) {
			return this.#client.run(`${CONTROLLER}.save`, {
				sourceDocumentId: Number(payload.sourceDocumentId),
				markdown: payload.markdown,
				assets: assetsOf(payload),
				snapshotMode: payload.snapshotMode
			});
		}
		create() {
			return this.#client.run(`${CONTROLLER}.create`, {});
		}
		setVisibility(templateId, isPublic) {
			return this.#client.run(`${CONTROLLER}.setVisibility`, {
				templateId: Number(templateId),
				isPublic: isPublic ? 1 : 0
			});
		}
		undoSave(templateId) {
			return this.#client.run(`${CONTROLLER}.undoSave`, {
				templateId: Number(templateId)
			});
		}
		prepareApply(templateId, targetDocumentId, snapshot = null) {
			const data = {
				templateId: Number(templateId),
				targetDocumentId: Number(targetDocumentId)
			};
			if (snapshot !== null) {
				data.markdown = snapshot.markdown;
				data.assets = assetsOf(snapshot);
				data.snapshotMode = snapshot.snapshotMode;
			}
			return this.#client.run(`${CONTROLLER}.prepareApply`, data);
		}
		createDocument(templateId, collectionId, parentId, snapshot = null) {
			const parent = Number(parentId ?? 0);
			const data = {
				templateId: Number(templateId),
				collectionId: Number(collectionId),
				parentId: parent > 0 ? parent : null
			};
			if (snapshot !== null) {
				data.markdown = snapshot.markdown;
				data.assets = assetsOf(snapshot);
				data.snapshotMode = snapshot.snapshotMode;
			}
			return this.#client.run(`${CONTROLLER}.createDocument`, data);
		}
	}

	function toItem(dto) {
		return {
			id: Number(dto.id),
			title: String(dto.title ?? ''),
			emoji: main_core.Type.isStringFilled(dto.emoji) ? dto.emoji : null,
			description: String(dto.description ?? ''),
			excerpt: String(dto.excerpt ?? ''),
			imageUrls: main_core.Type.isPlainObject(dto.imageUrls) ? dto.imageUrls : {},
			sourceTitle: String(dto.sourceTitle ?? ''),
			updatedAt: String(dto.updatedAt ?? ''),
			authorId: Number(dto.authorId ?? 0),
			authorName: String(dto.authorName ?? ''),
			authorPhotoUrl: main_core.Type.isStringFilled(dto.authorPhotoUrl) ? dto.authorPhotoUrl : null,
			authorColor: String(dto.authorColor ?? ''),
			isPublic: dto.isPublic === true,
			canManage: dto.canManage === true
		};
	}
	function toTemplateItems(dto) {
		return (main_core.Type.isArray(dto?.templates) ? dto.templates : []).map(toItem);
	}
	function filterTemplates(items, query) {
		const needle = String(query ?? '').trim().toLocaleLowerCase();
		if (needle === '') {
			return items;
		}
		return items.filter(item => item.title.toLocaleLowerCase().includes(needle) || item.description.toLocaleLowerCase().includes(needle));
	}
	function formatOf(code) {
		return main_date.DateTimeFormat.getFormat(code) ?? '';
	}
	function shortDate(value, now = new Date()) {
		const ms = value === '' ? Number.NaN : Date.parse(value);
		if (Number.isNaN(ms)) {
			return '';
		}
		const date = new Date(ms);
		let format = formatOf('MEDIUM_DATE_FORMAT');
		if (date.toDateString() === now.toDateString()) {
			format = formatOf('SHORT_TIME_FORMAT');
		} else if (date.getFullYear() === now.getFullYear()) {
			format = formatOf('DAY_SHORT_MONTH_FORMAT');
		}
		return format === '' ? '' : main_date.DateTimeFormat.format(format, date);
	}

	class TemplateDocumentService {
		#client;
		constructor(client = null) {
			this.#client = client ?? note_client.getNoteClient();
		}
		rename(templateId, title) {
			return this.#client.run('note.infrastructure.DocumentController.update', {
				id: Number(templateId),
				title
			});
		}
		remove(templateId) {
			return this.#client.run('note.infrastructure.DocumentController.delete', {
				id: Number(templateId)
			});
		}
		async restore(templateId) {
			const access = await this.#client.run('note.infrastructure.DocumentController.getMyAccess', {
				id: Number(templateId)
			});
			const recycleBinId = Number(access?.recycleBinId ?? 0);
			if (recycleBinId <= 0) {
				throw new Error('note.templates: the template is not in the recycle bin');
			}
			await this.#client.run('note.infrastructure.RecycleBinController.restoreDocument', {
				recycleBinId
			});
		}
	}

	const TITLE_MAX_LENGTH$1 = 255;
	function message(code, title = '') {
		return main_core.Loc.getMessage(code, {
			'#TITLE#': title
		}) ?? '';
	}
	function showError(content, retry = null) {
		if (retry === null) {
			note_ui_notify.notifyError({
				content,
				position: 'top-right'
			});
			return;
		}
		note_ui_notify.notifyWithAction({
			content,
			action: 'retry',
			error: true,
			onAction: retry
		});
	}
	async function handleFailure(error, item, reload, retry) {
		const failure = note_client.NoteRequestError.fromRejection(error);
		if (failure.isRequestFailure) {
			showError(message('NOTE_TEMPLATES_REQUEST_ERROR'), retry);
			return;
		}
		await reload().catch(() => null);
		let present = true;
		try {
			present = (await new TemplateService().get(item.id)) !== null;
		} catch {
		}
		if (!present) {
			showError(message('NOTE_TEMPLATES_REMOVED'));
			return;
		}
		showError(main_core.Type.isStringFilled(failure.message) ? main_core.Text.encode(failure.message) : message('NOTE_TEMPLATES_REQUEST_ERROR'));
	}
	async function renameTemplate(params) {
		const {
			item,
			reload,
			service = new TemplateDocumentService()
		} = params;
		const title = String(params.title ?? '').trim().slice(0, TITLE_MAX_LENGTH$1);
		if (title === '' || title === item.title) {
			return false;
		}
		try {
			await service.rename(item.id, title);
		} catch (error) {
			await handleFailure(error, item, reload, () => {
				void renameTemplate(params);
			});
			return false;
		}
		await reload().catch(() => []);
		return true;
	}
	async function setTemplateVisibility(params) {
		const {
			item,
			isPublic,
			reload,
			service = new TemplateService()
		} = params;
		let answer = null;
		try {
			answer = await service.setVisibility(item.id, isPublic);
		} catch (error) {
			await handleFailure(error, item, reload, () => {
				void setTemplateVisibility(params);
			});
			return null;
		}
		const nowPublic = answer?.isPublic === undefined ? isPublic : answer.isPublic === true;
		await reload().catch(() => []);
		note_ui_notify.notify({
			content: message(nowPublic ? 'NOTE_TEMPLATES_NOW_PUBLIC' : 'NOTE_TEMPLATES_NOW_PRIVATE', main_core.Text.encode(item.title)),
			position: 'top-right'
		});
		return nowPublic;
	}
	async function deleteTemplate(params) {
		const {
			item,
			confirm,
			reload,
			service = new TemplateDocumentService()
		} = params;
		const asked = await confirm(message('NOTE_TEMPLATES_DELETE_CONFIRM_MSGVER_1'), message('NOTE_TEMPLATES_DELETE_CONFIRM_TITLE', item.title));
		if (!asked) {
			return false;
		}
		return removeTemplate(item, reload, service);
	}
	async function removeTemplate(item, reload, service) {
		try {
			await service.remove(item.id);
		} catch (error) {
			await handleFailure(error, item, reload, () => {
				void removeTemplate(item, reload, service);
			});
			return false;
		}
		await reload().catch(() => []);
		note_ui_notify.notifyWithAction({
			content: message('NOTE_TEMPLATES_DELETED', main_core.Text.encode(item.title)),
			action: 'undo',
			onAction: () => {
				void restoreTemplate(item, reload, service);
			}
		});
		return true;
	}
	async function restoreTemplate(item, reload, service) {
		try {
			await service.restore(item.id);
		} catch (error) {
			const failure = note_client.NoteRequestError.fromRejection(error);
			const content = !failure.isRequestFailure && main_core.Type.isStringFilled(failure.message) ? main_core.Text.encode(failure.message) : message('NOTE_TEMPLATES_REQUEST_ERROR');
			showError(content, failure.isRequestFailure ? () => {
				void restoreTemplate(item, reload, service);
			} : null);
			return;
		}
		await reload().catch(() => []);
	}

	function templateLink(templateId) {
		return `${window.location.origin}/note/document/${Number(templateId)}/`;
	}
	async function writeText(text) {
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(text);
				return true;
			}
		} catch {
		}
		const textarea = document.createElement('textarea');
		textarea.value = text;
		textarea.setAttribute('readonly', '');
		main_core.Dom.style(textarea, {
			position: 'absolute',
			left: '-9999px'
		});
		document.body.append(textarea);
		textarea.select();
		try {
			return document.execCommand('copy');
		} catch {
			return false;
		} finally {
			textarea.remove();
		}
	}
	async function copyTemplateLink(templateId) {
		const copied = await writeText(templateLink(templateId));
		if (copied) {
			note_ui_notify.notify({
				content: main_core.Loc.getMessage('NOTE_TEMPLATES_LINK_COPIED') ?? '',
				position: 'top-right'
			});
		} else {
			note_ui_notify.notifyError({
				content: main_core.Loc.getMessage('NOTE_TEMPLATES_REQUEST_ERROR') ?? '',
				position: 'top-right'
			});
		}
		return copied;
	}

	const TemplateCardComponent = ui_vue3.defineComponent({
		name: 'NoteTemplateCard',
		components: {
			ActionMenuButton: note_ui_actionMenu.ActionMenuButton,
			BIcon: ui_iconSet_api_vue.BIcon,
			NoteAvatarStack: note_ui_avatarStack.NoteAvatarStack,
			NoteExcerptPage: note_ui_excerpt.NoteExcerptPage
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			hasMenu: {
				type: Boolean,
				default: true
			},
			menuService: {
				type: Object,
				required: true
			},
			menuItems: {
				type: Function,
				required: true
			}
		},
		emits: ['open', 'menuClose'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				blocks: []
			};
		},
		computed: {
			date() {
				return shortDate(this.item.updatedAt);
			},
			authorLabel() {
				return main_core.Loc.getMessage('NOTE_TEMPLATES_AUTHOR', {
					'#NAME#': this.item.authorName
				}) ?? '';
			},
			label() {
				return [this.item.title, this.item.isPublic ? '' : this.loc('NOTE_TEMPLATES_CARD_PERSONAL_ARIA'), this.item.authorName ? this.authorLabel : '', this.date ? main_core.Loc.getMessage('NOTE_TEMPLATES_CARD_DATE_ARIA', {
					'#DATE#': this.date
				}) ?? '' : ''].filter(part => part !== '').join('. ');
			},
			participants() {
				if (this.item.authorId <= 0) {
					return [];
				}
				return [{
					id: this.item.authorId,
					name: this.item.authorName,
					avatar: this.item.authorPhotoUrl,
					color: this.item.authorColor || note_ui_avatarStack.avatarFallbackColor(this.item.authorId)
				}];
			},
			actionsLabel() {
				return main_core.Loc.getMessage('NOTE_TEMPLATES_ACTIONS_ARIA_MSGVER_1', {
					'#TITLE#': this.item.title
				}) ?? '';
			}
		},
		watch: {
			'item.excerpt': {
				handler(excerpt) {
					this.blocks = parseExcerpt(excerpt);
				},
				immediate: true
			}
		},
		methods: {
			loc(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			getMenuItems() {
				return this.menuItems(this.item);
			},
			open() {
				this.$emit('open', this.item);
			},
			closeMenu() {
				this.$emit('menuClose');
			}
		},
		template: `
		<li class="note-templates-dialog__card-cell" data-testid="note-templates-card-item">
			<button
				type="button"
				class="note-templates-dialog__card"
				:data-template-id="item.id"
				:aria-label="label"
				data-testid="note-templates-card"
				@click="open"
			>
				<span class="note-templates-dialog__thumb" aria-hidden="true">
					<span class="note-templates-dialog__page" data-testid="note-templates-card-page">
						<NoteExcerptPage :excerpt="item.excerpt" :pictures="item.imageUrls" size="card"/>
					</span>
				</span>
				<span class="note-templates-dialog__card-caption">
					<span class="note-templates-dialog__card-icon" aria-hidden="true">
						<template v-if="item.emoji">{{ item.emoji }}</template>
						<BIcon v-else :name="Outline.FILE" :size="18"/>
					</span>
					<span class="note-templates-dialog__card-name">
						<span
							class="note-templates-dialog__card-title"
							data-testid="note-templates-card-title"
						>{{ item.title }}</span>
						<span
							v-if="!item.isPublic"
							class="note-templates-dialog__card-lock"
							:title="loc('NOTE_TEMPLATES_CAPTION_PERSONAL')"
							data-testid="note-templates-card-access"
						>
							<BIcon :name="Outline.LOCK_M" :size="16"/>
							<span class="note-templates-dialog__sr-only">{{ loc('NOTE_TEMPLATES_CAPTION_PERSONAL') }}</span>
						</span>
					</span>
					<span
						class="note-templates-dialog__card-meta"
						data-testid="note-templates-card-caption"
					>
						<NoteAvatarStack
							v-if="item.authorId > 0"
							class="note-templates-dialog__card-author"
							:participants="participants"
							:inline="true"
							data-testid="note-templates-card-author"
						/>
						<template v-if="item.authorName">
							<span
								class="note-templates-dialog__sr-only"
								data-testid="note-templates-card-author-label"
							>{{ authorLabel }}</span>
							<span
								class="note-templates-dialog__card-author-name"
								aria-hidden="true"
								data-testid="note-templates-card-author-name"
							>{{ item.authorName }}</span>
						</template>
						<span
							v-if="date"
							class="note-templates-dialog__card-date"
							data-testid="note-templates-card-date"
						>{{ date }}</span>
					</span>
				</span>
			</button>
			<ActionMenuButton
				v-if="hasMenu"
				:get-items="getMenuItems"
				:menu-key="item.id"
				:service="menuService"
				:aria-label="actionsLabel"
				:size="20"
				class="note-templates-dialog__card-more"
				test-id="note-templates-card-more"
				@close="closeMenu"
			/>
		</li>
	`
	});

	const TABS = ['mine', 'all'];
	const TITLE_MAX_LENGTH = 255;
	const PREVIEW_DELAY_MS = 200;
	const MORE_DISTANCE_PX = 320;
	let instanceCount = 0;
	const TemplatesDialogComponent = ui_vue3.defineComponent({
		name: 'NoteTemplatesDialog',
		components: {
			ActionMenuButton: note_ui_actionMenu.ActionMenuButton,
			BIcon: ui_iconSet_api_vue.BIcon,
			Loader: note_ui_loader.Loader,
			TemplateCardComponent,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			previewComponent: {
				type: Object,
				default: null
			},
			onUse: {
				type: Function,
				required: true
			},
			onOpen: {
				type: Function,
				required: true
			},
			onRename: {
				type: Function,
				required: true
			},
			onDelete: {
				type: Function,
				required: true
			},
			onVisibility: {
				type: Function,
				required: true
			},
			onCopyLink: {
				type: Function,
				required: true
			},
			onCreate: {
				type: Function,
				required: true
			},
			onTab: {
				type: Function,
				required: true
			},
			holdEscape: {
				type: Function,
				required: true
			},
			isEscapeOfLayer: {
				type: Function,
				default: () => false
			},
			onQuery: {
				type: Function,
				default: () => {}
			},
			onMore: {
				type: Function,
				default: () => {}
			},
			headerSlot: {
				type: Object,
				default: null
			},
			phone: {
				type: Boolean,
				default: false
			},
			nativeHeader: {
				type: Boolean,
				default: false
			},
			onPreview: {
				type: Function,
				default: () => {}
			}
		},
		setup() {
			const memo = {
				visible: [],
				previewTimer: null,
				gridScroll: 0
			};
			return {
				Outline: ui_iconSet_api_vue.Outline,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				TITLE_MAX_LENGTH,
				TABS,
				memo
			};
		},
		data() {
			instanceCount += 1;
			return {
				uid: `note-templates-${instanceCount}`,
				query: '',
				selectedId: null,
				previewId: null,
				renamingId: null,
				renameDraft: '',
				menuTargetId: null,
				menuService: ui_vue3.markRaw(new note_ui_actionMenu.ActionMenuService()),
				howToShown: false,
				hasHowTo: false,
				notice: '',
				tabCountPending: false
			};
		},
		computed: {
			current() {
				return this.state.tabs[this.state.tab];
			},
			visibleItems() {
				const search = this.state.search?.tab === this.state.tab ? this.state.search : null;
				const next = search !== null && search.query === this.query.trim() ? search.items : filterTemplates(search?.items ?? this.current.items, this.query);
				const last = this.memo.visible;
				if (last.length === next.length && next.every((item, index) => item === last[index])) {
					return last;
				}
				this.memo.visible = next;
				return next;
			},
			hasMore() {
				const query = this.query.trim();
				if (query === '') {
					return this.current.nextCursor !== null;
				}
				const search = this.state.search;
				return search !== null && search.tab === this.state.tab && search.query === query && search.nextCursor !== null;
			},
			showsPreviewDocument() {
				return this.selected !== null && this.previewId === this.selected.id;
			},
			selected() {
				return this.visibleItems.find(item => item.id === this.selectedId) ?? null;
			},
			gridLabel() {
				return this.loc('NOTE_TEMPLATES_GRID_ARIA');
			},
			userId() {
				return Number(main_core.Loc.getMessage('USER_ID') ?? 0);
			},
			isFirstLoad() {
				return this.state.isLoading && !TABS.some(tab => this.state.tabs[tab].loaded);
			},
			isTabLoading() {
				return this.state.isLoading && !this.current.loaded;
			},
			hasQuery() {
				return this.query.length > 0;
			},
			howTo() {
				const [before = '', after = ''] = this.loc('NOTE_TEMPLATES_HOW_TO_MSGVER_1').split('#MORE#');
				return {
					before,
					after
				};
			},
			showHowTo() {
				return !this.phone && this.headerSlot !== null && this.hasHowTo;
			},
			settledHowTo() {
				return this.isFirstLoad || this.isTabLoading ? null : !this.isEmpty;
			},
			howToId() {
				return `${this.uid}-how-to`;
			},
			isEmpty() {
				return this.current.loaded && !this.isTabLoading && this.current.items.length === 0;
			},
			emptyHintCode() {
				if (!this.phone) {
					return 'NOTE_TEMPLATES_EMPTY_MINE_HINT';
				}
				return this.state.tab === 'mine' ? 'NOTE_TEMPLATES_PHONE_EMPTY_HINT' : '';
			},
			showUse() {
				return this.selected !== null && !this.isFirstLoad;
			},
			isApplying() {
				return this.phone && this.selected !== null && this.state.usingId !== null;
			},
			showPhonePreviewBar() {
				return this.phone && !this.nativeHeader && this.selected !== null;
			},
			listId() {
				return `${this.uid}-list`;
			},
			panelId() {
				return `${this.uid}-panel`;
			},
			previewLabelId() {
				return `${this.uid}-preview-label`;
			},
			previewTitleId() {
				return `${this.uid}-preview-title`;
			},
			backHintId() {
				return `${this.uid}-back-hint`;
			},
			activeDescendant() {
				return this.selected === null || this.renamingId !== null ? null : this.optionId(this.selected);
			},
			isNothingFound() {
				return !this.state.isLoading && !this.state.isSearching && this.current.items.length > 0 && this.visibleItems.length === 0;
			},
			statusText() {
				if (this.state.isLoading) {
					return this.loc('NOTE_TEMPLATES_LOADING_ARIA');
				}
				if (this.state.isCreating) {
					return this.loc('NOTE_TEMPLATES_CREATING_ARIA');
				}
				if (this.isApplying) {
					return this.loc('NOTE_TEMPLATES_APPLYING_ARIA');
				}
				if (this.state.isSearching) {
					return '';
				}
				if (this.isNothingFound) {
					return this.loc('NOTE_TEMPLATES_NOTHING_FOUND');
				}
				if (this.notice !== '') {
					return this.notice;
				}
				if (this.isEmpty || this.query.trim() === '') {
					return '';
				}
				const code = this.hasMore ? 'NOTE_TEMPLATES_FOUND_MORE_ARIA' : 'NOTE_TEMPLATES_FOUND_ARIA';
				return main_core.Loc.getMessage(code, {
					'#COUNT#': String(this.visibleItems.length)
				}) ?? '';
			}
		},
		watch: {
			settledHowTo: {
				handler(value) {
					if (value !== null) {
						this.hasHowTo = value;
					}
				},
				immediate: true
			},
			query(value) {
				this.notice = '';
				this.onQuery(value);
			},
			selected(next, previous) {
				if (next !== null && previous === null) {
					this.notice = main_core.Loc.getMessage('NOTE_TEMPLATES_PREVIEW_OPEN_ARIA', {
						'#TITLE#': next.title
					}) ?? '';
					this.keepGridScroll();
				} else if (next === null && previous !== null) {
					this.notice = this.loc('NOTE_TEMPLATES_BACK_TO_GRID_ARIA');
					this.cancelPreview();
					this.restoreGridScroll();
				}
				if (this.phone && next?.id !== previous?.id) {
					this.onPreview(next === null ? null : {
						item: next,
						back: () => this.backToGrid(),
						apply: () => this.useSelected()
					});
				}
			},
			'state.tab'() {
				this.tabCountPending = true;
				this.$nextTick(() => this.announceTabCount());
			},
			isTabLoading(value) {
				if (!value) {
					this.announceTabCount();
				}
			},
			isFirstLoad(value) {
				if (!value && !this.phone) {
					this.$nextTick(() => this.focusSearch());
				}
			},
			visibleItems() {
				if (this.renamingId !== null && !this.isInSight(this.renamingId)) {
					this.cancelRename();
				}
				if (this.menuTargetId !== null && !this.isInSight(this.menuTargetId)) {
					this.menuTargetId = null;
					this.menuService.destroy();
				}
				if (this.selectedId !== null && !this.isInSight(this.selectedId)) {
					this.selectedId = null;
				}
			}
		},
		mounted() {
			if (!this.phone) {
				this.focusSearch();
			}
		},
		beforeUnmount() {
			this.cancelPreview();
			this.hideHowToHint();
			this.menuService.destroy();
		},
		methods: {
			showHowToHint() {
				const anchor = this.$refs.howTo;
				if (!anchor) {
					return;
				}
				const more = `<span class="note-templates-dialog__how-to-more ui-icon-set --more-l"></span>`;
				ui_hint.Hint.show(anchor, `${main_core.Text.encode(this.howTo.before)}${more}${main_core.Text.encode(this.howTo.after)}`, false);
				this.howToShown = true;
			},
			hideHowToHint() {
				if (this.howToShown) {
					this.howToShown = false;
					ui_hint.Hint.hide();
				}
			},
			onHowToEscape(event) {
				if (this.howToShown) {
					event.preventDefault();
					this.holdEscape();
					this.hideHowToHint();
				}
			},
			focusSearch() {
				this.$refs.search?.focus();
			},
			focusCard(id) {
				this.$nextTick(() => {
					const card = this.$el.querySelector?.(`[data-template-id="${id}"]`);
					if (card) {
						card.focus({
							preventScroll: this.phone
						});
					} else {
						this.focusSearch();
					}
				});
			},
			loc(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			optionId(item) {
				return `${this.uid}-item-${item.id}`;
			},
			tabId(tab) {
				return `${this.uid}-tab-${tab}`;
			},
			tabLabel(tab) {
				return this.loc(tab === 'mine' ? 'NOTE_TEMPLATES_TAB_MINE' : 'NOTE_TEMPLATES_TAB_ALL');
			},
			switchTab(tab) {
				if (this.state.usingId !== null) {
					return;
				}
				if (tab !== this.state.tab) {
					this.selectedId = null;
					this.memo.gridScroll = 0;
					this.onTab(tab);
				} else if (this.selectedId !== null) {
					this.backToGrid();
				}
			},
			onTabKeydown(event) {
				if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				if (this.state.usingId !== null) {
					return;
				}
				const index = TABS.indexOf(this.state.tab);
				const next = TABS[(index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
				this.switchTab(next);
				this.$nextTick(() => document.getElementById(this.tabId(next))?.focus());
			},
			announceTabCount() {
				if (!this.tabCountPending || this.isTabLoading || !this.current.loaded) {
					return;
				}
				this.tabCountPending = false;
				const code = this.current.nextCursor === null ? 'NOTE_TEMPLATES_TAB_COUNT_ARIA' : 'NOTE_TEMPLATES_TAB_COUNT_MORE_ARIA';
				this.notice = main_core.Loc.getMessage(code, {
					'#COUNT#': String(this.current.items.length)
				}) ?? '';
			},
			moveCardFocus(card, key) {
				const cards = [...this.$el.querySelectorAll('.note-templates-dialog__card')];
				const index = cards.indexOf(card);
				if (index < 0) {
					return;
				}
				const top = cards[0].offsetTop;
				const columns = Math.max(1, cards.filter(item => item.offsetTop === top).length);
				const steps = {
					ArrowLeft: -1,
					ArrowRight: 1,
					ArrowUp: -columns,
					ArrowDown: columns
				};
				cards[index + (steps[key] ?? 0)]?.focus();
			},
			isSelected(item) {
				return this.selected !== null && this.selected.id === item.id;
			},
			actionsLabel(item) {
				return main_core.Loc.getMessage('NOTE_TEMPLATES_ACTIONS_ARIA_MSGVER_1', {
					'#TITLE#': item?.title ?? ''
				}) ?? '';
			},
			isRenaming(item) {
				return this.renamingId === item.id;
			},
			select(item) {
				this.selectedId = item.id;
				this.mountPreview(item.id);
			},
			mountPreview(id) {
				this.cancelPreview();
				this.previewId = id;
			},
			mountPreviewLater(id) {
				this.cancelPreview();
				this.memo.previewTimer = setTimeout(() => {
					this.memo.previewTimer = null;
					this.previewId = id;
				}, PREVIEW_DELAY_MS);
			},
			onListScroll(event) {
				const element = event.target;
				if (this.hasMore && element.scrollHeight - element.scrollTop - element.clientHeight < MORE_DISTANCE_PX) {
					this.onMore();
				}
			},
			cancelPreview() {
				if (this.memo.previewTimer !== null) {
					clearTimeout(this.memo.previewTimer);
					this.memo.previewTimer = null;
				}
			},
			keepGridScroll() {
				const region = this.$refs.region;
				this.memo.gridScroll = region?.scrollTop ?? 0;
				this.$nextTick(() => {
					const shown = this.$refs.region;
					if (shown) {
						shown.scrollTop = 0;
					}
				});
			},
			restoreGridScroll() {
				const top = this.memo.gridScroll;
				this.$nextTick(() => {
					const shown = this.$refs.region;
					if (shown) {
						shown.scrollTop = top;
					}
				});
			},
			onMenuClose() {
				this.menuTargetId = null;
			},
			openCard(item) {
				this.select(item);
				this.$nextTick(() => this.$refs.region?.focus({
					preventScroll: this.phone
				}));
			},
			backToGrid() {
				if (this.state.usingId !== null) {
					return;
				}
				const id = this.selectedId;
				this.selectedId = null;
				if (id !== null && document.activeElement !== this.$refs.search) {
					this.focusCard(id);
				}
			},
			isInSight(id) {
				return this.visibleItems.some(item => item.id === id);
			},
			moveSelection(delta) {
				const items = this.visibleItems;
				if (items.length === 0) {
					return;
				}
				const start = this.selected ?? items[0] ?? null;
				const index = start === null ? -1 : items.indexOf(start) - (this.selected === null ? delta : 0);
				const nextIndex = Math.min(items.length - 1, Math.max(0, index + delta));
				const next = items[nextIndex];
				if (nextIndex === items.length - 1 && this.hasMore) {
					this.onMore();
				}
				this.selectedId = next.id;
				this.mountPreviewLater(next.id);
				this.$nextTick(() => {
					document.getElementById(this.optionId(next))?.scrollIntoView?.({
						block: 'nearest'
					});
				});
			},
			onKeydown(event) {
				const target = event.target;
				if (target.closest('[data-rename]')) {
					return;
				}
				if (event.key === 'Escape' && this.selected !== null && !this.isEscapeOfLayer(event)) {
					event.preventDefault();
					this.holdEscape();
					this.backToGrid();
					return;
				}
				if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && target === this.$refs.search && !this.phone) {
					event.preventDefault();
					this.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
					return;
				}
				const card = target.closest('.note-templates-dialog__card');
				if (card !== null && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
					event.preventDefault();
					this.moveCardFocus(card, event.key);
					return;
				}
				const region = this.$refs.region;
				const inPreview = region !== undefined && target !== region && region.contains(target);
				if (event.key === 'Enter' && !event.repeat && !inPreview && !target.closest('button')) {
					event.preventDefault();
					this.useSelected();
				}
			},
			useSelected() {
				if (this.showUse && this.selected !== null) {
					const item = this.selected;
					if (this.previewId !== item.id) {
						this.mountPreview(item.id);
					}
					void this.onUse(item, () => this.takeSnapshot(item));
				}
			},
			async takeSnapshot(item) {
				await this.$nextTick();
				const preview = this.$refs.previewDocument;
				if (!preview || !main_core.Type.isFunction(preview.takeSnapshot) || Number(preview.documentId) !== item.id) {
					return null;
				}
				try {
					const snapshot = await preview.takeSnapshot();
					return {
						markdown: String(snapshot?.markdown ?? ''),
						fileIds: Array.isArray(snapshot?.fileIds) ? snapshot.fileIds : [],
						diskObjectIds: Array.isArray(snapshot?.diskObjectIds) ? snapshot.diskObjectIds : [],
						snapshotMode: String(snapshot?.snapshotMode ?? '')
					};
				} catch {
					return null;
				}
			},
			startRename(item) {
				if (!this.isInSight(item.id)) {
					return;
				}
				this.renamingId = item.id;
				this.renameDraft = item.title;
				this.$nextTick(() => {
					const ref = this.$refs.rename;
					const input = Array.isArray(ref) ? ref[0] : ref;
					input?.focus();
					input?.select();
				});
			},
			async commitRename() {
				const id = this.renamingId;
				const item = this.visibleItems.find(candidate => candidate.id === id) ?? null;
				if (item === null) {
					return;
				}
				this.renamingId = null;
				await this.onRename(item, this.renameDraft);
				this.focusSearch();
			},
			clearQuery() {
				this.query = '';
				this.focusSearch();
			},
			menuItems(target) {
				if (target === null) {
					return [];
				}
				this.menuTargetId = target.id;
				const items = [
				{
					separator: true,
					text: target.title,
					className: 'note-templates-dialog__menu-caption'
				},
				...(this.selected === null ? [{
					text: this.loc('NOTE_TEMPLATES_USE'),
					iconModifier: 'o-template-plus',
					testId: 'note-templates-menu-use',
					onClick: () => {
						void this.onUse(target, () => Promise.resolve(null));
					}
				}] : []), {
					text: this.loc('NOTE_TEMPLATES_COPY_LINK'),
					iconModifier: 'o-link',
					testId: 'note-templates-menu-copy-link',
					onClick: () => {
						void this.onCopyLink(target);
					}
				}];
				if (!target.canManage) {
					return items;
				}
				return [...items, {
					text: this.loc('NOTE_TEMPLATES_EDIT'),
					iconModifier: 'edit-l',
					testId: 'note-templates-menu-edit',
					onClick: () => this.onOpen(target)
				}, {
					text: this.loc('NOTE_TEMPLATES_RENAME'),
					iconModifier: 'o-text',
					testId: 'note-templates-menu-rename',
					onClick: () => this.startRename(target)
				}, {
					text: this.loc(target.isPublic ? 'NOTE_TEMPLATES_MAKE_PRIVATE' : 'NOTE_TEMPLATES_MAKE_PUBLIC'),
					iconModifier: target.isPublic ? 'lock-m' : 'o-earth',
					testId: target.isPublic ? 'note-templates-menu-make-private' : 'note-templates-menu-make-public',
					onClick: () => {
						void this.onVisibility(target, !target.isPublic);
					}
				}, {
					text: this.loc('NOTE_TEMPLATES_DELETE'),
					iconModifier: 'o-trashcan',
					danger: true,
					testId: 'note-templates-menu-delete',
					onClick: () => {
						void this.deleteTemplate(target);
					}
				}];
			},
			createTemplate() {
				if (!this.state.isCreating) {
					void this.onCreate();
				}
			},
			cancelRename() {
				this.renamingId = null;
				this.focusSearch();
			},
			async deleteTemplate(item) {
				if (!this.isInSight(item.id)) {
					return;
				}
				const deleted = await this.onDelete(item);
				await this.$nextTick();
				if (deleted || !this.$el.contains(document.activeElement)) {
					this.focusSearch();
				}
			},
			onRenameKeydown(event) {
				if (event.key === 'Enter') {
					event.preventDefault();
					void this.commitRename();
					return;
				}
				if (event.key === 'Escape') {
					event.preventDefault();
					this.holdEscape();
					this.cancelRename();
				}
			}
		},
		template: `
		<div class="note-templates-dialog__body" @keydown="onKeydown">
			<div
				class="note-templates-dialog__status"
				role="status"
				aria-live="polite"
				data-testid="note-templates-status"
			>{{ statusText }}</div>
			<Teleport v-if="headerSlot !== null" :to="headerSlot">
				<template v-if="showHowTo">
					<button
						ref="howTo"
						type="button"
						class="note-templates-dialog__how-to"
						:aria-label="loc('NOTE_TEMPLATES_HOW_TO_ARIA')"
						:aria-describedby="howToId"
						data-testid="note-templates-how-to"
						@mouseenter="showHowToHint"
						@mouseleave="hideHowToHint"
						@focus="showHowToHint"
						@blur="hideHowToHint"
						@keydown.esc="onHowToEscape"
					>
						<BIcon :name="Outline.INFO_CIRCLE" :size="18" aria-hidden="true"/>
					</button>
					<span :id="howToId" class="note-templates-dialog__sr-only">{{ howTo.before }}{{
						loc('NOTE_TEMPLATES_HOW_TO_MORE') }}{{ howTo.after }}</span>
				</template>
				<!-- The actions of the chosen template stand by the cross of the window, in its size and colour. -->
				<ActionMenuButton
					v-if="selected !== null && !phone"
					:get-items="() => menuItems(selected)"
					:menu-key="selected.id"
					:service="menuService"
					:aria-label="actionsLabel(selected)"
					:size="24"
					class="note-templates-dialog__more"
					test-id="note-templates-more"
					@close="onMenuClose"
				/>
			</Teleport>
			<div v-if="isFirstLoad" class="note-templates-dialog__loading" aria-hidden="true" data-testid="note-templates-loading">
				<Loader/>
			</div>
			<div v-else class="note-templates-dialog__main" :class="{ '--previewing': selected !== null }">
				<div class="note-templates-dialog__side">
					<div class="note-templates-dialog__search" @click="focusSearch">
						<span v-if="!hasQuery" class="note-templates-dialog__search-icon" aria-hidden="true">
							<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
								<circle cx="11" cy="11" r="7"></circle>
								<path d="m20 20-3.5-3.5"></path>
							</svg>
						</span>
						<input
							ref="search"
							v-model="query"
							:type="phone ? 'search' : 'text'"
							:role="phone ? null : 'combobox'"
							class="note-templates-dialog__search-input"
							:placeholder="loc('NOTE_TEMPLATES_SEARCH')"
							:aria-label="loc('NOTE_TEMPLATES_SEARCH_ARIA')"
							:aria-autocomplete="phone ? null : 'list'"
							:aria-expanded="phone ? null : (visibleItems.length > 0 ? 'true' : 'false')"
							:aria-controls="phone ? null : listId"
							:aria-activedescendant="phone ? null : activeDescendant"
							data-testid="note-templates-search"
						>
						<button
							v-if="hasQuery"
							type="button"
							class="note-templates-dialog__search-clear"
							:aria-label="loc('NOTE_TEMPLATES_SEARCH_CLEAR')"
							:title="loc('NOTE_TEMPLATES_SEARCH_CLEAR')"
							data-testid="note-templates-search-clear"
							@mousedown.prevent
							@click.stop="clearQuery"
						>
							<span class="ui-icon-set --o-circle-cross" aria-hidden="true"></span>
						</button>
					</div>
					<div
						class="note-templates-dialog__tabs"
						role="tablist"
						:aria-label="loc('NOTE_TEMPLATES_TABS_ARIA')"
						data-testid="note-templates-tabs"
						@keydown="onTabKeydown"
					>
						<button
							v-for="tab in TABS"
							:id="tabId(tab)"
							:key="tab"
							type="button"
							role="tab"
							class="note-templates-dialog__tab"
							:class="{ '--active': state.tab === tab }"
							:aria-selected="state.tab === tab ? 'true' : 'false'"
							:aria-controls="panelId"
							:aria-describedby="selected !== null && state.tab === tab ? backHintId : null"
							:tabindex="state.tab === tab ? 0 : -1"
							:data-testid="'note-templates-tab-' + tab"
							@click="switchTab(tab)"
						>{{ tabLabel(tab) }}</button>
						<span :id="backHintId" class="note-templates-dialog__sr-only">{{ loc('NOTE_TEMPLATES_BACK_HINT_ARIA') }}</span>
					</div>
					<div
						v-if="isNothingFound"
						class="note-templates-dialog__nothing-found"
						data-testid="note-templates-nothing-found"
					>{{ loc('NOTE_TEMPLATES_NOTHING_FOUND') }}</div>
					<div
						v-if="!phone"
						:id="listId"
						class="note-templates-dialog__list"
						role="listbox"
						:aria-label="loc('NOTE_TEMPLATES_LIST_ARIA')"
						:aria-busy="state.isLoading || state.isSearching || state.isLoadingMore ? 'true' : 'false'"
						@scroll.passive="onListScroll"
					>
						<div
							v-for="item in visibleItems"
							:id="optionId(item)"
							:key="item.id"
							class="note-templates-dialog__item"
							:class="{ '--selected': isSelected(item) }"
							:role="isRenaming(item) ? null : 'option'"
							:aria-selected="isRenaming(item) ? null : String(isSelected(item))"
							data-testid="note-templates-item"
							@click="select(item)"
							@dblclick="useSelected"
						>
							<span class="note-templates-dialog__item-icon" aria-hidden="true">
								<template v-if="item.emoji">{{ item.emoji }}</template>
								<BIcon v-else :name="Outline.FILE" :size="20"/>
							</span>
							<input
								v-if="isRenaming(item)"
								ref="rename"
								v-model="renameDraft"
								data-rename
								class="note-templates-dialog__rename"
								:maxlength="TITLE_MAX_LENGTH"
								:aria-label="loc('NOTE_TEMPLATES_RENAME_ARIA')"
								data-testid="note-templates-rename-input"
								@keydown="onRenameKeydown"
								@blur="commitRename"
								@click.stop
							>
							<span v-else class="note-templates-dialog__item-title">{{ item.title }}</span>
						</div>
					</div>
					<div v-if="!phone" class="note-templates-dialog__new" data-testid="note-templates-new">
						<UiButton
							:text="loc('NOTE_TEMPLATES_NEW')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.OUTLINE"
							:left-icon="Outline.PLUS_L"
							:loading="state.isCreating"
							@click="createTemplate"
						/>
					</div>
				</div>
				<div
					:id="panelId"
					class="note-templates-dialog__pane"
					role="tabpanel"
					:aria-labelledby="tabId(state.tab)"
				>
					<div
						v-if="showPhonePreviewBar"
						class="note-templates-dialog__phone-bar"
						data-testid="note-templates-phone-bar"
					>
						<button
							type="button"
							class="note-templates-dialog__phone-back"
							:aria-label="loc('NOTE_TEMPLATES_BACK_ARIA')"
							:title="loc('NOTE_TEMPLATES_BACK_ARIA')"
							data-testid="note-templates-phone-back"
							:disabled="state.usingId !== null"
							@click="backToGrid"
						>
							<BIcon :name="Outline.ARROW_LEFT_L" :size="24" aria-hidden="true"/>
						</button>
						<span v-if="showUse" class="note-templates-dialog__button" data-testid="note-templates-use">
							<UiButton
								:text="loc('NOTE_TEMPLATES_USE')"
								:size="ButtonSize.MEDIUM"
								:style="AirButtonStyle.FILLED"
								:disabled="state.isLoading"
								:loading="state.usingId !== null"
								@click="useSelected"
							/>
						</span>
					</div>
					<div
						ref="region"
						class="note-templates-dialog__preview"
						:class="{ '--grid': selected === null }"
						:role="selected === null ? null : 'region'"
						:tabindex="selected === null ? -1 : 0"
						:aria-labelledby="selected === null ? null : previewLabelId + ' ' + previewTitleId"
						:aria-busy="isApplying ? 'true' : null"
						@scroll.passive="selected === null && onListScroll($event)"
					>
						<div v-if="selected" class="note-templates-dialog__sheet" data-testid="note-templates-preview">
							<span :id="previewLabelId" class="note-templates-dialog__sr-only">{{ loc('NOTE_TEMPLATES_PREVIEW_ARIA') }}</span>
							<div
								:id="previewTitleId"
								class="note-templates-dialog__preview-title"
								data-testid="note-templates-preview-title"
							>
								<span v-if="selected.emoji" aria-hidden="true">{{ selected.emoji }}</span>
								<span>{{ selected.title }}</span>
							</div>
							<component
								:is="previewComponent"
								v-if="previewComponent && showsPreviewDocument"
								ref="previewDocument"
								:key="selected.id"
								:document-id="selected.id"
								:readonly="true"
							/>
						</div>
						<!-- The cards stay mounted under the preview: going back shows them, it does not build them again. -->
						<div
							v-if="isTabLoading"
							v-show="selected === null"
							class="note-templates-dialog__loading"
							aria-hidden="true"
							data-testid="note-templates-tab-loading"
						>
							<Loader/>
						</div>
						<div
							v-else-if="isEmpty"
							v-show="selected === null"
							class="note-templates-dialog__empty"
							data-testid="note-templates-empty"
						>
							<div class="note-templates-dialog__empty-icon" aria-hidden="true">
								<BIcon :name="Outline.FILE" :size="40"/>
							</div>
							<div class="note-templates-dialog__empty-title">{{
								loc(state.tab === 'mine' ? 'NOTE_TEMPLATES_EMPTY_TITLE' : 'NOTE_TEMPLATES_EMPTY_ALL_TITLE')
							}}</div>
							<div
								v-if="emptyHintCode !== ''"
								class="note-templates-dialog__empty-text"
							>{{ loc(emptyHintCode) }}</div>
						</div>
						<ul
							v-else
							v-show="selected === null"
							class="note-templates-dialog__grid"
							:aria-label="gridLabel"
							data-testid="note-templates-grid"
						>
							<TemplateCardComponent
								v-for="item in visibleItems"
								:key="item.id"
								:item="item"
								:has-menu="!phone && renamingId !== item.id"
								:menu-service="menuService"
								:menu-items="menuItems"
								@open="openCard"
								@menu-close="onMenuClose"
							/>
							<li
								v-if="!hasQuery && !phone"
								class="note-templates-dialog__card-cell"
								data-testid="note-templates-new-card-item"
							>
								<button
									type="button"
									class="note-templates-dialog__card --new"
									:disabled="state.isCreating"
									data-testid="note-templates-new-card"
									@click="createTemplate"
								>
									<span class="note-templates-dialog__new-plus" aria-hidden="true">
										<BIcon :name="Outline.PLUS_L" :size="32"/>
									</span>
									<span class="note-templates-dialog__card-caption">
										<span class="note-templates-dialog__card-title">{{ loc('NOTE_TEMPLATES_NEW') }}</span>
									</span>
								</button>
							</li>
						</ul>
						<div
							v-if="state.isLoadingMore"
							v-show="selected === null"
							class="note-templates-dialog__loading --more"
							aria-hidden="true"
							data-testid="note-templates-more-loading"
						>
							<Loader/>
						</div>
					</div>
				<Transition name="note-templates-dialog__applying">
					<div
						v-if="isApplying"
						class="note-templates-dialog__applying"
						aria-hidden="true"
						data-testid="note-templates-applying"
					>
						<Loader/>
					</div>
				</Transition>
				<div v-if="selected && !phone" class="note-templates-dialog__footer">
					<span v-if="showUse" class="note-templates-dialog__button" data-testid="note-templates-use">
						<UiButton
							:text="loc('NOTE_TEMPLATES_USE')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.FILLED"
							:disabled="state.isLoading"
							:loading="state.usingId !== null"
							@click="useSelected"
						/>
					</span>
				</div>
				</div>
			</div>
		</div>
	`
	});

	function getMessage(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function emptyTab() {
		return {
			items: [],
			nextCursor: null,
			loaded: false,
			stale: false
		};
	}
	const SEARCH_DELAY_MS = 300;
	const MORE_RETRY_PAUSE_MS = 5000;
	const VIEWER_LAYER_SELECTOR = '.ui-viewer, .note-editor-diagram-fullscreen';
	const TEMPLATES_DIALOG_LAYER = 'templates-dialog';
	const TEMPLATES_PREVIEW_LAYER = 'templates-dialog-preview';
	function createButton(options) {
		return new ui_buttons.Button(options);
	}
	function confirmTemplateDelete(text, heading = '') {
		return new Promise(resolve => {
			let answered = false;
			const answer = value => {
				if (!answered) {
					answered = true;
					resolve(value);
				}
			};
			const content = main_core.Tag.render`<div class="note-templates-confirm" data-testid="note-templates-confirm"></div>`;
			content.textContent = text;
			const title = heading === '' ? getMessage('NOTE_TEMPLATES_DELETE_CONFIRM_TITLE') : heading;
			const dialog = new ui_system_dialog.Dialog({
				title,
				content,
				hasOverlay: true,
				centerButtons: [createButton({
					text: getMessage('NOTE_TEMPLATES_CANCEL'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED,
					useAirDesign: true,
					dataset: {
						testid: 'note-templates-confirm-cancel'
					},
					onclick: () => {
						answer(false);
						dialog.hide();
						return {};
					}
				}), createButton({
					text: getMessage('NOTE_TEMPLATES_DELETE'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.PLAIN,
					useAirDesign: true,
					dataset: {
						testid: 'note-templates-confirm-delete'
					},
					onclick: () => {
						answer(true);
						dialog.hide();
						return {};
					}
				})],
				events: {
					onShow: () => {
						content.closest('.popup-window')?.setAttribute('aria-label', title);
					},
					onHide: () => answer(false)
				}
			});
			note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content, {
				extraClass: 'note-templates-confirm-dialog'
			});
			dialog.show();
		});
	}
	class TemplatesDialog {
		#options;
		#service = new TemplateService();
		#state;
		#dialog = null;
		#app = null;
		#disposed = false;
		#loadToken = 0;
		#failedMore = null;
		#searchToken = 0;
		#searchTimer = null;
		#query = '';
		#popupId = '';
		#viewport = null;
		#popupElement = null;
		#preview = null;
		#fitToViewport = () => {
			const viewport = this.#viewport;
			if (viewport && this.#popupElement) {
				main_core.Dom.style(this.#popupElement, '--note-templates-dialog-top', `${viewport.offsetTop}px`);
				main_core.Dom.style(this.#popupElement, '--note-templates-dialog-height', `${viewport.height}px`);
			}
		};
		#escapesOfLayers = new WeakSet();
		#onEscapeOverLayer = event => {
			if (event.key === 'Escape' && this.#hasLayerAbove()) {
				this.#escapesOfLayers.add(event);
				this.#holdEscape();
			}
		};
		constructor(options) {
			this.#options = options;
			this.#state = ui_vue3.reactive({
				tab: 'mine',
				tabs: {
					mine: emptyTab(),
					all: emptyTab()
				},
				isLoading: true,
				usingId: null,
				isCreating: false,
				search: null,
				isSearching: false,
				isLoadingMore: false
			});
		}
		open() {
			const container = main_core.Tag.render`<div class="note-templates-dialog__mount"></div>`;
			const title = getMessage('NOTE_TEMPLATES_TITLE');
			const nativeHeader = this.#hasNativeHeader();
			this.#dialog = new ui_system_dialog.Dialog({
				title: nativeHeader ? '' : title,
				content: container,
				hasOverlay: true,
				hasCloseButton: !nativeHeader,
				closeByEsc: true,
				hasVerticalPadding: false,
				hasHorizontalPadding: false,
				events: {
					onHide: () => this.#dispose()
				}
			});
			note_ui_themeContext.NoteThemeContext.themeDialog(this.#dialog, container, {
				extraClass: 'note-templates-dialog'
			});
			this.#dialog.show();
			const popup = container.closest('.popup-window');
			if (popup) {
				this.#popupId = popup.id;
				main_core.Dom.addClass(popup, '--no-footer');
				main_core.Dom.attr(popup, 'aria-label', title);
				main_core.Dom.attr(popup, 'data-testid', 'note-templates-dialog');
				const close = popup.querySelector('.ui-system-dialog__header-close-btn');
				if (close) {
					main_core.Dom.attr(close, {
						type: 'button',
						'aria-label': getMessage('NOTE_TEMPLATES_CLOSE_ARIA')
					});
				}
				if (nativeHeader) {
					main_core.Dom.addClass(popup, '--native-header');
				}
				if (this.#options.phone) {
					this.#followViewport(popup);
					this.#takeFocusFromField(popup);
				}
			}
			this.#options.layers?.openLayer(TEMPLATES_DIALOG_LAYER, () => this.close());
			main_core.Event.bind(window, 'keydown', this.#onEscapeOverLayer, true);
			const headerSlot = nativeHeader ? null : popup?.querySelector('.ui-system-dialog__header-left');
			this.#mount(container, headerSlot ?? null);
			void this.#load(this.#state.tab).then(() => {
				this.#popup()?.adjustPosition({
					forceBindPosition: true
				});
			});
		}
		close() {
			if (this.#dialog) {
				this.#dialog.hide();
				return;
			}
			this.#dispose();
		}
		#mount(container, headerSlot) {
			const app = ui_vue3.BitrixVue.createApp(TemplatesDialogComponent, {
				state: this.#state,
				previewComponent: this.#options.previewComponent ?? null,
				onUse: (item, takeSnapshot) => this.#use(item, takeSnapshot),
				onOpen: item => this.#openTemplate(item, true),
				onRename: (item, title) => renameTemplate({
					item,
					title,
					reload: () => this.#reload()
				}),
				onDelete: item => deleteTemplate({
					item,
					confirm: confirmTemplateDelete,
					reload: () => this.#reload()
				}),
				onVisibility: (item, isPublic) => setTemplateVisibility({
					item,
					isPublic,
					reload: () => this.#reload()
				}),
				onCopyLink: item => copyTemplateLink(item.id),
				onCreate: () => this.#create(),
				onTab: tab => this.#switchTab(tab),
				holdEscape: () => this.#holdEscape(),
				isEscapeOfLayer: event => this.#escapesOfLayers.has(event),
				onQuery: query => this.#onQuery(query),
				onMore: () => this.#more(),
				headerSlot,
				phone: this.#options.phone === true,
				nativeHeader: this.#hasNativeHeader(),
				onPreview: preview => this.#onPreview(preview)
			});
			app.mount(container);
			this.#app = app;
		}
		#holdEscape() {
			const popup = this.#popup();
			if (!popup) {
				return;
			}
			popup.setClosingByEsc(false);
			const release = () => {
				main_core.Event.unbind(document, 'keyup', release);
				setTimeout(() => {
					if (!this.#disposed) {
						popup.setClosingByEsc(true);
					}
				});
			};
			main_core.Event.bind(document, 'keyup', release);
		}
		#hasLayerAbove() {
			const own = this.#popup()?.getPopupContainer();
			const ownZIndex = own ? main_core.ZIndexManager.getComponent(own)?.getZIndex() : undefined;
			if (!own || ownZIndex === undefined) {
				return false;
			}
			const components = main_core.ZIndexManager.getStack(own.parentElement)?.getComponents() ?? [];
			return components.some(component => {
				const element = component.getElement();
				return element !== null && component.getZIndex() > ownZIndex && element.matches(VIEWER_LAYER_SELECTOR) && element.isConnected && element.getClientRects().length > 0;
			});
		}
		#onPreview(preview) {
			const layers = this.#options.layers;
			if (preview === null) {
				this.#preview = null;
				layers?.closeLayer(TEMPLATES_PREVIEW_LAYER);
			} else {
				const opening = this.#preview === null;
				this.#preview = preview;
				if (opening) {
					this.#openPreviewLayer();
				}
			}
			this.#tellPreviewHeader();
		}
		#openPreviewLayer() {
			this.#options.layers?.openLayer(TEMPLATES_PREVIEW_LAYER, () => {
				if (this.#state.usingId !== null && this.#preview !== null && !this.#disposed) {
					this.#openPreviewLayer();
					return;
				}
				this.#preview?.back();
			});
		}
		#tellPreviewHeader() {
			if (!this.#hasNativeHeader() || this.#disposed) {
				return;
			}
			const preview = this.#preview;
			this.#options.onPreviewHeader?.(preview === null ? null : {
				label: getMessage('NOTE_TEMPLATES_INSERT_HEADER'),
				busy: this.#state.usingId !== null,
				press: () => preview.apply()
			});
		}
		#hasNativeHeader() {
			return this.#options.phone === true && this.#options.nativeHeader === true;
		}
		#takeFocusFromField(popup) {
			if (!popup.hasAttribute('tabindex')) {
				main_core.Dom.attr(popup, 'tabindex', '-1');
			}
			popup.focus({
				preventScroll: true
			});
			const active = document.activeElement;
			if (active instanceof HTMLElement && active !== popup && !popup.contains(active)) {
				active.blur();
			}
		}
		#followViewport(popup) {
			main_core.Dom.addClass(popup, '--phone');
			this.#popupElement = popup;
			this.#viewport = window.visualViewport ?? null;
			if (this.#viewport) {
				main_core.Event.bind(this.#viewport, 'resize', this.#fitToViewport);
				main_core.Event.bind(this.#viewport, 'scroll', this.#fitToViewport);
				this.#fitToViewport();
			}
		}
		#popup() {
			return this.#popupId === '' ? null : main_popup.PopupManager.getPopupById(this.#popupId);
		}
		async #readPages(tab, query, depth, isCurrent) {
			let list = await this.#service.list(tab, query);
			const items = toTemplateItems(list);
			let nextCursor = list?.nextCursor ?? null;
			while (nextCursor !== null && items.length < depth && isCurrent()) {
				list = await this.#service.list(tab, query, nextCursor);
				const known = new Set(items.map(item => item.id));
				items.push(...toTemplateItems(list).filter(item => !known.has(item.id)));
				nextCursor = list?.nextCursor ?? null;
			}
			return {
				items,
				nextCursor
			};
		}
		async #load(tab, depth = 0) {
			const token = ++this.#loadToken;
			this.#state.isLoading = true;
			try {
				const {
					items,
					nextCursor
				} = await this.#readPages(tab, '', depth, () => token === this.#loadToken && !this.#disposed);
				if (token !== this.#loadToken || this.#disposed) {
					return false;
				}
				this.#state.tabs[tab] = {
					items,
					nextCursor,
					loaded: true,
					stale: false
				};
				this.#state.isLoading = false;
				return true;
			} catch (error) {
				if (token !== this.#loadToken || this.#disposed) {
					return false;
				}
				this.#state.isLoading = false;
				this.#notifyLoadError(error, () => {
					if (this.#state.tab === tab) {
						void this.#load(tab).then(loaded => {
							if (loaded) {
								this.#onQuery(this.#query);
							}
						});
					}
				});
				return false;
			}
		}
		#switchTab(tab) {
			if (this.#disposed || tab === this.#state.tab) {
				return;
			}
			this.#state.tab = tab;
			this.#failedMore = null;
			this.#dropSearch();
			const state = this.#state.tabs[tab];
			if (!state.loaded || state.stale) {
				void this.#load(tab).then(loaded => {
					if (loaded) {
						this.#onQuery(this.#query);
					}
				});
				return;
			}
			this.#onQuery(this.#query);
		}
		#notifyLoadError(error, retry) {
			const failure = note_client.NoteRequestError.fromRejection(error);
			note_ui_notify.notifyWithAction({
				content: failure.isRequestFailure || failure.message === '' ? getMessage('NOTE_TEMPLATES_LOAD_ERROR') : main_core.Text.encode(failure.message),
				action: 'retry',
				error: true,
				onAction: () => {
					if (!this.#disposed) {
						retry();
					}
				}
			});
		}
		#onQuery(query) {
			this.#failedMore = null;
			this.#query = String(query ?? '').trim();
			if (this.#query === '') {
				this.#dropSearch();
				return;
			}
			this.#cancelSearchTimer();
			this.#searchToken += 1;
			this.#state.isSearching = true;
			const search = this.#query;
			const tab = this.#state.tab;
			this.#searchTimer = setTimeout(() => {
				this.#searchTimer = null;
				void this.#search(tab, search);
			}, SEARCH_DELAY_MS);
		}
		async #search(tab, query, depth = 0) {
			const token = ++this.#searchToken;
			this.#state.isSearching = true;
			try {
				const {
					items,
					nextCursor
				} = await this.#readPages(tab, query, depth, () => token === this.#searchToken && !this.#disposed);
				if (token !== this.#searchToken || this.#disposed) {
					return false;
				}
				this.#state.search = {
					tab,
					query,
					items,
					nextCursor
				};
				this.#state.isSearching = false;
				return true;
			} catch (error) {
				if (token !== this.#searchToken || this.#disposed) {
					return false;
				}
				this.#state.isSearching = false;
				this.#notifyLoadError(error, () => {
					if (this.#query === query && this.#state.tab === tab) {
						void this.#search(tab, query);
					}
				});
				return false;
			}
		}
		async #more(force = false) {
			const tab = this.#state.tab;
			const search = this.#state.search;
			const searching = this.#query !== '';
			if (searching && (search === null || search.tab !== tab || search.query !== this.#query)) {
				return;
			}
			const source = searching && search !== null ? search : this.#state.tabs[tab];
			const cursor = source.nextCursor;
			if (cursor === null || !force && this.#isMorePaused(source) || this.#disposed || this.#state.isLoadingMore || this.#state.isLoading || this.#state.isSearching) {
				return;
			}
			const loadToken = this.#loadToken;
			const searchToken = this.#searchToken;
			const isCurrent = () => !this.#disposed && loadToken === this.#loadToken && searchToken === this.#searchToken && tab === this.#state.tab;
			this.#state.isLoadingMore = true;
			try {
				const list = await this.#service.list(tab, searching ? this.#query : '', cursor);
				if (!isCurrent()) {
					return;
				}
				const known = new Set(source.items.map(item => item.id));
				const added = toTemplateItems(list).filter(item => !known.has(item.id));
				source.items = [...source.items, ...added];
				source.nextCursor = list?.nextCursor ?? null;
				this.#failedMore = null;
			} catch (error) {
				if (isCurrent()) {
					this.#failedMore = {
						source,
						at: Date.now()
					};
					this.#notifyLoadError(error, () => {
						void this.#more(true);
					});
				}
			} finally {
				this.#state.isLoadingMore = false;
			}
		}
		#isMorePaused(source) {
			return this.#failedMore !== null && this.#failedMore.source === source && Date.now() - this.#failedMore.at < MORE_RETRY_PAUSE_MS;
		}
		#dropSearch() {
			this.#cancelSearchTimer();
			this.#searchToken += 1;
			this.#state.search = null;
			this.#state.isSearching = false;
		}
		#cancelSearchTimer() {
			if (this.#searchTimer !== null) {
				clearTimeout(this.#searchTimer);
				this.#searchTimer = null;
			}
		}
		async #reload() {
			const tab = this.#state.tab;
			for (const other of Object.keys(this.#state.tabs)) {
				if (other !== tab && this.#state.tabs[other].loaded) {
					this.#state.tabs[other].stale = true;
				}
			}
			const search = this.#state.search;
			const searchDepth = search !== null && search.tab === tab && search.query === this.#query ? search.items.length : 0;
			if (this.#disposed || !(await this.#load(tab, this.#state.tabs[tab].items.length))) {
				throw new Error('note.templates: the list was not read');
			}
			if (this.#query !== '') {
				this.#cancelSearchTimer();
				if (!(await this.#search(tab, this.#query, searchDepth))) {
					throw new Error('note.templates: the search was not read');
				}
				return this.#state.search?.items ?? [];
			}
			return this.#state.tabs[tab].items;
		}
		async #create() {
			if (this.#state.isCreating || this.#disposed) {
				return;
			}
			this.#state.isCreating = true;
			let created = null;
			try {
				const answer = await this.#service.create();
				created = {
					id: Number(answer?.id ?? 0),
					title: String(answer?.title ?? '')
				};
			} catch (error) {
				this.#state.isCreating = false;
				if (this.#disposed) {
					return;
				}
				const failure = note_client.NoteRequestError.fromRejection(error);
				note_ui_notify.notifyWithAction({
					content: failure.isRequestFailure || failure.message === '' ? getMessage('NOTE_TEMPLATES_REQUEST_ERROR') : main_core.Text.encode(failure.message),
					action: 'retry',
					error: true,
					onAction: () => {
						void this.#create();
					}
				});
				return;
			}
			this.#state.isCreating = false;
			if (created.id <= 0 || this.#disposed) {
				return;
			}
			this.#openTemplate({
				...created,
				isTitleDefault: true
			}, true);
		}
		async #use(item, takeSnapshot) {
			if (this.#state.usingId !== null) {
				return;
			}
			this.#state.usingId = item.id;
			this.#tellPreviewHeader();
			try {
				const snapshot = await takeSnapshot();
				if (this.#disposed) {
					return;
				}
				await this.#options.onUse(item, snapshot);
			} catch {
				this.#state.usingId = null;
				this.#tellPreviewHeader();
				return;
			}
			this.#state.usingId = null;
			this.close();
		}
		#openTemplate(item, edit) {
			this.close();
			this.#options.onOpen?.({
				id: item.id,
				title: item.title,
				isTitleDefault: item.isTitleDefault === true
			}, {
				edit
			});
		}
		#dispose() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			main_core.Event.unbind(window, 'keydown', this.#onEscapeOverLayer, true);
			if (this.#viewport) {
				main_core.Event.unbind(this.#viewport, 'resize', this.#fitToViewport);
				main_core.Event.unbind(this.#viewport, 'scroll', this.#fitToViewport);
				this.#viewport = null;
			}
			this.#popupElement = null;
			if (this.#preview !== null) {
				this.#preview = null;
				this.#options.layers?.closeLayer(TEMPLATES_PREVIEW_LAYER);
			}
			this.#options.layers?.closeLayer(TEMPLATES_DIALOG_LAYER);
			this.#loadToken += 1;
			this.#dropSearch();
			this.#app?.unmount();
			this.#app = null;
			this.#dialog = null;
			this.#options.onClose?.();
		}
	}
	function openTemplatesDialog(options) {
		const dialog = new TemplatesDialog(options);
		dialog.open();
		return {
			close: () => dialog.close()
		};
	}

	exports.TemplateDocumentService = TemplateDocumentService;
	exports.TemplateService = TemplateService;
	exports.confirmTemplateDelete = confirmTemplateDelete;
	exports.copyTemplateLink = copyTemplateLink;
	exports.deleteTemplate = deleteTemplate;
	exports.filterTemplates = filterTemplates;
	exports.openTemplatesDialog = openTemplatesDialog;
	exports.renameTemplate = renameTemplate;
	exports.setTemplateVisibility = setTemplateVisibility;
	exports.templateLink = templateLink;
	exports.toTemplateItems = toTemplateItems;

})(this.BX.Note.Templates = this.BX.Note.Templates || {}, BX.Note, BX, BX.Main, BX.Note.Ui, BX.Main, BX.UI, BX.UI.System, BX.Vue3, BX.Note.Ui, BX.UI, BX.UI.IconSet, window, BX.Vue3.Components, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui);
//# sourceMappingURL=templates.bundle.js.map
