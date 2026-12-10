/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_vue3_mixins_locMixin, ui_vue3_pinia, ui_avatar, ui_iconSet_outline, ui_system_menu_vue, ui_system_tooltip, main_popup, ui_iconSet_api_core, ui_system_chip_vue, main_date, ui_iconSet_api_disk, ui_switcher, ui_notification, ui_system_label, ui_system_label_vue, ui_iconSet_api_vue, ui_vue3_components_popup, ui_system_typography_vue, ui_vue3_components_button, ui_system_illustration_vue, ui_cnt, ui_system_checkbox_vue, ui_vue3_components_counter, ui_system_input_vue, ui_a11y, ui_system_skeleton_vue) {
	'use strict';

	const GridLayout = Object.freeze({
		Viewport: 'viewport',
		Inline: 'inline'
	});
	const GridDensity = Object.freeze({
		Large: 'l',
		Medium: 'm'
	});
	const ActionPanelPosition = Object.freeze({
		Bottom: 'bottom',
		Top: 'top'
	});
	const CellType = Object.freeze({
		Text: 'text',
		Title: 'title',
		Number: 'number',
		Percent: 'percent',
		Money: 'money',
		Date: 'date',
		DateTime: 'datetime',
		Boolean: 'boolean',
		Enum: 'enum',
		User: 'user',
		Users: 'users',
		Link: 'link',
		Tags: 'tags',
		Phone: 'phone',
		Email: 'email',
		Stage: 'stage',
		Deadline: 'deadline',
		File: 'file',
		Image: 'image',
		Progress: 'progress',
		Avatars: 'avatars',
		Buttons: 'buttons',
		Switch: 'switch',
		TwoLines: 'twolines',
		Custom: 'custom'
	});
	const SortDirection = Object.freeze({
		Asc: 'asc',
		Desc: 'desc'
	});
	const PaginationMode = Object.freeze({
		Pages: 'pages',
		Infinite: 'infinite'
	});
	const LoadingState = Object.freeze({
		Idle: 'idle',
		Replace: 'replace',
		Append: 'append'
	});
	const NodeStatus = Object.freeze({
		Idle: 'idle',
		Loading: 'loading',
		Failed: 'failed'
	});
	const LoadOutcome = Object.freeze({
		Loaded: 'loaded',
		Failed: 'failed',
		Dropped: 'dropped'
	});
	const RowRefreshOutcome = Object.freeze({
		Refreshed: 'refreshed',
		Removed: 'removed',
		Reloaded: 'reloaded',
		Dropped: 'dropped'
	});
	const ServiceColumnWidth = Object.freeze({
		Checkbox: 44,
		Actions: 40,
		Drag: 24
	});
	const ColumnWidth = Object.freeze({
		Default: 160,
		Min: 72
	});
	const DataGridEvent = Object.freeze({
		SelectionChange: 'selectionChange',
		QuickAction: 'quickAction',
		LinkClick: 'linkClick',
		CellButton: 'cellButton',
		RowAdded: 'rowAdded',
		GroupingChange: 'groupingChange'
	});
	const UserView = Object.freeze({
		Name: 'name',
		Pill: 'pill',
		Avatar: 'avatar',
		Card: 'card'
	});
	const PercentView = Object.freeze({
		Text: 'text',
		Ring: 'ring'
	});
	const GRID_CONTEXT_KEY = 'uiDataGridContext';
	const GRID_VIEW_KEY = 'uiDataGridView';

	function getViewKey(type, view) {
		return `${type}:${view}`;
	}
	const line = width => ({
		kind: 'line',
		width: Math.round(width)
	});
	const META = {
		[CellType.Text]: {
			align: 'left',
			tall: false,
			editor: 'text',
			skeleton: (room, share) => line(room * share)
		},
		[CellType.Title]: {
			align: 'left',
			tall: false,
			editor: 'text',
			decorInValue: true,
			skeleton: (room, share) => line(room * (0.45 + share / 2))
		},
		[CellType.Number]: {
			align: 'right',
			tall: false,
			editor: 'number',
			skeleton: (room, share) => line(Math.min(room, 24 + 24 * share))
		},
		[CellType.Percent]: {
			align: 'right',
			tall: false,
			editor: 'number',
			skeleton: room => line(Math.min(room, 36))
		},
		[CellType.Money]: {
			align: 'right',
			tall: false,
			editor: 'money',
			skeleton: (room, share) => line(Math.min(room, 56 + 40 * share))
		},
		[CellType.Date]: {
			align: 'left',
			tall: false,
			editor: 'date',
			skeleton: room => line(Math.min(room, 78))
		},
		[CellType.DateTime]: {
			align: 'left',
			tall: false,
			editor: 'datetime',
			skeleton: room => line(Math.min(room, 116))
		},
		[CellType.Boolean]: {
			align: 'center',
			tall: true,
			editor: 'toggle',
			skeleton: () => ({
				kind: 'check'
			})
		},
		[CellType.Enum]: {
			align: 'left',
			tall: true,
			editor: 'enum',
			skeleton: (room, share) => ({
				kind: 'pill',
				width: Math.round(Math.min(room, 72 + 56 * share))
			})
		},
		[CellType.User]: {
			align: 'left',
			tall: true,
			editor: 'user',
			skeleton: (room, share) => ({
				kind: 'user',
				width: Math.round(Math.min(room - 32, room * share))
			})
		},
		[CellType.Users]: {
			align: 'left',
			tall: true,
			editor: null,
			skeleton: (room, share) => ({
				kind: 'users',
				count: share > 0.6 ? 3 : 2
			})
		},
		[CellType.Link]: {
			align: 'left',
			tall: false,
			editor: null,
			skeleton: (room, share) => line(room * share)
		},
		[CellType.Tags]: {
			align: 'left',
			tall: true,
			editor: null,
			skeleton: (room, share) => ({
				kind: 'pills',
				width: Math.round(Math.min(room / 2 - 10, 36 + 20 * share))
			})
		},
		[CellType.Phone]: {
			align: 'left',
			tall: false,
			editor: 'text',
			skeleton: room => line(Math.min(room, 112))
		},
		[CellType.Email]: {
			align: 'left',
			tall: false,
			editor: 'text',
			skeleton: (room, share) => line(Math.min(room, 90 + 60 * share))
		},
		[CellType.Stage]: {
			align: 'left',
			tall: false,
			editor: 'enum',
			lines: 2,
			skeleton: (room, share) => ({
				kind: 'stage',
				width: Math.round(Math.min(room, 180) * (0.5 + share / 2))
			})
		},
		[CellType.Deadline]: {
			align: 'left',
			tall: true,
			editor: 'date',
			skeleton: room => ({
				kind: 'pill',
				width: Math.min(room, 104)
			})
		},
		[CellType.File]: {
			align: 'left',
			tall: true,
			editor: null,
			skeleton: (room, share) => ({
				kind: 'file',
				width: Math.round(Math.min(room - 32, room * share))
			})
		},
		[CellType.Image]: {
			align: 'left',
			tall: true,
			editor: null,
			skeleton: () => ({
				kind: 'square',
				size: 24
			})
		},
		[CellType.Progress]: {
			align: 'left',
			tall: true,
			editor: null,
			skeleton: room => ({
				kind: 'pill',
				width: Math.min(room, 44)
			})
		},
		[CellType.Avatars]: {
			align: 'left',
			tall: false,
			editor: null,
			lines: 2,
			skeleton: () => ({
				kind: 'users',
				count: 3
			})
		},
		[CellType.Buttons]: {
			align: 'left',
			tall: true,
			buttonContent: true,
			editor: null,
			skeleton: room => ({
				kind: 'pill',
				width: Math.min(room, 88)
			})
		},
		[CellType.Switch]: {
			align: 'left',
			tall: false,
			editor: 'toggle',
			lines: 2,
			skeleton: (room, share) => line(Math.min(room, 40 + 80 * share))
		},
		[CellType.TwoLines]: {
			align: 'left',
			tall: false,
			editor: null,
			lines: 2,
			skeleton: (room, share) => ({
				kind: 'user',
				width: Math.round(Math.min(room - 32, room * share))
			})
		},
		[getViewKey(CellType.Percent, PercentView.Ring)]: {
			align: 'left',
			tall: true,
			editor: 'number',
			skeleton: room => ({
				kind: 'user',
				width: Math.min(room - 32, 32)
			})
		}
	};
	const CUSTOM_META = new Map();
	function registerCustomCellMeta(renderer, meta) {
		CUSTOM_META.set(renderer, meta);
	}
	function getCellTypeMeta(type) {
		return META[type] ?? META[CellType.Text];
	}
	function getColumnMeta(column) {
		if (column.type === CellType.Custom && column.renderer && CUSTOM_META.has(column.renderer)) {
			return CUSTOM_META.get(column.renderer);
		}
		if (column.view) {
			const viewMeta = META[getViewKey(column.type, column.view)];
			if (viewMeta) {
				return viewMeta;
			}
		}
		return getCellTypeMeta(column.type);
	}
	const WRAPPED_LINES = 3;
	const WRAPPABLE_TYPES = new Set([CellType.Text, CellType.Title, CellType.Link, CellType.Email, CellType.Phone, CellType.Tags, CellType.Enum, CellType.File]);
	function canWrapColumn(column) {
		return WRAPPABLE_TYPES.has(column.type);
	}
	function getColumnLines(column) {
		const lines = Math.max(1, column.lines ?? getColumnMeta(column).lines ?? 1);
		return column.type === CellType.User && column.view === UserView.Card ? Math.max(lines, 2) : lines;
	}
	function isTitleOfThreeLines(column) {
		const lines = getColumnLines(column);
		return column.type === CellType.Title && lines > 2 && (column.defaultLines ?? lines) > 2;
	}
	const FULL_TEXT_TYPES = new Set([CellType.Text, CellType.Title, CellType.Link, CellType.Email, CellType.Phone, CellType.File]);
	function isFullTextColumn(column) {
		return column.wrap === true && FULL_TEXT_TYPES.has(column.type);
	}
	function getWrapToggle(column) {
		const own = column.defaultLines ?? getColumnLines(column);
		if (FULL_TEXT_TYPES.has(column.type)) {
			return column.wrap === true ? {
				isWrapped: true,
				lines: own,
				wrap: false
			} : {
				isWrapped: false,
				lines: Math.max(own, WRAPPED_LINES),
				wrap: true
			};
		}
		const isWrapped = column.wrap ?? getColumnLines(column) >= WRAPPED_LINES;
		return isWrapped ? {
			isWrapped,
			lines: own < WRAPPED_LINES ? own : 1,
			wrap: false
		} : {
			isWrapped,
			lines: Math.max(own, WRAPPED_LINES),
			wrap: true
		};
	}
	const BOXED_TYPES = new Set([CellType.Text, CellType.Title, CellType.Link]);
	function getEditorPlace(column) {
		const editor = getColumnMeta(column).editor;
		if (editor === null || editor === 'toggle') {
			return null;
		}
		if (editor === 'text' && BOXED_TYPES.has(column.type)) {
			return 'box';
		}
		return editor === 'text' || editor === 'number' || editor === 'money' ? 'field' : 'popup';
	}
	function getColumnToolCount(column) {
		const editor = getColumnMeta(column).editor;
		const tools = [Boolean(column.quickAction?.always), Boolean(column.editable) && editor !== null && editor !== 'toggle', Boolean(column.filter)];
		return tools.filter(Boolean).length;
	}

	const cellProps = {
		column: {
			type: Object,
			required: true
		},
		value: {
			type: [String, Number, Boolean, Array, Object],
			default: null
		},
		rowId: {
			type: [Number, String],
			required: true
		},
		editable: {
			type: Boolean,
			default: false
		},
		lines: {
			type: Number,
			default: 1
		}
	};

	const AVATAR_LOOK = {
		employee: {
			classes: ['--base'],
			isFramed: false
		},
		collaber: {
			classes: ['--round', '--guest'],
			isFramed: true
		},
		extranet: {
			classes: ['--round', '--extranet'],
			isFramed: true
		}
	};
	const PERSON_PATH = 'M25.197 29.5091C26.5623 29.0513 27.3107 27.5994 27.0337 26.1625L26.6445 24.143C26.4489 22.8806 25.0093 21.4633 21.7893 20.6307C20.6983 20.3264 19.6613 19.8546 18.7152 19.232C18.5082 19.1138 18.5397 18.0214 18.5397 18.0214L17.5026 17.8636C17.5026 17.7749 17.4139 16.4649 17.4139 16.4649C18.6548 16.048 18.5271 13.5884 18.5271 13.5884C19.3151 14.0255 19.8283 12.0791 19.8283 12.0791C20.7604 9.37488 19.3642 9.53839 19.3642 9.53839C19.6085 7.88753 19.6085 6.20972 19.3642 4.55887C18.7435 -0.917471 9.39785 0.569216 10.506 2.35777C7.77463 1.85466 8.39788 8.06931 8.39788 8.06931L8.99031 9.67863C8.16916 10.2112 8.33041 10.8225 8.51054 11.5053C8.58564 11.7899 8.66401 12.087 8.67586 12.396C8.73309 13.9469 9.68211 13.6255 9.68211 13.6255C9.7406 16.1851 11.0028 16.5184 11.0028 16.5184C11.2399 18.1258 11.0921 17.8523 11.0921 17.8523L9.9689 17.9881C9.9841 18.3536 9.95432 18.7197 9.88022 19.078C9.2276 19.3688 8.82806 19.6003 8.43247 19.8294C8.0275 20.064 7.62666 20.2962 6.9627 20.5873C4.42693 21.6985 1.8838 22.3205 1.39387 24.2663C1.28119 24.7138 1.1185 25.4832 0.962095 26.2968C0.697567 27.673 1.44264 29.0328 2.74873 29.4755C5.93305 30.5548 9.46983 31.1912 13.2024 31.2728H14.843C18.5367 31.192 22.0386 30.5681 25.197 29.5091Z';
	const RING_PATH = 'M51 98.26C77.101 98.26 98.26 77.101 98.26 51C98.26 24.899 77.101 3.74 51 3.74C24.899 3.74 3.74 24.899 3.74 51C3.74 77.101 24.899 98.26 51 98.26ZM51 102C79.1665 102 102 79.1665 102 51C102 22.8335 79.1665 0 51 0C22.8335 0 0 22.8335 0 51C0 79.1665 22.8335 102 51 102Z';
	let maskCount = 0;
	const getInitials = name => {
		return name.split(/[\s,]/).filter(word => /^[\p{L}\p{N}]/u.test(word)).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
	};
	function getAvatarView(user, size = 24) {
		const look = AVATAR_LOOK[user.type ?? 'employee'] ?? AVATAR_LOOK.employee;
		const photo = user.avatar ?? '';
		const initials = getInitials(user.name);
		return {
			user,
			classes: photo || initials ? look.classes : [...look.classes, '--default-user-pic'],
			style: {
				'--ui-avatar-size': `${size}px`
			},
			isFramed: look.isFramed,
			photo,
			initials,
			maskId: photo ? `ui-data-grid-avatar-${++maskCount}` : ''
		};
	}
	const AVATAR_CONSTANTS = {
		PERSON_PATH,
		RING_PATH
	};
	function getAvatarTemplate(view, attributes = '') {
		return `
		<span
			class="ui-data-grid-user-avatar ui-avatar"
			:class="${view}.classes"
			:style="${view}.style"
			:bx-tooltip-user-id="${view}.user.id > 0 ? ${view}.user.id : null"
			bx-tooltip-context="b24"
			${attributes}
		>
			<svg viewBox="0 0 102 102">
				<mask v-if="${view}.photo" :id="${view}.maskId">
					<circle cx="51" cy="51" :r="${view}.isFramed ? 42.5 : 51" fill="white"/>
				</mask>
				<template v-if="${view}.isFramed">
					<circle class="ui-avatar-border-inner" cx="51" cy="51" r="51"/>
					<circle class="ui-avatar-base" cx="51" cy="51" r="42.5"/>
					<path class="ui-avatar-border" :d="RING_PATH"/>
				</template>
				<circle v-else class="ui-avatar-base" cx="51" cy="51" r="51"/>
				<image
					v-if="${view}.photo"
					:href="${view}.photo"
					:x="${view}.isFramed ? 8 : null"
					:y="${view}.isFramed ? 8 : null"
					:width="${view}.isFramed ? 86 : 102"
					:height="${view}.isFramed ? 86 : 102"
					:mask="'url(#' + ${view}.maskId + ')'"
					preserveAspectRatio="xMidYMid slice"
				/>
				<svg v-else-if="!${view}.initials" width="56" height="64" viewBox="0 0 28 32" x="23" y="20">
					<path v-if="${view}.isFramed" class="ui-avatar-default-path" :d="PERSON_PATH"/>
					<path v-else fill="#fff" :d="PERSON_PATH"/>
				</svg>
			</svg>
			<div
				v-if="!${view}.photo && ${view}.initials"
				class="ui-avatar__text"
				style="font-size: calc(var(--ui-avatar-size) / 2.6);"
			>{{ ${view}.initials }}</div>
		</span>
	`;
	}
	const UserAvatar = ui_vue3.defineComponent({
		name: 'UiDataGridUserAvatar',
		props: {
			user: {
				type: Object,
				required: true
			},
			size: {
				type: Number,
				default: 24
			}
		},
		setup() {
			return {
				...AVATAR_CONSTANTS
			};
		},
		computed: {
			avatar() {
				return getAvatarView(this.user, this.size);
			}
		},
		template: getAvatarTemplate('avatar')
	});

	const MAX_PHOTOS = 3;
	const PhotoStack = ui_vue3.defineComponent({
		name: 'UiDataGridPhotoStack',
		props: {
			users: {
				type: Array,
				required: true
			},
			size: {
				type: Number,
				default: 22
			},
			crowned: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				...AVATAR_CONSTANTS
			};
		},
		computed: {
			avatars() {
				return this.users.map(user => getAvatarView(user, this.size));
			}
		},
		template: `
		<span class="ui-data-grid-photo-stack">
			<span
				v-for="(avatar, index) in avatars"
				:key="index + '-' + avatar.user.id"
				class="ui-data-grid-photo-stack__photo"
				:role="avatar.user.name ? 'img' : null"
				:aria-label="avatar.user.name || null"
				:aria-hidden="avatar.user.name ? null : 'true'"
			>
				${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				<span v-if="crowned" class="ui-icon-set ui-data-grid-photo-stack__crown" aria-hidden="true"/>
			</span>
		</span>
	`
	});

	const LABEL_BY_KIND = {
		heads: 'UI_DATA_GRID_AVATARS_HEADS',
		members: 'UI_DATA_GRID_AVATARS_MEMBERS'
	};
	const toCount$1 = value => {
		return main_core.Type.isNumber(value) && value > 0 ? Math.floor(value) : 0;
	};
	function makePill(kind, users, more) {
		const people = main_core.Type.isArray(users) ? users : [];
		const counted = toCount$1(more);
		return {
			kind,
			users: people.slice(0, MAX_PHOTOS),
			more: counted + Math.max(0, people.length - MAX_PHOTOS),
			count: people.length + counted
		};
	}
	function getAvatarPills(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return [];
		}
		return [makePill('heads', value.heads, value.headsMore), makePill('members', value.members, value.membersMore)].filter(pill => pill.count > 0);
	}
	const AvatarsCell = ui_vue3.defineComponent({
		name: 'UiDataGridAvatarsCell',
		components: {
			PhotoStack
		},
		props: cellProps,
		computed: {
			pills() {
				return getAvatarPills(main_core.Type.isPlainObject(this.value) ? this.value : null);
			}
		},
		methods: {
			pillLabel(pill) {
				return main_core.Loc.getMessage(LABEL_BY_KIND[pill.kind], {
					'#COUNT#': String(pill.count)
				}) ?? '';
			}
		},
		template: `
		<div
			v-if="pills.length > 0"
			class="ui-data-grid-avatars-cell"
			:data-testid="'ui-data-grid-avatars-' + rowId + '-' + column.id"
		>
			<span
				v-for="pill in pills"
				:key="pill.kind"
				class="ui-data-grid-avatars-cell__pill"
				:class="'--' + pill.kind"
				role="group"
				:aria-label="pillLabel(pill)"
				:data-testid="'ui-data-grid-avatars-' + pill.kind + '-' + rowId + '-' + column.id"
			>
				<PhotoStack v-if="pill.users.length > 0" :users="pill.users" :crowned="pill.kind === 'heads'"/>
				<span
					v-if="pill.more > 0"
					class="ui-text --2xs ui-data-grid-avatars-cell__more"
					aria-hidden="true"
				>+{{ pill.more }}</span>
			</span>
		</div>
	`
	});

	const FOCUS_RETURN_WINDOW = 600;
	let lastInput = 'pointer';
	let isInputWatched = false;
	function watchInput() {
		if (isInputWatched) {
			return;
		}
		isInputWatched = true;
		main_core.Event.bind(document, 'keydown', () => {
			lastInput = 'keyboard';
		}, true);
		main_core.Event.bind(document, 'pointerdown', () => {
			lastInput = 'pointer';
		}, true);
	}
	function releaseFocus(element) {
		if (document.activeElement === element) {
			element.blur();
		}
		const stop = () => {
			main_core.Event.unbind(document, 'focusin', handleFocus, true);
			main_core.Event.unbind(document, 'pointerdown', stop, true);
			main_core.Event.unbind(document, 'keydown', stop, true);
		};
		const handleFocus = event => {
			if (event.target === element) {
				event.stopPropagation();
				element.blur();
			} else if (element.contains(event.target)) {
				stop();
			}
		};
		main_core.Event.bind(document, 'focusin', handleFocus, true);
		main_core.Event.bind(document, 'pointerdown', stop, true);
		main_core.Event.bind(document, 'keydown', stop, true);
		setTimeout(stop, FOCUS_RETURN_WINDOW);
	}
	function releaseMenuFocus(owner) {
		if (owner && lastInput === 'pointer') {
			releaseFocus(getFocusTarget(owner));
		}
	}
	function getFocusTarget(wrapper) {
		return wrapper.querySelector('button, [tabindex]') ?? wrapper;
	}

	const HINT_DELAY = 500;
	const HINT_MAX_WIDTH = 280;
	const TEXT_BREAKS = 'br, p, div, li';
	const NO_TEXT = 'script, style, template';
	function hint(content, position = 'top') {
		if (!content) {
			return '';
		}
		return {
			content,
			position,
			showDelay: HINT_DELAY,
			maxWidth: HINT_MAX_WIDTH
		};
	}
	function getMarkupText(markup) {
		const template = document.createElement('template');
		template.innerHTML = markup;
		template.content.querySelectorAll(NO_TEXT).forEach(element => element.remove());
		template.content.querySelectorAll(TEXT_BREAKS).forEach(element => element.after(' '));
		return (template.content.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
	}

	const GRID_SELECTOR = '.ui-data-grid';
	function hasOpenGridMenu() {
		return main_popup.PopupManager.getPopups().some(popup => {
			const anchor = Reflect.get(popup, 'bindElement');
			return popup.isShown() && anchor instanceof Element && anchor.closest(GRID_SELECTOR) !== null;
		});
	}

	class Hint {
		#element;
		#value;
		#tooltip = null;
		constructor(element, value) {
			this.#element = element;
			this.#value = value;
		}
		update(value) {
			this.#value = value;
			if (!value) {
				this.#dropTooltip();
				return;
			}
			this.#tooltip?.setOptions({
				content: value.content,
				html: value.html === true,
				position: value.position,
				maxWidth: value.maxWidth
			});
		}
		destroy() {
			this.#dropTooltip();
		}
		#dropTooltip() {
			this.#tooltip?.destroy();
			this.#tooltip = null;
		}
		handleGesture() {
			const value = this.#value;
			if (!value || this.#tooltip) {
				return;
			}
			this.#tooltip = new ui_system_tooltip.Tooltip({
				target: this.#element,
				content: value.content,
				html: value.html === true,
				position: value.position,
				maxWidth: value.maxWidth,
				showDelay: value.showDelay,
				trigger: [ui_system_tooltip.TooltipTrigger.Hover, ui_system_tooltip.TooltipTrigger.Focus],
				events: {
					onShow: this.#handleShow
				}
			});
		}
		show() {
			this.handleGesture();
			this.#tooltip?.show();
		}
		hide() {
			this.#tooltip?.hide();
		}
		#handleShow = () => {
			if (hasOpenGridMenu()) {
				this.#tooltip?.hide();
			}
		};
	}
	const hints$1 = new WeakMap();
	let isListening$1 = false;
	function forEachHint(target, callback) {
		let node = target instanceof Element ? target : null;
		while (node) {
			const hint = hints$1.get(node);
			if (hint) {
				callback(hint);
			}
			node = node.parentElement;
		}
	}
	const handleGesture = event => {
		forEachHint(event.target, hint => hint.handleGesture());
	};
	const handlePress = event => {
		forEachHint(event.target, hint => hint.hide());
	};
	const handleKey = event => {
		if (event.key === 'Enter' || event.key === ' ') {
			forEachHint(event.target, hint => hint.hide());
		}
	};
	function listen$1() {
		if (!isListening$1) {
			isListening$1 = true;
			main_core.Event.bind(document, 'pointerover', handleGesture, {
				capture: true,
				passive: true
			});
			main_core.Event.bind(document, 'focusin', handleGesture, {
				capture: true
			});
			main_core.Event.bind(document, 'pointerdown', handlePress, {
				capture: true,
				passive: true
			});
			main_core.Event.bind(document, 'keydown', handleKey, {
				capture: true
			});
		}
	}
	function showHint(element) {
		if (element) {
			hints$1.get(element)?.show();
		}
	}
	function hideHint(element) {
		if (element) {
			hints$1.get(element)?.hide();
		}
	}
	const vHint = {
		mounted(element, binding) {
			listen$1();
			hints$1.set(element, new Hint(element, binding.value));
		},
		updated(element, binding) {
			if (binding.value !== binding.oldValue) {
				hints$1.get(element)?.update(binding.value);
			}
		},
		beforeUnmount(element) {
			hints$1.get(element)?.destroy();
			hints$1.delete(element);
		}
	};

	function getGroupNodeKey(groupKey) {
		return `g:${groupKey}`;
	}
	function getRowNodeKey(rowId) {
		return `r:${rowId}`;
	}
	function getComposerNode(composer) {
		if (composer.group !== undefined) {
			return getGroupNodeKey(composer.group);
		}
		return composer.parentId === undefined ? null : getRowNodeKey(composer.parentId);
	}
	function getBodyEntries(state) {
		const added = state.addedRows ?? {};
		const composer = state.composer ?? null;
		const composerNode = composer ? getComposerNode(composer) : null;
		const hasAdded = Object.keys(added).length > 0;
		if (state.groups === null && !state.isTree && !hasAdded && composer === null) {
			return state.rows.map(row => ({
				kind: 'row',
				key: row.id,
				row,
				level: 0,
				node: null
			}));
		}
		const rowsById = new Map(state.rows.map(row => [String(row.id), row]));
		const collapsed = new Set(state.collapsedGroupKeys);
		const expanded = new Set(state.expandedRowIds.map(String));
		const entries = [];
		const pushComposer = (nodeKey, level) => {
			if (composer !== null && composerNode === nodeKey) {
				entries.push({
					kind: 'composer',
					key: 'composer',
					composer,
					level
				});
			}
		};
		const pushNode = (nodeKey, level, expected) => {
			pushComposer(nodeKey, level);
			const node = state.nodes[nodeKey];
			const ids = node?.ids ?? [];
			ids.forEach(id => {
				const row = rowsById.get(String(id));
				if (row) {
					pushRow(row, level, nodeKey);
				}
			});
			const total = node ? node.total : expected;
			const counted = ids.filter(id => !added[String(id)]?.outside).length;
			const rest = Math.max(0, total - counted);
			if (rest === 0) {
				return;
			}
			if (!node || node.status === NodeStatus.Loading && ids.length === 0) {
				const count = Math.min(rest, state.pageSize);
				for (let index = 0; index < count; index++) {
					entries.push({
						kind: 'pending',
						key: `pending:${nodeKey}:${index}`,
						node: nodeKey,
						level,
						index
					});
				}
				return;
			}
			entries.push({
				kind: 'more',
				key: `more:${nodeKey}`,
				node: nodeKey,
				level,
				rest,
				failed: node.status === NodeStatus.Failed
			});
		};
		const pushRow = (row, level, node) => {
			entries.push({
				kind: 'row',
				key: row.id,
				row,
				level,
				node
			});
			if (added[String(row.id)]?.outside) {
				entries.push({
					kind: 'notice',
					key: `notice:${row.id}`,
					rowId: row.id,
					level
				});
			}
			const childCount = row.childCount ?? 0;
			const nodeKey = getRowNodeKey(row.id);
			const hasChildren = childCount > 0 || composer !== null && composerNode === nodeKey;
			if (state.isTree && hasChildren && expanded.has(String(row.id))) {
				pushNode(nodeKey, level + 1, childCount);
			}
		};
		if (state.groups === null) {
			pushComposer(null, 0);
			state.rows.forEach(row => {
				if (!state.rowNodes[String(row.id)]) {
					pushRow(row, 0, null);
				}
			});
			return entries;
		}
		pushComposer(null, 0);
		state.groups.forEach(group => {
			const isCollapsed = collapsed.has(group.key);
			entries.push({
				kind: 'group',
				key: `group:${group.key}`,
				group,
				collapsed: isCollapsed
			});
			if (!isCollapsed) {
				pushNode(getGroupNodeKey(group.key), 0, group.count);
			}
		});
		if (state.hasMoreGroups) {
			entries.push({
				kind: 'more-groups',
				key: 'more-groups'
			});
		}
		return entries;
	}
	function getGroupEntryIndex(entries, index) {
		for (let current = Math.min(index, entries.length - 1); current >= 0; current--) {
			if (entries[current].kind === 'group') {
				return current;
			}
		}
		return -1;
	}
	function findEntryIndex(entries, from, step, kinds) {
		for (let current = from; current >= 0 && current < entries.length; current += step) {
			if (kinds.includes(entries[current].kind)) {
				return current;
			}
		}
		return -1;
	}
	function getGroupKeyTarget(entries, index, key, withAlt) {
		const entry = entries[index];
		if (!entry || entry.kind !== 'group' && entry.kind !== 'row') {
			return null;
		}
		const group = getGroupEntryIndex(entries, index);
		if (key === 'ArrowDown' || key === 'ArrowUp') {
			const step = key === 'ArrowDown' ? 1 : -1;
			return withAlt ? findEntryIndex(entries, group + step, step, ['group']) : findEntryIndex(entries, index + step, step, ['group', 'row']);
		}
		return withAlt ? null : getSideTarget(entries, index, group, key);
	}
	function getSideTarget(entries, index, group, key) {
		const entry = entries[index];
		if (key === 'ArrowLeft') {
			return entry.kind === 'row' ? group : -1;
		}
		if (key === 'ArrowRight' && entry.kind === 'group') {
			return !entry.collapsed && entries[index + 1]?.kind === 'row' ? index + 1 : -1;
		}
		return null;
	}

	function getStickyOffsets(widths, start = 0) {
		let offset = start;
		return widths.map(width => {
			const current = offset;
			offset += width;
			return current;
		});
	}
	function fitColumnWidth(contentWidths, padding, minWidth) {
		const widest = Math.max(0, ...contentWidths);
		return Math.max(minWidth, Math.ceil(widest + padding));
	}
	function clampColumnWidth(width, minWidth) {
		return Math.max(minWidth, Math.round(width));
	}
	function getStickyOffsetVariable(pinnedIndex) {
		return `--ui-data-grid-sticky-offset-${pinnedIndex}`;
	}

	function getCellKey(rowId, columnId) {
		return `${rowId}:${columnId}`;
	}
	const GRID_PINIA_KEY = 'uiDataGridPinia';
	function keepAsIs(items) {
		return ui_vue3.markRaw(items);
	}
	function isTopNode(nodeKey) {
		return nodeKey === null || nodeKey.startsWith(getGroupNodeKey(''));
	}
	function changeChildCounts(rows, from, to) {
		return rows.map(row => {
			const nodeKey = getRowNodeKey(row.id);
			const delta = Number(nodeKey === to) - Number(nodeKey === from);
			return delta === 0 ? row : {
				...row,
				childCount: Math.max(0, (row.childCount ?? 0) + delta)
			};
		});
	}
	function changeGroupCounts(groups, from, to) {
		return groups.map(group => {
			const nodeKey = getGroupNodeKey(group.key);
			const delta = Number(nodeKey === to) - Number(nodeKey === from);
			return delta === 0 ? group : {
				...group,
				count: Math.max(0, group.count + delta)
			};
		});
	}
	const CASCADE_STEPS = 8;
	const NO_CASCADE_KINDS = new Set(['group', 'more-groups', 'pending', 'composer']);
	const useStore = ui_vue3_pinia.defineStore('uiDataGrid', {
		state: () => ({
			columns: [],
			hiddenColumnIds: [],
			lockedColumnIds: [],
			pinnedColumnIds: [],
			columnWidths: {},
			rows: [],
			totalCount: 0,
			page: 1,
			lastLoadedPage: 1,
			topShift: 0,
			pageSize: 50,
			pageSizes: [10, 20, 50, 100],
			maxOffset: null,
			sort: null,
			defaultSort: null,
			selectedIds: [],
			selectionAnchorId: null,
			isAllSelected: false,
			highlightedIds: [],
			loading: LoadingState.Idle,
			loadError: null,
			layout: GridLayout.Viewport,
			density: GridDensity.Large,
			actionPanelPosition: ActionPanelPosition.Bottom,
			paginationMode: PaginationMode.Pages,
			visiblePage: 1,
			editingCell: null,
			savingCells: [],
			refreshingRowIds: [],
			loadingColumnIds: [],
			filterValues: {},
			features: {
				selectable: true,
				columnSettings: true,
				columnMenu: true,
				resizable: true,
				movable: true,
				footer: true,
				rowMenu: true,
				scrollEars: true,
				tree: false
			},
			height: null,
			groupProgress: null,
			groupActionsLock: null,
			grouping: null,
			groups: [],
			hasMoreGroups: false,
			collapsedGroupKeys: [],
			selectedGroupKeys: [],
			isTree: false,
			expandedRowIds: [],
			nodes: {},
			rowNodes: {},
			structureVersion: 0,
			addedRows: {},
			highlightedGroupKeys: [],
			cascadeGroupKeys: [],
			revealRowId: null,
			groupReveal: null,
			composer: null,
			emptyState: {},
			isFiltered: false,
			rowDrag: null,
			draggingRowId: null,
			draggingGroupKey: null,
			movingRowId: null,
			movingGroupKey: null,
			moveVersion: 0
		}),
		getters: {
			shownSort() {
				return this.sort ?? this.defaultSort;
			},
			emptyView() {
				const {
					noData,
					...notFound
				} = this.emptyState;
				return noData && !this.isFiltered ? noData : notFound;
			},
			growColumnId() {
				return this.visibleColumns.find(column => {
					return Boolean(column.grow) && !this.pinnedColumnIds.includes(column.id);
				})?.id ?? null;
			},
			visibleColumnIds() {
				return this.visibleColumns.map(column => column.id);
			},
			hasCheckboxColumn() {
				return this.features.selectable;
			},
			hasActionsColumn() {
				return this.features.rowMenu || this.features.columnSettings;
			},
			hasDragColumn() {
				return this.rowDrag !== null;
			},
			canDragRows() {
				return this.rowDrag !== null && this.sort === null && this.movingRowId === null && this.movingGroupKey === null;
			},
			canDragGroups() {
				return Boolean(this.rowDrag?.groups) && this.grouping !== null && this.sort?.columnId !== this.grouping.columnId && this.movingRowId === null && this.movingGroupKey === null;
			},
			serviceColumnsWidth() {
				return (this.hasDragColumn ? ServiceColumnWidth.Drag : 0) + (this.hasCheckboxColumn ? ServiceColumnWidth.Checkbox : 0) + (this.hasActionsColumn ? ServiceColumnWidth.Actions : 0);
			},
			serviceColumnCount() {
				return Number(this.hasDragColumn) + Number(this.hasCheckboxColumn) + Number(this.hasActionsColumn);
			},
			getColumnWidth() {
				return columnId => {
					const column = this.columns.find(item => item.id === columnId);
					return this.columnWidths[columnId] ?? column?.width ?? ColumnWidth.Default;
				};
			},
			selectedIdSet() {
				return ui_vue3.markRaw(new Set(this.selectableSelectedIds));
			},
			unselectableIds() {
				return ui_vue3.markRaw(new Set(this.rows.filter(row => row.selectable === false).map(row => String(row.id))));
			},
			isRowSelectable() {
				return rowId => !this.unselectableIds.has(String(rowId));
			},
			selectableRows() {
				return this.rows.filter(row => row.selectable !== false);
			},
			selectableSelectedIds() {
				return this.unselectableIds.size === 0 ? this.selectedIds : this.selectedIds.filter(id => !this.unselectableIds.has(String(id)));
			},
			isRowSelected() {
				return rowId => {
					if (!this.isRowSelectable(rowId)) {
						return false;
					}
					if (this.isAllSelected || this.selectedIdSet.has(rowId)) {
						return true;
					}
					return this.selectedGroupKeys.length > 0 && this.selectedGroupNodes.has(this.rowNodes[String(rowId)]);
				};
			},
			selectedGroupNodes() {
				return ui_vue3.markRaw(new Set(this.selectedGroupKeys.map(key => getGroupNodeKey(key))));
			},
			isEditing() {
				return (rowId, columnId) => {
					return this.editingCell?.rowId === rowId && this.editingCell?.columnId === columnId;
				};
			},
			isSaving() {
				return (rowId, columnId) => this.savingCells.includes(getCellKey(rowId, columnId));
			},
			isRowRefreshing() {
				return rowId => this.refreshingRowIds.includes(String(rowId));
			},
			isPinned() {
				return columnId => this.pinnedColumnIds.includes(columnId);
			},
			getColumnNeighbor() {
				return (columnId, step) => {
					const isPinned = this.pinnedColumnIds.includes(columnId);
					const part = this.visibleColumns.filter(column => {
						return this.pinnedColumnIds.includes(column.id) === isPinned;
					});
					const index = part.findIndex(column => column.id === columnId);
					return index === -1 ? null : part[index + step]?.id ?? null;
				};
			},
			visibleColumns() {
				const shown = this.columns.filter(column => {
					return !this.hiddenColumnIds.includes(column.id) || this.lockedColumnIds.includes(column.id);
				});
				return [...shown.filter(column => this.pinnedColumnIds.includes(column.id)), ...shown.filter(column => !this.pinnedColumnIds.includes(column.id))];
			},
			pinnedColumns() {
				return this.visibleColumns.filter(column => this.pinnedColumnIds.includes(column.id));
			},
			pinnedIndexes() {
				return Object.fromEntries(this.pinnedColumns.map((column, index) => {
					return [column.id, index];
				}));
			},
			stickyOffsets() {
				const offsets = getStickyOffsets(this.pinnedColumns.map(column => this.getColumnWidth(column.id)), this.serviceColumnsWidth);
				return Object.fromEntries(this.pinnedColumns.map((column, index) => [column.id, offsets[index]]));
			},
			pinnedWidth() {
				return this.pinnedColumns.reduce((width, column) => width + this.getColumnWidth(column.id), this.serviceColumnsWidth);
			},
			tableWidth() {
				return this.visibleColumns.reduce((width, column) => width + this.getColumnWidth(column.id), this.serviceColumnsWidth);
			},
			pageCount() {
				const count = Math.max(1, Math.ceil(this.totalCount / this.pageSize));
				return this.maxOffset === null ? count : Math.min(count, Math.floor(this.maxOffset / this.pageSize) + 1);
			},
			hasMorePages() {
				return this.lastLoadedPage < this.pageCount;
			},
			selectedCount() {
				if (this.isAllSelected) {
					return this.totalCount;
				}
				const ofGroups = this.groups.filter(group => this.selectedGroupKeys.includes(group.key)).reduce((count, group) => count + group.count, 0);
				return this.selectableSelectedIds.length + ofGroups;
			},
			isPageSelected() {
				const rows = this.selectableRows;
				return rows.length > 0 && rows.every(row => this.isRowSelected(row.id));
			},
			isPagePartiallySelected() {
				return !this.isPageSelected && this.rows.some(row => this.isRowSelected(row.id));
			},
			selection() {
				const selection = {
					ids: this.isAllSelected ? [] : [...this.selectableSelectedIds],
					isAll: this.isAllSelected,
					count: this.selectedCount
				};
				if (!this.isAllSelected && this.selectedGroupKeys.length > 0) {
					selection.groups = [...this.selectedGroupKeys];
					selection.grouping = this.grouping;
				}
				return selection;
			},
			isLoading() {
				return this.loading !== LoadingState.Idle;
			},
			isStructured() {
				return this.grouping !== null || this.isTree;
			},
			bodyEntries() {
				return ui_vue3.markRaw(getBodyEntries({
					rows: this.rows,
					groups: this.grouping === null ? null : this.groups,
					hasMoreGroups: this.hasMoreGroups,
					collapsedGroupKeys: this.collapsedGroupKeys,
					isTree: this.isTree,
					expandedRowIds: this.expandedRowIds,
					nodes: this.nodes,
					rowNodes: this.rowNodes,
					pageSize: this.pageSize,
					addedRows: this.addedRows,
					composer: this.composer
				}));
			},
			rowEntryCount() {
				return this.bodyEntries.filter(entry => entry.kind === 'row' || entry.kind === 'pending').length;
			},
			entryIndexes() {
				const indexes = new Map();
				this.bodyEntries.forEach((entry, index) => {
					if (entry.kind === 'row') {
						indexes.set(String(entry.key), index);
					}
				});
				return ui_vue3.markRaw(indexes);
			},
			getCascadeStep() {
				return index => {
					if (this.cascadeGroupKeys.length === 0) {
						return null;
					}
					const entries = this.bodyEntries;
					const entry = entries[index];
					if (!entry || NO_CASCADE_KINDS.has(entry.kind)) {
						return null;
					}
					const header = getGroupEntryIndex(entries, index);
					if (header === -1 || !this.cascadeGroupKeys.includes(entries[header].group.key)) {
						return null;
					}
					return Math.min(index - header - 1, CASCADE_STEPS - 1);
				};
			},
			isRowExpanded() {
				return rowId => this.expandedRowIds.some(id => String(id) === String(rowId));
			},
			isGroupSelected() {
				return groupKey => this.isAllSelected || this.selectedGroupKeys.includes(groupKey);
			}
		},
		actions: {
			setColumns(columns) {
				this.columns = keepAsIs([...columns]);
			},
			setRows(rows, totalCount) {
				const others = rows.filter(row => !this.addedRows[String(row.id)]);
				const roots = [...this.keepAddedRows(rows), ...others];
				this.rows = keepAsIs([...roots, ...this.keepChildRows(roots)]);
				this.totalCount = totalCount;
				this.topShift = 0;
			},
			keepAddedRows(rows) {
				if (Object.keys(this.addedRows).length === 0) {
					return [];
				}
				const fresh = new Map(rows.map(row => [String(row.id), row]));
				return this.rows.filter(row => Boolean(this.addedRows[String(row.id)]) && !this.rowNodes[String(row.id)]).map(row => fresh.get(String(row.id)) ?? row);
			},
			clearAdded() {
				this.addedRows = ui_vue3.markRaw({});
			},
			addTopRow(row, outside) {
				this.rows = keepAsIs([row, ...this.rows.filter(item => String(item.id) !== String(row.id))]);
				this.markAdded(row.id, outside);
				if (!outside) {
					this.totalCount += 1;
				}
			},
			addNodeRow(nodeKey, row, outside, counted = false) {
				const node = this.nodes[nodeKey];
				if (!node) {
					return;
				}
				const id = String(row.id);
				const ids = [row.id, ...node.ids.filter(item => String(item) !== id)];
				const isNew = ids.length > node.ids.length;
				this.rows = keepAsIs([...this.rows.filter(item => String(item.id) !== id), row]);
				const total = node.total + (isNew && !outside && !counted ? 1 : 0);
				this.nodes = ui_vue3.markRaw({
					...this.nodes,
					[nodeKey]: {
						...node,
						ids,
						total
					}
				});
				this.rowNodes = ui_vue3.markRaw({
					...this.rowNodes,
					[id]: nodeKey
				});
				this.markAdded(row.id, outside);
			},
			markAdded(rowId, outside) {
				this.addedRows = ui_vue3.markRaw({
					...this.addedRows,
					[String(rowId)]: {
						outside
					}
				});
				this.highlightRow(rowId);
			},
			dismissAdded(rowId) {
				const id = String(rowId);
				const added = this.addedRows[id];
				if (!added) {
					return;
				}
				const {
					[id]: dismissed,
					...rest
				} = this.addedRows;
				this.addedRows = ui_vue3.markRaw(rest);
				const nodeKey = this.rowNodes[id];
				if (nodeKey && this.nodes[nodeKey]) {
					const node = this.nodes[nodeKey];
					const ids = node.ids.filter(item => String(item) !== id);
					const total = node.total - (added.outside ? 0 : 1);
					this.nodes = ui_vue3.markRaw({
						...this.nodes,
						[nodeKey]: {
							...node,
							ids,
							total
						}
					});
					const {
						[id]: place,
						...rowNodes
					} = this.rowNodes;
					this.rowNodes = ui_vue3.markRaw(rowNodes);
				}
				this.rows = keepAsIs(this.rows.filter(row => String(row.id) !== id));
				this.selectedIds = this.selectedIds.filter(item => String(item) !== id);
			},
			changeGroupCount(groupKey, delta) {
				this.groups = keepAsIs(this.groups.map(group => {
					return group.key === groupKey ? {
						...group,
						count: Math.max(0, group.count + delta)
					} : group;
				}));
				this.totalCount = Math.max(0, this.totalCount + delta);
			},
			changeChildCount(rowId, delta) {
				this.rows = keepAsIs(this.rows.map(row => {
					return String(row.id) === String(rowId) ? {
						...row,
						childCount: Math.max(0, (row.childCount ?? 0) + delta)
					} : row;
				}));
			},
			highlightGroup(groupKey) {
				const others = this.highlightedGroupKeys.filter(key => key !== groupKey);
				this.highlightedGroupKeys = [...others, groupKey];
			},
			forgetGroupHighlight(groupKey) {
				this.highlightedGroupKeys = this.highlightedGroupKeys.filter(key => key !== groupKey);
			},
			reveal(rowId) {
				this.revealRowId = rowId;
			},
			revealGroup(groupKey, options = {}) {
				this.groupReveal = {
					align: 'top',
					smooth: false,
					focus: false,
					highlight: false,
					...options,
					key: groupKey
				};
			},
			forgetGroupReveal() {
				this.groupReveal = null;
			},
			setComposer(composer) {
				this.composer = composer;
			},
			appendRows(rows, totalCount) {
				const known = new Set(this.rows.map(row => row.id));
				this.rows = keepAsIs([...this.rows, ...rows.filter(row => !known.has(row.id))]);
				this.totalCount = totalCount;
			},
			keepChildRows(rows) {
				if (Object.keys(this.nodes).length === 0 || this.grouping !== null) {
					return [];
				}
				const nodes = {};
				const rowNodes = {};
				const kept = [];
				const rowsById = new Map(this.rows.map(row => [String(row.id), row]));
				const keep = parents => {
					parents.forEach(parent => {
						const nodeKey = getRowNodeKey(parent.id);
						const node = this.nodes[nodeKey];
						if (!node) {
							return;
						}
						nodes[nodeKey] = node;
						const children = node.ids.map(id => rowsById.get(String(id))).filter(row => row !== undefined);
						children.forEach(child => {
							rowNodes[String(child.id)] = nodeKey;
						});
						kept.push(...children);
						keep(children);
					});
				};
				keep(rows);
				this.nodes = ui_vue3.markRaw(nodes);
				this.rowNodes = ui_vue3.markRaw(rowNodes);
				return kept;
			},
			removeRow(rowId) {
				const counted = this.addedRows[String(rowId)]?.outside !== true;
				if (this.addedRows[String(rowId)]) {
					const {
						[String(rowId)]: removed,
						...rest
					} = this.addedRows;
					this.addedRows = ui_vue3.markRaw(rest);
				}
				const nodeKey = this.rowNodes[String(rowId)];
				this.rows = keepAsIs(this.rows.filter(row => row.id !== rowId));
				this.selectedIds = this.selectedIds.filter(id => id !== rowId);
				if (nodeKey) {
					const node = this.nodes[nodeKey];
					const ids = node.ids.filter(id => String(id) !== String(rowId));
					const total = counted ? Math.max(0, node.total - 1) : node.total;
					this.nodes = ui_vue3.markRaw({
						...this.nodes,
						[nodeKey]: {
							...node,
							ids,
							total
						}
					});
					if (counted) {
						this.groups = keepAsIs(this.groups.map(group => {
							return getGroupNodeKey(group.key) === nodeKey ? {
								...group,
								count: Math.max(0, group.count - 1)
							} : group;
						}));
					}
				}
				if (counted) {
					this.totalCount = Math.max(0, this.totalCount - 1);
				}
			},
			setGrouping(grouping) {
				if (this.grouping?.columnId !== grouping?.columnId) {
					this.collapsedGroupKeys = [];
				}
				this.grouping = grouping;
				this.clearStructure();
				this.rows = keepAsIs([]);
				this.totalCount = 0;
				this.clearSelection();
			},
			setTree(isTree) {
				this.isTree = isTree;
				this.expandedRowIds = [];
				this.clearStructure();
			},
			clearStructure() {
				const nodeRows = new Set(Object.keys(this.rowNodes));
				if (nodeRows.size > 0) {
					this.rows = keepAsIs(this.rows.filter(row => !nodeRows.has(String(row.id))));
				}
				this.groups = keepAsIs([]);
				this.hasMoreGroups = false;
				this.selectedGroupKeys = [];
				this.nodes = ui_vue3.markRaw({});
				this.rowNodes = ui_vue3.markRaw({});
				this.cascadeGroupKeys = [];
				this.structureVersion++;
			},
			updateGroups(groups, totalCount, hasMore) {
				const keys = new Set(groups.map(group => getGroupNodeKey(group.key)));
				const gone = Object.keys(this.nodes).filter(nodeKey => {
					return nodeKey.startsWith('g:') && !keys.has(nodeKey);
				});
				if (gone.length > 0) {
					const goneSet = new Set(gone);
					const rowNodes = {
						...this.rowNodes
					};
					const nodes = {
						...this.nodes
					};
					const goneRows = new Set();
					for (const [rowId, nodeKey] of Object.entries(rowNodes)) {
						if (goneSet.has(nodeKey)) {
							goneRows.add(rowId);
							delete rowNodes[rowId];
						}
					}
					gone.forEach(nodeKey => {
						delete nodes[nodeKey];
					});
					this.rows = keepAsIs(this.rows.filter(row => !goneRows.has(String(row.id))));
					this.nodes = ui_vue3.markRaw(nodes);
					this.rowNodes = ui_vue3.markRaw(rowNodes);
				}
				const present = new Set(groups.map(group => group.key));
				this.selectedGroupKeys = this.selectedGroupKeys.filter(key => present.has(key));
				this.groups = keepAsIs([...groups]);
				this.hasMoreGroups = hasMore;
				this.totalCount = totalCount;
			},
			setGroups(groups, totalCount, hasMore, append = false) {
				if (append) {
					const known = new Set(this.groups.map(group => group.key));
					const added = groups.filter(group => !known.has(group.key));
					this.groups = keepAsIs([...this.groups, ...added]);
				} else {
					this.clearStructure();
					this.rows = keepAsIs([]);
					this.groups = keepAsIs([...groups]);
				}
				this.hasMoreGroups = hasMore;
				this.totalCount = totalCount;
			},
			toggleGroup(groupKey) {
				this.collapsedGroupKeys = this.collapsedGroupKeys.includes(groupKey) ? this.collapsedGroupKeys.filter(key => key !== groupKey) : [...this.collapsedGroupKeys, groupKey];
			},
			setGroupsCollapsed(collapsed) {
				this.collapsedGroupKeys = collapsed ? this.groups.map(group => group.key) : [];
			},
			setCollapsedGroupKeys(keys) {
				this.collapsedGroupKeys = [...keys];
			},
			markCascade(groupKeys) {
				const added = groupKeys.filter(key => !this.cascadeGroupKeys.includes(key));
				if (added.length > 0) {
					this.cascadeGroupKeys = [...this.cascadeGroupKeys, ...added];
				}
			},
			forgetCascade(groupKeys) {
				if (groupKeys.some(key => this.cascadeGroupKeys.includes(key))) {
					this.cascadeGroupKeys = this.cascadeGroupKeys.filter(key => !groupKeys.includes(key));
				}
			},
			toggleRowExpanded(rowId) {
				this.expandedRowIds = this.isRowExpanded(rowId) ? this.expandedRowIds.filter(id => String(id) !== String(rowId)) : [...this.expandedRowIds, rowId];
			},
			setNodeStatus(nodeKey, status, total = null) {
				const node = this.nodes[nodeKey] ?? {
					ids: [],
					total: 0,
					loadedPages: 0,
					status
				};
				this.nodes = ui_vue3.markRaw({
					...this.nodes,
					[nodeKey]: {
						...node,
						status,
						total: total ?? node.total
					}
				});
			},
			setNodeRows(nodeKey, rows, total, page, kept = []) {
				const previous = this.nodes[nodeKey];
				const keptSet = new Set(kept.map(String));
				const isKept = id => Boolean(this.addedRows[String(id)]) || keptSet.has(String(id));
				const addedHere = page === 1 && previous ? previous.ids.filter(isKept) : [];
				const addedSet = new Set(addedHere.map(String));
				const incoming = new Set(rows.map(row => String(row.id)));
				const shown = page === 1 && previous ? previous.ids.map(String) : [];
				const dropped = new Set(shown.filter(id => !addedSet.has(id)));
				const before = previous?.ids ?? [];
				const stay = page === 1 ? addedHere : before.filter(id => !incoming.has(String(id)));
				const fresh = rows.map(row => row.id).filter(id => !addedSet.has(String(id)));
				const ids = [...stay, ...fresh];
				const rowNodes = {
					...this.rowNodes
				};
				const nodes = {
					...this.nodes
				};
				for (const row of rows) {
					const other = rowNodes[String(row.id)];
					if (other && other !== nodeKey && nodes[other]) {
						nodes[other] = {
							...nodes[other],
							ids: nodes[other].ids.filter(id => String(id) !== String(row.id))
						};
					}
					rowNodes[String(row.id)] = nodeKey;
					dropped.delete(String(row.id));
				}
				for (const id of dropped) {
					delete rowNodes[id];
				}
				nodes[nodeKey] = {
					ids,
					total,
					loadedPages: page,
					status: NodeStatus.Idle
				};
				const rest = this.rows.filter(row => {
					return !incoming.has(String(row.id)) && !dropped.has(String(row.id));
				});
				this.rows = keepAsIs([...rest, ...rows]);
				this.nodes = ui_vue3.markRaw(nodes);
				this.rowNodes = ui_vue3.markRaw(rowNodes);
			},
			setNodePages(nodeKey, loadedPages) {
				const node = this.nodes[nodeKey];
				if (node) {
					this.nodes = ui_vue3.markRaw({
						...this.nodes,
						[nodeKey]: {
							...node,
							loadedPages
						}
					});
				}
			},
			toggleGroupSelected(groupKey) {
				if (this.isAllSelected) {
					this.isAllSelected = false;
					this.selectedGroupKeys = this.groups.map(group => group.key);
				}
				const nodeKey = getGroupNodeKey(groupKey);
				const ofGroup = new Set((this.nodes[nodeKey]?.ids ?? []).map(String));
				this.selectedIds = this.selectedIds.filter(id => !ofGroup.has(String(id)));
				this.selectedGroupKeys = this.selectedGroupKeys.includes(groupKey) ? this.selectedGroupKeys.filter(key => key !== groupKey) : [...this.selectedGroupKeys, groupKey];
			},
			prependRow(row) {
				this.rows = keepAsIs([row, ...this.rows.filter(item => item.id !== row.id)]);
				this.totalCount += 1;
				this.highlightedIds = [...this.highlightedIds, row.id];
			},
			setCellValue(rowId, columnId, value) {
				this.rows = keepAsIs(this.rows.map(row => {
					return row.id === rowId ? {
						...row,
						values: {
							...row.values,
							[columnId]: value
						}
					} : row;
				}));
			},
			setCellActions(rowId, columnId, actions) {
				this.rows = keepAsIs(this.rows.map(row => {
					return row.id === rowId ? {
						...row,
						actions: {
							...row.actions,
							[columnId]: actions
						}
					} : row;
				}));
			},
			replaceRow(saved) {
				this.rows = keepAsIs(this.rows.map(row => {
					if (row.id !== saved.id) {
						return row;
					}
					return saved.childCount === undefined && row.childCount !== undefined ? {
						...saved,
						childCount: row.childCount
					} : saved;
				}));
			},
			applyRowMove(slot) {
				const ids = (slot.move.ids ?? [slot.move.id]).map(String);
				if (!this.rows.some(item => String(item.id) === String(slot.move.id))) {
					return null;
				}
				const block = new Set(ids);
				const others = this.getListIds(slot.nodeKey).filter(item => !block.has(String(item)));
				const anchor = others[slot.index] ?? null;
				const snapshots = [];
				ids.forEach(id => {
					const row = this.rows.find(item => String(item.id) === id);
					if (row) {
						snapshots.push(this.moveRowBefore(row, slot, anchor));
					}
				});
				return snapshots;
			},
			moveRowBefore(row, slot, anchor) {
				const id = String(row.id);
				const from = this.rowNodes[id] ?? null;
				const siblings = this.getListIds(from);
				const fromIndex = siblings.findIndex(item => String(item) === id);
				const group = slot.move.group;
				const changesGroup = Boolean(group) && from !== slot.nodeKey;
				const values = group && changesGroup ? {
					...row.values,
					[group.columnId]: group.value
				} : row.values;
				const list = this.getListIds(slot.nodeKey).filter(item => String(item) !== id);
				const place = anchor === null ? -1 : list.findIndex(item => String(item) === String(anchor));
				const moved = values === row.values ? row : {
					...row,
					values
				};
				this.placeRow(moved, from, slot.nodeKey, place === -1 ? list.length : place);
				return {
					row,
					from,
					fromIndex: Math.max(fromIndex, 0),
					nextId: fromIndex === -1 ? null : siblings[fromIndex + 1] ?? null,
					to: slot.nodeKey,
					groupColumnId: group && changesGroup ? group.columnId : null
				};
			},
			restoreRowMove(snapshots) {
				[...snapshots].reverse().forEach(snapshot => this.restoreOneMove(snapshot));
			},
			restoreOneMove(snapshot) {
				const id = String(snapshot.row.id);
				const current = this.rows.find(item => String(item.id) === id);
				let row = current ?? snapshot.row;
				const columnId = snapshot.groupColumnId;
				if (current && columnId !== null) {
					const values = {
						...current.values
					};
					if (snapshot.row.values[columnId] === undefined) {
						delete values[columnId];
					} else {
						values[columnId] = snapshot.row.values[columnId];
					}
					row = {
						...current,
						values
					};
				}
				const list = this.getListIds(snapshot.from).filter(item => String(item) !== id);
				const next = snapshot.nextId === null ? -1 : list.findIndex(item => String(item) === String(snapshot.nextId));
				const index = next === -1 ? Math.min(snapshot.fromIndex, list.length) : next;
				this.placeRow(row, snapshot.to, snapshot.from, index);
			},
			getListIds(nodeKey) {
				if (nodeKey === null) {
					return this.rows.filter(item => !this.rowNodes[String(item.id)]).map(item => item.id);
				}
				return this.nodes[nodeKey]?.ids ?? [];
			},
			placeRow(row, from, to, index) {
				const id = String(row.id);
				const nodes = {
					...this.nodes
				};
				const rowNodes = {
					...this.rowNodes
				};
				const delta = from === to ? 0 : 1;
				this.moveVersion++;
				if (from !== null && nodes[from]) {
					const node = nodes[from];
					const ids = node.ids.filter(item => String(item) !== id);
					const shift = (node.shift ?? 0) - delta;
					nodes[from] = {
						...node,
						ids,
						total: Math.max(0, node.total - delta),
						shift
					};
				}
				delete rowNodes[id];
				let rows = this.rows.filter(item => String(item.id) !== id);
				if (to === null) {
					const top = rows.filter(item => !rowNodes[String(item.id)]);
					top.splice(index, 0, row);
					rows = [...top, ...rows.filter(item => Boolean(rowNodes[String(item.id)]))];
				} else if (nodes[to]) {
					const ids = nodes[to].ids.filter(item => String(item) !== id);
					ids.splice(index, 0, row.id);
					const shift = (nodes[to].shift ?? 0) + delta;
					nodes[to] = {
						...nodes[to],
						ids,
						total: nodes[to].total + delta,
						shift
					};
					rowNodes[id] = to;
					rows = [...rows, row];
				}
				this.rows = keepAsIs(delta === 0 ? rows : changeChildCounts(rows, from, to));
				this.nodes = ui_vue3.markRaw(nodes);
				this.rowNodes = ui_vue3.markRaw(rowNodes);
				if (delta !== 0) {
					this.groups = keepAsIs(changeGroupCounts(this.groups, from, to));
					this.totalCount += Number(isTopNode(to)) - Number(isTopNode(from));
					this.topShift += Number(to === null) - Number(from === null);
				}
			},
			setDraggingRow(rowId) {
				this.draggingRowId = rowId;
			},
			setDraggingGroup(groupKey) {
				this.draggingGroupKey = groupKey;
			},
			setMovingRow(rowId) {
				this.movingRowId = rowId;
			},
			setMovingGroup(groupKey) {
				this.movingGroupKey = groupKey;
			},
			applyGroupMove(move) {
				const keys = this.groups.map(group => group.key);
				const isKnown = key => key === null || keys.includes(key);
				if (this.grouping?.columnId !== move.columnId || !keys.includes(move.key) || !isKnown(move.targetKey)) {
					return null;
				}
				const moved = this.groups.find(group => group.key === move.key);
				const groups = this.groups.filter(group => group.key !== move.key);
				let index = 0;
				if (move.targetKey !== null) {
					index = groups.findIndex(group => group.key === move.targetKey);
					index += move.position === 'after' ? 1 : 0;
				}
				groups.splice(index, 0, moved);
				this.groups = keepAsIs(groups);
				this.moveVersion++;
				return keys;
			},
			restoreGroupMove(keys) {
				const place = group => {
					const index = keys.indexOf(group.key);
					return index === -1 ? keys.length : index;
				};
				const groups = [...this.groups].sort((one, other) => place(one) - place(other));
				this.groups = keepAsIs(groups);
				this.moveVersion++;
			},
			updateGroupTotals(groups) {
				const fresh = new Map(groups.map(group => [group.key, group]));
				this.groups = keepAsIs(this.groups.map(group => {
					const update = fresh.get(group.key);
					if (!update) {
						return group;
					}
					const {
						aggregates,
						...rest
					} = group;
					return update.aggregates === undefined ? {
						...rest,
						count: update.count
					} : {
						...rest,
						count: update.count,
						aggregates: update.aggregates
					};
				}));
			},
			startEditing(rowId, columnId, byKeyboard = false) {
				this.editingCell = {
					rowId,
					columnId,
					byKeyboard
				};
			},
			stopEditing(cell = null) {
				if (cell === null || this.editingCell === cell) {
					this.editingCell = null;
				}
			},
			setSaving(rowId, columnId, saving) {
				const key = getCellKey(rowId, columnId);
				const rest = this.savingCells.filter(item => item !== key);
				this.savingCells = saving ? [...rest, key] : rest;
			},
			setRowRefreshing(rowId, refreshing) {
				const id = String(rowId);
				const rest = this.refreshingRowIds.filter(item => item !== id);
				this.refreshingRowIds = refreshing ? [...rest, id] : rest;
			},
			setGroupProgress(progress) {
				this.groupProgress = progress;
			},
			setGroupActionsLock(lock) {
				this.groupActionsLock = lock;
			},
			stopGroupAction() {
				if (this.groupProgress) {
					this.groupProgress = {
						...this.groupProgress,
						stopped: true
					};
				}
			},
			setFilterValues(values, isFiltered) {
				this.filterValues = values;
				this.isFiltered = isFiltered;
			},
			setEmptyState(emptyState) {
				this.emptyState = ui_vue3.markRaw(emptyState);
			},
			highlightRow(rowId) {
				this.highlightedIds = [...this.highlightedIds.filter(id => id !== rowId), rowId];
			},
			forgetHighlight(rowId) {
				this.highlightedIds = this.highlightedIds.filter(id => id !== rowId);
			},
			setLoading(loading) {
				this.loading = loading;
			},
			setLoadError(loadError) {
				this.loadError = loadError;
			},
			setSort(sort) {
				this.sort = sort;
			},
			setDefaultSort(sort = null) {
				this.defaultSort = sort;
			},
			setPage(page) {
				this.page = page;
				this.lastLoadedPage = page;
				this.topShift = 0;
			},
			setLastLoadedPage(page) {
				this.lastLoadedPage = page;
				this.topShift = 0;
			},
			setPageSize(pageSize) {
				this.pageSize = pageSize;
			},
			toggleRow(rowId) {
				if (!this.isRowSelectable(rowId)) {
					return;
				}
				if (this.isAllSelected) {
					this.isAllSelected = false;
					this.selectedIds = this.selectableRows.map(row => row.id);
				}
				const nodeKey = this.rowNodes[String(rowId)];
				if (nodeKey && this.selectedGroupNodes.has(nodeKey)) {
					this.selectedGroupKeys = this.selectedGroupKeys.filter(key => {
						return getGroupNodeKey(key) !== nodeKey;
					});
					const ofGroup = (this.nodes[nodeKey]?.ids ?? []).filter(id => this.isRowSelectable(id));
					this.selectedIds = [...new Set([...this.selectedIds, ...ofGroup])];
				}
				this.selectedIds = this.selectedIdSet.has(rowId) ? this.selectedIds.filter(id => id !== rowId) : [...this.selectedIds, rowId];
				this.selectionAnchorId = rowId;
			},
			selectRangeTo(rowId) {
				if (!this.isRowSelectable(rowId)) {
					return;
				}
				const ids = this.bodyEntries.filter(entry => entry.kind === 'row').map(entry => entry.row.id);
				const from = ids.indexOf(this.selectionAnchorId ?? rowId);
				const to = ids.indexOf(rowId);
				if (from === -1 || to === -1) {
					this.toggleRow(rowId);
					return;
				}
				const range = ids.slice(Math.min(from, to), Math.max(from, to) + 1).filter(id => this.isRowSelectable(id));
				this.selectedIds = [...new Set([...this.selectedIds, ...range])];
			},
			setPageSelected(selected) {
				this.isAllSelected = false;
				this.selectedGroupKeys = [];
				this.selectedIds = selected ? this.selectableRows.map(row => row.id) : [];
				this.selectionAnchorId = null;
			},
			selectAll() {
				this.isAllSelected = true;
				this.selectedGroupKeys = [];
			},
			deselectRows(ids) {
				if (ids.length === 0) {
					return;
				}
				if (this.isAllSelected || this.selectedGroupKeys.length > 0) {
					this.clearSelection();
					return;
				}
				const released = new Set(ids.map(id => String(id)));
				this.selectedIds = this.selectedIds.filter(id => !released.has(String(id)));
				if (this.selectionAnchorId !== null && released.has(String(this.selectionAnchorId))) {
					this.selectionAnchorId = null;
				}
			},
			keepLoadedSelection(groupKeys) {
				if (this.isAllSelected) {
					if (this.totalCount === 0) {
						this.clearSelection();
					}
					return;
				}
				const loaded = new Set(this.rows.map(row => String(row.id)));
				const groups = new Set(this.groups.map(group => group.key));
				this.selectedIds = this.selectedIds.filter(id => loaded.has(String(id)));
				this.selectedGroupKeys = groupKeys.filter(key => groups.has(key));
				if (this.selectionAnchorId !== null && !loaded.has(String(this.selectionAnchorId))) {
					this.selectionAnchorId = null;
				}
			},
			clearSelection() {
				this.isAllSelected = false;
				this.selectedGroupKeys = [];
				this.selectedIds = [];
				this.selectionAnchorId = null;
			},
			setColumnWidth(columnId, width) {
				this.columnWidths = {
					...this.columnWidths,
					[columnId]: clampColumnWidth(width, ColumnWidth.Min)
				};
			},
			setHiddenColumnIds(columnIds) {
				this.hiddenColumnIds = columnIds.filter(id => !this.lockedColumnIds.includes(id));
			},
			setColumnsLoading(columnIds, loading) {
				const rest = this.loadingColumnIds.filter(id => !columnIds.includes(id));
				this.loadingColumnIds = loading ? [...rest, ...columnIds] : rest;
			},
			setVisiblePage(page) {
				this.visiblePage = page;
			},
			toggleColumnVisibility(columnId) {
				if (this.lockedColumnIds.includes(columnId)) {
					return;
				}
				this.hiddenColumnIds = this.hiddenColumnIds.includes(columnId) ? this.hiddenColumnIds.filter(id => id !== columnId) : [...this.hiddenColumnIds, columnId];
			},
			setColumnLines(columnId, lines, wrap) {
				this.columns = keepAsIs(this.columns.map(column => {
					if (column.id !== columnId) {
						return column;
					}
					return {
						...column,
						defaultLines: column.defaultLines ?? getColumnLines(column),
						lines,
						wrap
					};
				}));
			},
			moveColumn(columnId, targetId) {
				const from = this.columns.findIndex(column => column.id === columnId);
				const to = this.columns.findIndex(column => column.id === targetId);
				const isSamePart = this.pinnedColumnIds.includes(columnId) === this.pinnedColumnIds.includes(targetId);
				if (from === -1 || to === -1 || from === to || !isSamePart) {
					return;
				}
				const columns = [...this.columns];
				const [column] = columns.splice(from, 1);
				columns.splice(to, 0, column);
				this.columns = keepAsIs(columns);
			},
			setColumnPinned(columnId, pinned) {
				const rest = this.pinnedColumnIds.filter(id => id !== columnId);
				this.pinnedColumnIds = pinned ? [...rest, columnId] : rest;
			},
			setLayout(layout) {
				this.layout = layout;
			},
			setDensity(density) {
				this.density = density;
			},
			setActionPanelPosition(position) {
				this.actionPanelPosition = position;
			},
			setPaginationMode(mode) {
				this.paginationMode = mode;
			}
		}
	});
	function useGridStore(pinia = null) {
		return useStore(pinia ?? (ui_vue3.hasInjectionContext() ? ui_vue3.inject(GRID_PINIA_KEY, null) : null) ?? undefined);
	}

	function parseUrl(url, base) {
		try {
			return new URL(url, base);
		} catch {
			return null;
		}
	}
	function getLinkTarget(url, base) {
		if (url.startsWith('#')) {
			return 'browser';
		}
		const target = parseUrl(url, base);
		if (!target || target.protocol !== 'http:' && target.protocol !== 'https:') {
			return 'browser';
		}
		return target.origin === new URL(base).origin ? 'slider' : 'tab';
	}
	function openCellLink(context, event, link) {
		if (context.linkClick(link)) {
			event?.preventDefault();
			return;
		}
		if (event && (event.ctrlKey || event.metaKey || event.shiftKey)) {
			return;
		}
		const target = getLinkTarget(link.url, window.location.href);
		if (target === 'tab') {
			event?.preventDefault();
			window.open(link.url, '_blank', 'noopener');
			return;
		}
		const sidePanel = target === 'slider' ? main_core.Reflection.getClass('BX.SidePanel.Instance') : null;
		if (event && !sidePanel) {
			return;
		}
		event?.preventDefault();
		if (sidePanel) {
			sidePanel.open(link.url);
		} else if (!/^\s*javascript:/i.test(link.url)) {
			window.location.assign(link.url);
		}
	}

	function pressCellButton(context, grid, press) {
		const {
			rowId,
			column,
			button,
			anchor,
			event = null
		} = press;
		if (button.url) {
			openCellLink(context, event, {
				rowId,
				column,
				url: button.url
			});
			return;
		}
		const row = grid.rows.find(item => item.id === rowId);
		if (!row) {
			return;
		}
		context.cellButton({
			row,
			column,
			button,
			buttonId: button.id ?? press.buttonId ?? button.text,
			anchor,
			refresh: () => context.refreshRow(rowId)
		});
	}
	function useCellHost() {
		const context = ui_vue3.inject(GRID_CONTEXT_KEY);
		const grid = useGridStore();
		return {
			pressButton: press => pressCellButton(context, grid, press),
			refreshRow: rowId => context.refreshRow(rowId)
		};
	}

	const SHOWN_BUTTONS = 2;
	const BUTTON_CLASS$1 = 'ui-btn --air ui-btn-no-caps ui-btn-sm';
	const isButton = button => {
		return main_core.Type.isPlainObject(button) && main_core.Type.isStringFilled(button.text);
	};
	function getButtons(value) {
		return main_core.Type.isArray(value) ? value.filter(button => isButton(button)) : [];
	}
	function getButtonLayout(buttons) {
		if (buttons.length <= SHOWN_BUTTONS) {
			return {
				shown: buttons,
				rest: []
			};
		}
		return {
			shown: buttons.slice(0, SHOWN_BUTTONS),
			rest: buttons.slice(SHOWN_BUTTONS)
		};
	}
	function getButtonStyleClass(button) {
		return button.style === 'filled' ? '--style-filled' : '--style-outline';
	}
	function getButtonId(button, index) {
		return button.id ?? String(index);
	}
	const ButtonsCell = ui_vue3.defineComponent({
		name: 'UiDataGridButtonsCell',
		components: {
			BMenu: ui_system_menu_vue.BMenu
		},
		directives: {
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: cellProps,
		setup() {
			return {
				grid: useGridStore(),
				hint,
				BUTTON_CLASS: BUTTON_CLASS$1
			};
		},
		data() {
			return {
				menuOptions: null
			};
		},
		computed: {
			layout() {
				return getButtonLayout(getButtons(this.value));
			},
			moreTitle() {
				return main_core.Loc.getMessage('UI_DATA_GRID_BUTTONS_MORE') ?? '';
			}
		},
		methods: {
			buttonClass(button) {
				return `${BUTTON_CLASS$1} ${getButtonStyleClass(button)}`;
			},
			press(button, index, anchor, event) {
				pressCellButton(this.context, this.grid, {
					rowId: this.rowId,
					column: this.column,
					button,
					buttonId: getButtonId(button, index),
					anchor,
					event
				});
			},
			handleClick(event, button, index) {
				this.press(button, index, event.currentTarget, event);
			},
			openMenu(event) {
				if (this.menuOptions) {
					return;
				}
				const anchor = event.currentTarget;
				const offset = this.layout.shown.length;
				this.menuOptions = {
					bindElement: anchor,
					items: this.layout.rest.map((button, index) => ({
						id: `ui-data-grid-buttons-menu-${this.rowId}-${this.column.id}-${offset + index}`,
						title: button.text,
						onClick: () => this.press(button, offset + index, anchor, null)
					}))
				};
			},
			handleMenuClose() {
				this.menuOptions = null;
				releaseMenuFocus(this.$refs.more);
			}
		},
		template: `
		<div
			v-if="layout.shown.length > 0"
			class="ui-data-grid-buttons-cell ui-data-grid__icon-button"
			:data-testid="'ui-data-grid-buttons-' + rowId + '-' + column.id"
		>
			<component
				:is="button.url ? 'a' : 'button'"
				v-for="(button, index) in layout.shown"
				:key="index"
				:type="button.url ? null : 'button'"
				:href="button.url || null"
				:class="buttonClass(button)"
				:data-testid="'ui-data-grid-buttons-item-' + rowId + '-' + column.id + '-' + index"
				@click="handleClick($event, button, index)"
			><span class="ui-btn-text"><span class="ui-btn-text-inner">{{ button.text }}</span></span></component>
			<BMenu v-if="menuOptions" :options="menuOptions" @close="handleMenuClose"/>
			<button
				v-if="layout.rest.length > 0"
				ref="more"
				v-hint="hint(moreTitle)"
				type="button"
				:class="BUTTON_CLASS"
				class="--style-outline ui-btn-collapsed --with-icon"
				:aria-label="moreTitle || null"
				aria-haspopup="menu"
				aria-expanded="false"
				data-ui-tooltip=""
				:data-testid="'ui-data-grid-buttons-more-' + rowId + '-' + column.id"
				@click="openMenu"
			><span class="ui-icon-set --more-m"/></button>
		</div>
	`
	});

	const HOUR = 3600;
	const DAY = 86400;
	const SOON_DAYS = 3;
	function getCultureFormats() {
		return {
			date: main_date.DateTimeFormat.getFormat('MEDIUM_DATE_FORMAT') ?? main_date.DateTimeFormat.getFormat('FORMAT_DATE') ?? '',
			time: main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT') ?? 'H:i'
		};
	}
	function getTimeZones() {
		if (!main_core.Loc.hasMessage('SERVER_TZ_OFFSET')) {
			return null;
		}
		return {
			server: Number(main_core.Loc.getMessage('SERVER_TZ_OFFSET')) || 0,
			user: main_core.Loc.hasMessage('USER_TZ_OFFSET') ? Number(main_core.Loc.getMessage('USER_TZ_OFFSET')) || 0 : 0
		};
	}
	function floorDay(seconds) {
		return Math.floor(seconds / DAY) * DAY;
	}
	function toWallClock(seconds, withTime, zones = getTimeZones()) {
		if (zones === null) {
			const local = seconds - new Date(seconds * 1000).getTimezoneOffset() * 60;
			return withTime ? local : floorDay(local);
		}
		if (withTime) {
			return seconds + zones.server + zones.user;
		}
		return floorDay(seconds + zones.server + HOUR);
	}
	function fromWallClock(wall, withTime, zones = getTimeZones()) {
		const clock = withTime ? wall : floorDay(wall) + DAY / 2;
		if (zones === null) {
			const date = new Date(clock * 1000);
			return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()).getTime() / 1000;
		}
		return clock - zones.server - (withTime ? zones.user : 0);
	}
	function formatDate(seconds, withTime, formats = getCultureFormats(), zones = getTimeZones()) {
		const wall = toWallClock(seconds, withTime, zones);
		const date = main_date.DateTimeFormat.format(formats.date, wall, null, true);
		return withTime ? joinDateTime(date, main_date.DateTimeFormat.format(formats.time, wall, null, true)) : date;
	}
	function formatDueDate(seconds, withTime, formats = getCultureFormats(), zones = getTimeZones()) {
		const wall = toWallClock(seconds, withTime, zones);
		const day = main_date.DateTimeFormat.format([['tomorrow', 'tomorrow'], ['today', 'today'], ['yesterday', 'yesterday'], ['', formats.date]], wall, toWallClock(Date.now() / 1000, true, zones), true);
		const text = day.charAt(0).toLocaleUpperCase() + day.slice(1);
		return withTime ? joinDateTime(text, main_date.DateTimeFormat.format(formats.time, wall, null, true)) : text;
	}
	function getDeadlineState(seconds, withTime, zones = getTimeZones(), now = Date.now() / 1000) {
		if (withTime && seconds < now) {
			return 'overdue';
		}
		const today = floorDay(toWallClock(now, true, zones));
		const days = Math.round((floorDay(toWallClock(seconds, withTime, zones)) - today) / DAY);
		if (days < 0) {
			return 'overdue';
		}
		if (days === 0) {
			return 'today';
		}
		return days <= SOON_DAYS ? 'soon' : 'none';
	}
	function joinDateTime(date, time) {
		return main_core.Loc.getMessage('UI_DATA_GRID_DATE_TIME', {
			'#DATE#': date,
			'#TIME#': time
		}) ?? `${date} ${time}`;
	}

	const TEXT_PARTS = '.ui-chip-text, .ui-btn-text-inner';
	class OverflowHint {
		extra = '';
		isOff = false;
		#element;
		constructor(element, extra) {
			this.#element = element;
			this.extra = extra;
		}
		destroy() {
			main_core.Dom.attr(this.#element, 'title', null);
		}
		update() {
			const text = this.#element.textContent?.trim() ?? '';
			const content = this.isOff ? '' : [this.#isTruncated() ? text : '', this.extra].filter(Boolean).join('\n');
			main_core.Dom.attr(this.#element, 'title', content || null);
		}
		#isTruncated() {
			const element = this.#element.querySelector(TEXT_PARTS) ?? this.#element;
			return element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1;
		}
	}
	const hints = new WeakMap();
	let isListening = false;
	let pointed = null;
	function findHinted(target) {
		let node = target instanceof Element ? target : null;
		while (node) {
			if (hints.has(node)) {
				return node;
			}
			node = node.parentElement;
		}
		return null;
	}
	const handlePointerOver = event => {
		const element = findHinted(event.target);
		if (element !== pointed) {
			pointed = element;
			if (element) {
				hints.get(element)?.update();
			}
		}
	};
	const handleFocusIn = event => {
		const element = findHinted(event.target);
		if (element) {
			hints.get(element)?.update();
		}
	};
	function listen() {
		if (!isListening) {
			isListening = true;
			main_core.Event.bind(document, 'pointerover', handlePointerOver, {
				capture: true,
				passive: true
			});
			main_core.Event.bind(document, 'focusin', handleFocusIn, {
				capture: true
			});
		}
	}
	const vOverflowHint = {
		mounted(element, binding) {
			listen();
			const overflowHint = new OverflowHint(element, binding.value || '');
			overflowHint.isOff = binding.value === false;
			hints.set(element, overflowHint);
		},
		updated(element, binding) {
			const overflowHint = hints.get(element);
			if (overflowHint) {
				overflowHint.extra = binding.value || '';
				overflowHint.isOff = binding.value === false;
				if (element.hasAttribute('title')) {
					overflowHint.update();
				}
			}
		},
		beforeUnmount(element) {
			hints.get(element)?.destroy();
			hints.delete(element);
			if (pointed === element) {
				pointed = null;
			}
		}
	};

	const DESIGN_BY_STATE = {
		overdue: ui_system_chip_vue.ChipDesign.TintedAlert,
		today: ui_system_chip_vue.ChipDesign.TintedWarning,
		soon: ui_system_chip_vue.ChipDesign.OutlineAccent,
		none: ui_system_chip_vue.ChipDesign.OutlineNoAccent,
		done: ui_system_chip_vue.ChipDesign.OutlineNoAccent
	};
	const DESIGN_BY_STYLE$1 = {
		tinted: ui_system_chip_vue.ChipDesign.Tinted,
		tintedSuccess: ui_system_chip_vue.ChipDesign.TintedSuccess,
		tintedWarning: ui_system_chip_vue.ChipDesign.TintedWarning,
		tintedAlert: ui_system_chip_vue.ChipDesign.TintedAlert,
		tintedNoAccent: ui_system_chip_vue.ChipDesign.TintedNoAccent
	};
	const SIZES = {
		xs: ui_system_chip_vue.ChipSize.Xs,
		s: ui_system_chip_vue.ChipSize.Sm
	};
	const DeadlineCell = ui_vue3.defineComponent({
		name: 'UiDataGridDeadlineCell',
		components: {
			Chip: ui_system_chip_vue.Chip
		},
		directives: {
			'overflow-hint': vOverflowHint
		},
		props: cellProps,
		computed: {
			deadline() {
				return main_core.Type.isPlainObject(this.value) ? this.value : null;
			},
			sourceDesign() {
				const style = this.deadline?.style;
				return style ? DESIGN_BY_STYLE$1[style] ?? null : null;
			},
			text() {
				const text = this.deadline?.text;
				if (main_core.Type.isStringFilled(text)) {
					return text;
				}
				const seconds = this.deadline?.value;
				if (!main_core.Type.isNumber(seconds)) {
					return '';
				}
				return formatDueDate(seconds, this.deadline?.withTime ?? this.column.view === 'datetime');
			},
			design() {
				return this.sourceDesign ?? DESIGN_BY_STATE[this.deadline?.state ?? 'none'] ?? ui_system_chip_vue.ChipDesign.OutlineNoAccent;
			},
			icon() {
				return this.sourceDesign === null && this.deadline?.state === 'done' ? ui_iconSet_api_core.Outline.CHECK_M : null;
			},
			size() {
				return SIZES[this.deadline?.size ?? 'xs'] ?? ui_system_chip_vue.ChipSize.Xs;
			}
		},
		template: `
		<Chip
			v-if="text"
			v-overflow-hint
			:text="text"
			:design="design"
			:icon="icon"
			:size="size"
			:data-testid="'ui-data-grid-deadline-' + rowId"
			:data-state="deadline.state"
			rounded
		/>
	`
	});

	const VIEWER_TYPES = {
		image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif'],
		video: ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v', 'ogv'],
		audio: ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'flac', 'aac'],
		document: ['pdf'],
		plainText: ['txt', 'log', 'csv']
	};
	const TYPE_BY_EXTENSION = new Map(Object.entries(VIEWER_TYPES).flatMap(([type, extensions]) => {
		return extensions.map(extension => [extension, type]);
	}));
	function getExtension(name) {
		const dot = name.lastIndexOf('.');
		return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
	}
	function getViewerType(name) {
		return TYPE_BY_EXTENSION.get(getExtension(name)) ?? 'unknown';
	}
	function getViewerAttributes(file, groupBy) {
		const attributes = {};
		const fromServer = Object.entries(file.viewer ?? {}).filter(([name]) => name.startsWith('data-'));
		if (fromServer.length > 0) {
			fromServer.forEach(([name, value]) => {
				attributes[name] = value;
			});
		} else if (file.url) {
			attributes['data-viewer'] = '';
			attributes['data-viewer-type'] = getViewerType(file.name);
			attributes['data-src'] = file.url;
			attributes['data-title'] = file.name;
			if (file.previewUrl) {
				attributes['data-viewer-preview'] = file.previewUrl;
			}
		} else {
			return attributes;
		}
		attributes['data-viewer-group-by'] = groupBy;
		return attributes;
	}

	const PENDING_DELAY = 150;
	function start(starter) {
		try {
			return Promise.resolve(starter());
		} catch (error) {
			return Promise.reject(error);
		}
	}
	function createPendingTracker(show, delay = PENDING_DELAY) {
		const waits = new Map();
		const finish = (key, wait) => {
			if (waits.get(key) !== wait) {
				return;
			}
			waits.delete(key);
			if (wait.timer === null) {
				show(key, false);
			} else {
				clearTimeout(wait.timer);
			}
		};
		return {
			isPending: key => waits.has(key),
			run: (key, starter) => {
				if (waits.has(key)) {
					return null;
				}
				const promise = start(starter);
				const wait = {
					timer: null
				};
				wait.timer = setTimeout(() => {
					wait.timer = null;
					show(key, true);
				}, delay);
				waits.set(key, wait);
				promise.then(() => finish(key, wait)).catch(() => finish(key, wait));
				return promise;
			},
			stop: () => {
				waits.forEach(wait => {
					if (wait.timer !== null) {
						clearTimeout(wait.timer);
					}
				});
				waits.clear();
			}
		};
	}

	const KNOWN_TYPES = new Set(Object.values(ui_iconSet_api_disk.DiskIconType));
	const ICON_SIZE = 24;
	let lastViewerGroup = 0;
	const typeIcons = new Map();
	function copyTypeIcon(node, type) {
		let drawn = typeIcons.get(type);
		if (!drawn) {
			drawn = document.createElement('span');
			new ui_iconSet_api_disk.DiskIcon({
				type,
				size: ICON_SIZE
			}).renderOnNode(drawn);
			typeIcons.set(type, drawn);
		}
		[...node.attributes].forEach(attribute => node.removeAttribute(attribute.name));
		[...drawn.attributes].forEach(attribute => node.setAttribute(attribute.name, attribute.value));
		main_core.Dom.clean(node);
		[...drawn.childNodes].forEach(child => {
			main_core.Dom.append(child.cloneNode(true), node);
		});
	}
	const FileCell = ui_vue3.defineComponent({
		name: 'UiDataGridFileCell',
		directives: {
			'overflow-hint': vOverflowHint
		},
		props: cellProps,
		setup() {
			lastViewerGroup += 1;
			return {
				holder: {
					icon: null,
					tracker: null
				},
				viewerGroup: `ui-data-grid-files-${lastViewerGroup}`
			};
		},
		data() {
			return {
				isOpening: false
			};
		},
		computed: {
			nameClass() {
				if (isFullTextColumn(this.column)) {
					return '--break-words';
				}
				return this.lines > 1 ? '--break-words --clamp' : '--truncate';
			},
			files() {
				if (main_core.Type.isArray(this.value)) {
					return this.value;
				}
				return main_core.Type.isPlainObject(this.value) ? [this.value] : [];
			},
			file() {
				return this.files[0] ?? null;
			},
			iconType() {
				const extension = String(this.file?.name.split('.').pop() ?? '').toLowerCase();
				return KNOWN_TYPES.has(extension) ? extension : ui_iconSet_api_disk.DiskIconType.file;
			},
			previewUrl() {
				return this.file?.previewUrl ?? '';
			},
			iconKey() {
				return `${this.iconType}|${this.previewUrl}`;
			}
		},
		watch: {
			iconKey: {
				flush: 'post',
				handler() {
					this.renderIcon();
				}
			}
		},
		created() {
			this.holder.tracker = createPendingTracker((key, isShown) => {
				this.isOpening = isShown;
			});
		},
		mounted() {
			this.renderIcon();
		},
		beforeUnmount() {
			this.holder.tracker?.stop();
			this.holder.icon?.destroy();
		},
		methods: {
			viewerAttributes(file) {
				return this.column.viewer ? getViewerAttributes(file, this.viewerGroup) : {};
			},
			handleOpen(event) {
				const isViewed = this.file !== null && Object.keys(this.viewerAttributes(this.file)).length > 0;
				if (!isViewed || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey) {
					return;
				}
				event.preventDefault();
				const node = event.currentTarget;
				this.holder.tracker?.run('viewer', () => main_core.Runtime.loadExtension('ui.viewer'))?.then(() => {
					const viewer = main_core.Reflection.getClass('BX.UI.Viewer.Instance');
					viewer?.openByNode(node);
				}).catch(() => {
					window.open(this.file?.url, '_blank', 'noopener');
				});
			},
			renderIcon() {
				this.holder.icon?.destroy();
				this.holder.icon = null;
				const node = this.$refs.icon;
				if (!node || !this.file) {
					return;
				}
				if (!this.previewUrl) {
					copyTypeIcon(node, this.iconType);
					return;
				}
				main_core.Dom.clean(node);
				this.holder.icon = new ui_iconSet_api_disk.DiskIcon({
					type: this.iconType,
					size: ICON_SIZE,
					previewUrl: this.previewUrl
				});
				this.holder.icon.renderOnNode(node);
			}
		},
		template: `
		<div v-if="file" class="ui-data-grid-file-cell" :data-testid="'ui-data-grid-file-' + rowId">
			<span v-show="!isOpening" ref="icon" class="ui-data-grid-file-cell__icon" aria-hidden="true"/>
			<span
				v-if="isOpening"
				class="ui-data-grid-file-cell__icon ui-btn --air ui-btn-xs ui-btn-collapsed --style-plain-no-accent ui-btn-wait"
				aria-hidden="true"
			/>
			<component
				:is="file.url ? 'a' : 'span'"
				v-overflow-hint
				class="ui-text --sm ui-data-grid-file-cell__name"
				:class="nameClass"
				v-bind="viewerAttributes(file)"
				:href="file.url"
				target="_blank"
				rel="noopener noreferrer"
				:aria-busy="isOpening || null"
				:data-testid="'ui-data-grid-file-name-' + rowId + '-' + column.id"
				@click="handleOpen"
			>{{ file.name }}</component>
			<span v-if="files.length > 1" class="ui-text --xs ui-data-grid-file-cell__meta">+{{ files.length - 1 }}</span>
			<span
				v-for="(rest, index) in files.slice(1)"
				v-show="false"
				:key="index"
				v-bind="viewerAttributes(rest)"
			/>
		</div>
	`
	});

	const MAX_THUMBNAILS = 3;
	const ImageCell = ui_vue3.defineComponent({
		name: 'UiDataGridImageCell',
		props: cellProps,
		computed: {
			images() {
				if (main_core.Type.isArray(this.value)) {
					return this.value;
				}
				return main_core.Type.isPlainObject(this.value) ? [this.value] : [];
			},
			thumbnails() {
				return this.images.slice(0, MAX_THUMBNAILS);
			}
		},
		template: `
		<div v-if="images.length > 0" class="ui-data-grid-image-cell" :data-testid="'ui-data-grid-image-' + rowId">
			<img
				v-for="(image, index) in thumbnails"
				:key="index"
				class="ui-data-grid-image-cell__thumb"
				:src="image.src"
				:alt="image.alt ?? ''"
				loading="lazy"
				decoding="async"
			/>
			<span v-if="images.length > thumbnails.length" class="ui-text --xs ui-data-grid-image-cell__more">
				+{{ images.length - thumbnails.length }}
			</span>
		</div>
	`
	});

	const RING_RADIUS = (13 + 6.63) / 2;
	const RING_WIDTH = 13 - 6.63;
	const GAP_WIDTH = 2;
	const RING = Object.freeze({
		radius: RING_RADIUS,
		width: RING_WIDTH,
		gapWidth: RING_WIDTH + 2 * GAP_WIDTH,
		gap: GAP_WIDTH / (2 * Math.PI * RING_RADIUS) * 100
	});
	const TONES = new Set(['default', 'success', 'warning', 'alert']);
	function getPercentRingLook(value) {
		if (main_core.Type.isNumber(value)) {
			return Number.isFinite(value) ? {
				percent: value,
				tone: 'default'
			} : null;
		}
		if (!main_core.Type.isPlainObject(value) || !main_core.Type.isNumber(value.value) || !Number.isFinite(value.value)) {
			return null;
		}
		return {
			percent: value.value,
			tone: TONES.has(value.style ?? '') ? value.style : 'default'
		};
	}
	function getRingArc(percent) {
		return Math.min(100, Math.max(0, percent));
	}
	const PercentRingCell = ui_vue3.defineComponent({
		name: 'UiDataGridPercentRingCell',
		directives: {
			'overflow-hint': vOverflowHint
		},
		props: cellProps,
		setup() {
			return {
				RING
			};
		},
		computed: {
			look() {
				const value = this.value;
				const isPercent = main_core.Type.isNumber(value) || main_core.Type.isPlainObject(value);
				return getPercentRingLook(isPercent ? value : null);
			},
			arc() {
				return getRingArc(this.look?.percent ?? 0);
			}
		},
		template: `
		<div
			v-if="look"
			class="ui-data-grid-percent-ring-cell"
			:class="'--' + look.tone"
			:data-testid="'ui-data-grid-percent-ring-' + rowId + '-' + column.id"
		>
			<svg class="ui-data-grid-percent-ring-cell__ring" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
				<circle
					class="ui-data-grid-percent-ring-cell__track"
					cx="15"
					cy="15"
					:r="RING.radius"
					:stroke-width="RING.width"
					fill="none"
				/>
				<g v-if="arc > 0" transform="rotate(-90 15 15)">
					<circle
						class="ui-data-grid-percent-ring-cell__gap"
						cx="15"
						cy="15"
						:r="RING.radius"
						:stroke-width="RING.gapWidth"
						:stroke-dasharray="(arc + RING.gap) + ' 100'"
						pathLength="100"
						fill="none"
					/>
					<circle
						class="ui-data-grid-percent-ring-cell__gap"
						cx="15"
						cy="15"
						:r="RING.radius"
						:stroke-width="RING.gapWidth"
						:stroke-dasharray="'0 ' + (100 - RING.gap) + ' ' + RING.gap + ' 0'"
						pathLength="100"
						fill="none"
					/>
					<circle
						class="ui-data-grid-percent-ring-cell__arc"
						cx="15"
						cy="15"
						:r="RING.radius"
						:stroke-width="RING.width"
						:stroke-dasharray="arc + ' 100'"
						pathLength="100"
						fill="none"
					/>
				</g>
			</svg>
			<span
				v-overflow-hint
				class="ui-text --sm --truncate ui-data-grid-percent-ring-cell__text"
			>{{ look.percent }}<span class="ui-data-grid-percent-ring-cell__sign">%</span></span>
		</div>
	`
	});

	const DESIGN_BY_STYLE = {
		default: ui_system_chip_vue.ChipDesign.Tinted,
		success: ui_system_chip_vue.ChipDesign.OutlineSuccess,
		warning: ui_system_chip_vue.ChipDesign.TintedWarning,
		alert: ui_system_chip_vue.ChipDesign.TintedAlert
	};
	const ProgressCell = ui_vue3.defineComponent({
		name: 'UiDataGridProgressCell',
		components: {
			Chip: ui_system_chip_vue.Chip
		},
		directives: {
			'overflow-hint': vOverflowHint
		},
		props: cellProps,
		setup() {
			return {
				ChipSize: ui_system_chip_vue.ChipSize
			};
		},
		computed: {
			progress() {
				if (main_core.Type.isNumber(this.value)) {
					return {
						value: this.value
					};
				}
				return main_core.Type.isPlainObject(this.value) ? this.value : null;
			},
			percent() {
				return Math.min(100, Math.max(0, Math.round(this.progress?.value ?? 0)));
			},
			text() {
				const {
					done,
					total
				} = this.progress ?? {};
				return main_core.Type.isNumber(done) && main_core.Type.isNumber(total) ? `${done}/${total}` : `${this.percent}%`;
			},
			design() {
				return DESIGN_BY_STYLE[this.progress?.style ?? 'default'] ?? ui_system_chip_vue.ChipDesign.Tinted;
			}
		},
		template: `
		<Chip
			v-if="progress"
			v-overflow-hint
			:text="text"
			:design="design"
			:size="ChipSize.Xs"
			:data-testid="'ui-data-grid-progress-' + rowId"
			rounded
		/>
	`
	});

	const isFinal = option => option.semantics === 'success' || option.semantics === 'failure';
	const StageCell = ui_vue3.defineComponent({
		name: 'UiDataGridStageCell',
		directives: {
			'overflow-hint': vOverflowHint,
			hint: vHint
		},
		props: cellProps,
		setup() {
			return {
				hint
			};
		},
		computed: {
			options() {
				return this.column.options ?? [];
			},
			current() {
				const id = main_core.Type.isPlainObject(this.value) ? this.value.id : null;
				return this.options.find(option => option.id === id) ?? null;
			},
			colorStyle() {
				const color = this.current?.color;
				return color && /^#[\da-f]{6}$/i.test(color) ? {
					'--ui-data-grid-stage-color': color
				} : null;
			},
			outcome() {
				return this.current && isFinal(this.current) ? String(this.current.semantics) : 'process';
			},
			segments() {
				const working = this.options.filter(option => !isFinal(option));
				const currentIndex = working.findIndex(option => option.id === this.current?.id);
				const isClosed = this.outcome !== 'process';
				const finals = this.options.filter(option => isFinal(option));
				return [...working.map((option, index) => ({
					key: option.id,
					title: option.text,
					isFilled: isClosed || index <= currentIndex
				})), {
					key: 'final',
					title: isClosed ? String(this.current?.text) : finals.map(option => option.text).join(' / '),
					isFilled: isClosed
				}];
			}
		},
		template: `
		<div
			v-if="current"
			class="ui-data-grid-stage-cell"
			:class="'--' + outcome"
			:style="colorStyle"
			:data-testid="'ui-data-grid-stage-' + rowId"
		>
			<div class="ui-data-grid-stage-cell__bar">
				<span
					v-for="segment in segments"
					:key="segment.key"
					v-hint="hint(segment.title)"
					class="ui-data-grid-stage-cell__segment"
					:class="{ '--filled': segment.isFilled }"
				/>
			</div>
			<span v-overflow-hint class="ui-text --xs --truncate ui-data-grid-stage-cell__title">{{ current.text }}</span>
		</div>
	`
	});

	function notifySaveError(error, fallbackCode = 'UI_DATA_GRID_SAVE_ERROR') {
		const isControllerError = error instanceof main_core.HttpClient.ControllerError && Boolean(error.message);
		const content = isControllerError ? error.message : main_core.Loc.getMessage(fallbackCode) ?? '';
		ui_notification.Center.notify({
			content: main_core.Text.encode(content),
			autoHideDelay: 4000
		});
	}

	let lastRequest = 0;
	const versions = new WeakMap();
	function startRowRequest() {
		lastRequest += 1;
		return lastRequest;
	}
	function markRowVersion(grid, rowId, request) {
		let rows = versions.get(grid);
		if (!rows) {
			rows = new Map();
			versions.set(grid, rows);
		}
		const id = String(rowId);
		rows.set(id, Math.max(rows.get(id) ?? 0, request));
	}
	function isOlderThanRow(grid, rowId, request) {
		return (versions.get(grid)?.get(String(rowId)) ?? 0) > request;
	}

	class RowSaves {
		#queue = Promise.resolve();
		#pending = [];
		#confirmed = null;
		#confirmedRequest = 0;
		#base = new Map();
		isEmpty() {
			return this.#pending.length === 0;
		}
		getPendingColumns() {
			return [...new Set(this.#pending.map(update => update.columnId))];
		}
		isPending(columnId) {
			return this.#pending.some(update => update.columnId === columnId);
		}
		add(update, current, send) {
			if (!this.isPending(update.columnId)) {
				this.#base.set(update.columnId, current);
			}
			const request = this.isEmpty() ? new Promise(resolve => {
				resolve(send());
			}) : this.#queue.then(send);
			this.#pending = [...this.#pending, update];
			this.#queue = request.catch(() => {});
			return request;
		}
		takeSaved(grid, update, saved, request) {
			const others = this.#getOthers(update);
			for (const other of others) {
				this.#base.set(other.columnId, saved.values[other.columnId] ?? null);
			}
			if (isOlderThanRow(grid, update.rowId, request)) {
				this.#confirmed = null;
				if (!others.some(other => other.columnId === update.columnId)) {
					grid.setCellValue(update.rowId, update.columnId, saved.values[update.columnId] ?? null);
				}
				return;
			}
			this.#confirmed = others.length > 0 ? saved : null;
			this.#confirmedRequest = request;
			if (others.length === 0) {
				grid.replaceRow(saved);
				return;
			}
			const current = grid.rows.find(item => item.id === saved.id);
			const kept = {};
			for (const other of others) {
				kept[other.columnId] = current?.values[other.columnId] ?? null;
			}
			grid.replaceRow({
				...saved,
				values: {
					...saved.values,
					...kept
				}
			});
		}
		rollBack(grid, update) {
			const others = this.#getOthers(update);
			if (others.some(other => other.columnId === update.columnId)) {
				return;
			}
			const confirmed = this.#confirmed;
			if (confirmed && others.length === 0 && !isOlderThanRow(grid, update.rowId, this.#confirmedRequest)) {
				grid.replaceRow(confirmed);
				return;
			}
			grid.setCellValue(update.rowId, update.columnId, this.#base.get(update.columnId) ?? null);
		}
		finish(grid, update) {
			this.#pending = this.#getOthers(update);
			if (!this.isPending(update.columnId)) {
				this.#base.delete(update.columnId);
				grid.setSaving(update.rowId, update.columnId, false);
			}
		}
		#getOthers(update) {
			return this.#pending.filter(item => item !== update);
		}
	}
	const rowSaves = new WeakMap();
	function getRowSaves(grid, rowId) {
		let rows = rowSaves.get(grid);
		if (!rows) {
			rows = new Map();
			rowSaves.set(grid, rows);
		}
		let saves = rows.get(rowId);
		if (!saves) {
			saves = new RowSaves();
			rows.set(rowId, saves);
		}
		return saves;
	}
	function getSavingColumns(grid, rowId) {
		return rowSaves.get(grid)?.get(rowId)?.getPendingColumns() ?? [];
	}
	async function updateCell(grid, dataSource, update) {
		const save = dataSource.update?.bind(dataSource);
		const row = grid.rows.find(item => item.id === update.rowId);
		if (!save || !row) {
			return;
		}
		const current = row.values[update.columnId] ?? null;
		if (update.optimistic !== undefined) {
			grid.setCellValue(update.rowId, update.columnId, update.optimistic);
		}
		grid.setSaving(update.rowId, update.columnId, true);
		const saves = getRowSaves(grid, update.rowId);
		const {
			rowId,
			columnId,
			value,
			optimistic
		} = update;
		let sent = 0;
		const request = saves.add(update, current, () => {
			sent = startRowRequest();
			return save(rowId, columnId, value, optimistic);
		});
		try {
			saves.takeSaved(grid, update, await request, sent);
			markRowVersion(grid, rowId, sent);
		} catch (error) {
			saves.rollBack(grid, update);
			throw error;
		} finally {
			saves.finish(grid, update);
			if (saves.isEmpty()) {
				rowSaves.get(grid)?.delete(update.rowId);
			}
		}
	}
	async function saveCell(grid, dataSource, update) {
		try {
			await updateCell(grid, dataSource, update);
		} catch (error) {
			notifySaveError(error);
		}
	}

	function getSwitchLook(value) {
		if (main_core.Type.isBoolean(value)) {
			return {
				on: value,
				text: '',
				caption: ''
			};
		}
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		return {
			on: value.on === true,
			text: main_core.Type.isString(value.text) ? value.text : '',
			caption: main_core.Type.isString(value.caption) ? value.caption : ''
		};
	}
	const SwitchCell = ui_vue3.defineComponent({
		name: 'UiDataGridSwitchCell',
		directives: {
			'overflow-hint': vOverflowHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: cellProps,
		setup() {
			return {
				grid: useGridStore()
			};
		},
		computed: {
			look() {
				const value = this.value;
				return getSwitchLook(main_core.Type.isBoolean(value) || main_core.Type.isPlainObject(value) ? value : null);
			},
			isSaving() {
				return this.grid.isSaving(this.rowId, this.column.id);
			}
		},
		methods: {
			toggle() {
				if (!this.look || this.isSaving) {
					return;
				}
				const on = !this.look.on;
				const value = this.value;
				void saveCell(this.grid, this.context.dataSource, {
					rowId: this.rowId,
					columnId: this.column.id,
					value: on,
					optimistic: main_core.Type.isPlainObject(value) ? {
						...value,
						on
					} : on
				});
			}
		},
		template: `
		<div
			v-if="look"
			class="ui-data-grid-switch-cell"
			:class="{ '--stacked': !look.text && look.caption }"
		>
			<button
				v-if="editable"
				type="button"
				class="ui-data-grid-switch-cell__control --editable"
				role="switch"
				:aria-checked="String(look.on)"
				:aria-label="column.title"
				:aria-busy="isSaving ? 'true' : null"
				:data-testid="'ui-data-grid-switch-' + rowId + '-' + column.id"
				@click="toggle"
			>
				<span
					class="ui-switcher --air ui-switcher-size-md"
					:class="{ 'ui-switcher-off': !look.on }"
					data-switcher-init="y"
					aria-hidden="true"
				><span class="ui-switcher-cursor"/></span>
			</button>
			<span
				v-else
				class="ui-data-grid-switch-cell__control"
				role="switch"
				:aria-checked="String(look.on)"
				aria-readonly="true"
				:aria-label="column.title"
				:data-testid="'ui-data-grid-switch-' + rowId + '-' + column.id"
			>
				<span
					class="ui-switcher --air ui-switcher-size-md"
					:class="{ 'ui-switcher-off': !look.on }"
					data-switcher-init="y"
					aria-hidden="true"
				><span class="ui-switcher-cursor"/></span>
			</span>
			<div v-if="look.text" class="ui-data-grid-switch-cell__lines">
				<span
					v-overflow-hint
					class="ui-text --sm --truncate ui-data-grid-switch-cell__text"
				>{{ look.text }}</span>
				<span
					v-if="look.caption"
					v-overflow-hint
					class="ui-text --2xs --truncate ui-data-grid-switch-cell__caption"
				>{{ look.caption }}</span>
			</div>
			<span
				v-else-if="look.caption"
				v-overflow-hint
				class="ui-text --2xs --truncate ui-data-grid-switch-cell__caption"
			>{{ look.caption }}</span>
		</div>
	`
	});

	const DESIGN_BY_LABEL_STYLE = {
		[ui_system_label.LabelStyle.FILLED]: ui_system_chip_vue.ChipDesign.Filled,
		[ui_system_label.LabelStyle.FILLED_SUCCESS]: ui_system_chip_vue.ChipDesign.FilledSuccess,
		[ui_system_label.LabelStyle.FILLED_WARNING]: ui_system_chip_vue.ChipDesign.FilledWarning,
		[ui_system_label.LabelStyle.FILLED_ALERT]: ui_system_chip_vue.ChipDesign.FilledAlert,
		[ui_system_label.LabelStyle.FILLED_NO_ACCENT]: ui_system_chip_vue.ChipDesign.FilledNoAccent,
		[ui_system_label.LabelStyle.FILLED_INVERTED]: ui_system_chip_vue.ChipDesign.FilledInverted,
		[ui_system_label.LabelStyle.FILLED_SUCCESS_INVERTED]: ui_system_chip_vue.ChipDesign.FilledSuccessInverted,
		[ui_system_label.LabelStyle.FILLED_WARNING_INVERTED]: ui_system_chip_vue.ChipDesign.FilledWarningInverted,
		[ui_system_label.LabelStyle.FILLED_ALERT_INVERTED]: ui_system_chip_vue.ChipDesign.FilledAlertInverted,
		[ui_system_label.LabelStyle.FILLED_NO_ACCENT_INVERTED]: ui_system_chip_vue.ChipDesign.FilledNoAccentInverted,
		[ui_system_label.LabelStyle.FILLED_BITRIX_GPT]: ui_system_chip_vue.ChipDesign.FilledBitrixGpt,
		[ui_system_label.LabelStyle.TINTED]: ui_system_chip_vue.ChipDesign.Tinted,
		[ui_system_label.LabelStyle.TINTED_SUCCESS]: ui_system_chip_vue.ChipDesign.TintedSuccess,
		[ui_system_label.LabelStyle.TINTED_WARNING]: ui_system_chip_vue.ChipDesign.TintedWarning,
		[ui_system_label.LabelStyle.TINTED_ALERT]: ui_system_chip_vue.ChipDesign.TintedAlert,
		[ui_system_label.LabelStyle.TINTED_NO_ACCENT]: ui_system_chip_vue.ChipDesign.TintedNoAccent,
		[ui_system_label.LabelStyle.TINTED_BITRIX_GPT]: ui_system_chip_vue.ChipDesign.TintedBitrixGpt,
		[ui_system_label.LabelStyle.OUTLINE_NO_ACCENT]: ui_system_chip_vue.ChipDesign.OutlineNoAccent,
		[ui_system_label.LabelStyle.OUTLINE_BITRIX_GPT]: ui_system_chip_vue.ChipDesign.OutlineBitrixGpt
	};
	function getChipDesign(style) {
		return DESIGN_BY_LABEL_STYLE[style || ui_system_label.LabelStyle.FILLED] ?? ui_system_chip_vue.ChipDesign.Tinted;
	}

	const TitleCell = ui_vue3.defineComponent({
		name: 'UiDataGridTitleCell',
		components: {
			Chip: ui_system_chip_vue.Chip,
			UiLabel: ui_system_label_vue.Label
		},
		directives: {
			'overflow-hint': vOverflowHint,
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: cellProps,
		setup() {
			return {
				ChipSize: ui_system_chip_vue.ChipSize,
				LabelSize: ui_system_label.LabelSize,
				getChipDesign,
				hint
			};
		},
		computed: {
			title() {
				if (main_core.Type.isPlainObject(this.value)) {
					return this.value;
				}
				return main_core.Type.isStringFilled(this.value) ? {
					text: this.value
				} : null;
			},
			badges() {
				return this.title?.badges ?? [];
			},
			hasProperty() {
				return main_core.Type.isStringFilled(this.title?.property);
			},
			secondLine() {
				return (this.hasProperty ? this.title?.property : this.title?.description) ?? '';
			},
			ownLines() {
				return this.column.defaultLines ?? this.lines;
			},
			hasSecondLine() {
				return this.ownLines > 1 && this.secondLine !== '';
			},
			note() {
				return this.title?.note ?? null;
			},
			hasNoteLine() {
				return this.note !== null && this.ownLines > (this.hasSecondLine ? 2 : 1);
			},
			noteHint() {
				const value = [this.note?.caption ?? '', this.note?.text ?? ''].filter(main_core.Type.isStringFilled).join(': ');
				return [value, this.note?.hint ?? ''].filter(main_core.Type.isStringFilled).join('\n');
			},
			isOfThreeLines() {
				return isTitleOfThreeLines(this.column);
			},
			titleLines() {
				if (isFullTextColumn(this.column)) {
					return null;
				}
				return Math.max(1, this.lines - (this.hasSecondLine ? 1 : 0) - (this.hasNoteLine ? 1 : 0));
			},
			titleClass() {
				if (this.titleLines === null) {
					return '--break-words';
				}
				return this.titleLines > 1 ? '--break-words --clamp' : '--truncate';
			}
		},
		methods: {
			handleClick(event) {
				if (this.title?.url) {
					const link = {
						rowId: this.rowId,
						column: this.column,
						url: this.title.url
					};
					openCellLink(this.context, event, link);
				}
			}
		},
		template: `
		<div
			v-if="title"
			class="ui-data-grid-title-cell"
			:class="{ '--two-lines': hasSecondLine, '--three-lines': isOfThreeLines, '--note': hasNoteLine }"
		>
			<div
				class="ui-data-grid-title-cell__main"
				:class="{ '--inline': titleLines === null }"
			>
				<span v-if="$slots.lead" class="ui-data-grid-title-cell__lead"><slot name="lead"/></span>
				<component
					:is="title.url ? 'a' : 'span'"
					v-overflow-hint="hasSecondLine ? '' : secondLine"
					class="ui-text --sm --accent ui-data-grid-title-cell__link"
					:class="titleClass"
					:href="title.url"
					:style="titleLines !== null && titleLines > 1 ? { '--ui-data-grid-lines': titleLines } : null"
					@click="handleClick"
				>{{ title.text }}</component>
				<template v-for="(badge, index) in badges" :key="index">
					<span
						v-if="badge.icon"
						v-hint="hint(badge.text)"
						class="ui-data-grid-title-cell__badge --icon"
						role="img"
						:aria-label="badge.text"
					>
						<span
							class="ui-data-grid-title-cell__icon ui-icon-set"
							:class="['--' + badge.icon, '--tone-' + (badge.tone ?? 'default')]"
						/>
					</span>
					<span v-else class="ui-data-grid-title-cell__badge">
						<UiLabel :value="badge.text" :style="badge.style" :size="LabelSize.XS"/>
					</span>
				</template>
				<span v-if="$slots.decor" class="ui-data-grid-title-cell__decor">
					<slot name="decor"/>
				</span>
			</div>
			<span
				v-if="hasSecondLine && hasProperty"
				v-overflow-hint
				class="ui-text --2xs --truncate ui-data-grid-title-cell__property"
			>{{ secondLine }}</span>
			<span
				v-else-if="hasSecondLine"
				v-overflow-hint
				class="ui-text --xs --truncate ui-data-grid-title-cell__description"
			>{{ secondLine }}</span>
			<div v-if="hasNoteLine" class="ui-data-grid-title-cell__note">
				<span
					class="ui-data-grid-title-cell__note-value"
					:title="noteHint || null"
					:tabindex="note.hint ? 0 : null"
				>
					<span v-if="note.caption" class="ui-data-grid-title-cell__note-caption">{{ note.caption }}: </span>
					<Chip
						:text="note.text"
						:design="getChipDesign(note.style)"
						:icon="note.icon ?? null"
						:size="ChipSize.Sm"
						:tabindex="null"
						rounded
						trimmable
					/>
				</span>
			</div>
		</div>
	`
	});

	function getTwoLinesLook(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const people = main_core.Type.isArray(value.users) ? value.users : [];
		const counted = main_core.Type.isNumber(value.more) && value.more > 0 ? Math.floor(value.more) : 0;
		const look = {
			text: main_core.Type.isString(value.text) ? value.text : '',
			caption: main_core.Type.isString(value.caption) ? value.caption : '',
			users: people.slice(0, MAX_PHOTOS),
			more: counted + Math.max(0, people.length - MAX_PHOTOS)
		};
		const isEmpty = look.text === '' && look.caption === '' && look.users.length === 0 && look.more === 0;
		return isEmpty ? null : look;
	}
	const TwoLinesCell = ui_vue3.defineComponent({
		name: 'UiDataGridTwoLinesCell',
		components: {
			PhotoStack
		},
		directives: {
			'overflow-hint': vOverflowHint
		},
		props: cellProps,
		computed: {
			look() {
				return getTwoLinesLook(main_core.Type.isPlainObject(this.value) ? this.value : null);
			}
		},
		template: `
		<div
			v-if="look"
			class="ui-data-grid-two-lines-cell"
			:data-testid="'ui-data-grid-twolines-' + rowId + '-' + column.id"
		>
			<span v-if="look.users.length > 0 || look.more > 0" class="ui-data-grid-two-lines-cell__people">
				<PhotoStack v-if="look.users.length > 0" :users="look.users"/>
				<span
					v-if="look.more > 0"
					class="ui-text --2xs ui-data-grid-two-lines-cell__more"
				>+{{ look.more }}</span>
			</span>
			<div v-if="look.text || look.caption" class="ui-data-grid-two-lines-cell__lines">
				<span
					v-if="look.text"
					v-overflow-hint
					class="ui-text --sm --truncate ui-data-grid-two-lines-cell__text"
				>{{ look.text }}</span>
				<span
					v-if="look.caption"
					v-overflow-hint
					class="ui-text --2xs --truncate ui-data-grid-two-lines-cell__caption"
				>{{ look.caption }}</span>
			</div>
		</div>
	`
	});

	function getFilter(filterId) {
		return main_core.Reflection.getClass('BX.Main.filterManager')?.getById(filterId) ?? null;
	}
	const readText = value => {
		return main_core.Type.isStringFilled(value) ? {
			id: value,
			label: value
		} : null;
	};
	const readUser = value => {
		const user = value;
		return main_core.Type.isPlainObject(value) ? {
			id: String(user.id),
			label: user.name
		} : null;
	};
	const FILTER_ITEM_READERS = {
		[CellType.User]: readUser,
		[CellType.Users]: readUser,
		[CellType.Enum]: value => {
			const option = value;
			return main_core.Type.isPlainObject(value) ? {
				id: option.id,
				label: option.text
			} : null;
		},
		[CellType.Stage]: (value, column) => {
			const id = value.id;
			const option = column.options?.find(item => item.id === id);
			return {
				id,
				label: option?.text ?? id
			};
		},
		[CellType.Boolean]: (value, column) => {
			return main_core.Type.isBoolean(value) ? {
				id: value ? 'Y' : 'N',
				label: column.title
			} : null;
		},
		[CellType.Link]: value => {
			const link = value;
			return main_core.Type.isNil(link.id) ? null : {
				id: String(link.id),
				label: link.text
			};
		},
		[CellType.Text]: readText,
		[CellType.Tags]: readText
	};
	function getFilterItem(column, value) {
		if (!column.filter || main_core.Type.isNil(value)) {
			return null;
		}
		const reader = getColumnMeta(column).filterValue ?? FILTER_ITEM_READERS[column.type];
		return reader ? reader(value, column) : null;
	}
	function buildFilterFields(filter, item) {
		switch (filter.format) {
			case 'user':
				return {
					[filter.field]: [item.id],
					[`${filter.field}_label`]: [item.label]
				};
			case 'entity':
				return {
					[filter.field]: [`${filter.prefix ?? ''}${item.id}`],
					[`${filter.field}_label`]: [item.label]
				};
			case 'enum':
				return {
					[filter.field]: {
						0: item.id
					}
				};
			case 'select':
			case 'boolean':
				return {
					[filter.field]: item.id
				};
			default:
				return {
					[filter.field]: item.label
				};
		}
	}
	function getExpectedValue(filter, item) {
		if (filter.format === 'entity') {
			return `${filter.prefix ?? ''}${item.id}`;
		}
		return filter.format === 'string' ? item.label : item.id;
	}
	function isFilterItemActive(values, filter, item) {
		const current = values[filter.field];
		const expected = getExpectedValue(filter, item);
		if (main_core.Type.isArray(current) || main_core.Type.isPlainObject(current)) {
			const list = Object.values(current).map(String);
			return list.length === 1 && list[0] === expected;
		}
		return String(current ?? '') === expected;
	}
	function withoutItem(values, filter, item) {
		const rest = {
			...values
		};
		const labelField = `${filter.field}_label`;
		const current = values[filter.field];
		const list = main_core.Type.isArray(current) || main_core.Type.isPlainObject(current) ? Object.values(current).map(String) : [];
		const index = list.indexOf(getExpectedValue(filter, item));
		if (list.length < 2 || index === -1) {
			delete rest[filter.field];
			delete rest[labelField];
			return rest;
		}
		const others = list.filter((_, position) => position !== index);
		rest[filter.field] = main_core.Type.isArray(current) ? others : {
			...others
		};
		const labels = values[labelField];
		if (main_core.Type.isArray(labels)) {
			rest[labelField] = labels.filter((_, position) => position !== index);
		}
		return rest;
	}
	async function ensureField(instance, name) {
		const preset = instance.getPreset();
		const current = preset.getFields().map(element => element.dataset.name ?? '');
		if (current.includes(name)) {
			return true;
		}
		if (instance.isFieldsChangePrevented([...current, name], current)) {
			return false;
		}
		const fields = await instance.fetchFields([name], current);
		if (!main_core.Type.isArray(fields)) {
			if (main_core.Type.isStringFilled(fields?.ERROR)) {
				ui_notification.Center.notify({
					content: main_core.Text.encode(fields.ERROR)
				});
			}
			return false;
		}
		instance.params.FIELDS.push(...fields);
		const field = fields.find(item => item.NAME === name);
		if (!field) {
			return true;
		}
		preset.addField(field, true);
		if (main_core.Type.isStringFilled(field.HTML)) {
			const wrap = main_core.Tag.render`<div></div>`;
			main_core.Dom.append(wrap, instance.getHiddenElement());
			await main_core.Runtime.html(wrap, field.HTML);
		}
		instance.saveFieldsSort();
		return true;
	}
	function readFilterValues(filterId) {
		return getFilter(filterId)?.getFilterFieldsValues() ?? {};
	}
	function isFilterApplied(filterId) {
		return getFilter(filterId)?.isAppliedUserFilter() ?? false;
	}
	async function toggleFilterItem(filterId, filter, item) {
		const instance = getFilter(filterId);
		if (!instance) {
			return;
		}
		const values = instance.getFilterFieldsValues();
		if (!isFilterItemActive(values, filter, item)) {
			if (await ensureField(instance, filter.field)) {
				instance.getApi().extendFilter(buildFilterFields(filter, item));
			}
			return;
		}
		instance.getApi().setFields(withoutItem(values, filter, item));
		instance.getApi().apply();
	}

	function openUserProfile(event, url) {
		const sidePanel = main_core.Reflection.getClass('BX.SidePanel.Instance');
		if (!sidePanel || !url || event.ctrlKey || event.metaKey || event.shiftKey) {
			return;
		}
		event.preventDefault();
		sidePanel.open(url, {
			cacheable: false
		});
	}

	const UserName = ui_vue3.defineComponent({
		name: 'UiDataGridUserName',
		directives: {
			'overflow-hint': vOverflowHint
		},
		props: {
			user: {
				type: Object,
				required: true
			},
			link: {
				type: Boolean,
				default: true
			},
			balloon: {
				type: Boolean,
				default: true
			}
		},
		computed: {
			type() {
				return this.user.type ?? 'employee';
			},
			isLink() {
				return this.link && Boolean(this.user.url);
			}
		},
		methods: {
			handleClick(event) {
				if (this.isLink) {
					openUserProfile(event, this.user.url);
				}
			}
		},
		template: `
		<component
			:is="isLink ? 'a' : 'span'"
			v-overflow-hint="balloon ? false : ''"
			class="ui-text --sm --truncate ui-data-grid-user-name"
			:class="'--' + type"
			:href="isLink ? user.url : null"
			:bx-tooltip-user-id="balloon ? user.id : null"
			:bx-tooltip-context="balloon ? 'b24' : null"
			@click="handleClick"
		>{{ user.name }}</component>
	`
	});

	const VIEWS = new Set(Object.values(UserView));
	const UserCell = ui_vue3.defineComponent({
		name: 'UiDataGridUserCell',
		components: {
			Chip: ui_system_chip_vue.Chip,
			UserName
		},
		directives: {
			hint: vHint,
			'overflow-hint': vOverflowHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: cellProps,
		setup() {
			return {
				grid: useGridStore(),
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize,
				Outline: ui_iconSet_api_vue.Outline,
				UserView,
				...AVATAR_CONSTANTS
			};
		},
		computed: {
			user() {
				return main_core.Type.isPlainObject(this.value) ? this.value : null;
			},
			avatar() {
				return this.user ? getAvatarView(this.user, this.view === UserView.Card ? 32 : 24) : null;
			},
			view() {
				const view = VIEWS.has(this.column.view ?? '') ? this.column.view : UserView.Name;
				return view === UserView.Pill && !this.filterItem ? UserView.Name : view;
			},
			filterItem() {
				if (!this.context.filterId || !this.column.filter || !this.user) {
					return null;
				}
				return getFilterItem(this.column, this.user);
			},
			isFilterActive() {
				return this.filterItem !== null && isFilterItemActive(this.grid.filterValues, this.column.filter, this.filterItem);
			},
			pillImage() {
				return this.user?.avatar ? {
					src: this.user.avatar,
					alt: ''
				} : null;
			},
			filterHint() {
				const phrase = this.isFilterActive ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER';
				return hint(main_core.Loc.getMessage(phrase) ?? '', 'bottom');
			},
			filterLabel() {
				const phrase = this.isFilterActive ? 'UI_DATA_GRID_FILTER_REMOVE' : 'UI_DATA_GRID_FILTER_ONLY';
				return main_core.Loc.getMessage(phrase, {
					'#VALUE#': this.filterItem?.label ?? ''
				}) ?? '';
			}
		},
		methods: {
			toggleFilter() {
				if (this.filterItem) {
					toggleFilterItem(this.context.filterId, this.column.filter, this.filterItem);
				}
			}
		},
		template: `
		<div
			v-if="user"
			class="ui-data-grid-user-cell"
			:class="'--' + view"
			:data-testid="'ui-data-grid-user-' + rowId + '-' + column.id"
		>
			<Chip
				v-if="view === UserView.Pill"
				v-overflow-hint="filterHint ? filterHint.content : ''"
				:size="ChipSize.Sm"
				:design="isFilterActive ? ChipDesign.Tinted : ChipDesign.Outline"
				:text="user.name"
				:image="pillImage"
				:icon="pillImage ? null : Outline.PERSON"
				:withClear="isFilterActive"
				rounded
				trimmable
				role="button"
				:aria-pressed="isFilterActive"
				:aria-label="filterLabel"
				:data-testid="'ui-data-grid-user-pill-' + rowId + '-' + column.id"
				@click="toggleFilter"
				@clear="toggleFilter"
				@keydown.space.prevent="toggleFilter"
			/>
			<template v-else-if="view === UserView.Avatar">
				${getAvatarTemplate('avatar', 'role="img" :aria-label="user.name"')}
			</template>
			<template v-else-if="view === UserView.Card">
				${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				<div class="ui-data-grid-user-cell__lines">
					<UserName :user="user"/>
					<span
						v-if="user.position"
						v-overflow-hint
						class="ui-text --xs --truncate ui-data-grid-user-cell__position"
					>{{ user.position }}</span>
				</div>
			</template>
			<template v-else>
				${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				<UserName :user="user"/>
			</template>
		</div>
	`
	});

	const MAX_STACKED_USERS = 3;
	const UsersCell = ui_vue3.defineComponent({
		name: 'UiDataGridUsersCell',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Popup: ui_vue3_components_popup.Popup,
			UserAvatar,
			UserCell,
			UserName
		},
		directives: {
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: cellProps,
		setup() {
			return {
				grid: useGridStore(),
				Outline: ui_iconSet_api_vue.Outline,
				...AVATAR_CONSTANTS
			};
		},
		data() {
			return {
				isPopupShown: false
			};
		},
		computed: {
			users() {
				const users = main_core.Type.isArray(this.value) ? this.value : [];
				return users.filter(user => main_core.Type.isPlainObject(user));
			},
			stackedUsers() {
				return this.users.slice(0, MAX_STACKED_USERS);
			},
			stackedMembers() {
				return this.stackedUsers.map(user => {
					return {
						user,
						avatar: getAvatarView(user)
					};
				});
			},
			restCount() {
				return this.users.length - this.stackedUsers.length;
			},
			showAllTitle() {
				return main_core.Loc.getMessage('UI_DATA_GRID_USERS_SHOW_ALL', {
					'#COUNT#': String(this.users.length)
				}) ?? '';
			},
			canFilter() {
				return Boolean(this.context.filterId && this.column.filter);
			},
			singleColumn() {
				return {
					...this.column,
					view: this.canFilter ? UserView.Pill : UserView.Name
				};
			}
		},
		methods: {
			togglePopup() {
				this.isPopupShown = !this.isPopupShown;
			},
			getPopupOptions() {
				return {
					bindElement: this.$refs.more,
					className: 'ui-data-grid-users-cell__popup',
					padding: 0,
					offsetTop: 4,
					ariaLabel: this.column.title,
					autoHideHandler: event => {
						const target = event.target;
						return !this.$refs.more.contains(target) && !this.$refs.popup?.contains(target);
					}
				};
			},
			filterItem(user) {
				return this.canFilter ? getFilterItem(this.column, user) : null;
			},
			isFilterActive(user) {
				const item = this.filterItem(user);
				return item !== null && isFilterItemActive(this.grid.filterValues, this.column.filter, item);
			},
			filterTitle(user) {
				const phrase = this.isFilterActive(user) ? 'UI_DATA_GRID_FILTER_REMOVE' : 'UI_DATA_GRID_FILTER_ONLY';
				return main_core.Loc.getMessage(phrase, {
					'#VALUE#': user.name
				}) ?? '';
			},
			filterHint(user, position = 'bottom') {
				if (!this.filterItem(user)) {
					return '';
				}
				const phrase = this.isFilterActive(user) ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER';
				return hint(main_core.Loc.getMessage(phrase) ?? '', position);
			},
			toggleFilter(user) {
				const item = this.filterItem(user);
				if (item) {
					this.isPopupShown = false;
					toggleFilterItem(this.context.filterId, this.column.filter, item).catch(() => {});
				}
			},
			handleUserClick(event, user) {
				if (!user.url) {
					return;
				}
				openUserProfile(event, user.url);
				this.isPopupShown = false;
			}
		},
		template: `
		<UserCell
			v-if="users.length === 1"
			:column="singleColumn"
			:value="users[0]"
			:rowId="rowId"
			:editable="editable"
			:lines="lines"
		/>
		<div
			v-else-if="users.length > 1"
			class="ui-data-grid-users-cell"
			:data-testid="'ui-data-grid-users-' + rowId + '-' + column.id"
		>
			<div class="ui-data-grid-photo-stack">
				<span
					v-for="{ user, avatar } in stackedMembers"
					:key="user.id"
					v-hint="filterHint(user)"
					class="ui-data-grid-photo-stack__photo ui-data-grid-users-cell__member"
					:class="{ '--filter': filterItem(user), '--active': isFilterActive(user) }"
					:role="filterItem(user) ? 'button' : 'img'"
					:tabindex="filterItem(user) ? 0 : null"
					:aria-pressed="filterItem(user) ? isFilterActive(user) : null"
					:aria-label="filterItem(user) ? filterTitle(user) : user.name"
					:data-testid="'ui-data-grid-users-member-' + rowId + '-' + column.id + '-' + user.id"
					@click="toggleFilter(user)"
					@keydown.enter.prevent="toggleFilter(user)"
				>
					${getAvatarTemplate('avatar', 'aria-hidden="true"')}
				</span>
			</div>
			<button
				v-if="restCount > 0"
				ref="more"
				type="button"
				class="ui-data-grid-users-cell__more ui-btn --air ui-btn-xs --style-plain-no-accent ui-btn-no-caps"
				:aria-label="showAllTitle || null"
				aria-haspopup="dialog"
				:aria-expanded="isPopupShown"
				:data-testid="'ui-data-grid-users-more-' + rowId + '-' + column.id"
				@click="togglePopup"
			><span class="ui-btn-text"><span class="ui-btn-text-inner">+{{ restCount }}</span></span></button>
			<Popup
				v-if="isPopupShown"
				ref="popup"
				:options="getPopupOptions()"
				@close="isPopupShown = false"
			>
				<ul class="ui-data-grid-users-cell__list">
					<li v-for="user in users" :key="user.id" class="ui-data-grid-users-cell__entry">
						<component
							:is="user.url ? 'a' : 'div'"
							:href="user.url"
							class="ui-data-grid-users-cell__item"
							:data-testid="'ui-data-grid-users-item-' + rowId + '-' + column.id + '-' + user.id"
							@click="handleUserClick($event, user)"
						>
							<UserAvatar :user="user" aria-hidden="true"/>
							<UserName :user="user" :link="false" :balloon="false"/>
						</component>
						<button
							v-if="filterItem(user)"
							type="button"
							class="ui-data-grid-users-cell__filter"
							:class="{ '--active': isFilterActive(user) }"
							:aria-pressed="isFilterActive(user)"
							v-hint="filterHint(user, 'top')"
							:aria-label="filterTitle(user)"
							:data-testid="'ui-data-grid-users-filter-' + rowId + '-' + column.id + '-' + user.id"
							@click="toggleFilter(user)"
						>
							<BIcon
								:name="Outline.FILTER"
								:size="18"
								:color="isFilterActive(user) ? 'var(--ui-color-accent-main-primary)' : 'var(--ui-color-base-4)'"
							/>
						</button>
					</li>
				</ul>
			</Popup>
		</div>
	`
	});

	const CELL_RENDERERS = {
		[CellType.Title]: TitleCell,
		[CellType.User]: UserCell,
		[CellType.Users]: UsersCell,
		[CellType.Stage]: StageCell,
		[CellType.Deadline]: DeadlineCell,
		[CellType.File]: FileCell,
		[CellType.Image]: ImageCell,
		[CellType.Progress]: ProgressCell,
		[CellType.Avatars]: AvatarsCell,
		[CellType.Buttons]: ButtonsCell,
		[CellType.Switch]: SwitchCell,
		[CellType.TwoLines]: TwoLinesCell,
		[getViewKey(CellType.Percent, PercentView.Ring)]: PercentRingCell
	};
	const CUSTOM_CELL_RENDERERS = new Map();

	function getGroupKey(value) {
		if (main_core.Type.isNil(value) || value === '') {
			return '';
		}
		if (main_core.Type.isArray(value)) {
			return value.length > 0 ? getGroupKey(value[0]) : '';
		}
		if (main_core.Type.isPlainObject(value)) {
			const object = value;
			for (const key of ['id', 'value', 'text', 'name', 'title']) {
				if (main_core.Type.isNumber(object[key]) || main_core.Type.isStringFilled(object[key])) {
					return String(object[key]);
				}
			}
			return '';
		}
		return String(value);
	}
	function formatByType(value, type) {
		if (main_core.Type.isNumber(value) && (type === CellType.Date || type === CellType.DateTime)) {
			return formatDate(value, type === CellType.DateTime);
		}
		if (type === CellType.Percent) {
			return `${main_core.Type.isPlainObject(value) ? value.value : value}%`;
		}
		return null;
	}
	function getGroupTitle(value, emptyTitle, type) {
		if (main_core.Type.isNil(value) || value === '') {
			return emptyTitle;
		}
		if (main_core.Type.isArray(value)) {
			return value.length > 0 ? getGroupTitle(value[0], emptyTitle, type) : emptyTitle;
		}
		const typed = formatByType(value, type);
		if (typed !== null) {
			return typed;
		}
		if (main_core.Type.isPlainObject(value)) {
			const object = value;
			for (const key of ['text', 'name', 'title', 'value']) {
				if (main_core.Type.isStringFilled(object[key])) {
					return object[key];
				}
			}
			return emptyTitle;
		}
		return String(value);
	}

	function notifyLoadError$1(error) {
		const isControllerError = error instanceof main_core.HttpClient.ControllerError && Boolean(error.message);
		const content = isControllerError ? error.message : main_core.Loc.getMessage('UI_DATA_GRID_LOAD_ERROR') ?? '';
		ui_notification.Center.notify({
			content: main_core.Text.encode(content),
			autoHideDelay: 5000
		});
	}

	function whenSaved(isSaving) {
		if (!isSaving()) {
			return Promise.resolve();
		}
		return new Promise(resolve => {
			const stop = ui_vue3.watch(isSaving, saving => {
				if (!saving) {
					stop();
					resolve();
				}
			}, {
				flush: 'sync'
			});
		});
	}
	function whenMovesSaved(grid) {
		return whenSaved(() => grid.movingRowId !== null);
	}
	function isSavingAnyMove(grid) {
		return grid.movingRowId !== null || grid.movingGroupKey !== null;
	}
	function whenAllMovesSaved(grid) {
		return whenSaved(() => isSavingAnyMove(grid));
	}
	async function fetchSettledPage(grid, fetch, isCurrent) {
		for (;;) {
			while (grid.movingRowId !== null) {
				await whenMovesSaved(grid);
			}
			const moveVersion = grid.moveVersion;
			const result = await fetch();
			if (grid.movingRowId === null && grid.moveVersion === moveVersion || !isCurrent()) {
				return result;
			}
		}
	}

	const NODE_CONCURRENCY = 4;
	const MAX_PAGE_SIZE$1 = 100;
	const queues = new WeakMap();
	async function takeTurn(grid, work) {
		let queue = queues.get(grid);
		if (!queue) {
			queue = {
				running: 0,
				waiting: []
			};
			queues.set(grid, queue);
		}
		const current = queue;
		if (current.running >= NODE_CONCURRENCY) {
			await new Promise(resolve => {
				current.waiting.push(resolve);
			});
		}
		current.running++;
		try {
			return await work();
		} finally {
			current.running--;
			current.waiting.shift()?.();
		}
	}
	function findGroup$1(grid, groupKey) {
		return grid.groups.find(group => group.key === groupKey) ?? null;
	}
	function findRow(grid, rowId) {
		return grid.rows.find(row => String(row.id) === rowId) ?? null;
	}
	function getExpectedTotal(grid, nodeKey) {
		const id = nodeKey.slice(2);
		if (nodeKey.startsWith('g:')) {
			return findGroup$1(grid, id)?.count ?? 0;
		}
		return findRow(grid, id)?.childCount ?? 0;
	}
	function getNextPage(node, pageSize) {
		const shift = node.shift ?? 0;
		return Math.max(1, Math.floor((node.loadedPages * pageSize + shift) / pageSize) + 1);
	}
	function getMovedMeanwhile(start, current) {
		const before = new Set(start.ids.map(String));
		const now = new Set(current.ids.map(String));
		return {
			came: new Set([...now].filter(id => !before.has(id))),
			left: new Set([...before].filter(id => !now.has(id)))
		};
	}
	function getNodeQuery(grid, nodeKey, page, pageSize) {
		const query = {
			page,
			pageSize,
			sort: grid.sort,
			columns: grid.visibleColumnIds,
			withTotal: true
		};
		if (grid.isTree) {
			query.tree = true;
		}
		if (nodeKey.startsWith('g:')) {
			query.grouping = grid.grouping;
			query.group = nodeKey.slice(2);
		} else {
			const row = findRow(grid, nodeKey.slice(2));
			query.parentId = row?.id ?? nodeKey.slice(2);
		}
		return query;
	}
	async function loadNode(grid, dataSource, nodeKey, append = false) {
		const node = grid.nodes[nodeKey];
		if (node?.status === NodeStatus.Loading) {
			return;
		}
		const version = grid.structureVersion;
		grid.setNodeStatus(nodeKey, NodeStatus.Loading, node?.total ?? getExpectedTotal(grid, nodeKey));
		const start = grid.nodes[nodeKey];
		let page = 1;
		let shown = new Set();
		try {
			const result = await fetchSettledPage(grid, () => {
				const current = grid.nodes[nodeKey] ?? start;
				page = append && node ? getNextPage(current, grid.pageSize) : 1;
				shown = new Set(append && (current.shift ?? 0) > 0 ? current.ids.map(String) : []);
				return takeTurn(grid, () => {
					if (grid.structureVersion !== version) {
						return Promise.resolve({
							rows: []
						});
					}
					return dataSource.fetch(getNodeQuery(grid, nodeKey, page, grid.pageSize));
				});
			}, () => grid.structureVersion === version);
			if (grid.structureVersion !== version) {
				return;
			}
			const loaded = (page - 1) * grid.pageSize + result.rows.length;
			const total = result.totalCount ?? (result.hasMore ? loaded + 1 : loaded);
			const moved = getMovedMeanwhile(start, grid.nodes[nodeKey] ?? start);
			const rows = result.rows.filter(row => {
				const id = String(row.id);
				return !shown.has(id) && !moved.came.has(id) && !moved.left.has(id);
			});
			const kept = (grid.nodes[nodeKey]?.ids ?? []).filter(id => moved.came.has(String(id)));
			grid.setNodeRows(nodeKey, rows, total, page, kept);
		} catch (error) {
			if (grid.structureVersion === version) {
				grid.setNodeStatus(nodeKey, NodeStatus.Failed);
				notifyLoadError$1(error);
			}
		}
	}
	function toggleRow(grid, dataSource, rowId) {
		grid.toggleRowExpanded(rowId);
		const nodeKey = getRowNodeKey(rowId);
		if (grid.isRowExpanded(rowId) && !grid.nodes[nodeKey]) {
			void loadNode(grid, dataSource, nodeKey);
		}
	}
	function toggleGroup(grid, dataSource, groupKey) {
		grid.toggleGroup(groupKey);
		if (grid.collapsedGroupKeys.includes(groupKey)) {
			grid.forgetCascade([groupKey]);
			return;
		}
		cascadeGroups(grid, [groupKey]);
		const nodeKey = getGroupNodeKey(groupKey);
		if (!grid.nodes[nodeKey]) {
			void loadNode(grid, dataSource, nodeKey);
		}
	}
	const CASCADE_WINDOW = 500;
	const cascadeMarks = new WeakMap();
	let lastCascadeMark = 0;
	function cascadeGroups(grid, groupKeys) {
		if (groupKeys.length === 0) {
			return;
		}
		lastCascadeMark += 1;
		const mark = lastCascadeMark;
		const marks = cascadeMarks.get(grid) ?? new Map();
		cascadeMarks.set(grid, marks);
		groupKeys.forEach(key => {
			marks.set(key, mark);
		});
		grid.markCascade(groupKeys);
		setTimeout(() => {
			const ended = groupKeys.filter(key => marks.get(key) === mark);
			ended.forEach(key => {
				marks.delete(key);
			});
			grid.forgetCascade(ended);
		}, CASCADE_WINDOW);
	}
	async function refreshNodes(grid, dataSource) {
		if (grid.movingRowId !== null) {
			await whenMovesSaved(grid);
		}
		const version = grid.structureVersion;
		const nodes = Object.entries(grid.nodes).filter(([, node]) => {
			return node.status === NodeStatus.Idle && node.loadedPages > 0;
		});
		await Promise.all(nodes.map(async ([nodeKey, node]) => {
			const pages = Math.max(1, Math.min(node.loadedPages, Math.floor(MAX_PAGE_SIZE$1 / grid.pageSize)));
			const pageSize = grid.pageSize * pages;
			try {
				const result = await takeTurn(grid, () => {
					return dataSource.fetch(getNodeQuery(grid, nodeKey, 1, pageSize));
				});
				const current = grid.nodes[nodeKey];
				const isChanged = !current || current.status !== NodeStatus.Idle || current.loadedPages !== node.loadedPages || current.ids !== node.ids;
				if (grid.structureVersion !== version || isChanged) {
					return;
				}
				grid.setNodeRows(nodeKey, result.rows, result.totalCount ?? result.rows.length, 1);
				grid.setNodeStatus(nodeKey, NodeStatus.Idle);
				grid.setNodePages(nodeKey, pages);
			} catch {
			}
		}));
	}

	function getRowRange(firstPage, lastPage, pageSize, totalCount) {
		if (totalCount <= 0) {
			return null;
		}
		return {
			from: Math.min((firstPage - 1) * pageSize + 1, totalCount),
			to: Math.min(lastPage * pageSize, totalCount)
		};
	}
	function getPageBatches(firstPage, lastPage, pageSize, maxPageSize) {
		let factor = Math.max(1, Math.floor(maxPageSize / pageSize));
		while (factor > 1 && (firstPage - 1) % factor !== 0) {
			factor--;
		}
		const size = pageSize * factor;
		const batches = [];
		for (let offset = (firstPage - 1) * pageSize; offset < lastPage * pageSize; offset += size) {
			batches.push({
				page: offset / size + 1,
				pageSize: size
			});
		}
		return batches;
	}
	function getTotalCount(page, offset, pageSize, knownCount) {
		if (main_core.Type.isNumber(page.totalCount)) {
			return page.totalCount;
		}
		const end = offset + page.rows.length;
		const hasMore = page.hasMore ?? page.rows.length >= pageSize;
		return hasMore ? Math.max(knownCount, end + 1) : end;
	}

	const MAX_PAGE_SIZE = 100;
	const REFRESH_CONCURRENCY = 3;
	const GROUPS_PAGE_SIZE = 50;
	const MAX_GROUPS_PAGE_SIZE = 500;
	const requests = new WeakMap();
	function getRequests(grid) {
		let state = requests.get(grid);
		if (!state) {
			state = {
				latest: 0,
				loading: 0,
				abort: null,
				hold: null,
				shownSince: 0,
				refresh: null,
				staleCountSince: null
			};
			requests.set(grid, state);
		}
		return state;
	}
	function startRequest(grid) {
		const state = getRequests(grid);
		state.abort?.abort();
		state.abort = new AbortController();
		state.latest += 1;
		return state.latest;
	}
	function getFetchOptions(grid) {
		return {
			signal: getRequests(grid).abort?.signal
		};
	}
	function isLatest(grid, requestId) {
		return getRequests(grid).latest === requestId;
	}
	function markCountStale(grid) {
		const state = getRequests(grid);
		state.staleCountSince = state.latest;
	}
	function isCountStale(grid) {
		return getRequests(grid).staleCountSince !== null;
	}
	function takeCount(grid, requestId, page) {
		const state = getRequests(grid);
		if (state.staleCountSince !== null && requestId > state.staleCountSince && main_core.Type.isNumber(page.totalCount)) {
			state.staleCountSince = null;
		}
	}
	function getLastPage(grid, totalCount) {
		return Math.max(1, Math.ceil(totalCount / grid.pageSize));
	}
	function holdLoading(grid, requestId, loading) {
		const state = getRequests(grid);
		state.loading = requestId;
		if (!state.hold) {
			let release = () => {};
			const promise = new Promise(resolve => {
				release = resolve;
			});
			state.hold = {
				promise,
				release
			};
		}
		grid.setLoading(loading);
	}
	function releaseLoading(grid, requestId) {
		const state = getRequests(grid);
		if (state.loading === requestId) {
			grid.setLoading(LoadingState.Idle);
			state.hold?.release();
			state.hold = null;
		}
	}
	function getRowsVersion(grid) {
		return getRequests(grid).shownSince;
	}
	function getLastRowsRequest(grid) {
		return getRequests(grid).latest;
	}
	function getQuery(grid, page, pageSize, withTotal) {
		const query = {
			page,
			pageSize,
			sort: grid.sort,
			columns: grid.visibleColumnIds,
			withTotal
		};
		if (grid.isTree) {
			query.tree = true;
		}
		return query;
	}
	function getLoadQuery(grid, page, withTotal) {
		return getQuery(grid, page, grid.pageSize, withTotal || isCountStale(grid));
	}
	function startReplacing(grid) {
		const requestId = startRequest(grid);
		holdLoading(grid, requestId, LoadingState.Replace);
		return () => releaseLoading(grid, requestId);
	}
	function refreshRows(grid, dataSource, withTotal = false) {
		const state = getRequests(grid);
		if (withTotal) {
			markCountStale(grid);
		}
		if (state.refresh) {
			const refresh = state.refresh;
			refresh.askedAfter = state.latest;
			if (refresh.attempt === state.latest) {
				startRequest(grid);
			}
			return refresh.promise;
		}
		const refresh = {
			askedAfter: state.latest,
			attempt: 0,
			promise: Promise.resolve()
		};
		state.refresh = refresh;
		refresh.promise = runRefresh(grid, dataSource).finally(() => {
			state.refresh = null;
		});
		return refresh.promise;
	}
	async function runRefresh(grid, dataSource) {
		const state = getRequests(grid);
		const refresh = state.refresh;
		for (;;) {
			refresh.attempt = 0;
			while (state.hold) {
				await state.hold.promise;
			}
			if (state.shownSince > refresh.askedAfter) {
				return;
			}
			const refreshShown = isGrouped(grid, dataSource) ? refreshGroups : refreshPages;
			const isDone = await refreshShown(grid, dataSource);
			if (isDone) {
				if (grid.isStructured) {
					await refreshNodes(grid, dataSource);
				}
				return;
			}
		}
	}
	function isGrouped(grid, dataSource) {
		return grid.grouping !== null && main_core.Type.isFunction(dataSource.fetchGroups);
	}
	function getGroupsQuery(grid, page, pageSize) {
		return {
			...getQuery(grid, page, pageSize, true),
			grouping: grid.grouping
		};
	}
	function getGroupsTotal(result, groups) {
		return result.totalCount ?? groups.reduce((count, group) => count + group.count, 0);
	}
	async function refreshGroups(grid, dataSource) {
		if (isSavingAnyMove(grid)) {
			await whenAllMovesSaved(grid);
			return false;
		}
		const moveVersion = grid.moveVersion;
		const refresh = getRequests(grid).refresh;
		const requestId = startRequest(grid);
		refresh.attempt = requestId;
		const lastPage = Math.max(1, grid.lastLoadedPage);
		const shownCount = GROUPS_PAGE_SIZE * lastPage;
		const batches = shownCount <= MAX_GROUPS_PAGE_SIZE ? [{
			page: 1,
			pageSize: shownCount
		}] : getPageBatches(1, lastPage, GROUPS_PAGE_SIZE, MAX_GROUPS_PAGE_SIZE);
		const groups = [];
		let result = null;
		try {
			for (const batch of batches) {
				result = await dataSource.fetchGroups(getGroupsQuery(grid, batch.page, batch.pageSize), getFetchOptions(grid));
				if (!isLatest(grid, requestId) || result === null) {
					return false;
				}
				groups.push(...result.groups);
				if (!result.hasMore) {
					break;
				}
			}
		} catch (error) {
			if (!isLatest(grid, requestId)) {
				return false;
			}
			notifyLoadError$1(error);
			return true;
		}
		if (!isLatest(grid, requestId) || result === null || isSavingAnyMove(grid) || grid.moveVersion !== moveVersion) {
			return false;
		}
		const shown = groups.slice(0, shownCount);
		grid.updateGroups(shown, getGroupsTotal(result, groups), groups.length > shownCount || Boolean(result.hasMore));
		getRequests(grid).staleCountSince = null;
		getRequests(grid).shownSince = requestId;
		return true;
	}
	async function refreshGroupTotals(grid, dataSource) {
		if (!isGrouped(grid, dataSource)) {
			return;
		}
		staleTotals.delete(grid);
		const version = grid.structureVersion;
		const moveVersion = grid.moveVersion;
		const lastPage = Math.max(1, grid.lastLoadedPage);
		const shownCount = GROUPS_PAGE_SIZE * lastPage;
		const batches = shownCount <= MAX_GROUPS_PAGE_SIZE ? [{
			page: 1,
			pageSize: shownCount
		}] : getPageBatches(1, lastPage, GROUPS_PAGE_SIZE, MAX_GROUPS_PAGE_SIZE);
		const groups = [];
		try {
			for (const batch of batches) {
				const result = await dataSource.fetchGroups(getGroupsQuery(grid, batch.page, batch.pageSize));
				groups.push(...(result?.groups ?? []));
				if (!result?.hasMore) {
					break;
				}
			}
		} catch {
			return;
		}
		if (grid.structureVersion !== version) {
			return;
		}
		if (grid.moveVersion === moveVersion) {
			grid.updateGroupTotals(groups);
		} else {
			staleTotals.add(grid);
		}
	}
	const staleTotals = new WeakSet();
	function hasStaleGroupTotals(grid) {
		return staleTotals.has(grid);
	}
	async function loadGroups(grid, dataSource, append, onFailed) {
		const requestId = startRequest(grid);
		const page = append ? grid.lastLoadedPage + 1 : 1;
		holdLoading(grid, requestId, append ? LoadingState.Append : LoadingState.Replace);
		try {
			const result = await dataSource.fetchGroups(getGroupsQuery(grid, page, GROUPS_PAGE_SIZE), getFetchOptions(grid));
			if (!isLatest(grid, requestId)) {
				return LoadOutcome.Dropped;
			}
			const groups = append ? [...grid.groups, ...result.groups] : result.groups;
			if (!append) {
				grid.clearAdded();
			}
			grid.setGroups(result.groups, getGroupsTotal(result, groups), Boolean(result.hasMore), append);
			if (append) {
				grid.setLastLoadedPage(page);
			} else {
				grid.setPage(1);
				getRequests(grid).shownSince = requestId;
			}
			getRequests(grid).staleCountSince = null;
			grid.setLoadError(null);
			return LoadOutcome.Loaded;
		} catch (error) {
			if (!isLatest(grid, requestId)) {
				return LoadOutcome.Dropped;
			}
			onFailed?.();
			grid.setLoadError(append ? LoadingState.Append : LoadingState.Replace);
			notifyLoadError$1(error);
			return LoadOutcome.Failed;
		} finally {
			releaseLoading(grid, requestId);
		}
	}
	async function refreshPages(grid, dataSource) {
		if (grid.movingRowId !== null) {
			await whenMovesSaved(grid);
			return false;
		}
		const moveVersion = grid.moveVersion;
		const refresh = getRequests(grid).refresh;
		const requestId = startRequest(grid);
		refresh.attempt = requestId;
		const lastPage = Math.max(grid.page, grid.lastLoadedPage);
		const shownCount = (lastPage - grid.page + 1) * grid.pageSize;
		const batches = getPageBatches(grid.page, lastPage, grid.pageSize, MAX_PAGE_SIZE);
		const lastBatch = batches[batches.length - 1];
		const withTotal = isCountStale(grid);
		const options = getFetchOptions(grid);
		let results = [];
		try {
			results = await fetchBatches(batches, batch => {
				const query = getQuery(grid, batch.page, batch.pageSize, withTotal && batch === lastBatch);
				return dataSource.fetch(query, options);
			}, () => isLatest(grid, requestId));
		} catch (error) {
			if (!isLatest(grid, requestId)) {
				return false;
			}
			notifyLoadError$1(error);
			return true;
		}
		if (!isLatest(grid, requestId) || grid.movingRowId !== null || grid.moveVersion !== moveVersion) {
			return false;
		}
		const seen = new Set();
		const shown = results.flatMap(result => result.rows).slice(0, shownCount);
		const rows = shown.filter(row => {
			const isNew = !seen.has(row.id);
			seen.add(row.id);
			return isNew;
		});
		const last = batches[results.length - 1];
		const lastResult = results[results.length - 1];
		const totalCount = last ? getTotalCount(lastResult, (last.page - 1) * last.pageSize, last.pageSize, grid.totalCount) : grid.totalCount;
		if (rows.length === 0 && grid.page > getLastPage(grid, totalCount)) {
			const onScreen = {
				page: grid.page,
				lastLoadedPage: grid.lastLoadedPage
			};
			const outcome = await loadLastPage(grid, dataSource, totalCount, () => grid.$patch(onScreen));
			return outcome === LoadOutcome.Failed;
		}
		grid.setRows(rows, totalCount);
		grid.setLastLoadedPage(Math.max(grid.page, Math.min(lastPage, grid.pageCount)));
		if (lastResult) {
			takeCount(grid, requestId, lastResult);
		}
		getRequests(grid).shownSince = requestId;
		return true;
	}
	function loadLastPage(grid, dataSource, totalCount, onFailed) {
		grid.setPage(getLastPage(grid, totalCount));
		return loadRows(grid, dataSource, false, true, onFailed);
	}
	async function fetchBatches(batches, fetchBatch, isCurrent) {
		const results = [];
		let next = 0;
		let failed = false;
		const work = async () => {
			while (next < batches.length && !failed && isCurrent()) {
				const index = next;
				next += 1;
				try {
					results[index] = await fetchBatch(batches[index]);
				} catch (error) {
					failed = true;
					throw error;
				}
			}
		};
		await Promise.all(Array.from({
			length: Math.min(REFRESH_CONCURRENCY, batches.length)
		}, work));
		return results;
	}
	function loadRows(grid, dataSource, append = false, withTotal = !append, onFailed = null) {
		if (isGrouped(grid, dataSource)) {
			return loadGroups(grid, dataSource, append, onFailed);
		}
		return loadPage(grid, dataSource, append, withTotal, onFailed);
	}
	function getNextTopPage(lastLoadedPage, pageSize, topShift) {
		return Math.max(1, Math.floor((lastLoadedPage * pageSize + topShift) / pageSize) + 1);
	}
	async function loadPage(grid, dataSource, append, withTotal, onFailed) {
		const requestId = startRequest(grid);
		let page = grid.page;
		holdLoading(grid, requestId, append ? LoadingState.Append : LoadingState.Replace);
		try {
			const fetchPage = () => {
				if (append) {
					page = getNextTopPage(grid.lastLoadedPage, grid.pageSize, grid.topShift);
				}
				return dataSource.fetch(getLoadQuery(grid, page, withTotal), getFetchOptions(grid));
			};
			const result = append ? await fetchSettledPage(grid, fetchPage, () => isLatest(grid, requestId)) : await fetchPage();
			if (!isLatest(grid, requestId)) {
				return LoadOutcome.Dropped;
			}
			const totalCount = getTotalCount(result, (page - 1) * grid.pageSize, grid.pageSize, grid.totalCount);
			if (!append && result.rows.length === 0 && page > getLastPage(grid, totalCount)) {
				return await loadLastPage(grid, dataSource, totalCount, onFailed);
			}
			if (append) {
				grid.appendRows(result.rows, totalCount);
				grid.setLastLoadedPage(page);
			} else {
				if (grid.isTree) {
					grid.clearStructure();
				}
				grid.clearAdded();
				grid.setRows(result.rows, totalCount);
				grid.setPage(page);
				getRequests(grid).shownSince = requestId;
			}
			takeCount(grid, requestId, result);
			grid.setLoadError(null);
			return LoadOutcome.Loaded;
		} catch (error) {
			if (!isLatest(grid, requestId)) {
				return LoadOutcome.Dropped;
			}
			onFailed?.();
			grid.setLoadError(append ? LoadingState.Append : LoadingState.Replace);
			notifyLoadError$1(error);
			return LoadOutcome.Failed;
		} finally {
			releaseLoading(grid, requestId);
		}
	}

	async function addRow(grid, dataSource, row, placement = {}) {
		const outside = placement.matchesFilter === false;
		const outcome = {
			row,
			visible: true,
			group: null,
			groupTitle: null,
			parentId: placement.parentId ?? null,
			matchesFilter: !outside,
			show: null
		};
		if (grid.isTree && !main_core.Type.isNil(placement.parentId)) {
			return {
				...outcome,
				visible: await addChild(grid, dataSource, row, placement.parentId, outside)
			};
		}
		if (grid.grouping !== null && main_core.Type.isFunction(dataSource.fetchGroups)) {
			return {
				...outcome,
				...(await addToGroup(grid, dataSource, row, placement, outside))
			};
		}
		grid.addTopRow(row, outside);
		grid.reveal(row.id);
		return outcome;
	}
	function findGroup(grid, key) {
		return grid.groups.find(group => group.key === key) ?? null;
	}
	function getGroupingColumn(grid) {
		return grid.columns.find(column => column.id === grid.grouping?.columnId) ?? null;
	}
	async function addToGroup(grid, dataSource, row, placement, outside) {
		const columnId = grid.grouping?.columnId ?? '';
		const key = placement.group ?? getGroupKey(row.values[columnId]);
		let group = findGroup(grid, key);
		let isCounted = false;
		if (!group && !outside) {
			await refreshRows(grid, dataSource, true);
			group = findGroup(grid, key);
			isCounted = true;
		}
		if (!group) {
			return {
				visible: false,
				group: null,
				groupTitle: null,
				show: null
			};
		}
		if (!isCounted && !outside) {
			grid.changeGroupCount(key, 1);
		}
		const column = getGroupingColumn(grid);
		const groupOutcome = {
			visible: true,
			group: findGroup(grid, key),
			groupTitle: getGroupTitle(group.value, column?.emptyGroupTitle ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '', column?.type),
			show: null
		};
		if (grid.collapsedGroupKeys.includes(key)) {
			const nodeKey = getGroupNodeKey(key);
			if (grid.nodes[nodeKey]) {
				grid.addNodeRow(nodeKey, row, outside);
			}
			grid.highlightGroup(key);
			return {
				...groupOutcome,
				visible: false,
				show: () => showInGroup(grid, dataSource, key, row, outside)
			};
		}
		await showInGroup(grid, dataSource, key, row, outside);
		return groupOutcome;
	}
	async function showInGroup(grid, dataSource, key, row, outside) {
		if (grid.collapsedGroupKeys.includes(key)) {
			grid.toggleGroup(key);
		}
		const nodeKey = getGroupNodeKey(key);
		const isLoadedNow = !grid.nodes[nodeKey];
		if (isLoadedNow) {
			await loadNode(grid, dataSource, nodeKey);
		}
		grid.addNodeRow(nodeKey, row, outside, isLoadedNow);
		grid.reveal(row.id);
	}
	async function addChild(grid, dataSource, row, parentId, outside) {
		const parent = grid.rows.find(item => String(item.id) === String(parentId));
		if (!parent) {
			return false;
		}
		const nodeKey = getRowNodeKey(parent.id);
		if (!outside) {
			grid.changeChildCount(parent.id, 1);
		}
		if (!grid.isRowExpanded(parent.id)) {
			grid.toggleRowExpanded(parent.id);
		}
		const isLoadedNow = !grid.nodes[nodeKey];
		if (isLoadedNow) {
			await loadNode(grid, dataSource, nodeKey);
		}
		grid.addNodeRow(nodeKey, row, outside, isLoadedNow);
		grid.reveal(row.id);
		return true;
	}
	async function startAdding(grid, dataSource, composer = {}) {
		if (composer.group !== undefined && grid.collapsedGroupKeys.includes(composer.group)) {
			grid.toggleGroup(composer.group);
		}
		if (composer.parentId !== undefined) {
			if (!grid.isRowExpanded(composer.parentId)) {
				grid.toggleRowExpanded(composer.parentId);
			}
			const nodeKey = getRowNodeKey(composer.parentId);
			const parent = grid.rows.find(row => String(row.id) === String(composer.parentId));
			if (!grid.nodes[nodeKey] && (parent?.childCount ?? 0) > 0) {
				void loadNode(grid, dataSource, nodeKey);
			}
		}
		grid.setComposer(composer);
	}
	async function createRow(grid, dataSource, fields, composer) {
		if (!main_core.Type.isFunction(dataSource.create)) {
			return null;
		}
		const draft = {
			values: fields.values,
			display: fields.display
		};
		if (composer.group !== undefined && grid.grouping) {
			const group = findGroup(grid, composer.group);
			draft.group = {
				columnId: grid.grouping.columnId,
				key: composer.group,
				value: group?.value ?? null
			};
		}
		if (composer.parentId !== undefined) {
			draft.parentId = composer.parentId;
		}
		const result = await dataSource.create(draft);
		return addRow(grid, dataSource, result.row, {
			group: result.group ?? composer.group,
			parentId: result.parentId ?? composer.parentId,
			matchesFilter: result.matchesFilter
		});
	}

	async function setGrouping(grid, dataSource, grouping) {
		grid.setGrouping(grouping);
		grid.setPage(1);
		await loadRows(grid, dataSource);
	}
	async function reverseGroups(grid, dataSource) {
		const grouping = grid.grouping;
		if (grouping) {
			const direction = grouping.direction === SortDirection.Desc ? SortDirection.Asc : SortDirection.Desc;
			await setGrouping(grid, dataSource, {
				...grouping,
				direction
			});
		}
	}
	function collapseOtherGroups(grid, dataSource, groupKey) {
		if (grid.collapsedGroupKeys.includes(groupKey)) {
			toggleGroup(grid, dataSource, groupKey);
		}
		grid.setCollapsedGroupKeys(grid.groups.map(group => group.key).filter(key => key !== groupKey));
	}
	function collapseAllGroups(grid) {
		grid.forgetCascade(grid.groups.map(group => group.key));
		grid.setGroupsCollapsed(true);
	}
	function expandAllGroups(grid) {
		cascadeGroups(grid, grid.collapsedGroupKeys);
		grid.setGroupsCollapsed(false);
	}
	function openGroup(grid, dataSource, groupKey) {
		if (grid.collapsedGroupKeys.includes(groupKey)) {
			toggleGroup(grid, dataSource, groupKey);
		}
		grid.revealGroup(groupKey, {
			smooth: true,
			align: 'top',
			focus: true,
			highlight: true
		});
	}
	const WAVE_STEP_DELAY = 40;
	const WAVE_STEP_COUNT = 10;
	function setGroupsCollapsedInWave(grid, options) {
		const {
			collapsed,
			fromGroupKey
		} = options;
		const onEnd = options.onEnd ?? (() => {});
		const keys = grid.groups.map(group => group.key);
		const finish = () => {
			if (collapsed) {
				collapseAllGroups(grid);
			} else {
				expandAllGroups(grid);
			}
			onEnd();
		};
		const steps = keys.slice(Math.max(0, fromGroupKey === null ? 0 : keys.indexOf(fromGroupKey))).filter(key => grid.collapsedGroupKeys.includes(key) !== collapsed).slice(0, WAVE_STEP_COUNT);
		if (steps.length === 0 || !options.animated) {
			finish();
			return () => {};
		}
		const turn = key => {
			const rest = grid.collapsedGroupKeys.filter(other => other !== key);
			if (collapsed) {
				grid.forgetCascade([key]);
			} else {
				cascadeGroups(grid, [key]);
			}
			grid.setCollapsedGroupKeys(collapsed ? [...rest, key] : rest);
		};
		const timers = steps.slice(1).map((key, index) => {
			return setTimeout(() => turn(key), (index + 1) * WAVE_STEP_DELAY);
		});
		timers.push(setTimeout(finish, steps.length * WAVE_STEP_DELAY));
		turn(steps[0]);
		return () => {
			timers.forEach(timer => clearTimeout(timer));
		};
	}
	async function setTree(grid, dataSource, isTree) {
		grid.setTree(isTree);
		grid.setPage(1);
		await loadRows(grid, dataSource);
	}

	const shownStates = new WeakMap();
	function getShownState(grid) {
		const version = getRowsVersion(grid);
		const kept = shownStates.get(grid);
		if (kept?.version === version) {
			return kept.state;
		}
		const state = {
			sort: grid.sort,
			page: grid.page,
			lastLoadedPage: grid.lastLoadedPage,
			topShift: grid.topShift,
			pageSize: grid.pageSize,
			selectedIds: grid.selectedIds,
			isAllSelected: grid.isAllSelected,
			selectionAnchorId: grid.selectionAnchorId
		};
		shownStates.set(grid, {
			version,
			state
		});
		return state;
	}
	async function changeQuery(grid, dataSource, change, withTotal) {
		const shown = getShownState(grid);
		change();
		grid.clearSelection();
		const outcome = await loadRows(grid, dataSource, false, withTotal, () => grid.$patch(shown));
		if (outcome !== LoadOutcome.Dropped) {
			shownStates.delete(grid);
		}
		return outcome;
	}
	async function sortByColumn(grid, dataSource, columnId, direction = null) {
		const shown = grid.shownSort;
		const toggled = shown?.columnId === columnId && shown.direction === SortDirection.Asc ? SortDirection.Desc : SortDirection.Asc;
		await changeQuery(grid, dataSource, () => {
			grid.setSort({
				columnId,
				direction: direction ?? toggled
			});
			grid.setPage(1);
		}, true);
	}
	async function clearSort(grid, dataSource) {
		await changeQuery(grid, dataSource, () => {
			grid.setSort(null);
			grid.setPage(1);
		}, true);
	}
	async function goToPage(grid, dataSource, page) {
		await changeQuery(grid, dataSource, () => {
			grid.setPage(Math.min(Math.max(1, page), grid.pageCount));
		}, false);
	}
	function goToCountedPage(grid, dataSource, page) {
		const deepest = grid.maxOffset === null ? Infinity : Math.floor(grid.maxOffset / grid.pageSize) + 1;
		const asked = Number.isFinite(page) ? Math.floor(page) : 1;
		return changeQuery(grid, dataSource, () => {
			grid.setPage(Math.min(Math.max(1, asked), deepest));
		}, true);
	}
	async function changePageSize(grid, dataSource, pageSize) {
		await changeQuery(grid, dataSource, () => {
			grid.setPageSize(pageSize);
			grid.setPage(1);
		}, false);
	}
	async function showMore(grid, dataSource) {
		if (!grid.isLoading) {
			await loadRows(grid, dataSource, true);
		}
	}
	async function retryLoad(grid, dataSource) {
		const append = grid.loadError === LoadingState.Append;
		grid.setLoadError(null);
		await loadRows(grid, dataSource, append);
	}

	const SELECTION_ACTIONS = new Set(['toggleRow', 'selectRangeTo', 'setPageSelected', 'selectAll', 'toggleGroupSelected', 'deselectRows', 'clearSelection']);
	async function loadKeepingSelection(grid, load) {
		let groupKeys = [...grid.selectedGroupKeys];
		const stopFollowing = grid.$onAction(({
			name,
			after
		}) => {
			if (SELECTION_ACTIONS.has(name)) {
				after(() => {
					groupKeys = [...grid.selectedGroupKeys];
				});
			}
		});
		const outcome = await load().finally(stopFollowing);
		if (outcome !== LoadOutcome.Dropped) {
			grid.keepLoadedSelection(groupKeys);
		}
		return outcome;
	}

	const MAX_COLLAPSED_GROUPS = 200;
	function isSameList(one, other) {
		return one.length === other.length && one.every((item, index) => item === other[index]);
	}
	function isSameSort(one, other) {
		return one?.columnId === other?.columnId && one?.direction === other?.direction;
	}
	function isWrapped(column) {
		return getWrapToggle(column).isWrapped;
	}
	function readColumnOverrides(state, defaults) {
		const defaultColumns = new Map(defaults.columns.map(column => [column.id, column]));
		const visible = {};
		const wrap = {};
		const widths = {};
		for (const column of state.columns) {
			const shown = !state.hiddenColumnIds.includes(column.id);
			if (shown === defaults.hiddenColumnIds.includes(column.id)) {
				visible[column.id] = shown;
			}
			const defaultColumn = defaultColumns.get(column.id);
			if (defaultColumn && isWrapped(column) !== isWrapped(defaultColumn)) {
				wrap[column.id] = isWrapped(column);
			}
			const width = state.columnWidths[column.id];
			if (width !== undefined && width !== (defaults.columnWidths[column.id] ?? defaultColumn?.width)) {
				widths[column.id] = Math.round(width);
			}
		}
		return {
			visible,
			wrap,
			widths
		};
	}
	function readGridSettings(state, defaults) {
		const settings = {};
		const ids = state.columns.map(column => column.id);
		if (!isSameList(ids, defaults.columns.map(column => column.id))) {
			settings.order = ids;
		}
		if (!isSameList(state.pinnedColumnIds, defaults.pinnedColumnIds)) {
			settings.pinned = [...state.pinnedColumnIds];
		}
		const overrides = Object.entries(readColumnOverrides(state, defaults)).filter(([, columns]) => Object.keys(columns).length > 0);
		Object.assign(settings, Object.fromEntries(overrides));
		if (!isSameSort(state.sort, defaults.sort)) {
			settings.sort = state.sort ? {
				...state.sort
			} : null;
		}
		if (state.pageSize !== defaults.pageSize) {
			settings.pageSize = state.pageSize;
		}
		Object.assign(settings, readStructureSettings(state, defaults));
		return settings;
	}
	function readStructureSettings(state, defaults) {
		const settings = {};
		if (!isSameSort(state.grouping, defaults.grouping)) {
			settings.grouping = state.grouping ? {
				...state.grouping
			} : null;
		}
		if (state.grouping !== null && state.collapsedGroupKeys.length > 0) {
			settings.collapsed = state.collapsedGroupKeys.slice(0, MAX_COLLAPSED_GROUPS);
		}
		if (state.isTree !== defaults.isTree) {
			settings.tree = state.isTree;
		}
		return settings;
	}
	function applyGrouping(defaultGrouping, grouping, columns) {
		if (grouping === undefined) {
			return defaultGrouping;
		}
		if (grouping === null) {
			return null;
		}
		const column = columns.find(item => item.id === grouping.columnId);
		return column?.groupable ? {
			...grouping
		} : defaultGrouping;
	}
	function orderColumns(columns, order) {
		if (!order) {
			return columns;
		}
		const byId = new Map(columns.map(column => [column.id, column]));
		const result = [...new Set(order)].filter(id => byId.has(id)).map(id => byId.get(id));
		columns.forEach((column, index) => {
			if (result.includes(column)) {
				return;
			}
			const before = columns.slice(0, index).reverse().find(item => result.includes(item));
			result.splice(before ? result.indexOf(before) + 1 : 0, 0, column);
		});
		return result;
	}
	function wrapColumn(column, wrap) {
		if (wrap === undefined || wrap === isWrapped(column)) {
			return column;
		}
		const {
			lines,
			wrap: isOn
		} = getWrapToggle(column);
		return {
			...column,
			defaultLines: column.defaultLines ?? getColumnLines(column),
			lines,
			wrap: isOn
		};
	}
	function applyVisibility(hiddenIds, visible, ids) {
		const hidden = new Set(hiddenIds);
		for (const [id, isShown] of Object.entries(visible ?? {})) {
			if (!ids.has(id)) {
				continue;
			}
			if (isShown) {
				hidden.delete(id);
			} else {
				hidden.add(id);
			}
		}
		return [...hidden];
	}
	function applyWidths(columnWidths, widths, ids) {
		const result = {
			...columnWidths
		};
		for (const [id, width] of Object.entries(widths ?? {})) {
			if (ids.has(id) && Number.isFinite(width)) {
				result[id] = clampColumnWidth(width, ColumnWidth.Min);
			}
		}
		return result;
	}
	function applySort(defaultSort, sort, columns) {
		if (sort === undefined) {
			return defaultSort;
		}
		if (sort === null) {
			return null;
		}
		const column = columns.find(item => item.id === sort.columnId);
		return column?.sortable ? {
			...sort
		} : defaultSort;
	}
	function applyGridSettings(defaults, settings, pageSizes) {
		const columns = orderColumns(defaults.columns, settings.order).map(column => wrapColumn(column, settings.wrap?.[column.id]));
		const ids = new Set(columns.map(column => column.id));
		const pageSize = settings.pageSize ?? defaults.pageSize;
		return {
			columns,
			hiddenColumnIds: applyVisibility(defaults.hiddenColumnIds, settings.visible, ids),
			pinnedColumnIds: settings.pinned?.filter(id => ids.has(id)) ?? defaults.pinnedColumnIds,
			columnWidths: applyWidths(defaults.columnWidths, settings.widths, ids),
			sort: applySort(defaults.sort, settings.sort, columns),
			pageSize: pageSizes.includes(pageSize) ? pageSize : defaults.pageSize,
			grouping: applyGrouping(defaults.grouping, settings.grouping, columns),
			collapsedGroupKeys: settings.collapsed?.filter(key => main_core.Type.isString(key)) ?? [],
			isTree: settings.tree ?? defaults.isTree
		};
	}

	const SAVE_DELAY = 500;
	function getPendingKey(gridId) {
		return `ui.data-grid.settings:${main_core.Loc.getMessage('USER_ID') ?? ''}:${gridId}`;
	}
	function takePendingSettings(gridId) {
		try {
			const pending = window.localStorage.getItem(getPendingKey(gridId));
			return pending ? JSON.parse(pending) : null;
		} catch {
			return null;
		}
	}
	function setPendingSettings(gridId, settings) {
		try {
			if (settings === null) {
				window.localStorage.removeItem(getPendingKey(gridId));
			} else {
				window.localStorage.setItem(getPendingKey(gridId), settings);
			}
		} catch {
		}
	}
	function getSettingsState(grid) {
		return {
			columns: grid.columns,
			hiddenColumnIds: grid.hiddenColumnIds,
			pinnedColumnIds: grid.pinnedColumnIds,
			columnWidths: grid.columnWidths,
			sort: grid.sort,
			pageSize: grid.pageSize,
			grouping: grid.grouping,
			collapsedGroupKeys: grid.collapsedGroupKeys,
			isTree: grid.isTree
		};
	}
	class SettingsKeeper {
		#gridId;
		#storage;
		#grid;
		#defaults;
		#saved;
		#confirmed;
		#requests = Promise.resolve();
		#queued = null;
		#timer = null;
		#stopWatch = null;
		constructor(gridId, storage, grid, defaults) {
			this.#gridId = gridId;
			this.#storage = storage;
			this.#grid = grid;
			this.#defaults = defaults;
			this.#saved = this.#read();
			this.#confirmed = this.#saved;
		}
		start(pending = null) {
			this.#saved = this.#read();
			this.#confirmed = pending ? '' : this.#saved;
			if (pending) {
				void this.#save(this.#saved);
			}
			this.#stopWatch = ui_vue3.watch(() => this.#read(), settings => this.#schedule(settings));
			main_core.Event.bind(window, 'pagehide', this.#handlePageHide);
		}
		async reset() {
			this.#cancel();
			this.#queued = null;
			setPendingSettings(this.#gridId, null);
			const none = JSON.stringify({});
			this.#saved = none;
			const reset = this.#requests.then(async () => {
				await this.#storage.reset(this.#gridId);
				this.#confirmed = none;
			});
			this.#requests = reset.catch(() => {});
			await reset;
		}
		stop() {
			this.#stopWatch?.();
			this.#stopWatch = null;
			main_core.Event.unbind(window, 'pagehide', this.#handlePageHide);
			this.#cancel();
			const settings = this.#read();
			if (settings !== this.#saved) {
				void this.#save(settings);
			}
		}
		#read() {
			return JSON.stringify(readGridSettings(getSettingsState(this.#grid), this.#defaults));
		}
		#schedule(settings) {
			this.#cancel();
			if (settings !== this.#saved) {
				this.#timer = setTimeout(() => {
					this.#timer = null;
					void this.#save(settings);
				}, SAVE_DELAY);
			}
		}
		#cancel() {
			if (this.#timer !== null) {
				clearTimeout(this.#timer);
				this.#timer = null;
			}
		}
		#save(settings) {
			this.#saved = settings;
			this.#queued = settings;
			this.#requests = this.#requests.then(() => this.#sendQueued());
			return this.#requests;
		}
		async #sendQueued() {
			const settings = this.#queued;
			if (settings === null) {
				return;
			}
			this.#queued = null;
			try {
				await this.#storage.save(this.#gridId, JSON.parse(settings));
				this.#confirmed = settings;
				if (this.#saved === settings) {
					setPendingSettings(this.#gridId, null);
				}
			} catch {
				if (this.#saved === settings) {
					this.#saved = this.#confirmed;
				}
			}
		}
		#handlePageHide = () => {
			this.#cancel();
			const settings = this.#read();
			if (settings === this.#confirmed) {
				return;
			}
			this.#queued = null;
			this.#saved = settings;
			setPendingSettings(this.#gridId, settings);
			const parsed = JSON.parse(settings);
			if (this.#storage.saveOnLeave) {
				this.#storage.saveOnLeave(this.#gridId, parsed);
			} else {
				void this.#storage.save(this.#gridId, parsed).catch(() => {});
			}
		};
	}

	const refreshes = new WeakMap();
	function holdRow(grid, rowId, delta) {
		let rows = refreshes.get(grid);
		if (!rows) {
			rows = new Map();
			refreshes.set(grid, rows);
		}
		const id = String(rowId);
		const count = (rows.get(id) ?? 0) + delta;
		if (count > 0) {
			rows.set(id, count);
		} else {
			rows.delete(id);
		}
		grid.setRowRefreshing(rowId, count > 0);
	}
	function getEditedColumns(grid, rowId) {
		const columns = getSavingColumns(grid, rowId);
		const editing = grid.editingCell;
		if (editing && String(editing.rowId) === String(rowId)) {
			columns.push(editing.columnId);
		}
		return columns;
	}
	function putRow(grid, row, request) {
		const current = grid.rows.find(item => String(item.id) === String(row.id));
		if (!current) {
			return false;
		}
		const values = {
			...row.values
		};
		getEditedColumns(grid, current.id).forEach(columnId => {
			if (columnId in current.values) {
				values[columnId] = current.values[columnId];
			}
		});
		grid.replaceRow({
			...row,
			id: current.id,
			values
		});
		markRowVersion(grid, current.id, request);
		return true;
	}
	function putHostRow(grid, row) {
		return putRow(grid, row, startRowRequest());
	}
	async function refreshRow(grid, dataSource, rowId) {
		const rowsRequest = getLastRowsRequest(grid);
		const request = startRowRequest();
		const isDropped = () => getRowsVersion(grid) > rowsRequest || isOlderThanRow(grid, rowId, request);
		holdRow(grid, rowId, 1);
		try {
			const row = await dataSource.fetchRow(rowId);
			if (isDropped()) {
				return RowRefreshOutcome.Dropped;
			}
			return putRow(grid, row, request) ? RowRefreshOutcome.Refreshed : RowRefreshOutcome.Dropped;
		} catch (error) {
			if (isDropped()) {
				return RowRefreshOutcome.Dropped;
			}
			throw error;
		} finally {
			holdRow(grid, rowId, -1);
		}
	}

	function notifyLoadError() {
		ui_notification.Center.notify({
			content: main_core.Text.encode(main_core.Loc.getMessage('UI_DATA_GRID_LOAD_ERROR') ?? ''),
			autoHideDelay: 4000
		});
	}
	function loadExtension(name) {
		return main_core.Runtime.loadExtension(name).catch(error => {
			notifyLoadError();
			throw error;
		});
	}

	const COMPACT_FORMAT = 2;
	class CompactRows {
		#columns = new Map();
		#columnOptions = new Map();
		#users = new Map();
		#options = new Map();
		#actions = new Map();
		setColumns(columns) {
			this.#columns = new Map(columns.map(column => [column.id, column]));
			this.#columnOptions = new Map(columns.map(column => [column.id, new Map((column.options ?? []).map(option => [option.id, option]))]));
		}
		hasColumns() {
			return this.#columns.size > 0;
		}
		expand(rows, answer) {
			if (answer.format !== COMPACT_FORMAT) {
				return rows;
			}
			const dictionaries = this.#readDictionaries(answer);
			return rows.map(row => this.#expandRow(row, dictionaries));
		}
		expandKnown(row) {
			const users = new Map([...this.#users].map(([id, user]) => {
				return [id, user.value];
			}));
			return {
				...row,
				values: this.#expandValues(row, {
					users,
					options: new Map(),
					actions: []
				})
			};
		}
		#readDictionaries(answer) {
			const users = new Map((answer.users ?? []).map(user => {
				return [user.id, this.#share(this.#users, user.id, user)];
			}));
			const options = new Map(Object.entries(answer.options ?? {}).map(([columnId, items]) => [columnId, new Map(items.map(option => {
				return [option.id, this.#share(this.#options, `${columnId}\n${option.id}`, option)];
			}))]));
			const actions = (answer.cellActions ?? []).map(definition => {
				return {
					key: JSON.stringify(definition),
					definition
				};
			});
			return {
				users,
				options,
				actions
			};
		}
		#share(cache, key, value) {
			const json = JSON.stringify(value);
			const known = cache.get(key);
			if (known?.json === json) {
				return known.value;
			}
			cache.set(key, {
				json,
				value
			});
			return value;
		}
		#expandValues(row, dictionaries) {
			const values = {};
			Object.entries(row.values ?? {}).forEach(([columnId, value]) => {
				const column = this.#columns.get(columnId);
				values[columnId] = column ? this.#expandValue(column, value, dictionaries) : value;
			});
			return values;
		}
		#expandRow(row, dictionaries) {
			const result = {
				...row,
				values: this.#expandValues(row, dictionaries)
			};
			if (row.actions) {
				result.actions = Object.fromEntries(Object.entries(row.actions).map(([columnId, actions]) => [columnId, actions.map(action => {
					return main_core.Type.isArray(action) ? this.#getAction(dictionaries.actions, action[0], action[1]) : action;
				})]));
			}
			return result;
		}
		#expandValue(column, value, dictionaries) {
			if (value === null || value === undefined) {
				return value;
			}
			switch (column.type) {
				case CellType.Enum:
					return main_core.Type.isArray(value) ? value.map(option => this.#getOption(column.id, option, dictionaries)) : this.#getOption(column.id, value, dictionaries);
				case CellType.User:
				case CellType.Users:
					return main_core.Type.isArray(value) ? this.#getUsers(value, dictionaries) : this.#getUser(value, dictionaries);
				case CellType.Avatars:
					return this.#expandUserLists(value, ['heads', 'members'], dictionaries);
				case CellType.TwoLines:
					return this.#expandUserLists(value, ['users'], dictionaries);
				default:
					return value;
			}
		}
		#getOption(columnId, option, dictionaries) {
			if (!main_core.Type.isString(option)) {
				return option;
			}
			return dictionaries.options.get(columnId)?.get(option) ?? this.#columnOptions.get(columnId)?.get(option) ?? {
				id: option,
				text: option,
				style: 'tinted'
			};
		}
		#getUser(user, dictionaries) {
			if (!main_core.Type.isNumber(user)) {
				return user;
			}
			return dictionaries.users.get(user) ?? {
				id: user,
				name: `#${user}`
			};
		}
		#getUsers(users, dictionaries) {
			return users.map(user => this.#getUser(user, dictionaries));
		}
		#expandUserLists(value, keys, dictionaries) {
			if (!main_core.Type.isPlainObject(value)) {
				return value;
			}
			const result = {
				...value
			};
			keys.forEach(key => {
				if (main_core.Type.isArray(result[key])) {
					result[key] = this.#getUsers(result[key], dictionaries);
				}
			});
			return result;
		}
		#getAction(actions, index, active) {
			const {
				key,
				definition
			} = actions[index] ?? {
				key: '',
				definition: {
					id: '',
					title: ''
				}
			};
			let action = this.#actions.get(`${key}\n${active}`);
			if (!action) {
				action = {
					...definition,
					active
				};
				this.#actions.set(`${key}\n${active}`, action);
			}
			return action;
		}
	}

	const CELL_TYPES = new Set(Object.values(CellType));
	function mapQueryToDto(query) {
		const dto = {
			page: query.page,
			pageSize: query.pageSize
		};
		if (query.columns) {
			dto.columns = query.columns;
		}
		if (query.withTotal === false) {
			dto.withTotal = 'N';
		}
		if (query.sort) {
			dto.sort = {
				columnId: query.sort.columnId,
				direction: query.sort.direction
			};
		}
		return Object.assign(dto, mapStructureToDto(query));
	}
	function mapStructureToDto(query) {
		const dto = {};
		if (query.grouping) {
			dto.grouping = {
				columnId: query.grouping.columnId,
				direction: query.grouping.direction
			};
			if (main_core.Type.isString(query.group)) {
				dto.group = query.group;
			}
		}
		if (query.tree) {
			dto.tree = 'Y';
			if (!main_core.Type.isNil(query.parentId)) {
				dto.parentId = query.parentId;
			}
		}
		return dto;
	}
	function mapDtoToGroupPage(dto) {
		const page = {
			groups: dto.groups.map(group => {
				const result = {
					key: String(group.key),
					value: group.value ?? null,
					count: group.count
				};
				if (group.aggregates) {
					result.aggregates = group.aggregates;
				}
				return result;
			})
		};
		if (main_core.Type.isNumber(dto.totalCount)) {
			page.totalCount = dto.totalCount;
		}
		if (main_core.Type.isBoolean(dto.hasMore)) {
			page.hasMore = dto.hasMore;
		}
		return page;
	}
	function mapSelectionToDto(selection) {
		if (selection.isAll) {
			return {
				all: 'Y'
			};
		}
		const dto = {
			ids: selection.ids
		};
		if (selection.groups && selection.groups.length > 0 && selection.grouping) {
			dto.groups = selection.groups;
			dto.grouping = selection.grouping.columnId;
		}
		return dto;
	}
	function mapDtoToRow(row) {
		return {
			id: row.id,
			values: row.values,
			editable: row.editable ?? false,
			counters: row.counters,
			actions: row.actions,
			quickActions: row.quickActions,
			editableCells: row.editableCells,
			options: row.options,
			...(main_core.Type.isNumber(row.childCount) ? {
				childCount: row.childCount
			} : {}),
			...(row.muted === true ? {
				muted: true
			} : {}),
			...(row.selectable === false ? {
				selectable: false
			} : {}),
			...(main_core.Type.isPlainObject(row.meta) ? {
				meta: row.meta
			} : {})
		};
	}
	function mapDtoToPage(dto) {
		const page = {
			rows: dto.rows.map(row => mapDtoToRow(row))
		};
		if (main_core.Type.isNumber(dto.totalCount)) {
			page.totalCount = dto.totalCount;
		}
		if (main_core.Type.isBoolean(dto.hasMore)) {
			page.hasMore = dto.hasMore;
		}
		return page;
	}
	function mapDtoToGroupActions(dto) {
		return (dto.groupActions ?? []).map(action => ({
			id: action.id,
			title: action.title,
			icon: action.icon,
			isDangerous: action.dangerous ?? false,
			control: action.control,
			confirm: action.confirm
		}));
	}
	function mapDtoToGroupActionStep(dto) {
		return {
			processed: dto.processed,
			total: dto.total,
			finished: dto.finished,
			cursor: dto.cursor ?? null,
			rows: (dto.rows ?? []).map(row => mapDtoToRow(row)),
			reload: dto.reload ?? false,
			message: dto.message,
			errors: dto.errors ?? [],
			failed: dto.failed ?? 0,
			ids: dto.ids ?? []
		};
	}
	function mapDtoToColumns(dto) {
		return dto.columns.map(column => ({
			id: column.id,
			title: column.title,
			type: CELL_TYPES.has(column.type) ? column.type : CellType.Text,
			sortable: column.sortable ?? false,
			width: column.width,
			editable: column.editable ?? false,
			options: column.options,
			currencies: column.currencies,
			multiple: column.multiple ?? false,
			filter: column.filter,
			lines: column.lines,
			view: column.view,
			hidden: column.hidden,
			section: column.section,
			quickAction: column.quickAction,
			renderer: column.renderer,
			params: column.params,
			groupable: column.groupable ?? false,
			emptyGroupTitle: column.emptyGroupTitle,
			aggregate: column.aggregate,
			viewer: column.viewer ?? false,
			hint: column.hint,
			hintHtml: column.hintHtml ?? false,
			locked: column.locked ?? false
		}));
	}

	function isActionNotSupported(error) {
		return error instanceof main_core.HttpClient.ControllerError && error.errors.some(item => item.code === 'ACTION_NOT_SUPPORTED');
	}
	function isRowNotFound(error) {
		return error instanceof main_core.HttpClient.ControllerError && error.errors.some(item => item.code === 'NOT_FOUND');
	}
	class ControllerDataSource {
		maxOffset = 100_000;
		#controller;
		#params;
		#columns = null;
		#compactRows = new CompactRows();
		#pageSchema = null;
		constructor(controller, options = {}) {
			this.#controller = controller;
			this.#params = options.params ?? {};
			if (options.schema) {
				this.#pageSchema = this.#readSchema(options.schema);
			}
		}
		#data(data) {
			const result = {
				...data
			};
			if (Object.keys(this.#params).length > 0) {
				result.params = this.#params;
			}
			if (this.#columns !== null && !('query' in data)) {
				result.columns = this.#columns;
			}
			if (this.#compactRows.hasColumns()) {
				result.format = COMPACT_FORMAT;
			}
			return result;
		}
		#expandRow(dto) {
			return mapDtoToRow(this.#compactRows.expand([dto.row], dto)[0]);
		}
		async fetch(query, options = {}) {
			this.#columns = query.columns ?? null;
			const dto = await main_core.HttpClient.action(`${this.#controller}.list`, {
				data: this.#data({
					query: mapQueryToDto(query)
				}),
				signal: options.signal
			});
			const page = dto ?? {
				rows: [],
				totalCount: 0
			};
			return mapDtoToPage({
				...page,
				rows: this.#compactRows.expand(page.rows, page)
			});
		}
		async create(draft) {
			const dto = await main_core.HttpClient.action(`${this.#controller}.create`, {
				data: this.#data({
					values: draft.values,
					group: draft.group ? {
						columnId: draft.group.columnId,
						key: draft.group.key
					} : undefined,
					parentId: draft.parentId ?? undefined
				})
			});
			if (!dto?.row) {
				throw new Error(`${this.#controller}.create answered without a row`);
			}
			const result = {
				row: this.#expandRow(dto)
			};
			if (main_core.Type.isBoolean(dto.matchesFilter)) {
				result.matchesFilter = dto.matchesFilter;
			}
			if (!main_core.Type.isNil(dto.group)) {
				result.group = String(dto.group);
			}
			if (!main_core.Type.isNil(dto.parentId)) {
				result.parentId = dto.parentId;
			}
			return result;
		}
		async moveRow(move) {
			const data = {
				id: move.id,
				position: move.position
			};
			if (move.ids && move.ids.length > 1) {
				data.ids = move.ids;
			}
			if (!main_core.Type.isNil(move.targetId)) {
				data.targetId = move.targetId;
			}
			if (move.group) {
				data.group = {
					columnId: move.group.columnId,
					key: move.group.key
				};
			}
			if (!main_core.Type.isNil(move.parentId)) {
				data.parentId = move.parentId;
			}
			data.tree = 'parentId' in move ? 'Y' : 'N';
			const dto = await main_core.HttpClient.action(`${this.#controller}.move`, {
				data: this.#data(data)
			});
			if (!dto?.rows) {
				return [];
			}
			return this.#compactRows.expand(dto.rows, dto).map(row => mapDtoToRow(row));
		}
		async moveGroup(move) {
			const data = {
				columnId: move.columnId,
				key: move.key,
				position: move.position
			};
			if (move.targetKey !== null) {
				data.targetKey = move.targetKey;
			}
			await main_core.HttpClient.action(`${this.#controller}.moveGroup`, {
				data: this.#data(data)
			});
		}
		async fetchGroups(query, options = {}) {
			const dto = await main_core.HttpClient.action(`${this.#controller}.groups`, {
				data: this.#data({
					query: mapQueryToDto(query)
				}),
				signal: options.signal
			});
			return mapDtoToGroupPage(dto ?? {
				groups: []
			});
		}
		async fetchRow(id) {
			const dto = await main_core.HttpClient.action(`${this.#controller}.row`, {
				data: this.#data({
					id
				})
			});
			if (!dto?.row) {
				throw new Error(`${this.#controller}.row answered without a row`);
			}
			return this.#expandRow(dto);
		}
		takeRow(row) {
			return mapDtoToRow(this.#compactRows.expandKnown(row));
		}
		async update(id, columnId, value) {
			const dto = await main_core.HttpClient.action(`${this.#controller}.update`, {
				data: this.#data({
					id,
					fieldId: columnId,
					value
				})
			});
			if (!dto?.row) {
				throw new Error(`${this.#controller}.update answered without a row`);
			}
			return this.#expandRow(dto);
		}
		async cellAction(id, columnId, actionId, active) {
			const data = {
				id,
				columnId,
				actionId
			};
			if (active !== undefined) {
				data.active = active ? 'Y' : 'N';
			}
			const dto = await main_core.HttpClient.action(`${this.#controller}.cellAction`, {
				data: this.#data(data)
			});
			if (!dto?.row) {
				throw new Error(`${this.#controller}.cellAction answered without a row`);
			}
			return this.#expandRow(dto);
		}
		async fetchColumns() {
			return (await this.fetchSchema()).columns;
		}
		async fetchSchema() {
			if (this.#pageSchema) {
				const schema = this.#pageSchema;
				this.#pageSchema = null;
				return schema;
			}
			const dto = await main_core.HttpClient.action(`${this.#controller}.schema`, {
				data: this.#data({})
			});
			return this.#readSchema(dto ?? {
				columns: []
			});
		}
		#readSchema(dto) {
			const columns = mapDtoToColumns(dto);
			this.#compactRows.setColumns(columns);
			return {
				columns,
				groupActions: mapDtoToGroupActions(dto)
			};
		}
		async groupAction(actionId, selection, value, cursor) {
			const dto = await main_core.HttpClient.action(`${this.#controller}.groupAction`, {
				data: this.#data({
					actionId,
					selection: mapSelectionToDto(selection),
					value,
					cursor
				})
			});
			if (!dto) {
				throw new Error(`${this.#controller}.groupAction answered without a step`);
			}
			return mapDtoToGroupActionStep(dto.rows ? {
				...dto,
				rows: this.#compactRows.expand(dto.rows, dto)
			} : dto);
		}
	}

	const CONTROLLER = 'ui.datagrid.settings';
	const SAVE_URL = `/bitrix/services/main/ajax.php?action=${CONTROLLER}.save`;
	function getSaveForm(gridId, settings) {
		const form = new FormData();
		form.append('gridId', gridId);
		form.append('settings', JSON.stringify(settings));
		form.append('sessid', main_core.Loc.getMessage('bitrix_sessid') ?? '');
		return form;
	}
	class ControllerSettingsStorage {
		#legacyGrid;
		constructor(legacyGrid = null) {
			this.#legacyGrid = legacyGrid;
		}
		async load(gridId) {
			const data = this.#legacyGrid ? {
				gridId,
				legacyGrid: this.#legacyGrid
			} : {
				gridId
			};
			const dto = await main_core.HttpClient.action(`${CONTROLLER}.get`, {
				data
			});
			return dto?.settings ?? null;
		}
		async save(gridId, settings) {
			const response = await fetch(SAVE_URL, {
				method: 'POST',
				body: getSaveForm(gridId, settings),
				credentials: 'same-origin',
				keepalive: true
			});
			const result = await response.json();
			if (result?.status !== 'success') {
				throw new Error(`${CONTROLLER}.save answered with ${result?.status ?? response.status}`);
			}
		}
		saveOnLeave(gridId, settings) {
			const sent = main_core.Type.isFunction(navigator.sendBeacon) && navigator.sendBeacon(SAVE_URL, getSaveForm(gridId, settings));
			if (!sent) {
				void this.save(gridId, settings).catch(() => {});
			}
		}
		async reset(gridId) {
			await main_core.HttpClient.action(`${CONTROLLER}.reset`, {
				data: {
					gridId
				}
			});
		}
	}

	const MIN_HEIGHT = 360;
	const BOTTOM_GAP = 16;
	function isInFixedContainer(element) {
		for (let node = element; node && node !== document.body; node = node.parentElement) {
			if (getComputedStyle(node).position === 'fixed') {
				return true;
			}
		}
		return false;
	}
	function getFillHeight(element) {
		const top = element.getBoundingClientRect().top + (isInFixedContainer(element) ? 0 : window.scrollY);
		return Math.max(MIN_HEIGHT, document.documentElement.clientHeight - top - BOTTOM_GAP);
	}

	const PARTS = ['header', 'panel', 'ear'];
	const SHADOW_VARIABLE = '--ui-data-grid-pin-header-shadow';
	const SHADOW_WAY = 8;
	function getPinShift(range, scroll) {
		if (!range) {
			return 0;
		}
		const length = range.end - range.start;
		const progress = length > 0 ? Math.min(1, Math.max(0, (scroll - range.start) / length)) : Number(scroll >= range.end);
		return range.from + (range.to - range.from) * progress;
	}
	function getPinRanges(metrics) {
		const {
			windowHeight,
			tableTop,
			tableHeight,
			headerHeight,
			panelTop,
			panelHeight,
			earTop,
			earHeight,
			earRoom
		} = metrics;
		const headerTravel = tableHeight - headerHeight;
		const header = headerTravel > 0 ? {
			start: tableTop,
			end: tableTop + headerTravel,
			from: 0,
			to: headerTravel
		} : null;
		const panelBottom = panelTop + panelHeight;
		const panelHighest = tableTop + headerHeight + panelHeight;
		const panel = panelHeight > 0 && panelBottom > panelHighest ? {
			start: panelHighest - windowHeight,
			end: panelBottom - windowHeight,
			from: panelHighest - panelBottom,
			to: 0
		} : null;
		let ear = null;
		if (earTop !== null && earRoom > 0) {
			const start = earTop + earHeight / 2 - windowHeight / 2;
			ear = {
				start,
				end: start + earRoom,
				from: 0,
				to: earRoom
			};
		}
		return {
			header,
			panel,
			ear
		};
	}
	function clampToTimeline(range) {
		if (!range) {
			return {
				start: 0,
				end: 1,
				from: 0,
				to: 0
			};
		}
		if (range.start >= 0) {
			return range;
		}
		if (range.end <= 0) {
			return {
				start: 0,
				end: 1,
				from: range.to,
				to: range.to
			};
		}
		return {
			start: 0,
			end: range.end,
			from: getPinShift(range, 0),
			to: range.to
		};
	}
	function findScroller(element) {
		for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
			const {
				overflowY
			} = getComputedStyle(node);
			if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
				return node;
			}
		}
		return null;
	}
	class WindowPin {
		#getElements;
		#root = null;
		#scroller = null;
		#isTimeline = false;
		#ranges = null;
		#frame = null;
		#written = new Map();
		#moved = new Map();
		#pageObserver = null;
		constructor(getElements) {
			this.#getElements = getElements;
		}
		start() {
			const elements = this.#getElements();
			if (!elements || this.#root) {
				return;
			}
			this.#root = elements.root;
			this.#scroller = findScroller(elements.root);
			this.#isTimeline = this.#scroller === null && CSS.supports('animation-timeline', 'scroll()');
			main_core.Dom.addClass(this.#root, this.#isTimeline ? '--pin-timeline' : '--pin-script');
			if (this.#isTimeline) {
				main_core.Event.bind(window, 'scrollend', this.#handleScroll, {
					passive: true
				});
				this.#pageObserver = new ResizeObserver(this.#handleScroll);
				this.#pageObserver.observe(document.body);
			} else {
				main_core.Event.bind(this.#scroller ?? window, 'scroll', this.#handleScroll, {
					passive: true
				});
			}
			this.update();
		}
		stop() {
			if (!this.#root) {
				return;
			}
			main_core.Event.unbind(this.#scroller ?? window, 'scroll', this.#handleScroll, {
				passive: true
			});
			main_core.Event.unbind(window, 'scrollend', this.#handleScroll, {
				passive: true
			});
			this.#pageObserver?.disconnect();
			this.#pageObserver = null;
			if (this.#frame !== null) {
				cancelAnimationFrame(this.#frame);
				this.#frame = null;
			}
			main_core.Dom.removeClass(this.#root, ['--pin-timeline', '--pin-script']);
			const root = this.#root;
			this.#written.forEach((value, name) => {
				main_core.Dom.style(root, name, null);
			});
			this.#written.clear();
			this.#moved.forEach((shifts, element) => {
				shifts.forEach((value, name) => {
					main_core.Dom.style(element, name, null);
				});
			});
			this.#moved.clear();
			this.#root = null;
			this.#scroller = null;
			this.#ranges = null;
		}
		update() {
			const elements = this.#getElements();
			if (!this.#root || !elements) {
				return;
			}
			const ranges = getPinRanges(this.#measure(elements));
			this.#ranges = ranges;
			if (this.#isTimeline) {
				PARTS.forEach(part => {
					const range = clampToTimeline(ranges[part]);
					this.#write(`--ui-data-grid-pin-${part}-start`, range.start);
					this.#write(`--ui-data-grid-pin-${part}-end`, Math.max(range.end, range.start + 1));
					this.#write(`--ui-data-grid-pin-${part}-from`, range.from);
					this.#write(`--ui-data-grid-pin-${part}-to`, range.to);
				});
				return;
			}
			const scroll = this.#getScroll();
			const current = new Set(Object.values(elements.moved).flat());
			this.#moved.forEach((shifts, element) => {
				if (!current.has(element)) {
					this.#moved.delete(element);
				}
			});
			PARTS.forEach(part => {
				this.#move(elements.moved[part], `--ui-data-grid-pin-${part}`, getPinShift(ranges[part], scroll));
			});
			const shift = getPinShift(ranges.header, scroll);
			this.#move(elements.moved.header, SHADOW_VARIABLE, Math.min(1, shift / SHADOW_WAY), '');
		}
		getShift(part) {
			return this.#root ? getPinShift(this.#ranges?.[part] ?? null, this.#getScroll()) : 0;
		}
		#getScroll() {
			return this.#scroller ? this.#scroller.scrollTop : window.scrollY;
		}
		#measure(elements) {
			const scroller = this.#scroller;
			const originTop = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
			const scroll = this.#getScroll();
			const toContent = top => top - originTop + scroll;
			const viewportTop = toContent(elements.viewport.getBoundingClientRect().top);
			const bodyBottom = toContent(elements.body.getBoundingClientRect().bottom);
			const ear = elements.ear;
			const earTab = ear?.firstElementChild;
			let earTop = null;
			let earRoom = 0;
			if (ear && earTab) {
				const earBox = ear.getBoundingClientRect();
				const tabOffset = parseFloat(getComputedStyle(earTab).marginTop) || 0;
				earTop = toContent(earBox.top) + tabOffset;
				earRoom = earBox.height - tabOffset * 2 - earTab.offsetHeight;
			}
			return {
				windowHeight: scroller ? scroller.clientHeight : document.documentElement.clientHeight,
				tableTop: viewportTop,
				tableHeight: elements.table.offsetHeight,
				headerHeight: elements.table.tHead?.offsetHeight ?? 0,
				panelTop: bodyBottom,
				panelHeight: elements.panel?.offsetHeight ?? 0,
				earTop,
				earHeight: earTab?.offsetHeight ?? 0,
				earRoom
			};
		}
		#write(name, value, unit = 'px') {
			const text = `${Math.round(value * 100) / 100}${unit}`;
			if (this.#written.get(name) !== text) {
				this.#written.set(name, text);
				main_core.Dom.style(this.#root, name, text);
			}
		}
		#move(elements, name, value, unit = 'px') {
			const text = `${Math.round(value * 100) / 100}${unit}`;
			elements.forEach(element => {
				const shifts = this.#moved.get(element) ?? new Map();
				this.#moved.set(element, shifts);
				if (shifts.get(name) !== text) {
					shifts.set(name, text);
					main_core.Dom.style(element, name, text);
				}
			});
		}
		#handleScroll = () => {
			if (this.#frame !== null) {
				return;
			}
			this.#frame = requestAnimationFrame(() => {
				this.#frame = null;
				this.update();
			});
		};
	}

	const PINNED_CELL = '.ui-data-grid-table__cell:is(.--pinned, .--service)';
	const FOCUS_ROOM = 4;
	function getSettledBounds(element) {
		const rect = element.getBoundingClientRect();
		const transform = getComputedStyle(element).transform;
		const matrix = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform) : null;
		const x = matrix?.m41 ?? 0;
		const y = matrix?.m42 ?? 0;
		return {
			left: rect.left - x,
			top: rect.top - y,
			right: rect.right - x,
			bottom: rect.bottom - y
		};
	}
	function getRevealShift(start, end, min, max) {
		if (start < min || end - start > max - min) {
			return start - min;
		}
		return end > max ? end - max : 0;
	}
	function getFreeArea(area, box, covers) {
		const free = {
			...area
		};
		for (const {
			side,
			bounds
		} of covers) {
			const across = side === 'left' || side === 'right' ? bounds.top < box.bottom && bounds.bottom > box.top : bounds.left < box.right && bounds.right > box.left;
			if (!across) {
				continue;
			}
			switch (side) {
				case 'left':
					free.left = Math.max(free.left, bounds.right);
					break;
				case 'right':
					free.right = Math.min(free.right, bounds.left);
					break;
				case 'top':
					free.top = Math.max(free.top, bounds.bottom);
					break;
				default:
					free.bottom = Math.min(free.bottom, bounds.top);
			}
		}
		return free;
	}
	function getSeenArea(viewport) {
		const frame = viewport.getBoundingClientRect();
		const scroller = viewport.scrollHeight > viewport.clientHeight ? viewport : findScroller(viewport);
		const top = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
		const bottom = scroller ? top + scroller.clientHeight : document.documentElement.clientHeight;
		return {
			area: {
				left: frame.left + viewport.clientLeft,
				top: Math.max(frame.top + viewport.clientTop, top),
				right: frame.left + viewport.clientLeft + viewport.clientWidth,
				bottom: Math.min(frame.top + viewport.clientTop + viewport.clientHeight, bottom)
			},
			scroller
		};
	}
	function getRowArea(viewport) {
		const {
			area,
			scroller
		} = getSeenArea(viewport);
		const header = viewport.querySelector('thead');
		if (!header) {
			return area;
		}
		const top = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
		const height = header.getBoundingClientRect().height;
		return {
			...area,
			top: (scroller === viewport ? top : Math.max(0, top)) + height
		};
	}
	function getGroupCovers(target, area) {
		const row = target.closest('tr');
		if (!row || row.parentElement?.tagName !== 'TBODY' || main_core.Dom.hasClass(row, 'ui-data-grid-group-row') || !row.closest('.ui-data-grid-table.--sticky-header')) {
			return [];
		}
		let header = row.previousElementSibling;
		while (header && !main_core.Dom.hasClass(header, 'ui-data-grid-group-row')) {
			header = header.previousElementSibling;
		}
		const cell = header?.firstElementChild;
		if (!cell) {
			return [];
		}
		const {
			top,
			bottom
		} = cell.getBoundingClientRect();
		return [{
			side: 'top',
			bounds: {
				left: area.left,
				top,
				right: area.right,
				bottom
			}
		}];
	}
	function getTableCovers(target, viewport, area, pinnedWidth) {
		const covers = [];
		const header = viewport.querySelector('thead');
		const headerCell = header?.querySelector('th');
		if (header && headerCell && !header.contains(target)) {
			const {
				top,
				bottom
			} = headerCell.getBoundingClientRect();
			covers.push({
				side: 'top',
				bounds: {
					left: area.left,
					top,
					right: area.right,
					bottom
				}
			});
		}
		if (pinnedWidth > 0 && !target.closest(PINNED_CELL)) {
			const {
				top,
				bottom
			} = viewport.getBoundingClientRect();
			covers.push({
				side: 'left',
				bounds: {
					left: area.left,
					top,
					right: area.left + pinnedWidth,
					bottom
				}
			});
		}
		return covers;
	}
	function revealFocus(target, options) {
		const {
			viewport,
			pinnedWidth
		} = options;
		const rect = target.getBoundingClientRect();
		if (rect.width === 0 && rect.height === 0) {
			return;
		}
		const isRow = target instanceof HTMLTableRowElement;
		const room = isRow ? 0 : FOCUS_ROOM;
		const box = {
			left: rect.left - room,
			top: rect.top - room,
			right: rect.right + room,
			bottom: rect.bottom + room
		};
		const {
			area,
			scroller
		} = getSeenArea(viewport);
		const free = getFreeArea(area, box, [...options.covers, ...getTableCovers(target, viewport, area, pinnedWidth), ...getGroupCovers(target, area)]);
		const away = shift => shift > 0 ? Math.ceil(shift) : Math.floor(shift);
		const shiftX = isRow ? 0 : away(getRevealShift(box.left, box.right, free.left, free.right));
		const shiftY = away(getRevealShift(box.top, box.bottom, free.top, free.bottom));
		if (shiftX !== 0) {
			viewport.scrollLeft += shiftX;
		}
		if (shiftY !== 0 && scroller) {
			scroller.scrollTop += shiftY;
		} else if (shiftY !== 0) {
			window.scrollBy(0, shiftY);
		}
	}

	const DURATION_MS = 200;
	const EASING = 'ease';
	function getSlideDistance(panelHeight, pinShift) {
		return Math.min(panelHeight, Math.max(0, -pinShift));
	}
	function freezePanel(panel) {
		const copy = [...panel.childNodes].map(node => node.cloneNode(true));
		main_core.Dom.clean(panel);
		copy.forEach(node => main_core.Dom.append(node, panel));
		main_core.Dom.attr(panel, {
			inert: '',
			'aria-hidden': 'true'
		});
	}
	class PanelMotion {
		#animations = [];
		#observer = null;
		#from = 0;
		#to = 0;
		#height = 0;
		#pinShift = 0;
		slide(slot, panel, to, pinShift) {
			const from = this.#getShown() ?? 1 - to;
			this.stop();
			const duration = DURATION_MS * Math.abs(to - from);
			if (duration < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
				return Promise.resolve(true);
			}
			const timing = {
				duration,
				easing: EASING,
				fill: 'both'
			};
			this.#from = from;
			this.#to = to;
			this.#height = panel.offsetHeight;
			this.#pinShift = pinShift;
			this.#animations = [slot.animate(this.#getSlotFrames(), timing), panel.animate(this.#getPanelFrames(), timing)];
			this.#observer = new ResizeObserver(() => {
				if (panel.offsetHeight !== this.#height) {
					this.#height = panel.offsetHeight;
					const frames = [this.#getSlotFrames(), this.#getPanelFrames()];
					this.#animations.forEach((animation, index) => {
						animation.effect.setKeyframes(frames[index]);
					});
				}
			});
			this.#observer.observe(panel);
			return this.#animations[0].finished.then(() => true, () => false);
		}
		stop() {
			this.#observer?.disconnect();
			this.#observer = null;
			this.#animations.forEach(animation => animation.cancel());
			this.#animations = [];
		}
		#getSlotFrames() {
			return [{
				height: `${this.#from * this.#height}px`
			}, {
				height: `${this.#to * this.#height}px`
			}];
		}
		#getPanelFrames() {
			const distance = getSlideDistance(this.#height, this.#pinShift);
			return [{
				transform: `translateY(${(1 - this.#from) * distance}px)`
			}, {
				transform: `translateY(${(1 - this.#to) * distance}px)`
			}];
		}
		#getShown() {
			const progress = this.#animations[0]?.effect?.getComputedTiming().progress;
			if (progress === undefined || progress === null) {
				return null;
			}
			return this.#from + (this.#to - this.#from) * progress;
		}
	}

	const OVERSCAN_ROWS = 10;
	const TRAILING_ROWS = 2;
	const RESERVE_ROWS = 4;
	function getRowTops(rowCount, getHeight) {
		const tops = Array.from({
			length: rowCount + 1
		});
		tops[0] = 0;
		for (let index = 0; index < rowCount; index++) {
			tops[index + 1] = tops[index] + getHeight(index);
		}
		return tops;
	}
	function getRowAt(tops, offset) {
		let low = 0;
		let high = tops.length - 1;
		while (low < high) {
			const middle = Math.ceil((low + high) / 2);
			if (tops[middle] <= offset) {
				low = middle;
			} else {
				high = middle - 1;
			}
		}
		return low;
	}
	function getVisibleRows(offset, visibleHeight, tops) {
		const rowCount = tops.length - 1;
		const total = tops[rowCount] ?? 0;
		const top = Math.max(0, offset);
		const bottom = top + visibleHeight;
		const first = top < total ? getRowAt(tops, top) : rowCount + Math.floor((top - total) * rowCount / total);
		const rowAtBottom = getRowAt(tops, bottom);
		return {
			first,
			end: tops[rowAtBottom] < bottom ? rowAtBottom + 1 : rowAtBottom
		};
	}
	function getRowWindow(offset, visibleHeight, tops, direction = 0, overscan = OVERSCAN_ROWS) {
		const rowCount = tops.length - 1;
		const total = tops[rowCount] ?? 0;
		if (rowCount <= 0 || total <= 0) {
			return {
				start: 0,
				end: Math.max(0, rowCount),
				before: 0,
				after: 0
			};
		}
		const {
			first: firstVisible,
			end: lastVisible
		} = getVisibleRows(offset, visibleHeight, tops);
		const above = direction === 1 ? Math.min(overscan, TRAILING_ROWS) : overscan;
		const below = direction === -1 ? Math.min(overscan, TRAILING_ROWS) : overscan;
		const start = Math.min(rowCount, Math.max(0, firstVisible - above));
		const end = Math.min(rowCount, Math.max(start, lastVisible + below));
		return {
			start,
			end,
			before: tops[start],
			after: total - tops[end]
		};
	}
	function getMeanRowHeight(heights) {
		if (heights.length === 0) {
			return 0;
		}
		return heights.reduce((sum, height) => sum + height, 0) / heights.length;
	}
	function holdRowWindow(previous, offset, visibleHeight, tops, direction, overscan = OVERSCAN_ROWS) {
		const rowCount = tops.length - 1;
		const total = tops[rowCount] ?? 0;
		if (previous === null || direction === 0 || previous.end > rowCount || rowCount <= 0 || total <= 0) {
			return getRowWindow(offset, visibleHeight, tops, direction, overscan);
		}
		const {
			first,
			end
		} = getVisibleRows(offset, visibleHeight, tops);
		const reserve = Math.min(RESERVE_ROWS, overscan);
		const isAheadKept = direction === 1 ? previous.end >= Math.min(rowCount, end + reserve) : previous.start <= Math.max(0, first - reserve);
		if (first < previous.start || Math.min(end, rowCount) > previous.end || !isAheadKept) {
			return getRowWindow(offset, visibleHeight, tops, direction, overscan);
		}
		return {
			start: previous.start,
			end: previous.end,
			before: tops[previous.start],
			after: total - tops[previous.end]
		};
	}
	function isSameWindow(one, other) {
		if (one === null || other === null) {
			return one === other;
		}
		return one.start === other.start && one.end === other.end && one.before === other.before && one.after === other.after;
	}
	function getWindowParts(rowWindow, tops, kept) {
		const rowCount = tops.length - 1;
		const outside = [...new Set(kept)].filter(index => {
			return index >= 0 && index < rowCount && (index < rowWindow.start || index >= rowWindow.end);
		}).sort((one, other) => one - other);
		if (outside.length === 0) {
			return {
				parts: [{
					start: rowWindow.start,
					end: rowWindow.end,
					before: rowWindow.before
				}],
				after: rowWindow.after
			};
		}
		const runs = [...outside.map(index => ({
			start: index,
			end: index + 1
		})), {
			start: rowWindow.start,
			end: rowWindow.end
		}].sort((one, other) => one.start - other.start);
		let previousEnd = 0;
		const parts = runs.map(run => {
			const part = {
				...run,
				before: tops[run.start] - tops[previousEnd]
			};
			previousEnd = run.end;
			return part;
		});
		return {
			parts,
			after: tops[rowCount] - tops[previousEnd]
		};
	}
	function readRowLayout(body, getId, offset, previous) {
		const heights = new Map();
		const positions = new Map();
		const all = [];
		let shift = null;
		const bodyTop = body?.getBoundingClientRect().top ?? 0;
		for (const element of body?.querySelectorAll('tr[aria-rowindex]') ?? []) {
			const rect = element.getBoundingClientRect();
			if (element.matches('.ui-data-grid-body-row')) {
				all.push(rect.height);
			}
			const id = getId(element);
			if (id === null) {
				continue;
			}
			const top = rect.top - bodyTop;
			heights.set(id, rect.height);
			positions.set(id, top);
			if (shift === null && top + rect.height > offset && previous.has(id)) {
				shift = top - previous.get(id);
			}
		}
		return {
			heights,
			positions,
			mean: getMeanRowHeight(all),
			shift
		};
	}

	const SCROLL_IDLE_DELAY = 150;
	let lastScrollAt = -Infinity;
	let isWatching = false;
	let idleTimer = null;
	const idleCallbacks = new Set();
	const markScroll = () => {
		lastScrollAt = performance.now();
	};
	const watch = () => {
		if (!isWatching) {
			isWatching = true;
			main_core.Event.bind(document, 'wheel', markScroll, {
				capture: true,
				passive: true
			});
			main_core.Event.bind(document, 'scroll', markScroll, {
				capture: true,
				passive: true
			});
		}
	};
	const checkIdle = () => {
		idleTimer = null;
		const rest = SCROLL_IDLE_DELAY - (performance.now() - lastScrollAt);
		if (rest > 0) {
			idleTimer = setTimeout(checkIdle, rest);
			return;
		}
		const callbacks = [...idleCallbacks];
		idleCallbacks.clear();
		callbacks.forEach(callback => callback());
	};
	function isScrolling() {
		watch();
		return performance.now() - lastScrollAt < SCROLL_IDLE_DELAY;
	}
	function afterScroll(callback) {
		watch();
		idleCallbacks.add(callback);
		idleTimer ??= setTimeout(checkIdle, SCROLL_IDLE_DELAY);
	}

	const IN_PLACE_THRESHOLD = 1;
	function findStuckGroup(headers, line) {
		let stuck = null;
		for (const header of headers) {
			if (header.top >= line) {
				break;
			}
			if (line - header.top > IN_PLACE_THRESHOLD) {
				stuck = header;
			}
		}
		return stuck?.expanded ? stuck : null;
	}
	function getStuckPush(headers, line) {
		let stuck = null;
		for (const header of headers) {
			if (header.top >= line) {
				const push = stuck ? line + stuck.height - header.top : 0;
				return stuck && push > 0 ? {
					index: stuck.index,
					push
				} : null;
			}
			if (line - header.top > IN_PLACE_THRESHOLD) {
				stuck = header;
			}
		}
		return null;
	}
	function findSeenGroup(headers, line) {
		let seen = null;
		for (const header of headers) {
			if (header.top >= line) {
				return seen ?? header;
			}
			seen = header;
		}
		return seen;
	}
	function readGroupHeaders(body) {
		return [...body.querySelectorAll(':scope > tr.ui-data-grid-group-row')].map(row => ({
			index: Number(row.getAttribute('aria-rowindex')) - 2,
			top: row.getBoundingClientRect().top,
			height: row.offsetHeight,
			expanded: row.getAttribute('aria-expanded') === 'true'
		}));
	}

	const USER_SELECTOR = '[bx-tooltip-user-id]';
	const PENDING_CLASS = '--balloon-pending';
	function createBalloonLoader(load, isLoaded) {
		let loading = null;
		let isDone = false;
		return {
			isLoaded: () => isDone || isLoaded(),
			load: () => {
				loading ??= load().then(() => {
					isDone = true;
				}, error => {
					loading = null;
					throw error;
				});
				return loading;
			}
		};
	}
	const PAGE_LOADER = createBalloonLoader(() => main_core.Runtime.loadExtension('ui.tooltip'), () => main_core.Reflection.getClass('BX.UI.TooltipBalloon') !== null);
	function watchUserBalloons(root, loader = PAGE_LOADER, delay = PENDING_DELAY) {
		if (main_core.Browser.isAndroid() || main_core.Browser.isIOS() || loader.isLoaded()) {
			return () => {};
		}
		let hovered = null;
		let pointer = {
			clientX: 0,
			clientY: 0
		};
		const tracker = createPendingTracker((key, isShown) => {
			main_core.Dom.toggleClass(root, PENDING_CLASS, isShown);
		}, delay);
		const replay = () => {
			const node = hovered;
			if (!node || !node.isConnected) {
				return;
			}
			const init = {
				...pointer,
				view: window
			};
			node.dispatchEvent(new MouseEvent('mouseover', {
				...init,
				bubbles: true
			}));
			node.dispatchEvent(new MouseEvent('mouseenter', init));
			node.dispatchEvent(new MouseEvent('mousemove', {
				...init,
				bubbles: true
			}));
		};
		const handleOver = event => {
			if (loader.isLoaded()) {
				return;
			}
			hovered = event.target.closest?.(USER_SELECTOR) ?? null;
			pointer = {
				clientX: event.clientX,
				clientY: event.clientY
			};
			if (hovered) {
				tracker.run('balloon', () => loader.load())?.then(replay, () => {});
			}
		};
		const handleMove = event => {
			if (hovered) {
				pointer = {
					clientX: event.clientX,
					clientY: event.clientY
				};
			}
		};
		const handleOut = event => {
			if (hovered && !hovered.contains(event.relatedTarget)) {
				hovered = null;
			}
		};
		main_core.Event.bind(root, 'mouseover', handleOver, {
			passive: true
		});
		main_core.Event.bind(root, 'mousemove', handleMove, {
			passive: true
		});
		main_core.Event.bind(root, 'mouseout', handleOut, {
			passive: true
		});
		return () => {
			hovered = null;
			tracker.stop();
			main_core.Dom.removeClass(root, PENDING_CLASS);
			main_core.Event.unbind(root, 'mouseover', handleOver, {
				passive: true
			});
			main_core.Event.unbind(root, 'mousemove', handleMove, {
				passive: true
			});
			main_core.Event.unbind(root, 'mouseout', handleOut, {
				passive: true
			});
		};
	}

	function apply(element, aria) {
		const button = element.querySelector('.ui-btn');
		if (!button) {
			return;
		}
		for (const [name, value] of Object.entries(aria)) {
			if (value === null) {
				button.removeAttribute(name);
			} else {
				button.setAttribute(name, String(value));
			}
		}
	}
	const vButtonAria = {
		mounted(element, {
			value
		}) {
			apply(element, value);
		},
		updated(element, {
			value
		}) {
			apply(element, value);
		}
	};

	function formatCount(count, locale) {
		try {
			return new Intl.NumberFormat(locale ?? (document.documentElement.lang || undefined)).format(count);
		} catch {
			return String(count);
		}
	}

	const SHOWN_ERRORS = 3;
	function notify(content) {
		if (content) {
			ui_notification.Center.notify({
				content: content.split('\n').map(line => main_core.Text.encode(line)).join('<br>'),
				autoHideDelay: 5000
			});
		}
	}
	function describeErrors(errors, failed) {
		if (errors.length === 0) {
			return '';
		}
		const shown = errors.slice(0, SHOWN_ERRORS).join('\n');
		const rest = Math.max(failed, errors.length) - Math.min(errors.length, SHOWN_ERRORS);
		if (rest <= 0) {
			return shown;
		}
		return `${shown}\n${main_core.Loc.getMessage('UI_DATA_GRID_GROUP_MORE_ERRORS', {
		'#COUNT#': formatCount(rest)
	}) ?? ''}`;
	}
	async function applyResult(grid, dataSource, result) {
		if (result.reload) {
			await loadRows(grid, dataSource);
			return;
		}
		const rows = result.rows ?? [];
		if (rows.length > 0) {
			rows.forEach(row => grid.replaceRow(row));
			await refreshRows(grid, dataSource, true);
		}
	}
	async function applyKeepingSelection(grid, dataSource, result) {
		if (result.reload) {
			await loadKeepingSelection(grid, () => loadRows(grid, dataSource));
		} else {
			await applyResult(grid, dataSource, result);
			if ((result.rows?.length ?? 0) > 0) {
				grid.keepLoadedSelection([...grid.selectedGroupKeys]);
			}
		}
		grid.deselectRows(result.deselectIds ?? []);
	}
	function isSelectionKept(result) {
		return Boolean(result.keepSelection || result.deselectIds);
	}
	function releaseSelection(grid, selection, takenIds, finished) {
		const isByFilter = selection.isAll || (selection.groups?.length ?? 0) > 0;
		if (isByFilter || !finished && takenIds.length === 0) {
			grid.clearSelection();
			return;
		}
		grid.deselectRows(finished ? selection.ids : takenIds);
	}
	function addStep(done, step) {
		const errors = [...done.errors, ...(step.errors ?? [])];
		return {
			last: step,
			rows: [...done.rows, ...(step.rows ?? [])],
			reload: done.reload || Boolean(step.reload),
			takenIds: [...done.takenIds, ...(step.ids ?? [])],
			errors,
			failed: Math.max(step.failed ?? 0, errors.length)
		};
	}
	function getSummary(step, failed) {
		if (step.message) {
			return step.message;
		}
		return (step.finished ? main_core.Loc.getMessage('UI_DATA_GRID_GROUP_DONE', {
			'#COUNT#': formatCount(step.processed - failed)
		}) : main_core.Loc.getMessage('UI_DATA_GRID_GROUP_STOPPED', {
			'#DONE#': formatCount(step.processed),
			'#TOTAL#': formatCount(step.total)
		})) ?? '';
	}
	async function runSteps(grid, dataSource, action, value) {
		const groupAction = dataSource.groupAction?.bind(dataSource);
		if (!groupAction) {
			return;
		}
		const selection = grid.selection;
		let done = {
			last: {
				processed: 0,
				total: selection.count,
				finished: false,
				cursor: null
			},
			rows: [],
			reload: false,
			takenIds: [],
			errors: [],
			failed: 0
		};
		let failure = null;
		try {
			do {
				done = addStep(done, await groupAction(action.id, selection, value, done.last.cursor ?? null));
				const progress = grid.groupProgress;
				if (progress) {
					grid.setGroupProgress({
						...progress,
						processed: done.last.processed,
						total: done.last.total
					});
				}
			} while (!done.last.finished && !grid.groupProgress?.stopped);
		} catch (error) {
			failure = error;
		}
		await applyResult(grid, dataSource, {
			rows: done.rows,
			reload: done.reload
		});
		releaseSelection(grid, selection, done.takenIds, done.last.finished);
		if (failure !== null) {
			notify(describeErrors(done.errors, done.failed));
			throw failure;
		}
		notify(getSummary(done.last, done.failed));
		notify(describeErrors(done.errors, done.failed));
	}
	async function runGroupAction(grid, dataSource, action, value) {
		if (grid.groupActionsLock) {
			return;
		}
		grid.setGroupProgress({
			actionId: action.id,
			title: action.title,
			processed: 0,
			total: grid.selection.count,
			stoppable: !action.onClick,
			stopped: false
		});
		try {
			if (action.onClick) {
				const result = (await action.onClick(grid.selection, value)) || {};
				if (isSelectionKept(result)) {
					await applyKeepingSelection(grid, dataSource, result);
				} else {
					await applyResult(grid, dataSource, result);
					grid.clearSelection();
				}
				notify(result.message ?? '');
			} else {
				await runSteps(grid, dataSource, action, value);
			}
		} catch (error) {
			const isControllerError = error instanceof main_core.HttpClient.ControllerError && Boolean(error.message);
			notify(isControllerError ? error.message : main_core.Loc.getMessage('UI_DATA_GRID_SAVE_ERROR') ?? '');
		} finally {
			grid.setGroupProgress(null);
		}
	}

	const FIT_TOLERANCE = 1;
	function getFittingActions(widths, room, gap, moreWidth) {
		const total = widths.reduce((sum, width, index) => sum + width + (index > 0 ? gap : 0), 0);
		if (total <= room + FIT_TOLERANCE) {
			return null;
		}
		let taken = moreWidth;
		let count = 0;
		for (const width of widths) {
			if (taken + gap + width > room + FIT_TOLERANCE) {
				break;
			}
			taken += gap + width;
			count++;
		}
		return count;
	}

	function getButtonNode(ref) {
		return ref.button.getContainer();
	}

	function getConfirmMessage(action, count) {
		const confirm = action.confirm ?? action.isDangerous;
		const text = main_core.Type.isStringFilled(confirm) ? confirm : main_core.Loc.getMessage('UI_DATA_GRID_GROUP_CONFIRM', {
			'#TITLE#': action.title,
			'#COUNT#': formatCount(count)
		}) ?? '';
		return main_core.Text.encode(text);
	}
	const ActionPanel = ui_vue3.defineComponent({
		name: 'UiDataGridActionPanel',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_system_menu_vue.BMenu,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		directives: {
			buttonAria: vButtonAria,
			hint: vHint,
			'overflow-hint': vOverflowHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			position: {
				type: String,
				default: ActionPanelPosition.Bottom
			}
		},
		setup() {
			return {
				hint,
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ButtonState: ui_vue3_components_button.ButtonState,
				Outline: ui_iconSet_api_core.Outline,
				popups: {
					dialog: null,
					picker: null,
					bar: null,
					tracker: null,
					isUnmounted: false,
					fitObserver: null,
					actionWidths: new Map(),
					moreWidth: 0
				}
			};
		},
		data() {
			return {
				menuAction: null,
				pendingActionIds: [],
				fitCount: null,
				isMoreShown: false
			};
		},
		computed: {
			selectedText() {
				const code = this.grid.isAllSelected ? 'UI_DATA_GRID_ALL_SELECTED' : 'UI_DATA_GRID_SELECTED';
				return main_core.Loc.getMessage(code, {
					'#COUNT#': formatCount(this.grid.selectedCount)
				}) ?? '';
			},
			clearSelectionLabel() {
				const count = formatCount(this.grid.selectedCount);
				return main_core.Loc.getMessage('UI_DATA_GRID_CLEAR_SELECTION_COUNT', {
					'#COUNT#': count
				}) ?? '';
			},
			isLocked() {
				return this.grid.groupActionsLock !== null;
			},
			lockText() {
				const reason = this.grid.groupActionsLock?.reason ?? '';
				return reason || (main_core.Loc.getMessage('UI_DATA_GRID_GROUP_LOCKED') ?? '');
			},
			lockHint() {
				return this.isLocked ? hint(this.lockText) : '';
			},
			isTop() {
				return this.position === ActionPanelPosition.Top;
			},
			actions() {
				return this.context.groupActions;
			},
			hiddenActions() {
				return this.fitCount === null ? [] : this.actions.slice(this.fitCount);
			},
			isHiddenPending() {
				return this.hiddenActions.some(action => this.isActionPending(action));
			},
			canSelectAll() {
				return !this.grid.isAllSelected && this.grid.isPageSelected && this.grid.totalCount > this.grid.rows.length;
			},
			selectAllText() {
				return main_core.Loc.getMessage('UI_DATA_GRID_SELECT_ALL', {
					'#COUNT#': formatCount(this.grid.totalCount)
				}) ?? '';
			},
			progressText() {
				const progress = this.grid.groupProgress;
				if (!progress) {
					return '';
				}
				return (progress.stoppable ? main_core.Loc.getMessage('UI_DATA_GRID_GROUP_PROGRESS', {
					'#TITLE#': progress.title,
					'#DONE#': formatCount(progress.processed),
					'#TOTAL#': formatCount(progress.total)
				}) : main_core.Loc.getMessage('UI_DATA_GRID_GROUP_RUNNING', {
					'#TITLE#': progress.title
				})) ?? '';
			},
			menuOptions() {
				const action = this.menuAction;
				const options = action.control?.type === 'enum' ? action.control.options : [];
				return {
					bindElement: this.getActionNode(action),
					items: options.map(option => ({
						id: `ui-data-grid-group-option-${option.id}`,
						title: option.text,
						onClick: () => this.proceed(action, option.id)
					}))
				};
			}
		},
		watch: {
			isLocked(isLocked) {
				if (isLocked) {
					this.menuAction = null;
					this.isMoreShown = false;
				}
			},
			'grid.groupProgress': {
				flush: 'post',
				handler() {
					this.renderProgress();
				}
			}
		},
		created() {
			this.popups.tracker = createPendingTracker((actionId, isShown) => {
				const rest = this.pendingActionIds.filter(id => id !== actionId);
				this.pendingActionIds = isShown ? [...rest, actionId] : rest;
			});
		},
		mounted() {
			if (this.isTop) {
				this.popups.fitObserver = new ResizeObserver(() => this.fitActions());
				this.popups.fitObserver.observe(this.$el);
				this.fitActions();
			}
		},
		updated() {
			this.fitActions();
		},
		beforeUnmount() {
			this.popups.fitObserver?.disconnect();
			this.popups.isUnmounted = true;
			this.popups.tracker?.stop();
			this.popups.dialog?.destroy();
			this.popups.picker?.destroy();
		},
		methods: {
			getActionNode(action) {
				if (this.hiddenActions.includes(action)) {
					return getButtonNode(this.$refs.moreButton);
				}
				const refs = this.$refs[`action-${action.id}`];
				return getButtonNode(Array.isArray(refs) ? refs[0] : refs);
			},
			handleAction(action) {
				if (this.isLocked) {
					return;
				}
				switch (action.control?.type) {
					case 'enum':
						this.menuAction = action;
						break;
					case 'user':
						this.openUserDialog(action);
						break;
					case 'date':
						this.openDatePicker(action, Boolean(action.control.withTime));
						break;
					default:
						this.proceed(action, null);
				}
			},
			load(name, open, action = null) {
				const loading = action ? this.popups.tracker?.run(action.id, () => loadExtension(name)) : loadExtension(name);
				loading?.then(extension => {
					if (!this.popups.isUnmounted) {
						open(extension);
					}
				}).catch(() => {});
			},
			openUserDialog(action) {
				this.load('ui.entity-selector', ({
					Dialog
				}) => {
					this.showUserDialog(action, Dialog);
				}, action);
			},
			showUserDialog(action, EntityDialog) {
				this.popups.dialog?.destroy();
				this.popups.dialog = new EntityDialog({
					targetNode: this.getActionNode(action),
					multiple: false,
					dropdownMode: true,
					hideOnSelect: true,
					enableSearch: true,
					width: 360,
					height: 380,
					entities: [{
						id: 'user',
						options: {
							intranetUsersOnly: true,
							inviteEmployeeLink: false
						}
					}],
					events: {
						'Item:onSelect': event => {
							const item = event.getData().item;
							this.proceed(action, Number(item.getId()));
						}
					}
				});
				this.popups.dialog.show();
			},
			openDatePicker(action, withTime) {
				this.load('ui.date-picker', extension => {
					this.showDatePicker(action, withTime, extension);
				}, action);
			},
			showDatePicker(action, withTime, {
				DatePicker,
				DatePickerEvent
			}) {
				let picked = null;
				const commit = () => {
					if (picked) {
						this.proceed(action, Math.floor(fromWallClock(picked.getTime() / 1000, withTime)));
						picked = null;
					}
				};
				this.popups.picker?.destroy();
				this.popups.picker = new DatePicker({
					targetNode: this.getActionNode(action),
					selectionMode: 'single',
					enableTime: withTime,
					hideOnSelect: !withTime,
					autoHide: true,
					popupOptions: {
						events: {
							onClose: () => {
								if (withTime) {
									commit();
								}
							}
						}
					}
				});
				this.popups.picker.subscribe(DatePickerEvent.SELECT, event => {
					picked = event.getData().date;
					if (!withTime) {
						commit();
					}
				});
				this.popups.picker.show();
			},
			proceed(action, value) {
				this.menuAction = null;
				const confirm = action.confirm ?? action.isDangerous;
				if (!confirm) {
					this.run(action, value);
					return;
				}
				const message = getConfirmMessage(action, this.grid.selectedCount);
				this.load('ui.dialogs.messagebox', ({
					MessageBox
				}) => {
					MessageBox.confirm(message, action.title, box => {
						box.close();
						this.run(action, value);
					}, action.title, null, null, true);
				}, action);
			},
			getMoreOptions() {
				return {
					bindElement: getButtonNode(this.$refs.moreButton),
					items: this.hiddenActions.map(action => ({
						id: `ui-data-grid-group-more-${action.id}`,
						title: action.title,
						icon: action.icon,
						design: action.isDangerous ? ui_system_menu_vue.MenuItemDesign.Alert : ui_system_menu_vue.MenuItemDesign.Default,
						onClick: () => {
							this.isMoreShown = false;
							this.handleAction(action);
						}
					}))
				};
			},
			isActionShown(index) {
				return this.fitCount === null || index < this.fitCount;
			},
			fitActions() {
				const line = this.$refs.actions;
				if (!this.isTop || !line) {
					return;
				}
				const widths = this.popups.actionWidths;
				const slots = [...line.querySelectorAll(':scope > [data-action-id]')];
				slots.forEach((slot, index) => {
					if (this.isActionShown(index)) {
						widths.set(slot.dataset.actionId, slot.getBoundingClientRect().width);
					}
				});
				const more = this.$refs.more;
				if (more && this.fitCount !== null) {
					this.popups.moreWidth = more.getBoundingClientRect().width;
				}
				if (this.actions.some(action => !widths.has(action.id))) {
					this.fitCount = null;
					return;
				}
				const gap = Number.parseFloat(getComputedStyle(line).columnGap) || 0;
				this.fitCount = getFittingActions(this.actions.map(action => widths.get(action.id)), line.clientWidth, gap, this.popups.moreWidth);
				if (this.fitCount === null) {
					this.isMoreShown = false;
				}
			},
			isActionPending(action) {
				return this.pendingActionIds.includes(action.id);
			},
			run(action, value) {
				void runGroupAction(this.grid, this.context.dataSource, action, value);
			},
			renderProgress() {
				const progress = this.grid.groupProgress;
				const node = this.$refs.progress;
				if (!progress?.stoppable || !node) {
					this.popups.bar = null;
					return;
				}
				this.load('ui.progressbar', ({
					ProgressBar
				}) => {
					this.updateProgress(ProgressBar);
				});
			},
			updateProgress(ProgressBar) {
				const progress = this.grid.groupProgress;
				const node = this.$refs.progress;
				if (!progress?.stoppable || !node) {
					return;
				}
				if (!this.popups.bar) {
					this.popups.bar = new ProgressBar({
						maxValue: Math.max(1, progress.total),
						value: progress.processed,
						colorBar: 'var(--ui-color-accent-main-primary)',
						colorTrack: 'var(--ui-color-base-7)'
					});
					this.popups.bar.renderTo(node);
				}
				this.popups.bar.setMaxValue(Math.max(1, progress.total));
				this.popups.bar.update(progress.processed);
			}
		},
		template: `
		<div
			class="ui-data-grid-action-panel"
			:class="{ '--top': isTop }"
			role="region"
			:aria-label="loc('UI_DATA_GRID_ACTION_PANEL')"
		>
			<div v-if="grid.selectedCount > 0" class="ui-data-grid-action-panel__summary">
				<span
					v-hint="hint(loc('UI_DATA_GRID_CLEAR_SELECTION'))"
					v-button-aria="{ 'aria-label': clearSelectionLabel }"
					class="ui-data-grid-action-panel__count"
					data-ui-tooltip=""
					data-testid="ui-data-grid-action-panel-summary"
				>
					<UiButton
						:text="selectedText"
						:leftIcon="Outline.CROSS_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						:disabled="Boolean(grid.groupProgress)"
						:dataset="{ testid: 'ui-data-grid-clear-selection' }"
						@click="grid.clearSelection()"
					/>
				</span>
				<span v-if="canSelectAll && !grid.groupProgress" class="ui-data-grid-action-panel__select-all">
					<UiButton
						:text="selectAllText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="{ testid: 'ui-data-grid-select-all' }"
						@click="grid.selectAll()"
					/>
				</span>
				<span class="ui-data-grid-action-panel__divider" aria-hidden="true"/>
			</div>
			<div
				v-if="grid.groupProgress"
				class="ui-data-grid-action-panel__progress"
				role="status"
				aria-live="polite"
				data-testid="ui-data-grid-group-progress"
			>
				<TextSm>{{ progressText }}</TextSm>
				<template v-if="grid.groupProgress.stoppable">
					<span ref="progress" class="ui-data-grid-action-panel__bar"/>
					<span class="ui-data-grid-action-panel__action">
						<UiButton
							:text="loc('UI_DATA_GRID_GROUP_STOP')"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.PLAIN_NO_ACCENT"
							:disabled="grid.groupProgress.stopped"
							:dataset="{ testid: 'ui-data-grid-group-stop' }"
							@click="grid.stopGroupAction()"
						/>
					</span>
				</template>
			</div>
			<div v-else ref="actions" class="ui-data-grid-action-panel__actions">
				<span
					v-for="(action, index) in actions"
					v-show="isActionShown(index)"
					v-hint="lockHint"
					:key="action.id"
					class="ui-data-grid-action-panel__action"
					:data-action-id="action.id"
					:data-ui-tooltip="isLocked ? '' : null"
					:aria-busy="isActionPending(action) || null"
				>
					<UiButton
						:ref="'action-' + action.id"
						:text="action.title"
						:leftIcon="action.icon ?? null"
						:size="isTop ? ButtonSize.SMALL : ButtonSize.MEDIUM"
						:style="AirButtonStyle.PLAIN"
						:state="isActionPending(action) ? ButtonState.WAITING : null"
						:disabled="isLocked"
						:dropdown="Boolean(action.control)"
						:dataset="{ testid: 'ui-data-grid-group-action-' + action.id }"
						@click="handleAction(action)"
					/>
				</span>
				<span
					v-if="isTop"
					v-show="fitCount !== null"
					v-hint="lockHint"
					ref="more"
					class="ui-data-grid-action-panel__action"
					:data-ui-tooltip="isLocked ? '' : null"
				>
					<UiButton
						ref="moreButton"
						:text="loc('UI_DATA_GRID_GROUP_MORE')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						:state="isHiddenPending ? ButtonState.WAITING : null"
						:disabled="isLocked"
						:dropdown="true"
						:dataset="{ testid: 'ui-data-grid-group-more' }"
						@click="isMoreShown = !isMoreShown"
					/>
				</span>
				<BMenu v-if="isMoreShown" :options="getMoreOptions()" @close="isMoreShown = false"/>
				<BMenu v-if="menuAction" :options="menuOptions" @close="menuAction = null"/>
			</div>
			<div
				class="ui-data-grid-action-panel__lock"
				role="status"
				data-testid="ui-data-grid-group-lock"
			>
				<template v-if="isLocked">
					<BIcon
						class="ui-data-grid-action-panel__lock-icon"
						:name="Outline.LOCK_M"
						:size="20"
						color="currentColor"
						aria-hidden="true"
					/>
					<TextSm v-overflow-hint class="ui-data-grid-action-panel__lock-text">{{ lockText }}</TextSm>
				</template>
			</div>
		</div>
	`
	});

	const EmptyState = ui_vue3.defineComponent({
		name: 'UiDataGridEmptyState',
		components: {
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				IllustrationName: ui_system_illustration_vue.IllustrationName
			};
		},
		computed: {
			options() {
				return this.grid.emptyView;
			},
			hasFailed() {
				return this.grid.loadError === LoadingState.Replace;
			},
			isCustom() {
				return !this.hasFailed && Boolean(this.options.component);
			},
			title() {
				if (this.hasFailed) {
					return main_core.Loc.getMessage('UI_DATA_GRID_LOAD_ERROR_TITLE') ?? '';
				}
				return this.options.title ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_TITLE') ?? '';
			},
			description() {
				if (this.hasFailed) {
					return main_core.Loc.getMessage('UI_DATA_GRID_LOAD_ERROR_DESCRIPTION') ?? '';
				}
				return this.options.description ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_DESCRIPTION') ?? '';
			},
			actionText() {
				return this.hasFailed ? main_core.Loc.getMessage('UI_DATA_GRID_LOAD_RETRY') ?? '' : this.options.actionText ?? '';
			}
		},
		methods: {
			handleAction() {
				if (this.hasFailed) {
					void retryLoad(this.grid, this.context.dataSource);
					return;
				}
				this.options.onAction?.();
			}
		},
		template: `
		<div
			class="ui-data-grid-empty-state"
			:class="{ '--custom': isCustom }"
			:data-failed="hasFailed || null"
			data-testid="ui-data-grid-empty-state"
		>
			<component :is="options.component" v-if="isCustom" :filtered="grid.isFiltered"/>
			<template v-else>
				<UiIllustration :name="options.illustration ?? IllustrationName.EMPTY_SEARCH" :size="120"/>
				<HeadlineXs tag="div">{{ title }}</HeadlineXs>
				<TextSm tag="p" class="ui-data-grid-empty-state__description">{{ description }}</TextSm>
				<span v-if="actionText" class="ui-data-grid-empty-state__action">
					<UiButton
						:text="actionText"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE"
						:dataset="{ testid: 'ui-data-grid-empty-state-action' }"
						@click="handleAction"
					/>
				</span>
			</template>
		</div>
	`
	});

	const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
	function getGroupImageSource(value) {
		const first = main_core.Type.isArray(value) ? value[0] : value;
		if (!main_core.Type.isPlainObject(first)) {
			return null;
		}
		const {
			image,
			avatar
		} = first;
		const source = image?.src ?? avatar;
		return main_core.Type.isStringFilled(source) ? source : null;
	}
	function renderGroupImage(source, className) {
		const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
		svg.setAttribute('class', className);
		const image = document.createElementNS(SVG_NAMESPACE, 'image');
		image.setAttribute('href', source);
		image.setAttribute('width', '100%');
		image.setAttribute('height', '100%');
		image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
		svg.append(image);
		return svg;
	}

	function range(from, to) {
		return Array.from({
			length: to - from + 1
		}, (_, index) => from + index);
	}
	const PAGE_SIDE_SLOTS = 3;
	function getPageSides(first, last, pageCount) {
		return {
			before: first <= PAGE_SIDE_SLOTS + 1 ? range(1, first - 1) : [1, null, first - 1],
			after: pageCount - last <= PAGE_SIDE_SLOTS ? range(last + 1, pageCount) : [last + 1, null, pageCount],
			room: Math.min(PAGE_SIDE_SLOTS, pageCount - 1)
		};
	}

	const GROUP_LIST_MAX_HEIGHT = 390;
	const GridFooter = ui_vue3.defineComponent({
		name: 'UiDataGridFooter',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_system_menu_vue.BMenu,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		directives: {
			buttonAria: vButtonAria,
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			},
			view: {
				from: GRID_VIEW_KEY,
				default: null
			}
		},
		setup() {
			return {
				hint,
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_core.Outline,
				wave: {
					stop: null
				}
			};
		},
		data() {
			return {
				isPageSizeMenuShown: false,
				menuAnchor: null,
				groupListOptions: null,
				waveCollapsed: null
			};
		},
		computed: {
			isPaged() {
				return this.grid.paginationMode === PaginationMode.Pages;
			},
			isGrouped() {
				return this.grid.grouping !== null;
			},
			hasPages() {
				return this.isPaged && !this.isGrouped && this.grid.pageCount > 1;
			},
			firstPage() {
				return this.isPaged ? this.grid.page : this.grid.visiblePage;
			},
			lastPage() {
				return this.isPaged ? this.grid.lastLoadedPage : this.grid.visiblePage;
			},
			rangeText() {
				if (this.isGrouped) {
					return this.groupedText;
				}
				const range = getRowRange(this.firstPage, this.lastPage, this.grid.pageSize, this.grid.totalCount);
				if (range === null) {
					return '';
				}
				return main_core.Loc.getMessage('UI_DATA_GRID_RANGE', {
					'#FROM#': formatCount(range.from),
					'#TO#': formatCount(range.to),
					'#TOTAL#': formatCount(this.grid.totalCount)
				}) ?? '';
			},
			groupedText() {
				const total = main_core.Loc.getMessage('UI_DATA_GRID_GROUPED_TOTAL', {
					'#COUNT#': formatCount(this.grid.totalCount)
				}) ?? '';
				const count = this.grid.groups.length;
				const groups = main_core.Loc.getMessagePlural('UI_DATA_GRID_GROUP_COUNT', count, {
					'#COUNT#': this.grid.hasMoreGroups ? `${formatCount(count)}+` : formatCount(count)
				}) ?? '';
				return `${total} · ${groups}`;
			},
			hasGroupList() {
				return this.isGrouped && this.grid.groups.length > 0;
			},
			collapsesAll() {
				if (this.waveCollapsed !== null) {
					return !this.waveCollapsed;
				}
				return this.grid.groups.some(group => !this.grid.collapsedGroupKeys.includes(group.key));
			},
			pageText() {
				return this.firstPage === this.lastPage ? String(this.firstPage) : `${this.firstPage}–${this.lastPage}`;
			},
			pageSizeLabel() {
				const code = this.isGrouped ? 'UI_DATA_GRID_GROUP_PAGE_SIZE' : 'UI_DATA_GRID_PAGE_SIZE';
				return main_core.Loc.getMessage(code, {
					'#COUNT#': String(this.grid.pageSize)
				}) ?? '';
			},
			pageFieldLabel() {
				if (this.firstPage === this.lastPage) {
					return this.pageLabel(this.firstPage);
				}
				return main_core.Loc.getMessage('UI_DATA_GRID_PAGES_OF', {
					'#FROM#': String(this.firstPage),
					'#TO#': String(this.lastPage),
					'#COUNT#': String(this.grid.pageCount)
				}) ?? '';
			},
			pageFieldChars() {
				return Math.max(String(this.grid.pageCount).length, this.pageText.length);
			},
			pageSides() {
				return getPageSides(this.firstPage, this.lastPage, this.grid.pageCount);
			},
			pageSideStyle() {
				return {
					'--ui-data-grid-footer-side-slots': this.pageSides.room,
					'--ui-data-grid-footer-page-chars': String(this.grid.pageCount).length
				};
			},
			pageSizeGridMenuOptions() {
				return {
					bindElement: this.menuAnchor,
					items: this.grid.pageSizes.map(size => ({
						id: `ui-data-grid-page-size-${size}`,
						title: String(size),
						isSelected: size === this.grid.pageSize,
						onClick: () => {
							void changePageSize(this.grid, this.context.dataSource, size);
						}
					}))
				};
			}
		},
		watch: {
			'grid.structureVersion': 'stopWave',
			'grid.grouping': 'stopWave'
		},
		beforeUnmount() {
			this.stopWave();
		},
		methods: {
			openGroupList() {
				const column = this.grid.columns.find(item => item.id === this.grid.grouping?.columnId);
				const emptyTitle = column?.emptyGroupTitle ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';
				this.groupListOptions = {
					bindElement: getButtonNode(this.$refs.groupListButton),
					maxHeight: GROUP_LIST_MAX_HEIGHT,
					items: this.grid.groups.map(group => {
						const source = getGroupImageSource(group.value);
						return {
							id: `ui-data-grid-group-toc-${group.key}`,
							title: getGroupTitle(group.value, emptyTitle, column?.type),
							counter: {
								value: group.count,
								useAirDesign: true,
								style: ui_cnt.CounterStyle.TINTED_NO_ACCENT,
								maxValue: Number.MAX_SAFE_INTEGER
							},
							svg: source === null ? undefined : ui_vue3.markRaw(renderGroupImage(source, 'ui-data-grid-footer__group-image')),
							onClick: () => {
								this.stopWave();
								openGroup(this.grid, this.context.dataSource, group.key);
							}
						};
					})
				};
			},
			toggleAllGroups() {
				const collapsed = this.collapsesAll;
				this.stopWave();
				this.waveCollapsed = collapsed;
				const stop = setGroupsCollapsedInWave(this.grid, {
					collapsed,
					fromGroupKey: this.view?.getSeenGroupKey() ?? null,
					animated: !matchMedia('(prefers-reduced-motion: reduce)').matches,
					onEnd: () => {
						this.wave.stop = null;
						this.waveCollapsed = null;
					}
				});
				this.wave.stop = this.waveCollapsed === null ? null : stop;
			},
			stopWave() {
				this.wave.stop?.();
				this.wave.stop = null;
				this.waveCollapsed = null;
			},
			openPageSizeMenu() {
				this.menuAnchor = getButtonNode(this.$refs.pageSizeButton);
				this.isPageSizeMenuShown = true;
			},
			handlePage(page) {
				void goToPage(this.grid, this.context.dataSource, page);
			},
			pageLabel(page) {
				return main_core.Loc.getMessage('UI_DATA_GRID_PAGE_OF', {
					'#PAGE#': String(page),
					'#COUNT#': String(this.grid.pageCount)
				}) ?? '';
			},
			handlePageField(event) {
				const field = event.target;
				if (event.key === 'Escape') {
					field.value = this.pageText;
					field.blur();
					return;
				}
				if (event.key !== 'Enter') {
					return;
				}
				const page = Number.parseInt(field.value, 10);
				if (Number.isNaN(page)) {
					field.value = this.pageText;
					return;
				}
				const target = Math.min(Math.max(page, 1), this.grid.pageCount);
				field.value = String(target);
				if (target !== this.firstPage || this.firstPage !== this.lastPage) {
					this.handlePage(target);
				}
			},
			resetPageField(event) {
				const field = event.target;
				field.value = this.pageText;
			}
		},
		template: `
		<div
			class="ui-data-grid-footer"
			:class="['--density-' + grid.density, { '--paged': hasPages }]"
			data-testid="ui-data-grid-footer"
		>
			<div class="ui-data-grid-footer__part --range">
				<span
					v-if="hasGroupList"
					v-button-aria="{ 'aria-haspopup': 'menu' }"
					class="ui-data-grid-footer__control --groups"
				>
					<UiButton
						ref="groupListButton"
						:text="rangeText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-range' }"
						dropdown
						@click="openGroupList"
					/>
				</span>
				<TextXs
					v-else
					class="ui-data-grid-footer__range"
					data-testid="ui-data-grid-range"
					:aria-live="isPaged ? 'polite' : null"
				>{{ rangeText }}</TextXs>
			</div>
			<div v-if="isPaged || isGrouped" class="ui-data-grid-footer__part --page-size">
				<TextXs class="ui-data-grid-footer__label --page-size">
					{{ loc(isGrouped ? 'UI_DATA_GRID_GROUP_PAGE_SIZE_LABEL' : 'UI_DATA_GRID_PAGE_SIZE_LABEL') }}
				</TextXs>
				<span
					v-button-aria="{
						'aria-label': pageSizeLabel,
						'aria-haspopup': 'menu',
					}"
					class="ui-data-grid-footer__control"
				>
					<UiButton
						ref="pageSizeButton"
						:text="String(grid.pageSize)"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-page-size' }"
						dropdown
						@click="openPageSizeMenu"
					/>
				</span>
			</div>
			<nav
				v-if="hasPages"
				class="ui-data-grid-footer__pages"
				:aria-label="loc('UI_DATA_GRID_PAGINATION')"
			>
				<button
					v-hint="hint(loc('UI_DATA_GRID_PREV_PAGE'))"
					type="button"
					class="ui-data-grid-footer__step"
					data-ui-tooltip=""
					data-testid="ui-data-grid-prev-page"
					:aria-label="loc('UI_DATA_GRID_PREV_PAGE')"
					:disabled="grid.page === 1"
					@click="handlePage(grid.page - 1)"
				>
					<BIcon :name="Outline.CHEVRON_LEFT_L" :size="20" color="currentColor"/>
				</button>
				<template v-for="side in ['before', 'after']" :key="side">
					<span
						class="ui-data-grid-footer__side"
						:class="'--' + side"
						:style="pageSideStyle"
					>
						<template
							v-for="(pageSlot, index) in pageSides[side]"
							:key="pageSlot === null ? 'gap-' + index : pageSlot"
						>
							<TextXs
								v-if="pageSlot === null"
								class="ui-data-grid-footer__gap"
								aria-hidden="true"
							>…</TextXs>
							<button
								v-else
								type="button"
								class="ui-data-grid-footer__page-number"
								:aria-label="pageLabel(pageSlot)"
								:data-testid="'ui-data-grid-page-' + pageSlot"
								@click="handlePage(pageSlot)"
							>{{ pageSlot }}</button>
						</template>
					</span>
					<input
						v-if="side === 'before'"
						class="ui-data-grid-footer__page-field"
						type="text"
						inputmode="numeric"
						autocomplete="off"
						:value="pageText"
						:style="{ '--ui-data-grid-footer-field-chars': pageFieldChars }"
						:aria-label="pageFieldLabel"
						data-testid="ui-data-grid-page"
						@focus="$event.target.select()"
						@keydown="handlePageField"
						@blur="resetPageField"
					>
				</template>
				<button
					v-hint="hint(loc('UI_DATA_GRID_NEXT_PAGE'))"
					type="button"
					class="ui-data-grid-footer__step"
					data-ui-tooltip=""
					data-testid="ui-data-grid-next-page"
					:aria-label="loc('UI_DATA_GRID_NEXT_PAGE')"
					:disabled="!grid.hasMorePages"
					@click="handlePage(grid.lastLoadedPage + 1)"
				>
					<BIcon :name="Outline.CHEVRON_RIGHT_L" :size="20" color="currentColor"/>
				</button>
			</nav>
			<span v-if="hasGroupList" class="ui-data-grid-footer__control">
				<UiButton
					:text="loc(collapsesAll ? 'UI_DATA_GRID_COLLAPSE_ALL' : 'UI_DATA_GRID_EXPAND_ALL')"
					:size="ButtonSize.SMALL"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:dataset="{ testid: 'ui-data-grid-toggle-groups' }"
					@click="toggleAllGroups"
				/>
			</span>
			<BMenu
				v-if="isPageSizeMenuShown"
				:options="pageSizeGridMenuOptions"
				@close="isPageSizeMenuShown = false"
			/>
			<BMenu
				v-if="groupListOptions"
				:options="groupListOptions"
				@close="groupListOptions = null"
			/>
		</div>
	`
	});

	const INTERACTIVE_SELECTOR = ['a[href]', 'button', 'input', 'select', 'textarea', 'label', 'summary', '[contenteditable="true"]', ...['button', 'link', 'checkbox', 'switch', 'radio', 'menu', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'tab', 'slider', 'spinbutton', 'combobox', 'textbox', 'listbox'].map(role => {
		return `[role="${role}"]`;
	}), '.ui-data-grid-cell-editor', '.ui-data-grid-row-menu'].join(', ');
	function isInteractiveTarget(target, boundary) {
		const element = target instanceof Element ? target.closest(INTERACTIVE_SELECTOR) : null;
		return element !== null && !element.contains(boundary);
	}

	const TITLE_BY_EDITOR = {
		user: 'UI_DATA_GRID_QUICK_ASSIGN',
		date: 'UI_DATA_GRID_QUICK_SET_DATE',
		datetime: 'UI_DATA_GRID_QUICK_SET_DATE',
		enum: 'UI_DATA_GRID_QUICK_CHOOSE'
	};
	function isEmptyValue(value) {
		return main_core.Type.isNil(value) || value === '' || main_core.Type.isArray(value) && value.length === 0;
	}
	function getQuickAction(column, row, editable, dataSource) {
		const action = column.quickAction;
		if (!action || row.quickActions?.[column.id] === false) {
			return null;
		}
		if (action.target === 'editor' && !editable) {
			return null;
		}
		return action.target === 'server' && !dataSource.cellAction ? null : action;
	}
	function getQuickActionTitle(column, action) {
		if (action.title) {
			return action.title;
		}
		const editor = getColumnMeta(column).editor ?? '';
		const code = column.type === CellType.Deadline ? 'UI_DATA_GRID_QUICK_SET_DEADLINE' : TITLE_BY_EDITOR[editor];
		return main_core.Loc.getMessage(code ?? 'UI_DATA_GRID_QUICK_ADD') ?? '';
	}
	function getQuickActionIcon(column, action) {
		if (action.icon) {
			return action.icon;
		}
		return getColumnMeta(column).editor === 'user' ? ui_iconSet_api_core.Outline.ADD_PERSON : ui_iconSet_api_core.Outline.PLUS_M;
	}
	async function runServerQuickAction(grid, dataSource, rowId, columnId, actionId) {
		if (!dataSource.cellAction) {
			return;
		}
		grid.setSaving(rowId, columnId, true);
		try {
			grid.replaceRow(await dataSource.cellAction(rowId, columnId, actionId));
		} catch (error) {
			notifySaveError(error);
		} finally {
			grid.setSaving(rowId, columnId, false);
		}
	}

	async function toggleCellAction(grid, dataSource, rowId, columnId, actionId) {
		const row = grid.rows.find(item => item.id === rowId);
		const previous = row?.actions?.[columnId];
		const toggled = previous?.find(item => item.id === actionId);
		if (!dataSource.cellAction || !previous || !toggled) {
			return;
		}
		const active = !toggled.active;
		grid.setCellActions(rowId, columnId, previous.map(action => {
			return action.id === actionId ? {
				...action,
				active
			} : action;
		}));
		try {
			grid.replaceRow(await dataSource.cellAction(rowId, columnId, actionId, active));
		} catch (error) {
			grid.setCellActions(rowId, columnId, previous);
			notifySaveError(error);
			return;
		}
		if (toggled.reorder) {
			await refreshRows(grid, dataSource);
			grid.highlightRow(rowId);
		}
	}

	function formatMoney(amount, currency, locale, fractionDigits) {
		let pieces = [];
		const options = {
			style: 'currency',
			currency
		};
		if (fractionDigits !== undefined) {
			options.minimumFractionDigits = fractionDigits;
			options.maximumFractionDigits = fractionDigits;
		}
		try {
			pieces = new Intl.NumberFormat(locale ?? (document.documentElement.lang || undefined), options).formatToParts(amount);
		} catch {
			return {
				amount,
				currency,
				text: `${amount} ${currency}`
			};
		}
		const parts = [];
		pieces.forEach((piece, index) => {
			const isCurrency = piece.type === 'currency' || piece.type === 'literal' && (pieces[index - 1]?.type === 'currency' || pieces[index + 1]?.type === 'currency');
			const last = parts[parts.length - 1];
			if (last && Boolean(last.currency) === isCurrency) {
				last.text += piece.value;
			} else {
				parts.push(isCurrency ? {
					text: piece.value,
					currency: true
				} : {
					text: piece.value
				});
			}
		});
		return {
			amount,
			currency,
			text: parts.map(part => part.text).join(''),
			parts
		};
	}
	function toDeadlineValue(seconds, withTime, previous) {
		const deadline = main_core.Type.isPlainObject(previous) ? previous : {};
		const isDone = deadline.state === 'done';
		const result = {
			value: seconds,
			state: isDone ? 'done' : getDeadlineState(seconds, withTime)
		};
		if (withTime) {
			result.withTime = true;
		}
		if (main_core.Type.isStringFilled(deadline.size)) {
			result.size = deadline.size;
		}
		if (isDone && deadline.style) {
			result.style = deadline.style;
		}
		return result;
	}
	function toCellValue(column, value, previous) {
		if (value === null) {
			return null;
		}
		switch (column.type) {
			case CellType.Enum:
				{
					const option = column.options?.find(item => item.id === String(value));
					return option ? {
						id: option.id,
						text: option.text,
						style: option.style
					} : null;
				}
			case CellType.Stage:
				return {
					id: String(value)
				};
			case CellType.Money:
				{
					const {
						amount,
						currency
					} = value;
					return formatMoney(amount, currency);
				}
			case CellType.Deadline:
				{
					const withTime = previous?.withTime ?? column.view === 'datetime';
					return toDeadlineValue(Number(value), withTime, previous);
				}
			case CellType.Title:
			case CellType.Link:
				return main_core.Type.isPlainObject(previous) ? {
					...previous,
					text: String(value)
				} : String(value);
			case CellType.Switch:
				return main_core.Type.isPlainObject(previous) ? {
					...previous,
					on: value === true
				} : value === true;
			default:
				return value;
		}
	}

	function showEditorDatePicker({
		DatePicker: Picker,
		DatePickerEvent,
		createUtcDate
	}, options) {
		const {
			withTime,
			seconds
		} = options;
		const wall = main_core.Type.isNumber(seconds) ? new Date(toWallClock(seconds, withTime) * 1000) : null;
		let picked = null;
		let isDone = false;
		const pick = date => {
			isDone = true;
			options.onPick(Math.floor(fromWallClock(date.getTime() / 1000, withTime)));
		};
		const picker = new Picker({
			targetNode: options.target,
			selectionMode: 'single',
			enableTime: withTime,
			selectedDates: wall ? [createUtcDate(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate(), wall.getUTCHours(), wall.getUTCMinutes())] : [],
			hideOnSelect: !withTime,
			autoHide: true,
			popupOptions: {
				events: {
					onClose: () => {
						if (isDone) {
							return;
						}
						if (withTime && picked) {
							pick(picked);
							return;
						}
						isDone = true;
						options.onCancel();
					}
				}
			}
		});
		picker.subscribe(DatePickerEvent.SELECT, event => {
			picked = event.getData().date;
			if (!withTime && picked) {
				pick(picked);
			}
		});
		picker.show();
		return picker;
	}
	function showEditorUserDialog(Dialog, options) {
		let isDone = false;
		const dialog = new Dialog({
			targetNode: options.target,
			multiple: false,
			dropdownMode: true,
			hideOnSelect: true,
			enableSearch: true,
			width: 360,
			height: 380,
			entities: [{
				id: 'user',
				options: {
					intranetUsersOnly: true,
					inviteEmployeeLink: false
				}
			}],
			preselectedItems: options.current ? [['user', options.current.id]] : [],
			events: {
				'Item:onSelect': event => {
					const item = event.getData().item;
					isDone = true;
					options.onPick({
						id: Number(item.getId()),
						name: String(item.getTitle()),
						avatar: item.getAvatar() || undefined
					});
				},
				onHide: () => {
					if (!isDone) {
						isDone = true;
						options.onCancel();
					}
				}
			}
		});
		dialog.show();
		return dialog;
	}

	const MARKS = /[.,]/g;
	const GROUP_ONLY = /[\s'\u2019]/g;
	function getCultureSeparators(locale) {
		const separators = {
			decimal: '.',
			group: ','
		};
		try {
			const parts = new Intl.NumberFormat(locale ?? (document.documentElement.lang || undefined)).formatToParts(12345.6);
			parts.forEach(part => {
				if (part.type === 'decimal' || part.type === 'group') {
					separators[part.type] = part.value;
				}
			});
		} catch {
		}
		return separators;
	}
	function readSeparators(text, amount, culture) {
		const number = /\d(?:.*\d)?/s.exec(text)?.[0] ?? '';
		const marks = [...new Set(number.replaceAll(/\d/g, ''))];
		let decimal = null;
		let group = null;
		marks.forEach(mark => {
			const pieces = number.split(mark);
			const fraction = pieces.length === 2 ? pieces[1].replaceAll(/\D/g, '') : '';
			const whole = pieces[0].replaceAll(/\D/g, '');
			const isDecimal = fraction !== '' && Math.abs(Number(`${whole}.${fraction}`) - Math.abs(amount)) < 10 ** -fraction.length;
			if (isDecimal) {
				decimal = mark;
			} else {
				group = mark;
			}
		});
		const result = {
			decimal: decimal ?? culture.decimal,
			group: group ?? culture.group
		};
		if (result.decimal === result.group) {
			if (decimal === null) {
				result.decimal = result.group === ',' ? '.' : ',';
			} else {
				result.group = '';
			}
		}
		return result;
	}
	function writeNumber(value, separators) {
		return String(value).replace('.', separators.decimal);
	}
	function getRoles(body, separators) {
		const marks = body.match(MARKS) ?? [];
		const kinds = [...new Set(marks)];
		if (kinds.length === 0) {
			return {
				decimal: null,
				group: null
			};
		}
		if (kinds.length === 2) {
			const decimal = marks[marks.length - 1];
			return {
				decimal,
				group: kinds.find(mark => mark !== decimal) ?? null
			};
		}
		const mark = kinds[0];
		if (marks.length > 1 || mark === separators.group && mark !== separators.decimal) {
			return {
				decimal: null,
				group: mark
			};
		}
		if (mark === separators.decimal || body.length - body.indexOf(mark) - 1 !== 3) {
			return {
				decimal: mark,
				group: null
			};
		}
		return null;
	}
	function ungroup(whole, group) {
		if (group === null) {
			return /^\d*$/.test(whole) ? whole : null;
		}
		const chunks = whole.split(group);
		const isGrouped = chunks.every((chunk, index) => {
			return (index === 0 ? /^\d{1,3}$/ : /^\d{3}$/).test(chunk);
		});
		return isGrouped ? chunks.join('') : null;
	}
	function parseNumber(text, separators) {
		const compact = text.replaceAll(GROUP_ONLY, '').replace('\u2212', '-');
		if (compact === '') {
			return null;
		}
		const match = /^([+-]?)([\d.,]+)$/.exec(compact);
		if (!match) {
			return Number.NaN;
		}
		const [, sign, body] = match;
		const roles = getRoles(body, separators);
		const pieces = roles?.decimal ? body.split(roles.decimal) : [body];
		if (!roles || pieces.length > 2) {
			return Number.NaN;
		}
		const [whole, fraction = ''] = pieces;
		const digits = ungroup(whole, roles.group);
		if (digits === null || !/^\d*$/.test(fraction) || digits === '' && fraction === '') {
			return Number.NaN;
		}
		return Number(`${sign}${digits || '0'}.${fraction || '0'}`);
	}

	const MORE_CLASS = 'ui-data-grid-cell__more';
	class FitItems {
		value = null;
		element;
		width = -1;
		fitting = 0;
		constructor(element, value) {
			this.element = element;
			this.value = value;
		}
		showFitting(fitting) {
			this.fitting = fitting;
			this.value?.onFit(fitting);
		}
		#bottom() {
			const style = getComputedStyle(this.element);
			return this.element.getBoundingClientRect().bottom - (Number.parseFloat(style.paddingBottom) || 0) - (Number.parseFloat(style.borderBottomWidth) || 0);
		}
		#fits(item, bottom) {
			return !item || item.getBoundingClientRect().bottom <= bottom + 1;
		}
		countFitting() {
			const items = [...this.element.children].filter(item => {
				return !main_core.Dom.hasClass(item, MORE_CLASS);
			});
			const bottom = this.#bottom();
			const fitting = items.filter(item => this.#fits(item, bottom)).length;
			return fitting < items.length ? Math.max(1, fitting) : null;
		}
		isCountFitting() {
			return this.#fits(this.element.querySelector(`:scope > .${MORE_CLASS}`), this.#bottom());
		}
	}
	const fits = new WeakMap();
	const toCount = new Set();
	const toCheck = new Set();
	let frame = null;
	function flush() {
		frame = null;
		const counting = [...toCount].filter(fit => fit.element.isConnected);
		const checking = [...toCheck].filter(fit => fit.element.isConnected);
		toCount.clear();
		toCheck.clear();
		const counts = counting.map(fit => fit.countFitting());
		const failed = checking.filter(fit => !fit.isCountFitting());
		counting.forEach((fit, index) => {
			const fitting = counts[index];
			if (fitting !== null) {
				fit.showFitting(fitting);
				toCheck.add(fit);
			}
		});
		failed.forEach(fit => {
			fit.value?.onFit(Math.max(1, fit.fitting - 1));
		});
		if (toCheck.size > 0) {
			schedule();
		}
	}
	function schedule() {
		frame ??= requestAnimationFrame(flush);
	}
	function refit(fit) {
		toCheck.delete(fit);
		fit.value?.onFit(null);
		toCount.add(fit);
		schedule();
	}
	function forget(fit) {
		observer?.unobserve(fit.element);
		toCount.delete(fit);
		toCheck.delete(fit);
		fits.delete(fit.element);
	}
	let observer = null;
	function observe(fit) {
		observer ??= new ResizeObserver(entries => {
			entries.forEach(entry => {
				const observed = fits.get(entry.target);
				const width = Math.round(entry.contentRect.width);
				if (observed && width !== observed.width) {
					observed.width = width;
					refit(observed);
				}
			});
		});
		fits.set(fit.element, fit);
		observer.observe(fit.element);
	}
	const vFitItems = {
		mounted(element, binding) {
			if (binding.value) {
				observe(new FitItems(element, binding.value));
			}
		},
		updated(element, binding) {
			const fit = fits.get(element);
			if (!binding.value) {
				if (fit) {
					fit.value?.onFit(null);
					forget(fit);
				}
				return;
			}
			if (!fit) {
				observe(new FitItems(element, binding.value));
				return;
			}
			fit.value = binding.value;
			if (binding.value.key !== binding.oldValue?.key) {
				refit(fit);
			}
		},
		beforeUnmount(element) {
			const fit = fits.get(element);
			if (fit) {
				forget(fit);
			}
		}
	};

	function getRenderer(column, type, isMultiple) {
		if (type === CellType.Custom) {
			return CUSTOM_CELL_RENDERERS.get(column.renderer ?? '') ?? null;
		}
		if (column.view && CELL_RENDERERS[getViewKey(type, column.view)]) {
			return CELL_RENDERERS[getViewKey(type, column.view)];
		}
		return CELL_RENDERERS[type === CellType.User && isMultiple ? CellType.Users : type] ?? null;
	}
	function getEnumValues(value, type, isMultiple) {
		if (type !== CellType.Enum) {
			return [];
		}
		if (isMultiple) {
			return value;
		}
		return main_core.Type.isPlainObject(value) ? [value] : [];
	}
	function getLink(value, type) {
		if (type !== CellType.Link) {
			return null;
		}
		if (main_core.Type.isPlainObject(value)) {
			return value;
		}
		return main_core.Type.isStringFilled(value) ? {
			text: value
		} : null;
	}
	function getHref(value, type, link) {
		if (link?.url) {
			return link.url;
		}
		if (!main_core.Type.isStringFilled(value)) {
			return null;
		}
		if (type === CellType.Phone) {
			return `tel:${value.replaceAll(/[^\d+]/g, '')}`;
		}
		return type === CellType.Email ? `mailto:${value}` : null;
	}
	function formatValue(value, type) {
		switch (type) {
			case CellType.Money:
				return value.text;
			case CellType.Percent:
				return `${main_core.Type.isPlainObject(value) ? value.value : value}%`;
			case CellType.Date:
				return formatDate(value, false);
			case CellType.DateTime:
				return formatDate(value, true);
			default:
				return main_core.Type.isPlainObject(value) ? String(value.text ?? '') : String(value);
		}
	}
	function getText(value, type, isMultiple) {
		if (main_core.Type.isNil(value) || value === '') {
			return '';
		}
		if (isMultiple) {
			return value.map(item => formatValue(item, type)).join(', ');
		}
		return formatValue(value, type);
	}
	function getMoneyParts(value, type, isMultiple) {
		if (type !== CellType.Money || isMultiple || !main_core.Type.isPlainObject(value)) {
			return [];
		}
		const parts = value.parts;
		return main_core.Type.isArrayFilled(parts) ? parts : [];
	}
	function getItemFilter(column, value, filter) {
		if (!filter.filterId || !column.filter) {
			return null;
		}
		const item = getFilterItem(column, value);
		if (!item) {
			return null;
		}
		const active = isFilterItemActive(filter.filterValues, column.filter, item);
		return {
			item,
			active,
			label: main_core.Loc.getMessage(active ? 'UI_DATA_GRID_FILTER_REMOVE' : 'UI_DATA_GRID_FILTER_ONLY', {
				'#VALUE#': item.label
			}) ?? '',
			hint: hint(main_core.Loc.getMessage(active ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER') ?? '')
		};
	}
	function getTextClass(lines, isFullText) {
		if (isFullText) {
			return '--break-words';
		}
		return lines > 1 ? '--break-words --clamp' : '--truncate';
	}
	function getCellView(column, value, filter) {
		const type = column.type;
		const isMultiple = Boolean(column.multiple) && main_core.Type.isArray(value);
		const lines = getColumnLines(column);
		const links = isMultiple && type === CellType.Link ? value : [];
		const tags = type === CellType.Tags && main_core.Type.isArray(value) ? value : [];
		const enumValues = getEnumValues(value, type, isMultiple);
		const link = getLink(value, type);
		const isFullText = isFullTextColumn(column);
		const shownLinks = lines > 1 && !isFullText ? links.slice(0, lines) : links;
		return {
			type,
			renderer: getRenderer(column, type, isMultiple),
			alignClass: `--${getColumnMeta(column).align}`,
			isMultiple,
			lines,
			textClass: getTextClass(lines, isFullText),
			enumItems: enumValues.map(item => ({
				value: item,
				filter: isMultiple ? getItemFilter(column, item, filter) : null
			})),
			tagItems: tags.map(tag => ({
				text: tag,
				filter: getItemFilter(column, tag, filter)
			})),
			links,
			shownLinks,
			hiddenLinkCount: links.length - shownLinks.length,
			itemTexts: tags.length > 0 ? tags : enumValues.map(item => item.text),
			link,
			linkImage: link?.image && main_core.Type.isStringFilled(link.image.src) ? link.image : null,
			href: getHref(value, type, link),
			text: getText(value, type, isMultiple),
			moneyParts: getMoneyParts(value, type, isMultiple)
		};
	}
	function getFitItems(view, onFit) {
		const {
			itemTexts,
			lines
		} = view;
		if (lines < 2 || itemTexts.length < 2) {
			return null;
		}
		return {
			key: `${lines}:${itemTexts.join('\n')}`,
			onFit
		};
	}
	function getShownItems(items, fitCount) {
		return fitCount === null ? items : items.slice(0, fitCount);
	}
	function getHiddenItems(view, fitCount) {
		return fitCount === null ? [] : view.itemTexts.slice(fitCount);
	}
	function runItemFilter(context, column, filter) {
		if (filter && context.filterId) {
			toggleFilterItem(context.filterId, column.filter, filter.item).catch(() => {});
		}
	}
	function openValueLink(context, event, cell, url) {
		if (url) {
			openCellLink(context, event, {
				rowId: cell.rowId,
				column: cell.column,
				url
			});
		}
	}
	function saveToggle(grid, context, cell, checked) {
		void saveCell(grid, context.dataSource, {
			rowId: cell.rowId,
			columnId: cell.column.id,
			value: checked,
			optimistic: checked
		});
	}
	const CELL_COMPONENTS = {
		BIcon: ui_iconSet_api_vue.BIcon,
		Checkbox: ui_system_checkbox_vue.Checkbox,
		Chip: ui_system_chip_vue.Chip
	};
	const CELL_DIRECTIVES = {
		'overflow-hint': vOverflowHint,
		hint: vHint,
		'fit-items': vFitItems
	};
	function getFilterHintText(filter) {
		return filter && filter.hint ? filter.hint.content : '';
	}
	const CELL_CONSTANTS = {
		CellType,
		CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
		ChipDesign: ui_system_chip_vue.ChipDesign,
		ChipSize: ui_system_chip_vue.ChipSize,
		Outline: ui_iconSet_api_vue.Outline,
		getChipDesign,
		filterHintText: getFilterHintText,
		hint
	};
	const CELL_ITEMS = `
	<div
		v-else-if="cell.view.enumItems.length > 0"
		v-fit-items="cell.fitItems"
		class="ui-data-grid-cell__items --chips"
		:class="{ '--wrap': cell.view.lines > 1 }"
	>
		<span
			v-for="item in shownItems(cell, cell.view.enumItems)"
			:key="item.value.id"
			v-overflow-hint="filterHintText(item.filter)"
			:aria-label="item.filter ? item.filter.label : null"
			class="ui-data-grid-cell__enum"
			:class="{ '--filter': item.filter !== null }"
			:role="item.filter ? 'button' : null"
			:tabindex="item.filter ? 0 : null"
			@click="handleItemFilter(cell, item.filter)"
		>
			<Chip
				:text="item.value.text"
				:design="getChipDesign(item.value.style)"
				:size="ChipSize.Sm"
				:tabindex="null"
				rounded
				trimmable
			/>
		</span>
		<span
			v-if="hiddenItems(cell).length > 0"
			v-hint="hint(hiddenItems(cell).join(', '))"
			class="ui-data-grid-cell__more"
			data-ui-tooltip=""
		><span class="ui-text --xs">+{{ hiddenItems(cell).length }}</span></span>
	</div>
	<div
		v-else-if="cell.view.tagItems.length > 0"
		v-fit-items="cell.fitItems"
		class="ui-data-grid-cell__items --tags"
		:class="{ '--wrap': cell.view.lines > 1 }"
	>
		<Chip
			v-for="tag in shownItems(cell, cell.view.tagItems)"
			:key="tag.text"
			v-overflow-hint="filterHintText(tag.filter)"
			:aria-label="tag.filter ? tag.filter.label : null"
			:text="tag.text"
			:size="ChipSize.Sm"
			:design="tag.filter && tag.filter.active ? ChipDesign.Tinted : ChipDesign.Outline"
			:withClear="Boolean(tag.filter && tag.filter.active)"
			rounded
			trimmable
			:class="{ '--filter': tag.filter !== null }"
			:data-testid="tag.filter ? 'ui-data-grid-tag-' + cell.rowId + '-' + cell.column.id + '-' + tag.text : null"
			@click="handleItemFilter(cell, tag.filter)"
			@clear="handleItemFilter(cell, tag.filter)"
		/>
		<span
			v-if="hiddenItems(cell).length > 0"
			v-hint="hint(hiddenItems(cell).join(', '))"
			class="ui-data-grid-cell__more"
			data-ui-tooltip=""
		><span class="ui-text --xs">+{{ hiddenItems(cell).length }}</span></span>
	</div>
	<div
		v-else-if="cell.view.links.length > 0"
		class="ui-data-grid-cell__items"
		:class="{ '--stacked': cell.view.lines > 1 }"
	>
		<span v-for="(item, index) in cell.view.shownLinks" :key="index" class="ui-data-grid-cell__item">
			<a
				v-overflow-hint
				:href="item.url"
				class="ui-text --truncate ui-data-grid-cell__text ui-data-grid-cell__link"
				:class="item.secondary ? '--xs --secondary' : '--sm'"
				@click="openLink($event, cell, item.url)"
			>{{ item.text }}</a>
			<span
				v-if="index === cell.view.shownLinks.length - 1 && cell.view.hiddenLinkCount > 0"
				class="ui-text --xs ui-data-grid-cell__more"
			>+{{ cell.view.hiddenLinkCount }}</span>
		</span>
	</div>
`;
	const CELL_VALUES = `
	<template v-else-if="cell.view.type === CellType.Boolean">
		<Checkbox
			v-if="cell.editable"
			:modelValue="cell.value === true"
			:size="CheckboxSize.Md"
			:aria-label="cell.column.title"
			@update:modelValue="handleToggle(cell, $event)"
		/>
		<BIcon v-else-if="cell.value === true" :name="Outline.CHECK_M" :size="20" color="var(--ui-color-base-2)"/>
	</template>
	<template v-else-if="cell.view.link">
		<img
			v-if="cell.view.linkImage"
			class="ui-data-grid-cell__image"
			:src="cell.view.linkImage.src"
			alt=""
			aria-hidden="true"
		>
		<a
			v-overflow-hint
			:href="cell.view.link.url"
			class="ui-text --sm ui-data-grid-cell__text ui-data-grid-cell__link"
			:class="cell.view.textClass"
			@click="openLink($event, cell, cell.view.link.url)"
		>{{ cell.view.link.text }}</a>
	</template>
	<a
		v-else-if="cell.view.href"
		v-overflow-hint
		:href="cell.view.href"
		class="ui-text --sm ui-data-grid-cell__text ui-data-grid-cell__link"
		:class="cell.view.textClass"
	>{{ cell.view.text }}</a>
	<span
		v-else-if="cell.view.moneyParts.length > 0"
		v-overflow-hint
		class="ui-text --sm --truncate ui-data-grid-cell__text"
	><span
		v-for="(part, index) in cell.view.moneyParts"
		:key="index"
		:class="{ 'ui-data-grid-cell__currency': part.currency }"
	>{{ part.text }}</span></span>
	<span
		v-else
		v-overflow-hint
		class="ui-text --sm ui-data-grid-cell__text"
		:class="cell.view.textClass"
	>{{ cell.view.text }}</span>
`;
	function getCellTemplate({
		decor = '',
		rootClass = ''
	} = {}) {
		return `
		<div
			class="ui-data-grid-cell${rootClass ? ` ${rootClass}` : ''}"
			:class="[cell.view.alignClass, {
				'--link': cell.view.type === CellType.Link,
				'--with-image': cell.view.linkImage !== null,
				'--saving': isCellSaving(cell),
				'--fading': isCellFading(cell),
			}]"
			data-autofit
		>
			<component
				v-if="cell.view.renderer"
				:is="cell.view.renderer"
				:column="cell.column"
				:value="cell.value"
				:rowId="cell.rowId"
				:editable="cell.editable"
				:lines="cell.view.lines"
			>${decor}</component>
			${CELL_ITEMS}
			${CELL_VALUES}
		</div>
	`;
	}

	const FADE_DURATION = 200;
	const GridCell = ui_vue3.defineComponent({
		name: 'UiDataGridCell',
		directives: CELL_DIRECTIVES,
		components: CELL_COMPONENTS,
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			column: {
				type: Object,
				required: true
			},
			value: {
				type: [String, Number, Boolean, Array, Object],
				default: null
			},
			rowId: {
				type: [Number, String],
				required: true
			},
			editable: {
				type: Boolean,
				default: false
			},
			saving: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				fade: {
					timer: null
				},
				...CELL_CONSTANTS
			};
		},
		data() {
			return {
				fitCount: null,
				isFading: false
			};
		},
		computed: {
			cell() {
				const view = getCellView(this.column, this.value, {
					filterId: this.context.filterId,
					filterValues: this.grid.filterValues
				});
				return {
					column: this.column,
					value: this.value,
					rowId: this.rowId,
					editable: this.editable,
					view,
					fitItems: getFitItems(view, count => {
						this.fitCount = count;
					})
				};
			}
		},
		watch: {
			saving() {
				this.isFading = true;
				if (this.fade.timer !== null) {
					clearTimeout(this.fade.timer);
				}
				this.fade.timer = setTimeout(() => {
					this.fade.timer = null;
					this.isFading = false;
				}, FADE_DURATION);
			}
		},
		beforeUnmount() {
			if (this.fade.timer !== null) {
				clearTimeout(this.fade.timer);
			}
		},
		methods: {
			isCellSaving() {
				return this.saving;
			},
			isCellFading() {
				return this.isFading;
			},
			shownItems(cell, items) {
				return getShownItems(items, this.fitCount);
			},
			hiddenItems(cell) {
				return getHiddenItems(cell.view, this.fitCount);
			},
			handleItemFilter(cell, filter) {
				runItemFilter(this.context, cell.column, filter);
			},
			openLink(event, cell, url) {
				openValueLink(this.context, event, cell, url);
			},
			handleToggle(cell, checked) {
				saveToggle(this.grid, this.context, cell, checked);
			}
		},
		template: getCellTemplate({
			decor: '<template v-if="$slots.decor" #decor><slot name="decor"/></template>'
		})
	});

	const EXPANDED_MIN_ROWS = 1;
	const EXPANDED_MAX_ROWS = 6;
	const TEXTAREA_ROWS = 2;
	const CellEditor = ui_vue3.defineComponent({
		name: 'UiDataGridCellEditor',
		components: {
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu,
			GridCell
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			row: {
				type: Object,
				required: true
			},
			column: {
				type: Object,
				required: true
			}
		},
		setup() {
			const grid = useGridStore();
			return {
				grid,
				cell: grid.editingCell,
				byKeyboard: Boolean(grid.editingCell?.byKeyboard),
				popups: {
					picker: null,
					dialog: null,
					tracker: null
				},
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				TEXTAREA_ROWS
			};
		},
		data() {
			return {
				draft: this.getInitialDraft(),
				currency: this.row.values[this.column.id]?.currency ?? this.column.currencies?.[0]?.id ?? '',
				error: '',
				isCurrencyMenuShown: false,
				isDone: false,
				isMounted: false,
				isPopupLoading: false,
				alignsToEnd: false,
				currencyWidth: 0,
				boxHeight: 0
			};
		},
		computed: {
			kind() {
				return getColumnMeta(this.column).editor;
			},
			value() {
				return this.row.values[this.column.id] ?? null;
			},
			place() {
				return getEditorPlace(this.column);
			},
			isInline() {
				return this.place === 'field' || this.place === 'box';
			},
			isExpanded() {
				return this.place === 'box';
			},
			editorClasses() {
				return {
					'--inline': this.isInline && !this.isExpanded,
					'--expanded': this.isExpanded,
					'--align-end': this.alignsToEnd,
					'--money': this.kind === 'money',
					'--title-three-lines': this.isExpanded && isTitleOfThreeLines(this.column)
				};
			},
			fieldStyle() {
				const style = {};
				if (this.currencyWidth > 0) {
					style['--ui-data-grid-editor-currency-width'] = `${this.currencyWidth}px`;
				}
				if (this.boxHeight > 0) {
					style['--ui-data-grid-editor-box-height'] = `${this.boxHeight}px`;
				}
				return style;
			},
			allowsLineBreaks() {
				return this.isExpanded && this.column.type === CellType.Text && getColumnLines(this.column) > 1;
			},
			isDeadline() {
				return this.column.type === CellType.Deadline;
			},
			withTime() {
				if (this.isDeadline) {
					return this.value?.withTime ?? this.column.view === 'datetime';
				}
				return this.kind === 'datetime';
			},
			allowedOptions() {
				const current = this.value?.id;
				const allowed = this.row.options?.[this.column.id];
				const options = this.column.options ?? [];
				if (!allowed) {
					return options;
				}
				return options.filter(option => option.id === current || allowed.includes(option.id));
			},
			enumMenuOptions() {
				const current = this.value?.id;
				return {
					bindElement: this.getCellNode(),
					items: this.allowedOptions.map(option => ({
						id: `ui-data-grid-editor-option-${option.id}`,
						title: option.text,
						isSelected: option.id === current,
						onClick: () => this.commit(option.id, {
							...option
						})
					}))
				};
			},
			currencyMenuOptions() {
				return {
					bindElement: this.$refs.currencyButton,
					items: (this.column.currencies ?? []).map(currency => ({
						id: `ui-data-grid-editor-currency-${currency.id}`,
						title: currency.title,
						isSelected: currency.id === this.currency,
						onClick: () => {
							this.currency = currency.id;
							void this.$nextTick(() => this.measureCurrency());
						}
					}))
				};
			}
		},
		created() {
			this.popups.tracker = createPendingTracker((key, isShown) => {
				this.isPopupLoading = isShown;
			});
		},
		mounted() {
			this.isMounted = true;
			if (this.isInline) {
				const input = this.$el.querySelector('input, textarea');
				input?.focus({
					preventScroll: true
				});
				if (this.isExpanded && input) {
					input.setSelectionRange(input.value.length, input.value.length);
					this.fitRows();
					this.alignsToEnd = this.overflowsViewport();
					this.boxHeight = this.$refs.field.offsetHeight;
				} else {
					input?.select();
				}
				this.measureCurrency();
			} else if (this.kind === 'date' || this.kind === 'datetime') {
				this.openDatePicker();
			} else if (this.kind === 'user') {
				this.openUserDialog();
			}
		},
		beforeUnmount() {
			if (!this.isDone && this.isInline) {
				this.commitDraft();
			}
			if (!this.isDone) {
				this.cancel();
			}
			this.popups.tracker?.stop();
			this.popups.picker?.destroy();
			this.popups.dialog?.destroy();
			if (!this.byKeyboard) {
				releaseFocus(this.getCellNode());
			}
		},
		methods: {
			getInitialDraft() {
				const value = this.row.values[this.column.id] ?? null;
				if (main_core.Type.isNil(value)) {
					return '';
				}
				if (this.column.type === CellType.Money) {
					return writeNumber(value.amount, this.getSeparators());
				}
				const number = this.getNumber();
				if ((this.column.type === CellType.Number || this.column.type === CellType.Percent) && number !== null) {
					return writeNumber(number, this.getSeparators());
				}
				if (main_core.Type.isPlainObject(value)) {
					return value.text ?? '';
				}
				return String(value);
			},
			getNumber() {
				const value = this.row.values[this.column.id] ?? null;
				if (main_core.Type.isPlainObject(value)) {
					return value.value ?? null;
				}
				return main_core.Type.isNumber(value) ? value : null;
			},
			getSeparators() {
				const culture = getCultureSeparators();
				const money = this.row.values[this.column.id];
				if (this.column.type !== CellType.Money || !main_core.Type.isNumber(money?.amount)) {
					return culture;
				}
				const parts = money.parts?.filter(part => !part.currency) ?? [];
				const shown = parts.length > 0 ? parts.map(part => part.text).join('') : money.text;
				return readSeparators(shown ?? '', money.amount, culture);
			},
			getCellNode() {
				return this.$el.closest('td') ?? this.$el;
			},
			commit(value, optimistic) {
				if (this.isDone) {
					return;
				}
				this.isDone = true;
				this.grid.stopEditing(this.cell);
				void saveCell(this.grid, this.context.dataSource, {
					rowId: this.row.id,
					columnId: this.column.id,
					value,
					optimistic
				});
			},
			cancel() {
				this.isDone = true;
				this.grid.stopEditing(this.cell);
			},
			commitDraft() {
				const draft = this.draft.trim();
				if (this.kind === 'text') {
					this.commitText(draft);
					return;
				}
				const amount = parseNumber(draft, this.getSeparators());
				const money = this.kind === 'money' ? this.value : null;
				const isCleared = amount === null && main_core.Type.isNumber(money?.amount);
				if (Number.isNaN(amount) || !Number.isFinite(amount ?? 0) || isCleared) {
					this.error = main_core.Loc.getMessage('UI_DATA_GRID_INVALID_NUMBER') ?? '';
					return;
				}
				if (this.kind === 'number') {
					this.commitNumber(amount);
				} else {
					this.commitMoney(amount, money);
				}
			},
			commitText(draft) {
				if (draft === this.getInitialDraft()) {
					this.cancel();
					return;
				}
				const optimistic = main_core.Type.isPlainObject(this.value) ? {
					...this.value,
					text: draft
				} : draft;
				this.commit(draft, optimistic);
			},
			commitMoney(amount, money) {
				if (amount === null || amount === money?.amount && this.currency === money?.currency) {
					this.cancel();
					return;
				}
				this.commit({
					amount,
					currency: this.currency
				});
			},
			commitNumber(amount) {
				if (amount === this.getNumber()) {
					this.cancel();
					return;
				}
				this.commit(amount, amount);
			},
			measureCurrency() {
				const currency = this.$refs.currency;
				this.currencyWidth = currency?.offsetWidth ?? 0;
			},
			overflowsViewport() {
				const field = this.$refs.field;
				const viewport = field.closest('.ui-data-grid__viewport');
				if (!viewport) {
					return false;
				}
				return field.getBoundingClientRect().right > viewport.getBoundingClientRect().right;
			},
			fitRows() {
				const textarea = this.$el.querySelector('textarea');
				if (!textarea) {
					return;
				}
				const style = getComputedStyle(textarea);
				const lineHeight = Number.parseFloat(style.lineHeight) || 20;
				const padding = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
				textarea.rows = 1;
				const needed = Math.round((textarea.scrollHeight - padding) / lineHeight);
				textarea.rows = Math.min(EXPANDED_MAX_ROWS, Math.max(EXPANDED_MIN_ROWS, needed));
			},
			handleInput() {
				this.error = '';
				if (this.isExpanded) {
					void this.$nextTick(() => this.fitRows());
				}
			},
			handleKeydown(event) {
				if (event.isComposing || event.keyCode === 229) {
					return;
				}
				if (event.key === 'Enter' && event.shiftKey && this.allowsLineBreaks) {
					return;
				}
				if (event.key === 'Enter' && this.isInline) {
					event.preventDefault();
					this.commitDraft();
				} else if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					this.cancel();
				}
			},
			handleFocusOut(event) {
				if (!this.isInline || this.isCurrencyMenuShown || this.isDone) {
					return;
				}
				if (!this.$el.contains(event.relatedTarget)) {
					this.commitDraft();
				}
			},
			handleCurrencyMenuClose() {
				this.isCurrencyMenuShown = false;
				this.$el.querySelector('input')?.focus();
			},
			handleEnumMenuClose() {
				if (!this.isDone) {
					this.cancel();
				}
			},
			loadPopup(name) {
				return this.popups.tracker?.run('popup', () => loadExtension(name)) ?? loadExtension(name);
			},
			openDatePicker() {
				this.loadPopup('ui.date-picker').then(extension => {
					if (!this.isDone) {
						this.showDatePicker(extension);
					}
				}).catch(() => {
					if (!this.isDone) {
						this.cancel();
					}
				});
			},
			showDatePicker(extension) {
				const withTime = this.withTime;
				const raw = this.value;
				this.popups.picker = showEditorDatePicker(extension, {
					target: this.getCellNode(),
					seconds: main_core.Type.isPlainObject(raw) ? raw.value : raw,
					withTime,
					onPick: seconds => {
						this.commit(seconds, this.isDeadline ? toDeadlineValue(seconds, withTime, this.value) : seconds);
					},
					onCancel: () => {
						if (!this.isDone) {
							this.cancel();
						}
					}
				});
			},
			openUserDialog() {
				this.loadPopup('ui.entity-selector').then(({
					Dialog
				}) => {
					if (!this.isDone) {
						this.showUserDialog(Dialog);
					}
				}).catch(() => {
					if (!this.isDone) {
						this.cancel();
					}
				});
			},
			showUserDialog(Dialog) {
				this.popups.dialog = showEditorUserDialog(Dialog, {
					target: this.getCellNode(),
					current: this.value,
					onPick: user => this.commit(user.id, user),
					onCancel: () => {
						if (!this.isDone) {
							this.cancel();
						}
					}
				});
			}
		},
		template: `
		<div
			class="ui-data-grid-cell-editor"
			:class="editorClasses"
			:aria-busy="isPopupLoading || null"
			data-testid="ui-data-grid-cell-editor"
			@keydown="handleKeydown"
			@focusout="handleFocusOut"
		>
			<div v-if="isInline" ref="field" class="ui-data-grid-cell-editor__field" :style="fieldStyle">
				<BInput
					v-model="draft"
					:size="InputSize.Md"
					:design="InputDesign.LightGrey"
					:error="error"
					:rowsQuantity="isExpanded ? TEXTAREA_ROWS : 1"
					resize="none"
					stretched
					@input="handleInput"
				/>
				<span v-if="kind === 'money'" ref="currency" class="ui-data-grid-cell-editor__currency">
					<button
						ref="currencyButton"
						type="button"
						class="ui-btn --air ui-btn-xs --style-plain-no-accent ui-btn-no-caps ui-btn-dropdown"
						aria-haspopup="menu"
						data-testid="ui-data-grid-editor-currency"
						@mousedown.prevent
						@click="isCurrencyMenuShown = true"
					><span class="ui-btn-text"><span class="ui-btn-text-inner">{{ currency }}</span></span></button>
				</span>
				<BMenu v-if="isCurrencyMenuShown" :options="currencyMenuOptions" @close="handleCurrencyMenuClose"/>
			</div>
			<template v-else>
				<GridCell :column="column" :value="value" :rowId="row.id" :saving="grid.isSaving(row.id, column.id)"/>
				<span v-if="isPopupLoading" class="ui-data-grid-cell-editor__loader" aria-hidden="true">
					<span class="ui-btn --air ui-btn-sm ui-btn-collapsed --style-plain-no-accent ui-btn-wait"/>
				</span>
				<BMenu v-if="kind === 'enum' && isMounted" :options="enumMenuOptions" @close="handleEnumMenuClose"/>
			</template>
		</div>
	`
	});

	function getHiddenPlace(grid, slot) {
		const nodeKey = slot.nodeKey;
		if (nodeKey === null) {
			return null;
		}
		const isLoaded = Boolean(grid.nodes[nodeKey]);
		if (slot.parentId === null && slot.groupKey !== null) {
			return grid.collapsedGroupKeys.includes(slot.groupKey) || !isLoaded ? {
				groupKey: slot.groupKey
			} : null;
		}
		if (slot.parentId !== null) {
			return grid.isRowExpanded(slot.parentId) && isLoaded ? null : {
				parentId: slot.parentId
			};
		}
		return null;
	}
	async function moveRow(grid, dataSource, slot) {
		const save = dataSource.moveRow?.bind(dataSource);
		if (slot.isOrigin || !save || !grid.canDragRows) {
			return;
		}
		grid.setMovingRow(slot.move.id);
		const rowsVersion = getRowsVersion(grid);
		const structureVersion = grid.structureVersion;
		const hidden = getHiddenPlace(grid, slot);
		const snapshots = grid.applyRowMove(slot);
		if (hidden && 'groupKey' in hidden) {
			grid.highlightGroup(hidden.groupKey);
		} else if (hidden) {
			grid.highlightRow(hidden.parentId);
		}
		try {
			const saved = await save(slot.move);
			saved.forEach(row => grid.replaceRow(row));
		} catch (error) {
			if (snapshots && getRowsVersion(grid) === rowsVersion && grid.structureVersion === structureVersion) {
				grid.restoreRowMove(snapshots);
			}
			grid.setMovingRow(null);
			refreshTotals(grid, dataSource, false);
			throw error;
		}
		grid.setMovingRow(null);
		const changesGroup = snapshot => snapshot.groupColumnId !== null;
		refreshTotals(grid, dataSource, (snapshots ?? []).some(changesGroup));
	}
	function refreshTotals(grid, dataSource, changesGroup) {
		if (changesGroup || hasStaleGroupTotals(grid)) {
			void refreshGroupTotals(grid, dataSource);
		}
	}
	async function dropRow(grid, dataSource, slot) {
		try {
			await moveRow(grid, dataSource, slot);
			return true;
		} catch (error) {
			notifySaveError(error, 'UI_DATA_GRID_ROW_DRAG_ERROR');
			return false;
		}
	}

	const START_DELAY_MS = 100;
	const SPEED_PX_PER_MS = 1;
	const JUMP_DURATION_MS = 300;
	class EdgeScroll {
		#container = null;
		#direction = 'right';
		#timer = null;
		#frame = null;
		#lastTime = 0;
		#jumping = false;
		start(container, direction) {
			this.stop();
			this.#container = container;
			this.#direction = direction;
			this.#timer = window.setTimeout(() => {
				this.#lastTime = performance.now();
				this.#frame = requestAnimationFrame(this.#step);
			}, START_DELAY_MS);
		}
		jump(target, direction) {
			this.stop();
			const container = target;
			const from = container.scrollLeft;
			const range = container.scrollWidth - container.clientWidth;
			const isRtl = getComputedStyle(container).direction === 'rtl';
			const left = isRtl ? -range : 0;
			const right = isRtl ? 0 : range;
			const to = direction === 'left' ? left : right;
			if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) {
				container.scrollLeft = to;
				return;
			}
			this.#jumping = true;
			const startTime = performance.now();
			const step = time => {
				const progress = Math.min(1, Math.max(0, (time - startTime) / JUMP_DURATION_MS));
				container.scrollLeft = from + (to - from) * (1 - (1 - progress) ** 3);
				if (progress < 1) {
					this.#frame = requestAnimationFrame(step);
				} else {
					this.#frame = null;
					this.#jumping = false;
				}
			};
			this.#frame = requestAnimationFrame(step);
		}
		release() {
			if (!this.#jumping) {
				this.stop();
			}
		}
		stop() {
			this.#jumping = false;
			if (this.#timer !== null) {
				clearTimeout(this.#timer);
				this.#timer = null;
			}
			if (this.#frame !== null) {
				cancelAnimationFrame(this.#frame);
				this.#frame = null;
			}
		}
		#step = time => {
			if (!this.#container) {
				return;
			}
			const distance = (time - this.#lastTime) * SPEED_PX_PER_MS;
			this.#lastTime = time;
			const sign = this.#direction === 'right' || this.#direction === 'down' ? 1 : -1;
			if (this.#direction === 'up' || this.#direction === 'down') {
				this.#container.scrollTop += sign * distance;
			} else {
				this.#container.scrollLeft += sign * distance;
			}
			this.#frame = requestAnimationFrame(this.#step);
		};
	}

	const PLACE_PAUSE = 250;
	const SPEECH_START = 100;
	const SPEECH_BASE = 500;
	const SPEECH_PER_CHAR = 30;
	const SPEECH_MAX = 4000;
	const MESSAGE_MAX = 160;
	function getSpeechTime(message) {
		const length = Math.min(message.trim().length, MESSAGE_MAX);
		return SPEECH_START + Math.min(SPEECH_BASE + SPEECH_PER_CHAR * length, SPEECH_MAX);
	}
	class DragAnnouncer {
		#pauseTimer = null;
		#speechTimer = null;
		#place = null;
		#toldPlace = null;
		tellPlace(message) {
			this.#clearPause();
			this.#place = main_core.Type.isStringFilled(message) ? message : null;
			if (this.#place === null) {
				return;
			}
			this.#pauseTimer = setTimeout(() => {
				this.#pauseTimer = null;
				this.#flush();
			}, PLACE_PAUSE);
		}
		tell(message) {
			this.#clearPause();
			this.#place = null;
			this.#toldPlace = null;
			this.#announce(message);
		}
		stop() {
			this.#clearPause();
			if (this.#speechTimer !== null) {
				clearTimeout(this.#speechTimer);
				this.#speechTimer = null;
			}
			this.#place = null;
			this.#toldPlace = null;
		}
		#flush() {
			if (this.#pauseTimer !== null || this.#speechTimer !== null || this.#place === null) {
				return;
			}
			const place = this.#place;
			this.#place = null;
			if (place !== this.#toldPlace) {
				this.#toldPlace = place;
				this.#announce(place);
			}
		}
		#announce(message) {
			if (!main_core.Type.isStringFilled(message)) {
				return;
			}
			ui_a11y.LiveAnnouncer.announce(message, 'polite', {
				preserveDuplicates: true
			});
			if (this.#speechTimer !== null) {
				clearTimeout(this.#speechTimer);
			}
			this.#speechTimer = setTimeout(() => {
				this.#speechTimer = null;
				this.#flush();
			}, getSpeechTime(message));
		}
		#clearPause() {
			if (this.#pauseTimer !== null) {
				clearTimeout(this.#pauseTimer);
				this.#pauseTimer = null;
			}
		}
	}

	const GROUP_ROW_CLASS = 'ui-data-grid-group-row';
	function getSeenBox(row) {
		const cell = main_core.Dom.hasClass(row, GROUP_ROW_CLASS) ? row.firstElementChild : null;
		const {
			top,
			height
		} = (cell ?? row).getBoundingClientRect();
		return {
			top,
			height
		};
	}
	function drawDropLine(line, root, body, place) {
		const row = place === null ? null : body.querySelector(`:scope > tr[aria-rowindex="${place.entryIndex + 2}"]`);
		if (place === null || row === null) {
			line.toggleAttribute('hidden', true);
			return;
		}
		const rect = row.getBoundingClientRect();
		const seen = getSeenBox(row);
		const rootRect = root.getBoundingClientRect();
		const indent = Math.max(place.indent ?? 0, 0);
		const isRtl = indent > 0 && getComputedStyle(row).direction === 'rtl';
		const left = Math.max(rect.left + (isRtl ? 0 : indent), rootRect.left);
		const right = Math.min(rect.right - (isRtl ? indent : 0), rootRect.right);
		const isInside = place.zone === 'inside';
		const top = place.zone === 'after' ? seen.top + seen.height : seen.top;
		main_core.Dom.toggleClass(line, '--inside', isInside);
		line.toggleAttribute('hidden', false);
		main_core.Dom.style(line, {
			width: `${Math.max(right - left, 0)}px`,
			height: isInside ? `${seen.height}px` : '',
			transform: `translate(${left - rootRect.left}px, ${top - rootRect.top}px)`
		});
	}

	const ZONES = ['before', 'inside', 'after'];
	const lookups = new WeakMap();
	function getLineKey(entryIndex, zone) {
		return `${entryIndex}:${zone}`;
	}
	function getGap$1(entryIndex, zone) {
		return zone === 'before' ? entryIndex - 1 : entryIndex;
	}
	function getLists(entries) {
		const top = {
			nodeKey: null,
			groupKey: null,
			group: null,
			parentId: null,
			total: 0
		};
		const lists = new Map([[null, top]]);
		let groupKey = null;
		entries.forEach(entry => {
			if (entry.kind === 'group') {
				groupKey = entry.group.key;
				const nodeKey = getGroupNodeKey(groupKey);
				lists.set(nodeKey, {
					nodeKey,
					groupKey,
					group: entry.group,
					parentId: null,
					total: entry.group.count
				});
			} else if (entry.kind === 'row') {
				const nodeKey = getRowNodeKey(entry.row.id);
				const total = entry.row.childCount ?? 0;
				lists.set(nodeKey, {
					nodeKey,
					groupKey,
					group: null,
					parentId: entry.row.id,
					total
				});
				top.total += entry.node === null ? 1 : 0;
			}
		});
		return lists;
	}
	function getSubtreeEnd(entries, start) {
		const row = entries[start];
		let end = start + 1;
		while (end < entries.length) {
			const entry = entries[end];
			const isOwnNotice = entry.kind === 'notice' && String(entry.rowId) === String(row.row.id);
			if (!isOwnNotice && (!('level' in entry) || entry.level <= row.level)) {
				break;
			}
			end++;
		}
		return end;
	}
	class SlotBuilder {
		slots = [];
		lookup = {
			parts: new Map(),
			gaps: new Map()
		};
		#block;
		#blockLists;
		#originList;
		#originIndex;
		#lists;
		#rules;
		#grouping;
		#isTree;
		#counts = new Map();
		#places = new Map();
		#entries;
		#pending = [];
		#notices = [];
		constructor(entries, starts, rules, grouping, isTree) {
			this.#entries = entries;
			this.#block = starts.map(start => entries[start]);
			this.#lists = getLists(entries);
			this.#blockLists = this.#block.map(entry => this.#lists.get(entry.node));
			this.#originList = starts.length === 1 ? this.#blockLists[0] : null;
			this.#originIndex = entries.slice(0, starts[0]).filter(entry => {
				return entry.kind === 'row' && entry.node === this.#block[0].node;
			}).length;
			this.#rules = rules;
			this.#grouping = grouping;
			this.#isTree = isTree;
		}
		visit(entry, entryIndex) {
			this.#flush(entryIndex);
			switch (entry.kind) {
				case 'group':
					{
						const nodeKey = getGroupNodeKey(entry.group.key);
						const zone = entry.collapsed ? 'inside' : 'after';
						this.#add(entryIndex, zone, this.#lists.get(nodeKey), null, {
							entryIndex,
							zone,
							level: 0
						});
						this.#alias(entryIndex, ZONES, this.#places.get(`${nodeKey}#0`));
						break;
					}
				case 'notice':
					this.#notices.push(entryIndex);
					break;
				case 'pending':
					this.#alias(entryIndex, ZONES, this.#places.get(`${entry.node}#0`));
					break;
				case 'more':
					this.#alias(entryIndex, ZONES, this.#places.get(`${entry.node}#${this.#counts.get(entry.node) ?? 0}`));
					break;
				case 'row':
					this.#visitRow(entry, entryIndex);
					break;
			}
		}
		#visitRow(entry, entryIndex) {
			const list = this.#lists.get(entry.node);
			const count = this.#counts.get(entry.node) ?? 0;
			const {
				level
			} = entry;
			if (count === 0 && entry.node === null) {
				this.#add(entryIndex, 'before', list, entry.row.id, {
					entryIndex,
					zone: 'before',
					level
				});
			}
			this.#alias(entryIndex, ['before'], this.#places.get(`${entry.node}#${count}`));
			if (this.#isTree) {
				const next = this.#entries[entryIndex + 1];
				const isOpen = next !== undefined && 'level' in next && next.level > level;
				const line = isOpen ? {
					entryIndex,
					zone: 'after',
					level: level + 1
				} : {
					entryIndex,
					zone: 'inside',
					level
				};
				this.#add(entryIndex, 'inside', this.#lists.get(getRowNodeKey(entry.row.id)), null, line);
			}
			this.#counts.set(entry.node, count + 1);
			const end = getSubtreeEnd(this.#entries, entryIndex);
			if (end > entryIndex + 1) {
				this.#pending.push({
					end,
					entryIndex,
					list,
					rowId: entry.row.id,
					level
				});
			} else {
				this.#add(entryIndex, 'after', list, entry.row.id, {
					entryIndex,
					zone: 'after',
					level
				});
			}
		}
		#flush(entryIndex) {
			while (this.#pending.length > 0 && this.#pending[this.#pending.length - 1].end <= entryIndex) {
				const {
					end,
					entryIndex: rowIndex,
					list,
					rowId,
					level
				} = this.#pending.pop();
				this.#add(rowIndex, 'after', list, rowId, {
					entryIndex: end - 1,
					zone: 'after',
					level
				});
			}
		}
		finish() {
			this.#flush(Number.POSITIVE_INFINITY);
			this.#notices.forEach(entryIndex => {
				this.#alias(entryIndex, ZONES, this.lookup.parts.get(getLineKey(entryIndex - 1, 'after')));
			});
		}
		#isAllowed(list) {
			return this.#blockLists.every(own => {
				const isOwnGroup = list.groupKey === own.groupKey;
				const isOwnParent = list.parentId === own.parentId;
				return (this.#rules.changeGroup || isOwnGroup) && (this.#rules.changeParent || isOwnParent);
			});
		}
		#add(entryIndex, zone, list, target, line) {
			if (!list || !this.#isAllowed(list)) {
				return;
			}
			const move = {
				id: this.#block[0].row.id,
				targetId: target,
				position: target !== null && zone === 'after' ? 'after' : 'before'
			};
			if (this.#block.length > 1) {
				move.ids = this.#block.map(entry => entry.row.id);
			}
			if (list.group && this.#grouping) {
				move.group = {
					columnId: this.#grouping.columnId,
					key: list.group.key,
					value: list.group.value
				};
			}
			if (this.#isTree) {
				move.parentId = list.parentId;
			}
			const index = target === null ? 0 : this.#counts.get(list.nodeKey) ?? 0;
			const coming = this.#blockLists.filter(own => own !== list).length;
			const slot = {
				entryIndex,
				zone,
				line,
				move,
				isOrigin: list === this.#originList && index === this.#originIndex,
				nodeKey: list.nodeKey,
				index,
				position: index + 1,
				count: list.total + coming,
				groupKey: list.groupKey,
				parentId: list.parentId
			};
			this.slots.push(slot);
			this.lookup.parts.set(getLineKey(entryIndex, zone), slot);
			this.#places.set(`${list.nodeKey}#${index}`, slot);
			if (line.zone !== 'inside') {
				const gap = getGap$1(line.entryIndex, line.zone);
				this.lookup.gaps.set(gap, [...(this.lookup.gaps.get(gap) ?? []), slot]);
			}
		}
		#alias(entryIndex, zones, slot) {
			zones.forEach(zone => {
				const key = getLineKey(entryIndex, zone);
				if (slot && !this.lookup.parts.has(key)) {
					this.lookup.parts.set(key, slot);
				}
			});
		}
	}
	function getDropSlots(entries, rowIds, rules, grouping, isTree = false) {
		const ids = new Set((Array.isArray(rowIds) ? rowIds : [rowIds]).map(String));
		const starts = [];
		entries.forEach((entry, entryIndex) => {
			if (entry.kind === 'row' && ids.has(String(entry.row.id))) {
				starts.push(entryIndex);
			}
		});
		if (starts.length === 0) {
			return [];
		}
		const ranges = starts.map(start => [start, getSubtreeEnd(entries, start)]);
		const builder = new SlotBuilder(entries, starts, rules, grouping, isTree);
		entries.forEach((entry, entryIndex) => {
			if (!ranges.some(([start, end]) => entryIndex >= start && entryIndex < end)) {
				builder.visit(entry, entryIndex);
			}
		});
		builder.finish();
		lookups.set(builder.slots, builder.lookup);
		return builder.slots;
	}
	function findDropSlot(slots, entryIndex, zone, level) {
		const lookup = lookups.get(slots);
		const slot = lookup?.parts.get(getLineKey(entryIndex, zone)) ?? slots.find(item => item.entryIndex === entryIndex && item.zone === zone);
		if (!slot || !lookup || zone === 'inside' || slot.line.zone === 'inside') {
			return slot ?? null;
		}
		const gap = getGap$1(slot.line.entryIndex, slot.line.zone);
		if (gap !== getGap$1(entryIndex, zone)) {
			return slot;
		}
		const byLevel = [...(lookup.gaps.get(gap) ?? [slot])].sort((first, second) => {
			return first.line.level - second.line.level;
		});
		const fitting = byLevel.filter(item => item.line.level <= (level ?? Number.POSITIVE_INFINITY));
		return fitting.at(-1) ?? byLevel[0];
	}
	function isSameMove(a, b) {
		const id = value => {
			return value === null || value === undefined ? null : String(value);
		};
		return id(a.targetId) === id(b.targetId) && a.position === b.position && id(a.parentId) === id(b.parentId) && (a.group?.key ?? null) === (b.group?.key ?? null);
	}

	class KeyboardDrag {
		#slots;
		#index;
		constructor(slots, start = null) {
			this.#slots = slots;
			const index = start === null ? -1 : slots.indexOf(start);
			this.#index = Math.max(0, index === -1 ? slots.findIndex(slot => slot.isOrigin) : index);
		}
		current() {
			return this.#slots[this.#index];
		}
		step(delta) {
			this.#index = Math.min(Math.max(this.#index + delta, 0), this.#slots.length - 1);
			return this.current();
		}
		resync(slots, isCurrent) {
			const index = slots.findIndex(isCurrent);
			if (index === -1) {
				return null;
			}
			this.#slots = slots;
			this.#index = index;
			return this.current();
		}
	}
	const KeyboardRowDrag = KeyboardDrag;
	function describeSlot(slot, groupTitle, parentTitle) {
		const place = {
			'#POSITION#': String(slot.position),
			'#COUNT#': String(slot.count)
		};
		if (slot.parentId !== null && parentTitle !== null) {
			const parent = {
				...place,
				'#PARENT#': parentTitle
			};
			return main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_POSITION_PARENT_ARIA', parent) ?? '';
		}
		if (slot.groupKey !== null && groupTitle !== null) {
			return main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_POSITION_GROUP_ARIA', {
				...place,
				'#GROUP#': groupTitle
			}) ?? '';
		}
		return main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_POSITION_ARIA', place) ?? '';
	}

	const DRAG_THRESHOLD$1 = 4;
	const EDGE_ZONE$1 = 40;
	const STUCK_THRESHOLD = 1;
	const DRAGGING_CLASS$1 = '--row-dragging';
	const DENIED_CLASS = '--row-drop-denied';
	function getRowTarget(rows, x, y, hasInside) {
		const stuck = rows.reduce((last, box) => box.isStuck ? box : last, null);
		const seen = rows.filter(box => box.isStuck !== true || box === stuck);
		if (seen.length === 0) {
			return null;
		}
		const contains = box => y >= box.top && y < box.top + box.height;
		const distance = box => Math.max(box.top - y, y - box.top - box.height, 0);
		const row = (stuck && contains(stuck) ? stuck : null) ?? seen.find(box => contains(box)) ?? seen.reduce((nearest, box) => distance(box) < distance(nearest) ? box : nearest);
		const part = Math.min(Math.max((y - row.top) / row.height, 0), 1);
		if (hasInside) {
			if (part < 1 / 3) {
				return {
					entryIndex: row.index,
					zone: 'before',
					x
				};
			}
			return {
				entryIndex: row.index,
				zone: part < 2 / 3 ? 'inside' : 'after',
				x
			};
		}
		return {
			entryIndex: row.index,
			zone: part < 0.5 ? 'before' : 'after',
			x
		};
	}
	function getEdgeDirection(y, area) {
		if (y < area.top + (area.isTopCovered ? 0 : EDGE_ZONE$1)) {
			return 'up';
		}
		if (y > area.bottom - EDGE_ZONE$1) {
			return 'down';
		}
		return null;
	}
	class RowPointerDrag {
		#options;
		#pointerId;
		#startX;
		#startY;
		#lastX;
		#lastY;
		#isDragging = false;
		#isCancelled = false;
		#grabOffset = 0;
		#ghostHeight = 0;
		#target = null;
		#edge = null;
		#line = null;
		#ghost = null;
		constructor(event, options) {
			this.#options = options;
			this.#pointerId = event.pointerId;
			this.#startX = event.clientX;
			this.#startY = event.clientY;
			this.#lastX = event.clientX;
			this.#lastY = event.clientY;
			main_core.Event.bind(document, 'pointermove', this.#handleMove);
			main_core.Event.bind(document, 'pointerup', this.#handleUp);
			main_core.Event.bind(document, 'pointercancel', this.#handleCancel);
		}
		#begin() {
			const {
				grip,
				row,
				root,
				onStart
			} = this.#options;
			const rect = getSeenBox(row);
			this.#isDragging = true;
			this.#grabOffset = this.#startY - rect.top;
			this.#ghostHeight = rect.height;
			this.#line = this.#createLayer('ui-data-grid-row-drop-line');
			this.#line.hidden = true;
			this.#ghost = this.#createGhost();
			main_core.Dom.addClass(root, DRAGGING_CLASS$1);
			try {
				grip.setPointerCapture(this.#pointerId);
			} catch {
			}
			main_core.Event.bind(document, 'scroll', this.#handleScroll, {
				capture: true,
				passive: true
			});
			main_core.Event.bind(document, 'keydown', this.#handleKeyDown, {
				capture: true
			});
			main_core.Event.bind(grip, 'lostpointercapture', this.#handleLostCapture);
			main_core.Event.bind(window, 'blur', this.#handleBlur);
			onStart();
		}
		#createLayer(className) {
			const node = document.createElement('div');
			main_core.Dom.addClass(node, className);
			node.setAttribute('aria-hidden', 'true');
			main_core.Dom.append(node, this.#options.root);
			return node;
		}
		#createGhost() {
			const {
				row,
				label
			} = this.#options;
			const node = this.#createLayer('ui-data-grid-row-ghost');
			const text = document.createElement('span');
			main_core.Dom.addClass(text, 'ui-data-grid-row-ghost__text');
			text.textContent = label ?? this.#getFirstCellText(row);
			main_core.Dom.append(text, node);
			main_core.Dom.style(node, 'height', `${this.#ghostHeight}px`);
			return node;
		}
		#getFirstCellText(row) {
			const cell = [...row.querySelectorAll(':scope > td:not(.--service)')].find(element => element.innerText.trim() !== '');
			return cell?.innerText.trim().split('\n')[0] ?? '';
		}
		#getArea() {
			const {
				scroller,
				body
			} = this.#options;
			const isPage = scroller === document.scrollingElement || scroller === document.body;
			const rect = isPage ? {
				top: 0,
				bottom: window.innerHeight
			} : scroller.getBoundingClientRect();
			const headerCell = body.parentElement?.tHead?.querySelector('th');
			const headerBottom = headerCell ? headerCell.getBoundingClientRect().bottom : rect.top;
			const isTopCovered = [...body.querySelectorAll(':scope > tr.ui-data-grid-group-row')].some(element => RowPointerDrag.#readBox(element).isStuck === true);
			return {
				top: Math.max(rect.top, headerBottom, 0),
				bottom: Math.min(rect.bottom, window.innerHeight),
				isTopCovered
			};
		}
		static #readBox(row) {
			const {
				top,
				height
			} = getSeenBox(row);
			const isStuck = Math.abs(top - row.getBoundingClientRect().top) > STUCK_THRESHOLD;
			return {
				index: Number(row.getAttribute('aria-rowindex')) - 2,
				top,
				height,
				isStuck
			};
		}
		static #isWithin(rect, x, y) {
			return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
		}
		#render(area) {
			const {
				body,
				root,
				row,
				hasInside,
				resolve
			} = this.#options;
			const rows = [...body.querySelectorAll(':scope > tr[aria-rowindex]')].map(element => RowPointerDrag.#readBox(element));
			const rootRect = root.getBoundingClientRect();
			const rowLeft = row.getBoundingClientRect().left;
			const isOutside = !RowPointerDrag.#isWithin(rootRect, this.#lastX, this.#lastY);
			this.#target = isOutside ? null : getRowTarget(rows, this.#lastX, this.#lastY, hasInside);
			const place = isOutside ? null : resolve(this.#target);
			if (place === null) {
				this.#target = null;
			}
			drawDropLine(this.#line, root, body, place);
			main_core.Dom.toggleClass(root, DENIED_CLASS, place === null);
			const top = Math.min(Math.max(this.#lastY - this.#grabOffset, area.top), area.bottom - this.#ghostHeight);
			const left = Math.max(rowLeft, rootRect.left);
			main_core.Dom.style(this.#ghost, 'transform', `translate(${left - rootRect.left}px, ${top - rootRect.top}px)`);
		}
		#scrollNearEdge(area) {
			const direction = getEdgeDirection(this.#lastY, area);
			if (direction === this.#edge) {
				return;
			}
			this.#edge = direction;
			if (direction === null) {
				this.#options.edgeScroll.stop();
			} else {
				this.#options.edgeScroll.start(this.#options.scroller, direction);
			}
		}
		#handleMove = event => {
			if (event.pointerId !== this.#pointerId || this.#isCancelled) {
				return;
			}
			this.#lastX = event.clientX;
			this.#lastY = event.clientY;
			if (!this.#isDragging) {
				if (Math.hypot(this.#lastX - this.#startX, this.#lastY - this.#startY) < DRAG_THRESHOLD$1) {
					return;
				}
				this.#begin();
			}
			event.preventDefault();
			const area = this.#getArea();
			this.#render(area);
			this.#scrollNearEdge(area);
		};
		#handleScroll = () => {
			this.#render(this.#getArea());
		};
		#handleKeyDown = event => {
			if (event.key !== 'Escape') {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.#cancel();
		};
		#handleLostCapture = event => {
			if (event.pointerId === this.#pointerId) {
				this.#cancel();
			}
		};
		#handleBlur = () => {
			this.#cancel();
		};
		#cancel() {
			this.#isCancelled = true;
			this.#end();
			this.#options.onCancel();
		}
		#handleUp = event => {
			if (event.pointerId !== this.#pointerId) {
				return;
			}
			this.#unbindPointer();
			if (this.#isCancelled) {
				this.#swallowClick();
				return;
			}
			if (!this.#isDragging) {
				return;
			}
			this.#swallowClick();
			const rootRect = this.#options.root.getBoundingClientRect();
			const isOutside = !RowPointerDrag.#isWithin(rootRect, event.clientX, event.clientY);
			const target = this.#target;
			this.#end();
			if (isOutside) {
				this.#options.onCancel();
			} else {
				this.#options.onDrop(target);
			}
		};
		#handleCancel = event => {
			if (event.pointerId !== this.#pointerId) {
				return;
			}
			this.#unbindPointer();
			if (this.#isDragging && !this.#isCancelled) {
				this.#end();
				this.#options.onCancel();
			}
		};
		#swallowClick() {
			const swallow = event => {
				event.stopPropagation();
				event.preventDefault();
			};
			main_core.Event.bind(document, 'click', swallow, {
				capture: true,
				once: true
			});
			setTimeout(() => main_core.Event.unbind(document, 'click', swallow, {
				capture: true
			}), 0);
		}
		#unbindPointer() {
			main_core.Event.unbind(document, 'pointermove', this.#handleMove);
			main_core.Event.unbind(document, 'pointerup', this.#handleUp);
			main_core.Event.unbind(document, 'pointercancel', this.#handleCancel);
		}
		#end() {
			const {
				grip,
				root,
				edgeScroll
			} = this.#options;
			this.#isDragging = false;
			this.#edge = null;
			edgeScroll.stop();
			main_core.Event.unbind(document, 'scroll', this.#handleScroll, {
				capture: true
			});
			main_core.Event.unbind(document, 'keydown', this.#handleKeyDown, {
				capture: true
			});
			main_core.Event.unbind(grip, 'lostpointercapture', this.#handleLostCapture);
			main_core.Event.unbind(window, 'blur', this.#handleBlur);
			if (grip.hasPointerCapture(this.#pointerId)) {
				grip.releasePointerCapture(this.#pointerId);
			}
			main_core.Dom.remove(this.#line);
			main_core.Dom.remove(this.#ghost);
			this.#line = null;
			this.#ghost = null;
			main_core.Dom.removeClass(root, DRAGGING_CLASS$1);
			main_core.Dom.removeClass(root, DENIED_CLASS);
		}
	}
	function trackRowDrag(event, options) {
		if (event.button === 0) {
			new RowPointerDrag(event, options);
		}
	}

	const CELL_PADDING = {
		[GridDensity.Large]: 36,
		[GridDensity.Medium]: 16
	};
	const SHARES = [0.62, 0.78, 0.5, 0.7, 0.56];
	const SKELETON_PILL_RADIUS = 99;
	const SKELETON_COMPONENTS = {
		BCircle: ui_system_skeleton_vue.BCircle,
		BLine: ui_system_skeleton_vue.BLine
	};
	function getRoom(grid, column) {
		return Math.max(24, grid.getColumnWidth(column.id) - CELL_PADDING[grid.density]);
	}
	function getSkeletonShape(grid, column, rowIndex, columnIndex) {
		const share = SHARES[(rowIndex * 3 + columnIndex) % SHARES.length];
		return getColumnMeta(column).skeleton(getRoom(grid, column), share);
	}
	function getSkeletonLineWidths(grid, cellShape, column) {
		const room = getRoom(grid, column);
		const width = 'width' in cellShape ? Math.min(cellShape.width, room) : Math.round(room * 0.6);
		const first = Math.max(24, cellShape.kind === 'user' ? width - 8 : width);
		return [first, Math.max(20, Math.round(first * 0.6))];
	}
	function getSkeletonContentClasses(column) {
		const meta = getColumnMeta(column);
		const multiline = getColumnLines(column) > 1;
		return {
			'--right': meta.align === 'right',
			'--center': meta.align === 'center',
			'--tall': meta.tall && !multiline,
			'--multiline': multiline,
			'--title-three-lines': isTitleOfThreeLines(column)
		};
	}
	function getSkeletonCellTemplate(column, shape) {
		return `
		<div class="ui-data-grid-skeleton-row__content" :class="skeletonClasses(${column})">
			<template v-if="skeletonClasses(${column})['--multiline']">
				<BCircle v-if="${shape}.kind === 'user'" :size="32"/>
				<div class="ui-data-grid-skeleton-row__lines">
					<template v-if="${shape}.kind === 'stage'">
						<BLine :width="${shape}.width" :height="4" :radius="2"/>
						<BLine :width="Math.round(${shape}.width * 0.7)" :height="8" :radius="4"/>
					</template>
					<template v-else>
						<BLine
							v-for="(width, lineIndex) in skeletonLines(${shape}, ${column})"
							:key="lineIndex"
							:width="width"
							:height="lineIndex === 0 ? 10 : 8"
							:radius="lineIndex === 0 ? SKELETON_PILL_RADIUS : 4"
						/>
					</template>
				</div>
			</template>
			<template v-else-if="${shape}.kind === 'user'">
				<BCircle :size="24"/>
				<BLine :width="${shape}.width" :height="10" :radius="SKELETON_PILL_RADIUS"/>
			</template>
			<div v-else-if="${shape}.kind === 'users'" class="ui-data-grid-skeleton-row__stack">
				<BCircle v-for="index in ${shape}.count" :key="index" :size="24"/>
			</div>
			<BLine v-else-if="${shape}.kind === 'pill'" :width="${shape}.width" :height="20" :radius="10"/>
			<template v-else-if="${shape}.kind === 'pills'">
				<BLine :width="${shape}.width" :height="20" :radius="10"/>
				<BLine :width="${shape}.width + 10" :height="20" :radius="10"/>
			</template>
			<BLine v-else-if="${shape}.kind === 'check'" :width="16" :height="16" :radius="4"/>
			<BLine v-else-if="${shape}.kind === 'square'" :width="${shape}.size" :height="${shape}.size" :radius="6"/>
			<div v-else-if="${shape}.kind === 'stage'" class="ui-data-grid-skeleton-row__stage">
				<BLine :width="${shape}.width" :height="4" :radius="2"/>
				<BLine :width="Math.round(${shape}.width * 0.7)" :height="8" :radius="4"/>
			</div>
			<template v-else-if="${shape}.kind === 'file'">
				<BLine :width="20" :height="24" :radius="4"/>
				<BLine :width="${shape}.width" :height="10" :radius="SKELETON_PILL_RADIUS"/>
			</template>
			<BLine v-else :width="${shape}.width" :height="10" :radius="SKELETON_PILL_RADIUS"/>
		</div>
	`;
	}

	const SkeletonRow = ui_vue3.defineComponent({
		name: 'UiDataGridSkeletonRow',
		components: {
			BCircle: ui_system_skeleton_vue.BCircle,
			BLine: ui_system_skeleton_vue.BLine
		},
		props: {
			index: {
				type: Number,
				default: 0
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				SKELETON_PILL_RADIUS
			};
		},
		methods: {
			shape(column, columnIndex) {
				return getSkeletonShape(this.grid, column, this.index, columnIndex);
			},
			isTall(column) {
				return getColumnMeta(column).tall && !this.isMultiline(column);
			},
			isMultiline(column) {
				return getColumnLines(column) > 1;
			},
			skeletonLines(cellShape, column) {
				return getSkeletonLineWidths(this.grid, cellShape, column);
			},
			skeletonClasses(column) {
				return getSkeletonContentClasses(column);
			},
			toolCount(column) {
				return getColumnMeta(column).align === 'right' ? getColumnToolCount(column) : 0;
			},
			cellStyle(column) {
				const pinnedIndex = this.grid.pinnedIndexes[column.id];
				const style = {
					'--ui-data-grid-lines': String(getColumnLines(column)),
					'--ui-data-grid-tools': String(this.toolCount(column))
				};
				if (pinnedIndex !== undefined) {
					style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
				}
				return style;
			}
		},
		template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-skeleton-row"
			aria-hidden="true"
			data-testid="ui-data-grid-skeleton-row"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag"/>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox">
				<div class="ui-data-grid-skeleton-row__content --tall --center">
					<BLine :width="18" :height="18" :radius="4"/>
				</div>
			</td>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions">
				<div class="ui-data-grid-skeleton-row__content --tall --center --dots">
					<BCircle :size="4"/>
					<BCircle :size="4"/>
					<BCircle :size="4"/>
				</div>
			</td>
			<td
				v-for="(column, columnIndex) in grid.visibleColumns"
				:key="column.id"
				class="ui-data-grid-table__cell"
				:class="{
					'--pinned': grid.isPinned(column.id),
					'--special': isTall(column),
					'--multiline': isMultiline(column),
					'--with-tools': toolCount(column) > 0,
				}"
				:style="cellStyle(column)"
			>
				<template v-for="cellShape in [shape(column, columnIndex)]" :key="column.id">
					${getSkeletonCellTemplate('column', 'cellShape')}
				</template>
			</td>
		</tr>
	`
	});

	const TREE_INDENT = 24;
	const NodeRow = ui_vue3.defineComponent({
		name: 'UiDataGridNodeRow',
		components: {
			SkeletonRow,
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			entry: {
				type: Object,
				required: true
			},
			rowIndex: {
				type: Number,
				default: 0
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				cascadeStep: null
			};
		},
		computed: {
			columnCount() {
				return this.grid.visibleColumns.length + this.grid.serviceColumnCount;
			},
			isLoading() {
				if (this.entry.kind === 'notice') {
					return false;
				}
				if (this.entry.kind === 'more-groups') {
					return this.grid.loading === LoadingState.Append;
				}
				return this.grid.nodes[this.entry.node]?.status === NodeStatus.Loading;
			},
			buttonText() {
				if (this.entry.kind === 'more-groups') {
					return main_core.Loc.getMessage('UI_DATA_GRID_SHOW_MORE_GROUPS') ?? '';
				}
				if (this.entry.kind === 'more' && this.entry.failed) {
					return main_core.Loc.getMessage('UI_DATA_GRID_LOAD_RETRY') ?? '';
				}
				const count = this.entry.kind === 'more' ? Math.min(this.entry.rest, this.grid.pageSize) : 0;
				return main_core.Loc.getMessage('UI_DATA_GRID_SHOW_MORE_ROWS', {
					'#COUNT#': String(count)
				}) ?? '';
			},
			contentStyle() {
				const level = this.entry.kind === 'more-groups' ? 0 : this.entry.level;
				const steps = this.grid.isTree && this.entry.kind !== 'more-groups' ? level + 1 : level;
				return {
					'--ui-data-grid-node-offset': `${this.grid.serviceColumnsWidth + steps * TREE_INDENT}px`
				};
			},
			testId() {
				if (this.entry.kind === 'notice') {
					return `ui-data-grid-notice-${this.entry.rowId}`;
				}
				return this.entry.kind === 'more-groups' ? 'ui-data-grid-more-groups' : `ui-data-grid-more-${this.entry.node}`;
			},
			hasFilter() {
				return Boolean(this.context.filterId);
			},
			cascadeStyle() {
				return this.cascadeStep === null ? null : {
					'--ui-data-grid-cascade-step': String(this.cascadeStep)
				};
			}
		},
		created() {
			this.cascadeStep = this.grid.getCascadeStep(this.rowIndex);
		},
		mounted() {
			if (this.entry.kind === 'pending') {
				void loadNode(this.grid, this.context.dataSource, this.entry.node);
			}
		},
		methods: {
			resetFilter() {
				this.context.resetFilter();
			},
			dismiss() {
				if (this.entry.kind === 'notice') {
					this.grid.dismissAdded(this.entry.rowId);
				}
			},
			handleAnimationEnd(event) {
				if (event.animationName === 'ui-data-grid-row-cascade-shift') {
					this.cascadeStep = null;
				}
			},
			handleClick() {
				const dataSource = this.context.dataSource;
				if (this.entry.kind === 'more-groups') {
					void showMore(this.grid, dataSource);
				} else if (this.entry.kind === 'more') {
					const loadedPages = this.grid.nodes[this.entry.node]?.loadedPages ?? 0;
					void loadNode(this.grid, dataSource, this.entry.node, loadedPages > 0);
				}
			}
		},
		template: `
		<SkeletonRow
			v-if="entry.kind === 'pending'"
			:index="entry.index + 1"
			:aria-rowindex="rowIndex + 2"
			class="ui-data-grid-node-row --pending"
		/>
		<tr
			v-else-if="entry.kind === 'notice'"
			class="ui-data-grid-table__row ui-data-grid-node-row --notice"
			:class="{ '--cascade': cascadeStep !== null }"
			:style="cascadeStyle"
			:aria-rowindex="rowIndex + 2"
			:data-testid="testId"
			@animationend="handleAnimationEnd"
		>
			<td :colspan="columnCount" class="ui-data-grid-table__cell ui-data-grid-node-row__cell">
				<div class="ui-data-grid-node-row__content" :style="contentStyle" role="status">
					<span class="ui-icon-set ui-data-grid-node-row__icon" :class="'--' + Outline.INFO_CIRCLE" aria-hidden="true"/>
					<span class="ui-data-grid-node-row__text">{{ loc('UI_DATA_GRID_ADDED_OUTSIDE_FILTER') }}</span>
					<UiButton
						v-if="hasFilter"
						:text="loc('UI_DATA_GRID_RESET_FILTER')"
						:size="ButtonSize.EXTRA_SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="{ testid: testId + '-reset' }"
						@click="resetFilter"
					/>
					<UiButton
						:text="loc('UI_DATA_GRID_HIDE_ROW')"
						:size="ButtonSize.EXTRA_SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: testId + '-dismiss' }"
						@click="dismiss"
					/>
				</div>
			</td>
		</tr>
		<tr
			v-else
			class="ui-data-grid-table__row ui-data-grid-node-row"
			:class="{ '--cascade': cascadeStep !== null }"
			:style="cascadeStyle"
			:aria-rowindex="rowIndex + 2"
			@animationend="handleAnimationEnd"
		>
			<td :colspan="columnCount" class="ui-data-grid-table__cell ui-data-grid-node-row__cell">
				<div class="ui-data-grid-node-row__content" :style="contentStyle">
					<span v-if="entry.kind === 'more' && entry.failed" class="ui-data-grid-node-row__error">
						{{ loc('UI_DATA_GRID_NODE_LOAD_ERROR') }}
					</span>
					<UiButton
						:text="buttonText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: testId }"
						:loading="isLoading"
						@click="handleClick"
					/>
				</div>
			</td>
		</tr>
	`
	});

	const MAX_BLOCK_ROWS = 500;
	function getGap(entryIndex, zone) {
		if (zone === 'inside') {
			return null;
		}
		return zone === 'after' ? entryIndex + 1 : entryIndex;
	}
	const RowGrip = ui_vue3.defineComponent({
		name: 'UiDataGridRowGrip',
		directives: {
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			row: {
				type: Object,
				required: true
			},
			rowIndex: {
				type: Number,
				required: true
			},
			level: {
				type: Number,
				default: 0
			}
		},
		setup() {
			const drag = {
				block: [],
				entries: null,
				slots: [],
				keyboard: null,
				line: null,
				root: null
			};
			return {
				grid: useGridStore(),
				hint,
				Outline: ui_iconSet_api_core.Outline,
				edgeScroll: new EdgeScroll(),
				announcer: new DragAnnouncer(),
				drag
			};
		},
		computed: {
			isDisabled() {
				return !this.grid.canDragRows;
			},
			sortedColumn() {
				const columnId = this.grid.sort?.columnId;
				if (!columnId) {
					return null;
				}
				return this.grid.columns.find(column => column.id === columnId) ?? null;
			},
			sortedHint() {
				return this.sortedColumn ? main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_SORTED_HINT', {
					'#COLUMN#': this.sortedColumn.title
				}) ?? '' : '';
			},
			isBlockUnavailable() {
				const isWhole = this.grid.isAllSelected || this.grid.selectedGroupKeys.length > 0;
				const isTooMany = this.grid.selectableSelectedIds.length > MAX_BLOCK_ROWS;
				return (isWhole || isTooMany) && this.grid.isRowSelected(this.row.id);
			},
			blockHint() {
				const text = main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_UNAVAILABLE_HINT') ?? '';
				return this.isBlockUnavailable ? text : '';
			},
			hintText() {
				return this.sortedHint || this.blockHint || (main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_HINT') ?? '');
			},
			description() {
				if (this.isDisabled) {
					return this.sortedHint || null;
				}
				return this.blockHint || null;
			}
		},
		watch: {
			'grid.bodyEntries': function () {
				if (this.drag.keyboard !== null) {
					this.resyncKeyboard();
				}
			}
		},
		beforeUnmount() {
			this.edgeScroll.stop();
			this.announcer.stop();
			this.removeLine();
		},
		methods: {
			getBlockIds() {
				const grid = this.grid;
				const isPicked = grid.selectedIdSet.has(this.row.id);
				if (!isPicked || grid.isAllSelected || grid.selectedGroupKeys.length > 0) {
					return [this.row.id];
				}
				const ids = [];
				let parentLevel = null;
				grid.bodyEntries.forEach(entry => {
					if (entry.kind !== 'row') {
						return;
					}
					if (parentLevel !== null && entry.level > parentLevel) {
						return;
					}
					parentLevel = null;
					if (grid.selectedIdSet.has(entry.row.id)) {
						ids.push(entry.row.id);
						parentLevel = entry.level;
					}
				});
				return ids.length > 0 && ids.length <= MAX_BLOCK_ROWS ? ids : [this.row.id];
			},
			getSlots() {
				const entries = this.grid.bodyEntries;
				if (this.drag.entries !== entries) {
					this.drag.entries = entries;
					const rules = this.grid.rowDrag;
					const rows = this.drag.block.length > 1 ? this.drag.block : this.row.id;
					this.drag.slots = getDropSlots(entries, rows, rules, this.grid.grouping, this.grid.isTree);
				}
				return this.drag.slots;
			},
			startDrag(block) {
				this.closeEditor();
				this.drag.block = block;
				this.drag.entries = null;
				this.drag.slots = [];
				this.drag.root = this.getRoot();
			},
			endDrag() {
				this.drag.keyboard = null;
				this.drag.entries = null;
				this.drag.slots = [];
				this.drag.block = [];
				this.announcer.stop();
				this.removeLine();
			},
			closeEditor() {
				if (this.grid.editingCell === null) {
					return;
				}
				this.$el.focus();
				if (this.grid.editingCell !== null) {
					this.grid.stopEditing();
				}
			},
			getTreeCell(entryIndex) {
				const columnId = this.grid.visibleColumns[0]?.id;
				if (!this.grid.isTree || !columnId) {
					return null;
				}
				const row = this.getBody()?.querySelector(`:scope > tr[aria-rowindex="${entryIndex + 2}"]`);
				return row?.querySelector(`:scope > td[data-column-id="${CSS.escape(columnId)}"]`) ?? null;
			},
			getPointerLevel(target) {
				const cell = this.getTreeCell(target.entryIndex);
				if (!cell) {
					return undefined;
				}
				const rect = cell.getBoundingClientRect();
				const isRtl = getComputedStyle(cell).direction === 'rtl';
				const offset = isRtl ? rect.right - target.x : target.x - rect.left;
				return Math.max(0, Math.floor(offset / TREE_INDENT));
			},
			findSlot(target) {
				if (target === null) {
					return null;
				}
				const slots = this.getSlots();
				const level = this.getPointerLevel(target);
				const slot = findDropSlot(slots, target.entryIndex, target.zone, level);
				const gap = getGap(target.entryIndex, target.zone);
				const isRow = this.grid.bodyEntries[target.entryIndex]?.kind === 'row';
				if (!isRow || target.zone !== 'after' || slot === null || getGap(slot.line.entryIndex, 'after') === gap) {
					return slot;
				}
				const first = findDropSlot(slots, target.entryIndex + 1, 'before', level);
				return first && getGap(first.line.entryIndex, first.line.zone) === gap ? first : slot;
			},
			getLinePlace(slot) {
				const {
					line
				} = slot;
				const cell = line.zone === 'inside' ? null : this.getTreeCell(line.entryIndex);
				if (!cell) {
					return {
						entryIndex: line.entryIndex,
						zone: line.zone
					};
				}
				const row = cell.parentElement;
				const cellRect = cell.getBoundingClientRect();
				const rowRect = row.getBoundingClientRect();
				const isRtl = getComputedStyle(row).direction === 'rtl';
				const start = isRtl ? rowRect.right - cellRect.right : cellRect.left - rowRect.left;
				return {
					entryIndex: line.entryIndex,
					zone: line.zone,
					indent: start + line.level * TREE_INDENT
				};
			},
			getRoot() {
				return this.$el.closest('.ui-data-grid');
			},
			getBody() {
				const root = this.drag.root ?? this.getRoot();
				return root?.querySelector('.ui-data-grid-table > tbody') ?? null;
			},
			getScroller(root) {
				const viewport = root.querySelector('.ui-data-grid__viewport');
				if (this.grid.layout === GridLayout.Viewport && viewport) {
					return viewport;
				}
				return findScroller(root) ?? document.scrollingElement;
			},
			getGhostLabel(block) {
				const count = block.length;
				return count > 1 ? main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_GHOST', {
					'#COUNT#': String(count)
				}) ?? undefined : undefined;
			},
			handlePointerDown(event) {
				if (this.isDisabled || this.drag.keyboard !== null) {
					return;
				}
				const root = this.getRoot();
				const rules = this.grid.rowDrag;
				const block = this.getBlockIds();
				trackRowDrag(event, {
					grip: this.$el,
					row: this.$el.closest('tr'),
					label: this.getGhostLabel(block),
					body: this.getBody(),
					root,
					scroller: this.getScroller(root),
					edgeScroll: this.edgeScroll,
					hasInside: this.grid.isTree && rules.changeParent,
					resolve: target => {
						const slot = this.findSlot(target);
						return slot ? this.getLinePlace(slot) : null;
					},
					onStart: () => {
						this.startDrag(block);
						this.grid.setDraggingRow(this.row.id);
					},
					onDrop: target => {
						const slot = this.findSlot(target);
						this.endDrag();
						void this.drop(slot);
					},
					onCancel: () => {
						this.endDrag();
						this.grid.setDraggingRow(null);
					}
				});
			},
			async drop(slot) {
				const isMoved = slot !== null && (await dropRow(this.grid, this.context.dataSource, slot));
				this.grid.setDraggingRow(null);
				return isMoved;
			},
			handleKeydown(event) {
				const wasLifted = this.drag.keyboard !== null;
				if (wasLifted && this.drag.entries !== this.grid.bodyEntries) {
					this.resyncKeyboard();
				}
				const isLifted = this.drag.keyboard !== null;
				const handled = wasLifted && !isLifted ? [' ', 'Enter', 'ArrowUp', 'ArrowDown', 'Escape'].includes(event.key) : this.handleKey(event.key, isLifted);
				if (handled) {
					event.preventDefault();
					event.stopPropagation();
				}
			},
			handleKey(key, isLifted) {
				if (key === ' ' || key === 'Enter') {
					if (isLifted) {
						void this.dropByKeyboard();
					} else {
						this.lift();
					}
					return true;
				}
				if (!isLifted) {
					return false;
				}
				if (key === 'ArrowUp' || key === 'ArrowDown') {
					this.moveTo(this.drag.keyboard.step(key === 'ArrowUp' ? -1 : 1));
					return true;
				}
				if (key === 'Escape') {
					this.cancel(main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_CANCELLED_ARIA') ?? '');
					return true;
				}
				return false;
			},
			lift() {
				if (this.isDisabled) {
					return;
				}
				this.startDrag(this.getBlockIds());
				const slots = this.getSlots();
				if (slots.length === 0) {
					this.endDrag();
					return;
				}
				const first = this.grid.entryIndexes.get(String(this.drag.block[0])) ?? 0;
				const firstLevel = this.grid.bodyEntries[first]?.level;
				const start = this.drag.block.length > 1 && first > 0 ? findDropSlot(slots, first - 1, 'after', firstLevel) : null;
				this.drag.keyboard = new KeyboardRowDrag(slots, start);
				this.grid.setDraggingRow(this.row.id);
				const current = this.drag.keyboard.current();
				const place = {
					'#POSITION#': String(current.position),
					'#COUNT#': String(current.count)
				};
				this.announcer.tell(this.drag.block.length > 1 ? main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_LIFTED_ARIA', {
					'#COUNT#': String(this.drag.block.length),
					'#POSITION#': place['#POSITION#'],
					'#TOTAL#': place['#COUNT#']
				}) ?? '' : main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_LIFTED_ARIA', place) ?? '');
				this.drawLine(current);
			},
			resyncKeyboard() {
				const keyboard = this.drag.keyboard;
				const move = keyboard.current().move;
				const current = keyboard.resync(this.getSlots(), slot => isSameMove(slot.move, move));
				if (current === null) {
					this.cancel(main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_PLACE_GONE_ARIA') ?? '');
					return;
				}
				void ui_vue3.nextTick(() => this.drawLine(current));
			},
			moveTo(slot) {
				const entry = this.grid.bodyEntries[slot.line.entryIndex];
				if (entry?.kind === 'row') {
					this.grid.reveal(entry.row.id);
				} else if (entry?.kind === 'group') {
					this.grid.revealGroup(entry.group.key, {
						align: 'nearest'
					});
				}
				this.announcer.tellPlace(describeSlot(slot, this.getGroupTitle(slot), this.getParentTitle(slot)));
				void ui_vue3.nextTick(() => {
					requestAnimationFrame(() => this.drawLine(slot));
				});
			},
			async dropByKeyboard() {
				const slot = this.drag.keyboard.current();
				const count = this.drag.block.length;
				const root = this.drag.root;
				const hidden = getHiddenPlace(this.grid, slot);
				this.endDrag();
				const isMoved = await this.drop(slot);
				if (isMoved) {
					this.announcer.tell(this.getDroppedText(slot, count, hidden));
				}
				await ui_vue3.nextTick();
				const header = hidden && 'groupKey' in hidden ? `ui-data-grid-group-${hidden.groupKey}` : null;
				const parent = hidden && 'parentId' in hidden ? `ui-data-grid-row-grip-${hidden.parentId}` : null;
				const target = [`ui-data-grid-row-grip-${this.row.id}`, header, parent].filter(testId => testId !== null).map(testId => {
					return root?.querySelector(`[data-testid="${CSS.escape(testId)}"]`) ?? null;
				}).find(element => element !== null);
				target?.focus();
			},
			getDroppedText(slot, count, hidden) {
				if (hidden && 'groupKey' in hidden) {
					const group = this.getGroupTitle(slot) ?? '';
					return main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_MOVED_TO_GROUP_ARIA', {
						'#GROUP#': group
					}) ?? '';
				}
				if (hidden) {
					const parent = this.getParentTitle(slot) ?? '';
					return main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_MOVED_INTO_ROW_ARIA', {
						'#PARENT#': parent
					}) ?? '';
				}
				if (count > 1) {
					return main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_DROPPED_ARIA', {
						'#COUNT#': String(count)
					}) ?? '';
				}
				return main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_DROPPED_ARIA', {
					'#POSITION#': String(slot.position),
					'#COUNT#': String(slot.count)
				}) ?? '';
			},
			cancel(announcement) {
				this.endDrag();
				this.grid.setDraggingRow(null);
				this.announcer.tell(announcement);
			},
			handleBlur() {
				if (this.drag.keyboard !== null) {
					this.cancel(main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_CANCELLED_ARIA') ?? '');
				}
			},
			getGroupTitle(slot) {
				const group = this.grid.groups.find(item => item.key === slot.groupKey);
				if (!group) {
					return null;
				}
				const columnId = this.grid.grouping?.columnId;
				const column = this.grid.columns.find(item => item.id === columnId);
				const emptyTitle = column?.emptyGroupTitle ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';
				return getGroupTitle(group.value, emptyTitle);
			},
			getParentTitle(slot) {
				if (slot.parentId === null) {
					return null;
				}
				const parent = this.grid.rows.find(item => String(item.id) === String(slot.parentId));
				const columnId = this.grid.visibleColumns[0]?.id ?? '';
				return getGroupTitle(parent?.values[columnId] ?? null, String(slot.parentId));
			},
			drawLine(slot) {
				const root = this.drag.root;
				const body = this.getBody();
				if (!root || !body || this.drag.keyboard === null) {
					return;
				}
				if (this.drag.line === null) {
					this.drag.line = document.createElement('div');
					main_core.Dom.addClass(this.drag.line, 'ui-data-grid-row-drop-line');
					this.drag.line.setAttribute('aria-hidden', 'true');
					main_core.Dom.append(this.drag.line, root);
				}
				drawDropLine(this.drag.line, root, body, this.getLinePlace(slot));
			},
			removeLine() {
				if (this.drag.line) {
					main_core.Dom.remove(this.drag.line);
					this.drag.line = null;
				}
			}
		},
		template: `
		<button
			type="button"
			class="ui-data-grid-row-grip"
			:class="{ '--disabled': isDisabled }"
			v-hint="hint(hintText)"
			data-ui-tooltip=""
			:aria-label="loc('UI_DATA_GRID_ROW_DRAG_HANDLE_ARIA')"
			:aria-disabled="isDisabled ? 'true' : null"
			:aria-description="description"
			:data-testid="'ui-data-grid-row-grip-' + row.id"
			@pointerdown.stop="handlePointerDown"
			@mousedown.stop
			@click.stop
			@keydown="handleKeydown"
			@blur="handleBlur"
		>
			<span class="ui-icon-set ui-data-grid-row-grip__icon" :class="'--' + Outline.DRAG_S" aria-hidden="true"/>
		</button>
	`
	});

	const RowMenu = ui_vue3.defineComponent({
		name: 'UiDataGridRowMenu',
		components: {
			BMenu: ui_system_menu_vue.BMenu,
			UiButton: ui_vue3_components_button.Button
		},
		directives: {
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			row: {
				type: Object,
				required: true
			},
			active: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				hint,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				isMenuShown: false,
				menuAnchor: null,
				isButtonForced: false
			};
		},
		computed: {
			actions() {
				return this.context.rowActions(this.row);
			},
			canAddChild() {
				return this.grid.isTree && this.context.quickAdd !== null;
			},
			menuOptions() {
				const items = this.actions.map(action => ({
					id: `ui-data-grid-row-action-${action.id}`,
					title: action.title,
					icon: action.icon,
					design: action.isDangerous ? ui_system_menu_vue.MenuItemDesign.Alert : ui_system_menu_vue.MenuItemDesign.Default,
					onClick: () => action.onClick(this.row)
				}));
				if (this.canAddChild) {
					items.unshift({
						id: 'ui-data-grid-row-action-add-child',
						title: main_core.Loc.getMessage('UI_DATA_GRID_ADD_CHILD') ?? '',
						icon: ui_iconSet_api_core.Outline.PLUS_M,
						design: ui_system_menu_vue.MenuItemDesign.Default,
						onClick: () => {
							void startAdding(this.grid, this.context.dataSource, {
								parentId: this.row.id
							});
						}
					});
				}
				return {
					bindElement: this.menuAnchor,
					items
				};
			}
		},
		methods: {
			handleWrapperClick() {
				if (this.isMenuShown) {
					return;
				}
				this.isButtonForced = true;
				void this.$nextTick(() => {
					this.openMenu();
				});
			},
			openMenu() {
				this.menuAnchor = getButtonNode(this.$refs.button);
				this.isMenuShown = true;
			},
			handleMenuClose() {
				this.isMenuShown = false;
				this.isButtonForced = false;
				this.menuAnchor = null;
				releaseMenuFocus(this.$refs.wrapper);
			}
		},
		template: `
		<span
			v-if="actions.length > 0 || canAddChild"
			ref="wrapper"
			v-hint="hint(loc('UI_DATA_GRID_ROW_ACTIONS'))"
			class="ui-data-grid-row-menu ui-data-grid__icon-button"
			data-ui-tooltip=""
			@click="handleWrapperClick"
		>
			<UiButton
				v-if="active || isMenuShown || isButtonForced"
				ref="button"
				:text="loc('UI_DATA_GRID_ROW_ACTIONS')"
				:leftIcon="Outline.MORE_M"
				:size="ButtonSize.SMALL"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:dataset="{ testid: 'ui-data-grid-row-menu-' + row.id }"
				collapsed
				@click="openMenu"
			/>
			<span
				v-else
				class="ui-btn --air ui-btn-sm --style-plain-no-accent ui-btn-no-caps ui-btn-collapsed --with-icon"
				aria-hidden="true"
				:data-testid="'ui-data-grid-row-menu-' + row.id"
			><span class="ui-icon-set --more-m"/></span>
			<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
		</span>
	`
	});

	const QUICK_TOOL_KEY = 'quick';
	const BUTTON_CLASS = 'ui-btn --air ui-btn-no-caps --with-icon';
	const PLAIN_STYLE = '--style-plain-no-accent';
	const TINTED_STYLE = '--style-tinted';
	const COUNTER_IN_VALUE = `
	<template v-if="cell.isCounterInValue" #decor>
		<span
			class="ui-data-grid-body-row__counter"
			:data-testid="'ui-data-grid-counter-' + row.id + '-' + cell.column.id"
		>
			<BCounter :value="cell.counter.value" :style="counterStyle(cell.counter)" :size="CounterSize.SMALL"/>
		</span>
	</template>
`;
	const EXPANDER = `
	<button
		type="button"
		class="ui-data-grid-body-row__expander"
		:class="{ '--in-value': isExpanderInValue(cell) }"
		:aria-label="loc(isExpanded ? 'UI_DATA_GRID_COLLAPSE_ROW' : 'UI_DATA_GRID_EXPAND_ROW')"
		:aria-expanded="isExpanded"
		:data-testid="'ui-data-grid-expand-' + row.id"
		@mousedown.prevent
		@click.stop="toggleExpanded"
	><span class="ui-icon-set" :class="'--' + Outline.CHEVRON_DOWN_L"/></button>
`;
	const EXPANDER_IN_VALUE = `<template v-if="isExpanderInValue(cell)" #lead>${EXPANDER}</template>`;
	const BodyRow = ui_vue3.defineComponent({
		name: 'UiDataGridBodyRow',
		components: {
			...CELL_COMPONENTS,
			...SKELETON_COMPONENTS,
			BCounter: ui_vue3_components_counter.Counter,
			CellEditor,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			RowGrip,
			RowMenu
		},
		directives: {
			...CELL_DIRECTIVES,
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			row: {
				type: Object,
				required: true
			},
			rowIndex: {
				type: Number,
				default: 0
			},
			level: {
				type: Number,
				default: 0
			}
		},
		emits: ['focusChange'],
		setup() {
			return {
				grid: useGridStore(),
				pointer: {
					closesEditor: false
				},
				fade: {
					timers: new Map()
				},
				waits: {
					tracker: null
				},
				...CELL_CONSTANTS,
				BUTTON_CLASS,
				SKELETON_PILL_RADIUS,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				CounterSize: ui_cnt.CounterSize,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				isHovered: false,
				hasFocus: false,
				keyboardColumnId: null,
				fitCounts: {},
				fadingColumns: {},
				pendingTools: {},
				cascadeStep: null,
				heldToolRoom: null
			};
		},
		computed: {
			isSelected() {
				return this.grid.isRowSelected(this.row.id);
			},
			isSelectable() {
				return this.row.selectable !== false;
			},
			isActive() {
				return this.isHovered || this.hasFocus;
			},
			tabIndex() {
				const none = this.grid.grouping === null ? null : -1;
				if (this.grid.hasCheckboxColumn && this.isSelectable || this.grid.hasDragColumn) {
					return none;
				}
				const hasMenu = this.grid.hasActionsColumn && this.context.rowActions(this.row).length > 0;
				const hasTools = this.cells.some(cell => {
					return cell.tools.length > 0 || cell.emptyAction !== null;
				});
				return hasMenu || hasTools ? 0 : none;
			},
			cells() {
				return this.grid.visibleColumns.map((column, index) => {
					return this.getCellState(column, index);
				});
			},
			editingColumnId() {
				const editingCell = this.grid.editingCell;
				return editingCell?.rowId === this.row.id ? editingCell.columnId : null;
			},
			savingColumns() {
				const prefix = getCellKey(this.row.id, '');
				return this.grid.savingCells.filter(key => key.startsWith(prefix)).map(key => `[${key.slice(prefix.length)}]`).join('');
			},
			isRefreshing() {
				return this.grid.isRowRefreshing(this.row.id);
			},
			isHighlighted() {
				return this.grid.highlightedIds.includes(this.row.id);
			},
			addedState() {
				return this.grid.addedRows[String(this.row.id)] ?? null;
			},
			hasChildren() {
				return this.grid.isTree && (this.row.childCount ?? 0) > 0;
			},
			isExpanded() {
				return this.hasChildren && this.grid.isRowExpanded(this.row.id);
			},
			treeColumnId() {
				return this.grid.isTree ? this.grid.visibleColumns[0]?.id ?? null : null;
			},
			treeKey() {
				if (this.treeColumnId === null) {
					return '';
				}
				return `${this.level}:${this.hasChildren}:${this.isExpanded}`;
			},
			cascadeStyle() {
				return this.cascadeStep === null ? null : {
					'--ui-data-grid-cascade-step': String(this.cascadeStep)
				};
			}
		},
		watch: {
			hasFocus(hasFocus) {
				this.$emit('focusChange', this.row.id, hasFocus);
			},
			savingColumns(saving, previous) {
				const fading = {
					...this.fadingColumns
				};
				for (const column of this.grid.visibleColumns) {
					const key = `[${column.id}]`;
					if (saving.includes(key) !== previous.includes(key)) {
						fading[column.id] = true;
						this.startFade(column.id);
					}
				}
				this.fadingColumns = fading;
			},
			isActive(isActive) {
				this.heldToolRoom = isActive ? Object.fromEntries(this.cells.map(cell => [cell.column.id, cell.toolRoom])) : null;
			},
			isHovered(isHovered) {
				if (isHovered) {
					main_core.Event.bind(document, 'pointermove', this.checkHover, {
						capture: true,
						passive: true
					});
				} else {
					main_core.Event.unbind(document, 'pointermove', this.checkHover, {
						capture: true
					});
				}
			}
		},
		created() {
			this.waits.tracker = createPendingTracker((key, isShown) => {
				this.showPending(key, isShown);
			});
			this.cascadeStep = this.grid.getCascadeStep(this.rowIndex);
		},
		beforeUnmount() {
			this.waits.tracker?.stop();
			this.fade.timers.forEach(timer => clearTimeout(timer));
			this.fade.timers.clear();
			main_core.Event.unbind(document, 'pointermove', this.checkHover, {
				capture: true
			});
			if (this.hasFocus) {
				this.$emit('focusChange', this.row.id, false);
			}
		},
		methods: {
			getCellState(column, columnIndex) {
				const meta = getColumnMeta(column);
				const multiline = this.isMultiline(column);
				const isLoading = this.isValueLoading(column);
				const isEmpty = this.isEmpty(column);
				const {
					editable,
					action,
					tools
				} = this.getCommands(column, isLoading, isEmpty);
				const emptyAction = isEmpty ? action : null;
				const first = tools.findIndex(tool => tool.active || tool.always);
				const restingTools = first === -1 ? [] : tools.slice(first);
				const reservedTools = this.heldToolRoom?.[column.id] ?? (meta.align === 'right' ? getColumnToolCount(column) : restingTools.length);
				const counter = this.row.counters?.[column.id] ?? null;
				const style = {
					'--ui-data-grid-tools': String(reservedTools),
					'--ui-data-grid-lines': String(getColumnLines(column))
				};
				const pinnedIndex = this.grid.pinnedIndexes[column.id];
				if (pinnedIndex !== undefined) {
					style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
				}
				const value = this.row.values[column.id];
				const view = getCellView(column, value, {
					filterId: this.context.filterId,
					filterValues: this.grid.filterValues
				});
				return {
					column,
					value,
					rowId: this.row.id,
					view,
					fitItems: getFitItems(view, count => this.setFitCount(column.id, count)),
					editable,
					emptyAction,
					tools,
					restingTools,
					toolRoom: reservedTools,
					counter,
					isCounterInValue: counter !== null && counter.align !== 'left' && meta.decorInValue === true && !isEmpty,
					isDecorInValue: meta.decorInValue === true && !isEmpty && !isLoading,
					multiline,
					editorInField: getEditorPlace(column) === 'field',
					skeleton: isLoading ? getSkeletonShape(this.grid, column, this.rowIndex, columnIndex) : null,
					classes: {
						'--pinned': this.grid.isPinned(column.id),
						'--special': (meta.tall || emptyAction !== null) && !multiline,
						'--quick-button': Boolean(emptyAction?.visible) || Boolean(meta.buttonContent),
						'--multiline': multiline,
						'--with-tools': reservedTools > 0,
						'--actions-in-tools': this.actions(column).length > 0,
						'--align-right': meta.align === 'right',
						'--filtered': tools.some(tool => tool.kind === 'filter' && tool.active)
					},
					style
				};
			},
			getCommands(column, isLoading, isEmpty) {
				if (isLoading) {
					return {
						editable: false,
						action: null,
						tools: []
					};
				}
				const editable = this.isEditable(column);
				const action = getQuickAction(column, this.row, editable, this.context.dataSource);
				return {
					editable,
					action,
					tools: this.tools(column, action, isEmpty, editable)
				};
			},
			cellMemo(cell) {
				const columnId = cell.column.id;
				return [cell, this.isActive && (cell.tools.length > 0 || cell.emptyAction !== null), this.keyboardColumnId === columnId, this.editingColumnId === columnId, this.isSaving(cell.column), this.pendingTools[columnId] ?? null, this.fadingColumns[columnId] === true, this.fitCounts[columnId] ?? null, columnId === this.treeColumnId ? this.treeKey : ''];
			},
			cellStyle(cell) {
				if (cell.column.id !== this.treeColumnId) {
					return cell.style;
				}
				return {
					...cell.style,
					'--ui-data-grid-tree-level': String(this.level)
				};
			},
			toggleExpanded() {
				toggleRow(this.grid, this.context.dataSource, this.row.id);
			},
			handleTreeKeydown(event) {
				if (event.target !== event.currentTarget || this.treeColumnId === null) {
					return;
				}
				const opens = event.key === 'ArrowRight' && this.hasChildren && !this.isExpanded;
				const closes = event.key === 'ArrowLeft' && this.isExpanded;
				if (opens || closes) {
					event.preventDefault();
					this.toggleExpanded();
				} else if (event.key === 'ArrowLeft' && this.level > 0) {
					const nodeKey = this.grid.rowNodes[String(this.row.id)] ?? '';
					const parent = this.$el.closest('tbody')?.querySelector(`[data-testid="ui-data-grid-row-${CSS.escape(nodeKey.slice(2))}"]`);
					if (parent) {
						event.preventDefault();
						parent.focus();
					}
				}
			},
			isExpanderInValue(cell) {
				return this.hasChildren && cell.column.id === this.treeColumnId && cell.isDecorInValue && this.editingColumnId !== cell.column.id;
			},
			cellClasses(cell) {
				const isEditing = this.editingColumnId === cell.column.id;
				return [cell.classes, {
					'--tree': cell.column.id === this.treeColumnId,
					'--expander-in-value': this.isExpanderInValue(cell),
					'--tools-shown': this.shownTools(cell).length > 0,
					'--keyboard': this.keyboardColumnId === cell.column.id,
					'--editing': isEditing,
					'--editing-field': isEditing && cell.editorInField
				}];
			},
			isSaving(column) {
				return this.savingColumns !== '' && this.savingColumns.includes(`[${column.id}]`);
			},
			isCellSaving(cell) {
				return this.isSaving(cell.column);
			},
			isCellFading(cell) {
				return this.fadingColumns[cell.column.id] === true;
			},
			startFade(columnId) {
				clearTimeout(this.fade.timers.get(columnId));
				this.fade.timers.set(columnId, setTimeout(() => {
					this.fade.timers.delete(columnId);
					this.fadingColumns = Object.fromEntries(Object.entries(this.fadingColumns).filter(([id]) => id !== columnId));
				}, FADE_DURATION));
			},
			setFitCount(columnId, count) {
				if ((this.fitCounts[columnId] ?? null) !== count) {
					this.fitCounts = {
						...this.fitCounts,
						[columnId]: count
					};
				}
			},
			shownItems(cell, items) {
				return getShownItems(items, this.fitCounts[cell.column.id] ?? null);
			},
			hiddenItems(cell) {
				return getHiddenItems(cell.view, this.fitCounts[cell.column.id] ?? null);
			},
			handleItemFilter(cell, filter) {
				runItemFilter(this.context, cell.column, filter);
			},
			openLink(event, cell, url) {
				openValueLink(this.context, event, cell, url);
			},
			handleToggle(cell, checked) {
				saveToggle(this.grid, this.context, cell, checked);
			},
			isMultiline(column) {
				return getColumnLines(column) > 1;
			},
			isEditable(column) {
				return Boolean(column.editable) && this.row.editable !== false && this.row.editableCells?.[column.id] !== false && getColumnMeta(column).editor !== null && Boolean(this.context.dataSource.update);
			},
			isEmpty(column) {
				return isEmptyValue(this.row.values[column.id]);
			},
			isValueLoading(column) {
				const loading = this.grid.loadingColumnIds;
				return loading.length > 0 && loading.includes(column.id) && !(column.id in this.row.values);
			},
			skeletonLines(cellShape, column) {
				return getSkeletonLineWidths(this.grid, cellShape, column);
			},
			skeletonClasses(column) {
				return getSkeletonContentClasses(column);
			},
			quickActionTitle(column, action) {
				return getQuickActionTitle(column, action);
			},
			quickActionIcon(column, action) {
				return getQuickActionIcon(column, action);
			},
			quickActionClass(action) {
				return action.visible ? 'ui-btn-sm --style-outline' : `ui-btn-xs ${PLAIN_STYLE}`;
			},
			runQuickAction(column, action, anchor, byKeyboard = false) {
				const context = this.context;
				if (action.target === 'editor') {
					this.grid.startEditing(this.row.id, column.id, byKeyboard);
					return;
				}
				void this.waits.tracker?.run(this.getPendingKey(column.id, QUICK_TOOL_KEY), () => {
					if (action.target === 'server') {
						return runServerQuickAction(this.grid, context.dataSource, this.row.id, column.id, action.id);
					}
					return context.quickAction({
						row: this.row,
						column,
						action,
						anchor,
						refresh: () => context.refreshRow(this.row.id)
					});
				});
			},
			runTool(cell, tool, anchor, byKeyboard) {
				if (tool.kind === 'quick') {
					tool.run(anchor, byKeyboard);
					return undefined;
				}
				return this.waits.tracker?.run(this.getPendingKey(cell.column.id, tool.key), () => {
					return tool.run(anchor, byKeyboard);
				});
			},
			getPendingKey(columnId, toolKey) {
				return `${toolKey}/${columnId}`;
			},
			showPending(key, isShown) {
				const separator = key.indexOf('/');
				const toolKey = key.slice(0, separator);
				const columnId = key.slice(separator + 1);
				const rest = (this.pendingTools[columnId] ?? []).filter(item => item !== toolKey);
				const keys = isShown ? [...rest, toolKey] : rest;
				const pendingTools = {
					...this.pendingTools
				};
				if (keys.length > 0) {
					pendingTools[columnId] = keys;
				} else {
					delete pendingTools[columnId];
				}
				this.pendingTools = pendingTools;
			},
			isToolPending(cell, toolKey) {
				return this.pendingTools[cell.column.id]?.includes(toolKey) ?? false;
			},
			filterItem(column) {
				const isPill = column.type === CellType.User && column.view === UserView.Pill;
				if (!this.context.filterId || column.multiple || isPill) {
					return null;
				}
				return getFilterItem(column, this.row.values[column.id]);
			},
			shownTools(cell) {
				return this.isActive || this.pendingTools[cell.column.id] ? cell.tools : cell.restingTools;
			},
			isToolRendered(cell, tool) {
				return this.isActive || tool.active || tool.always || this.isToolPending(cell, tool.key);
			},
			isQuickButtonShown(cell) {
				return Boolean(cell.emptyAction?.visible) || this.isActive || this.isToolPending(cell, QUICK_TOOL_KEY);
			},
			toolClasses(cell, tool) {
				const isPending = this.isToolPending(cell, tool.key);
				return [`--${tool.kind}`, TINTED_STYLE, {
					'--active': tool.active,
					'--always': tool.always,
					'--pending': isPending,
					'ui-btn-wait': isPending
				}];
			},
			handleHover() {
				if (this.isHovered) {
					return;
				}
				if (isScrolling()) {
					afterScroll(this.handleScrollRest);
				} else {
					this.isHovered = true;
				}
			},
			checkHover(event) {
				const row = this.$el;
				if (!row.contains(event.target) && !row.matches(':hover')) {
					this.isHovered = false;
				}
			},
			handleLeave() {
				if (isScrolling()) {
					afterScroll(this.handleScrollRest);
				} else {
					this.isHovered = false;
				}
			},
			handleScrollRest() {
				const row = this.$el;
				this.isHovered = Boolean(row?.isConnected && row.matches(':hover'));
			},
			handleFocusIn(event) {
				const target = event.target;
				if (target === this.$el && !target.matches(':focus-visible')) {
					return;
				}
				this.hasFocus = true;
				const cell = target.closest('td[data-column-id]');
				const isTool = target.closest('.ui-data-grid-body-row__tools') !== null;
				this.keyboardColumnId = cell && isTool && target.matches(':focus-visible') ? cell.dataset.columnId ?? null : null;
			},
			handleFocusOut(event) {
				const row = this.$el;
				if (row.contains(event.relatedTarget)) {
					return;
				}
				setTimeout(() => {
					if (!row.contains(document.activeElement)) {
						this.hasFocus = false;
						this.keyboardColumnId = null;
					}
				});
			},
			tools(column, action, isEmpty, editable) {
				const tools = [];
				const command = {
					active: false,
					pressed: null,
					always: false
				};
				if (action?.always && !isEmpty) {
					tools.push({
						...command,
						key: QUICK_TOOL_KEY,
						kind: 'quick',
						icon: getQuickActionIcon(column, action),
						label: getQuickActionTitle(column, action),
						hint: hint(getQuickActionTitle(column, action)),
						testId: `ui-data-grid-quick-${this.row.id}-${column.id}`,
						run: (anchor, byKeyboard) => {
							this.runQuickAction(column, action, anchor, byKeyboard);
						}
					});
				}
				if (editable && getColumnMeta(column).editor !== 'toggle' && !(isEmpty && action?.target === 'editor')) {
					tools.push({
						...command,
						key: 'edit',
						kind: 'edit',
						icon: ui_iconSet_api_core.Outline.EDIT_S,
						label: main_core.Loc.getMessage('UI_DATA_GRID_EDIT_CELL', {
							'#COLUMN#': column.title
						}) ?? '',
						hint: hint(main_core.Loc.getMessage('UI_DATA_GRID_HINT_EDIT') ?? ''),
						testId: `ui-data-grid-edit-${this.row.id}-${column.id}`,
						run: (anchor, byKeyboard) => {
							this.grid.startEditing(this.row.id, column.id, byKeyboard);
						}
					});
				}
				for (const cellAction of this.actions(column)) {
					tools.push({
						key: `action-${cellAction.id}`,
						kind: 'action',
						icon: cellAction.icon ?? ui_iconSet_api_core.Outline.PIN,
						label: cellAction.title,
						hint: hint(cellAction.title),
						active: cellAction.active,
						pressed: cellAction.active,
						always: !cellAction.hoverOnly,
						testId: `ui-data-grid-action-${this.row.id}-${column.id}-${cellAction.id}`,
						run: () => this.handleAction(column, cellAction)
					});
				}
				const filterTool = this.filterTool(column);
				if (filterTool) {
					tools.push(filterTool);
				}
				return tools;
			},
			filterTool(column) {
				const item = this.filterItem(column);
				if (!item) {
					return null;
				}
				const filter = column.filter;
				const active = isFilterItemActive(this.grid.filterValues, filter, item);
				const hintText = main_core.Loc.getMessage(active ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER') ?? '';
				return {
					key: 'filter',
					kind: 'filter',
					icon: ui_iconSet_api_core.Outline.FILTER,
					label: main_core.Loc.getMessage('UI_DATA_GRID_FILTER_ONLY', {
						'#VALUE#': item.label
					}) ?? '',
					hint: hint(hintText),
					active,
					pressed: active,
					always: false,
					testId: `ui-data-grid-filter-${this.row.id}-${column.id}`,
					run: () => toggleFilterItem(this.context.filterId, filter, item)
				};
			},
			counterStyle(counter) {
				const {
					style: name = ''
				} = counter;
				const style = name.startsWith('--style-') ? name : `--style-${name}`;
				return Object.values(ui_cnt.CounterStyle).includes(style) ? style : ui_cnt.CounterStyle.FILLED_NO_ACCENT;
			},
			actions(column) {
				return this.row.actions?.[column.id] ?? [];
			},
			handleAction(column, action) {
				void toggleCellAction(this.grid, this.context.dataSource, this.row.id, column.id, action.id);
			},
			handleRowMouseDown() {
				this.pointer.closesEditor = this.grid.editingCell !== null;
			},
			handleRowClick(event) {
				const closesEditor = this.pointer.closesEditor;
				this.pointer.closesEditor = false;
				const ignores = !this.grid.features.selectable || !this.isSelectable || closesEditor;
				if (ignores || isInteractiveTarget(event.target, this.$el)) {
					return;
				}
				if (event.shiftKey && this.grid.selectionAnchorId !== null) {
					window.getSelection()?.removeAllRanges();
					this.grid.selectRangeTo(this.row.id);
					return;
				}
				if (!window.getSelection()?.toString()) {
					this.grid.toggleRow(this.row.id);
				}
			},
			handleAnimationEnd(event) {
				if (event.animationName === 'ui-data-grid-body-row-highlight') {
					this.grid.forgetHighlight(this.row.id);
				}
				else if (event.animationName === 'ui-data-grid-row-cascade-shift') {
					this.cascadeStep = null;
				}
			}
		},
		template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-body-row"
			:class="{
				'--selected': isSelected,
				'--muted': row.muted === true,
				'--highlighted': isHighlighted,
				'--added': addedState !== null,
				'--outside': addedState?.outside === true,
				'--cascade': cascadeStep !== null,
				'--refreshing': isRefreshing,
			}"
			:style="cascadeStyle"
			:data-testid="'ui-data-grid-row-' + row.id"
			:aria-rowindex="rowIndex + 2"
			:aria-level="treeColumnId === null ? null : level + 1"
			:aria-expanded="hasChildren ? isExpanded : null"
			:aria-busy="isRefreshing || null"
			:tabindex="tabIndex"
			@mouseenter="handleHover"
			@mousemove="handleHover"
			@mouseleave="handleLeave"
			@focusin="handleFocusIn"
			@focusout="handleFocusOut"
			@mousedown="handleRowMouseDown"
			@click="handleRowClick"
			@keydown="handleTreeKeydown"
			@animationend="handleAnimationEnd"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag">
				<RowGrip :row="row" :rowIndex="rowIndex" :level="level"/>
			</td>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox">
				<Checkbox
					v-if="isSelectable"
					:modelValue="isSelected"
					:size="CheckboxSize.Md"
					:aria-label="loc('UI_DATA_GRID_SELECT_ROW')"
					:data-testid="'ui-data-grid-row-checkbox-' + row.id"
					@update:modelValue="grid.toggleRow(row.id)"
				/>
			</td>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions">
				<RowMenu :row="row" :active="isActive"/>
			</td>
			<td
				v-for="cell in cells"
				:key="cell.column.id"
				v-memo="cellMemo(cell)"
				class="ui-data-grid-table__cell"
				:class="cellClasses(cell)"
				:style="cellStyle(cell)"
				:aria-busy="cell.skeleton ? 'true' : null"
				:data-column-id="cell.column.id"
			>
				<template v-if="hasChildren && cell.column.id === treeColumnId && !isExpanderInValue(cell)">
					${EXPANDER}
				</template>
				<CellEditor v-if="editingColumnId === cell.column.id" :row="row" :column="cell.column"/>
				<template v-else-if="cell.skeleton">${getSkeletonCellTemplate('cell.column', 'cell.skeleton')}</template>
				<template v-else>
					<span
						v-if="cell.emptyAction && isQuickButtonShown(cell)"
						class="ui-data-grid-body-row__quick"
						:class="{ '--visible': cell.emptyAction.visible }"
					>
						<button
							type="button"
							:class="[BUTTON_CLASS, quickActionClass(cell.emptyAction), { 'ui-btn-wait': isToolPending(cell, 'quick') }]"
							:aria-busy="isToolPending(cell, 'quick') || null"
							:data-testid="'ui-data-grid-quick-' + row.id + '-' + cell.column.id"
							@mousedown.prevent
							@click="runQuickAction(cell.column, cell.emptyAction, $event.currentTarget, $event.detail === 0)"
						>
							<span class="ui-icon-set" :class="'--' + quickActionIcon(cell.column, cell.emptyAction)"/>
							<span class="ui-btn-text"><span class="ui-btn-text-inner">{{ quickActionTitle(cell.column, cell.emptyAction) }}</span></span>
						</button>
					</span>
					<div v-else-if="cell.counter" class="ui-data-grid-body-row__content">
						<span
							v-if="cell.counter.align === 'left'"
							class="ui-data-grid-body-row__counter"
						>
							<BCounter :value="cell.counter.value" :style="counterStyle(cell.counter)" :size="CounterSize.SMALL"/>
						</span>
						${getCellTemplate({
		decor: COUNTER_IN_VALUE + EXPANDER_IN_VALUE,
		rootClass: 'ui-data-grid-body-row__value'
	})}
						<span
							v-if="cell.counter.align !== 'left' && !cell.isCounterInValue"
							class="ui-data-grid-body-row__counter"
							:data-testid="'ui-data-grid-counter-' + row.id + '-' + cell.column.id"
						>
							<BCounter :value="cell.counter.value" :style="counterStyle(cell.counter)" :size="CounterSize.SMALL"/>
						</span>
					</div>
					<template v-else>${getCellTemplate({
		decor: EXPANDER_IN_VALUE
	})}</template>
					<span
						v-if="shownTools(cell).length > 0"
						class="ui-data-grid-body-row__tools ui-data-grid__icon-button"
						:class="{ '--pending': Boolean(pendingTools[cell.column.id]) }"
					>
						<template v-for="tool in shownTools(cell)" :key="tool.key">
							<button
								v-if="isToolRendered(cell, tool)"
								v-hint="tool.hint"
								type="button"
								class="ui-data-grid-body-row__tool ui-btn-sm ui-btn-collapsed"
								:class="[BUTTON_CLASS, ...toolClasses(cell, tool)]"
								:aria-label="tool.label"
								:aria-pressed="tool.pressed"
								:aria-busy="isToolPending(cell, tool.key) || null"
								:data-testid="tool.testId"
								@mousedown.prevent
								@click="runTool(cell, tool, $event.currentTarget, $event.detail === 0)"
							><span class="ui-icon-set" :class="'--' + tool.icon"/></button>
							<span v-else class="ui-data-grid-body-row__tool --placeholder" aria-hidden="true"/>
						</template>
					</span>
				</template>
			</td>
		</tr>
	`
	});

	const ColumnSettings = ui_vue3.defineComponent({
		name: 'UiDataGridColumnSettings',
		components: {
			BMenu: ui_system_menu_vue.BMenu,
			UiButton: ui_vue3_components_button.Button
		},
		directives: {
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		setup() {
			return {
				hint,
				grid: useGridStore(),
				dialog: {
					instance: null,
					tracker: null,
					isUnmounted: false,
					isResetting: false
				},
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ButtonState: ui_vue3_components_button.ButtonState,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				isLoading: false,
				isMenuShown: false
			};
		},
		computed: {
			groupableColumns() {
				if (!main_core.Type.isFunction(this.context.dataSource.fetchGroups)) {
					return [];
				}
				return this.grid.columns.filter(column => Boolean(column.groupable));
			},
			hasMenu() {
				return this.groupableColumns.length > 0 || this.grid.features.tree;
			},
			buttonText() {
				return main_core.Loc.getMessage(this.hasMenu ? 'UI_DATA_GRID_GRID_SETTINGS' : 'UI_DATA_GRID_COLUMN_SETTINGS') ?? '';
			},
			menuOptions() {
				const dataSource = this.context.dataSource;
				const grouped = this.grid.grouping?.columnId ?? null;
				const items = [{
					id: 'ui-data-grid-settings-columns',
					title: main_core.Loc.getMessage('UI_DATA_GRID_COLUMN_SETTINGS') ?? '',
					icon: ui_iconSet_api_core.Outline.SETTINGS_M,
					onClick: () => this.handleOpen()
				}];
				if (this.groupableColumns.length > 0) {
					items.push({
						id: 'ui-data-grid-settings-no-grouping',
						sectionCode: 'grouping',
						title: main_core.Loc.getMessage('UI_DATA_GRID_NO_GROUPING') ?? '',
						isSelected: grouped === null,
						onClick: () => {
							void setGrouping(this.grid, dataSource, null);
						}
					}, ...this.groupableColumns.map(column => ({
						id: `ui-data-grid-settings-group-${column.id}`,
						sectionCode: 'grouping',
						title: column.title,
						isSelected: grouped === column.id,
						onClick: () => {
							void setGrouping(this.grid, dataSource, {
								columnId: column.id,
								direction: SortDirection.Asc
							});
						}
					})));
				}
				if (grouped !== null) {
					items.push({
						id: 'ui-data-grid-settings-collapse-all',
						sectionCode: 'groups',
						title: main_core.Loc.getMessage('UI_DATA_GRID_COLLAPSE_ALL_GROUPS') ?? '',
						onClick: () => collapseAllGroups(this.grid)
					}, {
						id: 'ui-data-grid-settings-expand-all',
						sectionCode: 'groups',
						title: main_core.Loc.getMessage('UI_DATA_GRID_EXPAND_ALL_GROUPS') ?? '',
						onClick: () => expandAllGroups(this.grid)
					}, {
						id: 'ui-data-grid-settings-reverse-groups',
						sectionCode: 'groups',
						title: main_core.Loc.getMessage('UI_DATA_GRID_REVERSE_GROUPS') ?? '',
						onClick: () => {
							void reverseGroups(this.grid, dataSource);
						}
					});
				}
				if (this.grid.features.tree) {
					items.push({
						id: 'ui-data-grid-settings-tree',
						sectionCode: 'tree',
						title: main_core.Loc.getMessage('UI_DATA_GRID_SHOW_TREE') ?? '',
						isSelected: this.grid.isTree,
						onClick: () => {
							void setTree(this.grid, dataSource, !this.grid.isTree);
						}
					});
				}
				return {
					bindElement: getButtonNode(this.$refs.button),
					items,
					sections: [{
						code: 'grouping',
						title: main_core.Loc.getMessage('UI_DATA_GRID_GROUPING') ?? ''
					}, {
						code: 'groups'
					}, {
						code: 'tree'
					}]
				};
			}
		},
		created() {
			this.dialog.tracker = createPendingTracker((key, isShown) => {
				this.isLoading = isShown;
			});
		},
		beforeUnmount() {
			this.dialog.isUnmounted = true;
			this.dialog.tracker?.stop();
			this.dialog.instance?.destroy();
		},
		methods: {
			getSections() {
				const sections = new Map();
				for (const column of this.grid.columns) {
					if (column.section && !sections.has(column.section.id)) {
						sections.set(column.section.id, {
							key: column.section.id,
							title: column.section.title,
							value: true
						});
					}
				}
				return [...sections.values()];
			},
			handleClick() {
				if (this.hasMenu) {
					this.isMenuShown = true;
				} else {
					this.handleOpen();
				}
			},
			handleMenuClose() {
				this.isMenuShown = false;
			},
			handleOpen() {
				this.dialog.tracker?.run('dialog', () => {
					return loadExtension('ui.dialogs.checkbox-list');
				})?.then(({
					CheckboxList
				}) => {
					if (!this.dialog.isUnmounted) {
						this.openDialog(CheckboxList);
					}
				}).catch(() => {});
			},
			openDialog(CheckboxList) {
				this.dialog.instance?.destroy();
				this.dialog.isResetting = false;
				const sections = this.getSections();
				this.dialog.instance = new CheckboxList({
					columnCount: 3,
					lang: {
						title: main_core.Loc.getMessage('UI_DATA_GRID_COLUMN_SETTINGS_TITLE') ?? ''
					},
					sections: sections.length > 0 ? sections : undefined,
					categories: sections.map(section => ({
						title: section.title,
						sectionKey: section.key,
						key: section.key
					})),
					options: this.grid.columns.map(column => ({
						id: column.id,
						title: column.title,
						value: this.grid.visibleColumns.includes(column),
						defaultValue: !column.hidden || this.grid.lockedColumnIds.includes(column.id),
						locked: this.grid.lockedColumnIds.includes(column.id),
						categoryKey: column.section?.id ?? ''
					})),
					events: {
						onDefault: () => {
							this.dialog.isResetting = true;
						},
						onApply: event => {
							const shown = event.getData().fields ?? [];
							if (this.dialog.isResetting) {
								void this.context.resetSettings();
							}
							this.grid.setHiddenColumnIds(this.grid.columns.map(column => column.id).filter(id => !shown.includes(id)));
						}
					},
					params: {
						useSearch: true,
						useSectioning: sections.length > 0,
						closeAfterApply: true,
						showBackToDefaultSettings: true,
						destroyPopupAfterClose: true
					}
				});
				const release = () => {
					releaseMenuFocus(this.$refs.wrapper);
				};
				this.dialog.instance.getPopup().subscribe('onClose', release);
				this.dialog.instance.getPopup().subscribe('onDestroy', release);
				this.dialog.instance.show();
			}
		},
		template: `
		<th class="ui-data-grid-table__cell ui-data-grid-table__header-cell --service --actions" scope="col">
			<span
				v-if="grid.features.columnSettings"
				ref="wrapper"
				v-hint="hint(buttonText)"
				class="ui-data-grid-column-settings ui-data-grid__icon-button"
				data-ui-tooltip=""
				:aria-busy="isLoading || null"
			>
				<UiButton
					ref="button"
					:text="buttonText"
					:leftIcon="Outline.SETTINGS_M"
					:size="ButtonSize.SMALL"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:state="isLoading ? ButtonState.WAITING : null"
					:dataset="{ testid: 'ui-data-grid-column-settings' }"
					collapsed
					@click="handleClick"
				/>
				<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
			</span>
		</th>
	`
	});

	const TYPED_KINDS = new Set(['text', 'number', 'money']);
	const ComposerField = ui_vue3.defineComponent({
		name: 'UiDataGridComposerField',
		components: {
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu
		},
		props: {
			column: {
				type: Object,
				required: true
			},
			busy: {
				type: Boolean,
				default: false
			}
		},
		emits: ['change', 'invalid'],
		setup() {
			return {
				popups: {
					picker: null,
					dialog: null,
					wasShown: false
				},
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				draft: '',
				currency: this.column.currencies?.[0]?.id ?? '',
				chosen: null,
				error: '',
				isPopupShown: false,
				isCurrencyMenuShown: false,
				currencyWidth: 0
			};
		},
		computed: {
			kind() {
				return getColumnMeta(this.column).editor;
			},
			isTyped() {
				return this.kind !== null && TYPED_KINDS.has(this.kind);
			},
			withTime() {
				return this.kind === 'datetime' || this.column.view === 'datetime';
			},
			choiceText() {
				const value = this.chosen;
				if (main_core.Type.isNil(value)) {
					return '';
				}
				if (this.kind === 'date' || this.kind === 'datetime') {
					const seconds = main_core.Type.isPlainObject(value) ? value.value : value;
					return main_core.Type.isNumber(seconds) ? formatDate(seconds, this.withTime) : '';
				}
				return value.name ?? value.text ?? '';
			},
			enumMenuOptions() {
				const current = this.chosen?.id;
				return {
					bindElement: this.$el,
					items: (this.column.options ?? []).map(option => ({
						id: `ui-data-grid-composer-option-${option.id}`,
						title: option.text,
						isSelected: option.id === current,
						onClick: () => this.choose(option.id)
					}))
				};
			},
			currencyMenuOptions() {
				return {
					bindElement: this.$refs.currencyButton,
					items: (this.column.currencies ?? []).map(currency => ({
						id: `ui-data-grid-composer-currency-${currency.id}`,
						title: currency.title,
						isSelected: currency.id === this.currency,
						onClick: () => {
							this.currency = currency.id;
							this.report();
							void this.$nextTick(() => this.measureCurrency());
						}
					}))
				};
			}
		},
		watch: {
			draft: 'report'
		},
		mounted() {
			this.measureCurrency();
		},
		beforeUnmount() {
			this.popups.picker?.destroy();
			this.popups.dialog?.destroy();
		},
		methods: {
			report() {
				const draft = this.draft.trim();
				if (this.kind === 'text') {
					this.emitValue(draft === '' ? null : draft);
					return;
				}
				const amount = parseNumber(draft, getCultureSeparators());
				const isWrong = Number.isNaN(amount) || !Number.isFinite(amount ?? 0);
				this.$emit('invalid', isWrong);
				if (isWrong) {
					return;
				}
				this.error = '';
				if (amount === null) {
					this.emitValue(null);
				} else {
					this.emitValue(this.kind === 'money' ? {
						amount,
						currency: this.currency
					} : amount);
				}
			},
			emitValue(value, shown) {
				this.$emit('change', value, shown === undefined ? toCellValue(this.column, value, null) : shown);
			},
			handleBlur() {
				const amount = this.kind === 'text' ? null : parseNumber(this.draft.trim(), getCultureSeparators());
				const isWrong = amount !== null && (Number.isNaN(amount) || !Number.isFinite(amount));
				this.error = isWrong ? main_core.Loc.getMessage('UI_DATA_GRID_INVALID_NUMBER') ?? '' : '';
			},
			choose(value, shown) {
				this.chosen = shown === undefined ? toCellValue(this.column, value, null) : shown;
				this.emitValue(value, this.chosen);
				this.closePopup();
			},
			openPopup() {
				if (this.busy || this.isPopupShown || this.isTyped) {
					return;
				}
				this.isPopupShown = true;
				if (this.kind === 'date' || this.kind === 'datetime') {
					loadExtension('ui.date-picker').then(extension => this.showDatePicker(extension)).catch(() => this.closePopup());
				} else if (this.kind === 'user') {
					loadExtension('ui.entity-selector').then(({
						Dialog
					}) => this.showUserDialog(Dialog)).catch(() => this.closePopup());
				}
			},
			showDatePicker(extension) {
				if (!this.isPopupShown) {
					return;
				}
				const value = this.chosen;
				this.popups.picker = showEditorDatePicker(extension, {
					target: this.$el,
					seconds: main_core.Type.isPlainObject(value) ? value.value : value,
					withTime: this.withTime,
					onPick: seconds => this.choose(seconds),
					onCancel: () => this.closePopup()
				});
			},
			showUserDialog(Dialog) {
				if (!this.isPopupShown) {
					return;
				}
				this.popups.dialog = showEditorUserDialog(Dialog, {
					target: this.$el,
					current: this.chosen,
					onPick: user => this.choose(user.id, user),
					onCancel: () => this.closePopup()
				});
			},
			closePopup() {
				const {
					picker,
					dialog
				} = this.popups;
				const wasShown = this.isPopupShown;
				this.popups.picker = null;
				this.popups.dialog = null;
				this.isPopupShown = false;
				void this.$nextTick(() => {
					picker?.destroy();
					dialog?.destroy();
					if (wasShown) {
						this.$el.querySelector('input')?.focus({
							preventScroll: true
						});
					}
				});
			},
			handleMouseDown() {
				this.popups.wasShown = this.isPopupShown;
			},
			handleClick() {
				if (this.popups.wasShown) {
					this.popups.wasShown = false;
					this.closePopup();
					return;
				}
				this.openPopup();
			},
			handleKeydown(event) {
				const isShown = this.isPopupShown || this.isCurrencyMenuShown;
				if ((event.key === 'Escape' || event.key === 'Enter') && isShown) {
					event.preventDefault();
					event.stopPropagation();
					if (event.key === 'Escape') {
						this.isCurrencyMenuShown = false;
						this.closePopup();
					}
					return;
				}
				const isButton = event.target.closest('button') !== null;
				if (!this.isTyped && !isButton && (event.key === ' ' || event.key === 'ArrowDown' && event.altKey)) {
					event.preventDefault();
					this.openPopup();
				}
			},
			measureCurrency() {
				const currency = this.$refs.currency;
				this.currencyWidth = currency?.offsetWidth ?? 0;
			},
			handleCurrencyMenuClose() {
				this.isCurrencyMenuShown = false;
				this.$el.querySelector('input')?.focus();
			}
		},
		template: `
		<div
			class="ui-data-grid-composer-field"
			:class="{ '--money': kind === 'money' }"
			:style="currencyWidth > 0 ? { '--ui-data-grid-composer-currency-width': currencyWidth + 'px' } : null"
			:data-testid="'ui-data-grid-composer-field-' + column.id"
			@keydown="handleKeydown"
		>
			<template v-if="isTyped">
				<BInput
					v-model="draft"
					:size="InputSize.Md"
					:design="InputDesign.LightGrey"
					:error="error"
					:ariaLabel="column.title"
					:readonly="busy"
					stretched
					@blur="handleBlur"
				/>
				<span v-if="kind === 'money'" ref="currency" class="ui-data-grid-composer-field__currency">
					<button
						ref="currencyButton"
						type="button"
						class="ui-btn --air ui-btn-xs --style-plain-no-accent ui-btn-no-caps ui-btn-dropdown"
						aria-haspopup="menu"
						:data-testid="'ui-data-grid-composer-currency-' + column.id"
						@mousedown.prevent
						@click="isCurrencyMenuShown = true"
					><span class="ui-btn-text"><span class="ui-btn-text-inner">{{ currency }}</span></span></button>
				</span>
				<BMenu v-if="isCurrencyMenuShown" :options="currencyMenuOptions" @close="handleCurrencyMenuClose"/>
			</template>
			<template v-else>
				<span class="ui-data-grid-composer-field__choice" @mousedown="handleMouseDown">
					<BInput
						:modelValue="choiceText"
						:size="InputSize.Md"
						:design="InputDesign.LightGrey"
						:ariaLabel="column.title"
						:active="isPopupShown"
						readonly
						dropdown
						stretched
						@click="handleClick"
					/>
				</span>
				<BMenu v-if="kind === 'enum' && isPopupShown" :options="enumMenuOptions" @close="closePopup"/>
			</template>
		</div>
	`
	});

	const ComposerRow = ui_vue3.defineComponent({
		name: 'UiDataGridComposerRow',
		directives: {
			hint: vHint
		},
		components: {
			BInput: ui_system_input_vue.BInput,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			ComposerField,
			GridCell,
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			entry: {
				type: Object,
				required: true
			},
			rowIndex: {
				type: Number,
				default: 0
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				hint,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				text: '',
				values: {},
				display: {},
				invalid: {},
				resetKey: 0,
				isSaving: false
			};
		},
		computed: {
			quickColumnId() {
				return this.context.quickAdd?.columnId ?? null;
			},
			placeholder() {
				const quickAdd = this.context.quickAdd;
				if (quickAdd?.placeholder) {
					return quickAdd.placeholder;
				}
				const column = this.grid.columns.find(item => item.id === quickAdd?.columnId);
				return column?.title ?? main_core.Loc.getMessage('UI_DATA_GRID_COMPOSER_PLACEHOLDER') ?? '';
			},
			placeText() {
				const {
					group,
					parentId
				} = this.entry.composer;
				if (group !== undefined) {
					const column = this.grid.columns.find(item => item.id === this.grid.grouping?.columnId);
					const empty = column?.emptyGroupTitle ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';
					const title = getGroupTitle(this.groupValue, empty, column?.type);
					return main_core.Loc.getMessage('UI_DATA_GRID_COMPOSER_IN_GROUP', {
						'#GROUP#': title
					}) ?? '';
				}
				if (parentId !== undefined) {
					const row = this.grid.rows.find(item => String(item.id) === String(parentId));
					return main_core.Loc.getMessage('UI_DATA_GRID_COMPOSER_CHILD', {
						'#ROW#': getGroupTitle(row?.values[this.quickColumnId ?? ''] ?? null, String(parentId))
					}) ?? '';
				}
				return '';
			},
			groupValue() {
				const key = this.entry.composer.group;
				if (key === undefined) {
					return null;
				}
				return this.grid.groups.find(item => item.key === key)?.value ?? null;
			},
			treeColumnId() {
				return this.grid.isTree ? this.grid.visibleColumns[0]?.id ?? null : null;
			},
			cells() {
				return this.grid.visibleColumns.map(column => this.getCell(column));
			}
		},
		watch: {
			'grid.visibleColumns': function (columns) {
				const shown = new Set(columns.map(column => column.id));
				const keepShown = byColumn => {
					return Object.fromEntries(Object.entries(byColumn).filter(([columnId]) => shown.has(columnId)));
				};
				this.values = keepShown(this.values);
				this.display = keepShown(this.display);
				this.invalid = keepShown(this.invalid);
			},
			'entry.composer': function () {
				void this.$nextTick(() => this.focusTitle(true));
			}
		},
		mounted() {
			this.focusTitle(true);
		},
		methods: {
			getCellKind(column) {
				if (column.id === this.quickColumnId) {
					return 'quick';
				}
				if (this.entry.composer.group !== undefined && column.id === this.grid.grouping?.columnId) {
					return 'group';
				}
				const editor = getColumnMeta(column).editor;
				if (!column.editable || column.multiple || editor === null) {
					return 'empty';
				}
				return editor === 'toggle' ? 'toggle' : 'field';
			},
			getCell(column) {
				const kind = this.getCellKind(column);
				const meta = getColumnMeta(column);
				const isMultiline = getColumnLines(column) > 1;
				const isField = kind === 'quick' || kind === 'field';
				const style = {
					'--ui-data-grid-lines': String(getColumnLines(column))
				};
				const pinnedIndex = this.grid.pinnedIndexes[column.id];
				if (pinnedIndex !== undefined) {
					style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
				}
				if (column.id === this.treeColumnId) {
					style['--ui-data-grid-tree-level'] = String(this.entry.level);
				}
				return {
					column,
					kind,
					classes: {
						'--field': isField,
						'--pinned': this.grid.isPinned(column.id),
						'--tree': column.id === this.treeColumnId,
						'--special': meta.tall && !isMultiline,
						'--multiline': isMultiline && !isField,
						'--align-right': meta.align === 'right'
					},
					style
				};
			},
			getInput(columnId) {
				return this.$el.querySelector(`[data-column-id="${CSS.escape(columnId)}"] input`);
			},
			focusTitle(scroll = false) {
				const input = this.quickColumnId === null ? null : this.getInput(this.quickColumnId);
				if (scroll) {
					input?.scrollIntoView({
						block: 'nearest'
					});
				}
				input?.focus({
					preventScroll: true
				});
			},
			setValue(column, value, shown) {
				this.values[column.id] = value;
				this.display[column.id] = shown === undefined ? toCellValue(column, value, null) : shown;
			},
			setInvalid(column, isInvalid) {
				this.invalid[column.id] = isInvalid;
			},
			handleToggleClick(event) {
				if (this.isSaving) {
					event.preventDefault();
				}
			},
			getFields(text) {
				const fields = {
					values: {},
					display: {}
				};
				this.cells.forEach(cell => {
					const id = cell.column.id;
					if (cell.kind === 'quick') {
						fields.values[id] = text;
						fields.display[id] = toCellValue(cell.column, text, null);
					} else if ((cell.kind === 'field' || cell.kind === 'toggle') && this.values[id] !== undefined && this.values[id] !== null) {
						fields.values[id] = this.values[id];
						fields.display[id] = this.display[id] ?? toCellValue(cell.column, this.values[id], null);
					}
				});
				return fields;
			},
			reset() {
				this.text = '';
				this.values = {};
				this.display = {};
				this.invalid = {};
				this.resetKey += 1;
			},
			async submit() {
				const context = this.context;
				if (this.isSaving || !context.quickAdd || this.quickColumnId === null) {
					return;
				}
				const text = this.text.trim();
				if (text === '') {
					this.focusTitle();
					return;
				}
				const invalid = this.cells.find(cell => this.invalid[cell.column.id] === true);
				if (invalid) {
					this.getInput(invalid.column.id)?.focus();
					return;
				}
				this.isSaving = true;
				try {
					const outcome = await createRow(this.grid, context.dataSource, this.getFields(text), this.entry.composer);
					this.reset();
					if (outcome) {
						context.rowAdded(outcome);
					}
				} catch (error) {
					const message = error instanceof Error && error.message ? error.message : main_core.Loc.getMessage('UI_DATA_GRID_ADD_ERROR');
					ui_notification.Center.notify({
						content: main_core.Text.encode(message ?? ''),
						autoHideDelay: 5000
					});
				} finally {
					this.isSaving = false;
					void this.$nextTick(() => this.focusTitle());
				}
			},
			close() {
				this.grid.setComposer(null);
			},
			handleKeydown(event) {
				if (event.isComposing || event.keyCode === 229) {
					return;
				}
				if (event.key === 'Enter') {
					if (event.target.closest('button, a') !== null) {
						return;
					}
					event.preventDefault();
					void this.submit();
				} else if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					this.close();
				}
			}
		},
		template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-composer-row"
			:aria-rowindex="rowIndex + 2"
			:aria-label="placeText || null"
			:aria-busy="isSaving ? 'true' : null"
			data-testid="ui-data-grid-composer"
			@keydown="handleKeydown"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag"/>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox"/>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions">
				<span
					v-hint="hint(loc('UI_DATA_GRID_COMPOSER_CANCEL'))"
					class="ui-data-grid-composer-row__cancel ui-data-grid__icon-button"
					data-ui-tooltip=""
				>
					<UiButton
						:text="loc('UI_DATA_GRID_COMPOSER_CANCEL')"
						:leftIcon="Outline.CROSS_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-composer-cancel' }"
						collapsed
						@click="close"
					/>
				</span>
			</td>
			<td
				v-for="cell in cells"
				:key="cell.column.id"
				class="ui-data-grid-table__cell ui-data-grid-composer-row__cell"
				:class="cell.classes"
				:style="cell.style"
				:data-column-id="cell.column.id"
				:data-testid="cell.kind === 'quick' ? 'ui-data-grid-composer-title' : null"
			>
				<BInput
					v-if="cell.kind === 'quick'"
					v-model="text"
					:size="InputSize.Md"
					:design="InputDesign.LightGrey"
					:placeholder="placeholder"
					:ariaLabel="placeholder"
					:readonly="isSaving"
					stretched
				/>
				<ComposerField
					v-else-if="cell.kind === 'field'"
					:key="cell.column.id + ':' + resetKey"
					:column="cell.column"
					:busy="isSaving"
					@change="(value, shown) => setValue(cell.column, value, shown)"
					@invalid="setInvalid(cell.column, $event)"
				/>
				<div v-else-if="cell.kind === 'toggle'" class="ui-data-grid-cell --center">
					<Checkbox
						:key="cell.column.id + ':' + resetKey"
						:modelValue="values[cell.column.id] === true"
						:size="CheckboxSize.Md"
						:aria-label="cell.column.title"
						@update:modelValue="setValue(cell.column, $event)"
						@click="handleToggleClick"
					/>
				</div>
				<div v-else-if="cell.kind === 'group'" class="ui-data-grid-composer-row__group" inert>
					<GridCell v-if="groupValue !== null" :column="cell.column" :value="groupValue" rowId="composer"/>
				</div>
			</td>
		</tr>
	`
	});

	const SIZE = 16;
	const MIN_ALPHA = 128;
	const MIN_SATURATION = 0.25;
	const MAX_LIGHTNESS = 0.92;
	const MIN_LIGHTNESS = 0.08;
	const MAX_KEPT_TONES = 200;
	const tones = new Map();
	let context = null;
	function getDominantColor(data) {
		const bins = new Map();
		let best = null;
		for (let index = 0; index + 3 < data.length; index += 4) {
			if (data[index + 3] < MIN_ALPHA) {
				continue;
			}
			const key = data[index] >> 4 << 8 | data[index + 1] >> 4 << 4 | data[index + 2] >> 4;
			const bin = bins.get(key) ?? {
				count: 0,
				sum: [0, 0, 0]
			};
			bin.count += 1;
			bin.sum[0] += data[index];
			bin.sum[1] += data[index + 1];
			bin.sum[2] += data[index + 2];
			bins.set(key, bin);
			if (!best || bin.count > best.count) {
				best = bin;
			}
		}
		const dominant = best;
		return dominant ? dominant.sum.map(channel => Math.round(channel / dominant.count)) : null;
	}
	function parseColor(color) {
		const channels = color.match(/\d+(\.\d+)?/g);
		return channels && channels.length >= 3 ? channels.slice(0, 3).map(Number) : null;
	}
	function toTone(rgb) {
		if (!rgb) {
			return null;
		}
		const [red, green, blue] = rgb.map(channel => channel / 255);
		const max = Math.max(red, green, blue);
		const min = Math.min(red, green, blue);
		const lightness = (max + min) / 2;
		const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
		if (saturation < MIN_SATURATION || lightness > MAX_LIGHTNESS || lightness < MIN_LIGHTNESS) {
			return null;
		}
		return `rgb(${rgb.join(' ')})`;
	}
	function readTone(root) {
		const image = root?.querySelector('img');
		const src = image ? image.currentSrc || image.src : '';
		if (src) {
			return readImageTone(src);
		}
		const photo = root?.querySelector('svg image');
		const href = photo?.getAttribute('href') ?? photo?.getAttribute('xlink:href');
		if (href) {
			return readImageTone(href);
		}
		const plate = root?.querySelector('.ui-avatar-base');
		if (plate) {
			return Promise.resolve(toTone(parseColor(getComputedStyle(plate).fill)));
		}
		return Promise.resolve(null);
	}
	function readImageTone(src) {
		let tone = tones.get(src);
		if (!tone) {
			tone = loadImage(src).then(image => {
				return whenIdle().then(() => toTone(readPixels(image)));
			}).catch(() => null);
			if (tones.size >= MAX_KEPT_TONES) {
				tones.delete(tones.keys().next().value);
			}
			tones.set(src, tone);
		}
		return tone;
	}
	function loadImage(src) {
		const image = new Image();
		if (!src.startsWith('data:') && new URL(src, location.href).origin !== location.origin) {
			image.crossOrigin = 'anonymous';
		}
		image.src = src;
		return image.decode().then(() => image);
	}
	function whenIdle() {
		return new Promise(resolve => {
			if (typeof requestIdleCallback === 'function') {
				requestIdleCallback(() => resolve());
			} else {
				setTimeout(resolve, 1);
			}
		});
	}
	function readPixels(image) {
		if (!context) {
			const canvas = document.createElement('canvas');
			canvas.width = SIZE;
			canvas.height = SIZE;
			context = canvas.getContext('2d', {
				willReadFrequently: true
			});
		}
		if (!context) {
			return null;
		}
		context.clearRect(0, 0, SIZE, SIZE);
		context.drawImage(image, 0, 0, SIZE, SIZE);
		return getDominantColor(context.getImageData(0, 0, SIZE, SIZE).data);
	}

	function isOwnPlace(grid, move) {
		const keys = grid.groups.map(group => group.key);
		const index = keys.indexOf(move.key);
		if (move.targetKey === null) {
			return index === 0;
		}
		const target = keys.indexOf(move.targetKey);
		return move.position === 'after' ? index === target + 1 : index === target - 1;
	}
	async function moveGroup(grid, dataSource, move) {
		const save = dataSource.moveGroup?.bind(dataSource);
		if (!save || !grid.canDragGroups || isOwnPlace(grid, move)) {
			return;
		}
		grid.setMovingGroup(move.key);
		const rowsVersion = getRowsVersion(grid);
		const structureVersion = grid.structureVersion;
		const order = grid.applyGroupMove(move);
		try {
			await save(move);
		} catch (error) {
			if (order && getRowsVersion(grid) === rowsVersion && grid.structureVersion === structureVersion) {
				grid.restoreGroupMove(order);
			}
			throw error;
		} finally {
			grid.setMovingGroup(null);
		}
	}
	async function dropGroup(grid, dataSource, move) {
		try {
			await moveGroup(grid, dataSource, move);
			return true;
		} catch (error) {
			notifySaveError(error, 'UI_DATA_GRID_GROUP_DRAG_ERROR');
			return false;
		}
	}

	const spansOf = new WeakMap();
	function getGroupSpans(entries) {
		const known = spansOf.get(entries);
		if (known) {
			return known;
		}
		const spans = [];
		entries.forEach((entry, entryIndex) => {
			if (entry.kind === 'group') {
				spans.push({
					key: entry.group.key,
					start: entryIndex,
					end: entryIndex
				});
			} else if (entry.kind !== 'more-groups' && spans.length > 0) {
				spans[spans.length - 1].end = entryIndex;
			}
		});
		spansOf.set(entries, spans);
		return spans;
	}
	function getGroupDropSlots(entries, key, columnId) {
		const spans = getGroupSpans(entries);
		const originIndex = spans.findIndex(span => span.key === key);
		if (originIndex === -1) {
			return [];
		}
		const others = spans.filter(span => span.key !== key);
		const count = others.length + 1;
		const slots = others.map((span, index) => ({
			move: {
				columnId,
				key,
				targetKey: index === 0 ? null : span.key,
				position: 'before'
			},
			isOrigin: index === originIndex,
			line: {
				entryIndex: span.start,
				zone: 'before'
			},
			position: index + 1,
			count
		}));
		const last = others.at(-1);
		if (last) {
			slots.push({
				move: {
					columnId,
					key,
					targetKey: last.key,
					position: 'after'
				},
				isOrigin: originIndex === others.length,
				line: {
					entryIndex: last.end,
					zone: 'after'
				},
				position: count,
				count
			});
		}
		return slots;
	}
	function findGroupSlot(slots, entries, target) {
		if (slots.length === 0) {
			return null;
		}
		const key = slots[0].move.key;
		const spans = getGroupSpans(entries);
		const {
			entryIndex
		} = target;
		const span = spans.find(item => entryIndex >= item.start && entryIndex <= item.end);
		if (!span) {
			return entryIndex < (spans[0]?.start ?? 0) ? slots[0] : slots.at(-1) ?? null;
		}
		if (span.key === key) {
			return slots.find(slot => slot.isOrigin) ?? null;
		}
		const others = spans.filter(item => item.key !== key);
		const index = others.findIndex(item => item.key === span.key);
		const isBefore = entryIndex === span.start && target.zone === 'before';
		return slots[isBefore ? index : index + 1] ?? null;
	}

	const GroupGrip = ui_vue3.defineComponent({
		name: 'UiDataGridGroupGrip',
		directives: {
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			entry: {
				type: Object,
				required: true
			}
		},
		setup() {
			const drag = {
				entries: null,
				slots: [],
				keyboard: null,
				line: null,
				root: null
			};
			return {
				grid: useGridStore(),
				hint,
				Outline: ui_iconSet_api_core.Outline,
				edgeScroll: new EdgeScroll(),
				announcer: new DragAnnouncer(),
				drag
			};
		},
		computed: {
			isDisabled() {
				return !this.grid.canDragGroups;
			},
			sortedHint() {
				const columnId = this.grid.grouping?.columnId;
				if (!columnId || this.grid.sort?.columnId !== columnId) {
					return '';
				}
				const column = this.grid.columns.find(item => item.id === columnId);
				return main_core.Loc.getMessage('UI_DATA_GRID_GROUP_DRAG_SORTED_HINT', {
					'#COLUMN#': column?.title ?? ''
				}) ?? '';
			},
			hintText() {
				return this.sortedHint || (main_core.Loc.getMessage('UI_DATA_GRID_GROUP_DRAG_HINT') ?? '');
			}
		},
		watch: {
			'grid.bodyEntries': function () {
				if (this.drag.keyboard !== null) {
					this.resyncKeyboard();
				}
			}
		},
		beforeUnmount() {
			this.edgeScroll.stop();
			this.announcer.stop();
			this.removeLine();
		},
		methods: {
			getSlots() {
				const entries = this.grid.bodyEntries;
				if (this.drag.entries !== entries) {
					this.drag.entries = entries;
					this.drag.slots = getGroupDropSlots(entries, this.entry.group.key, this.grid.grouping?.columnId ?? '');
				}
				return this.drag.slots;
			},
			getRoot() {
				return this.$el.closest('.ui-data-grid');
			},
			getBody() {
				const root = this.drag.root ?? this.getRoot();
				return root?.querySelector('.ui-data-grid-table > tbody') ?? null;
			},
			getScroller(root) {
				const viewport = root.querySelector('.ui-data-grid__viewport');
				if (this.grid.layout === GridLayout.Viewport && viewport) {
					return viewport;
				}
				return findScroller(root) ?? document.scrollingElement;
			},
			getTitle() {
				const columnId = this.grid.grouping?.columnId;
				const column = this.grid.columns.find(item => item.id === columnId);
				const emptyTitle = column?.emptyGroupTitle ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';
				return getGroupTitle(this.entry.group.value, emptyTitle);
			},
			handlePointerDown(event) {
				if (this.isDisabled || this.drag.keyboard !== null) {
					return;
				}
				const root = this.getRoot();
				let slots = [];
				const find = target => {
					return target === null ? null : findGroupSlot(slots, this.grid.bodyEntries, target);
				};
				trackRowDrag(event, {
					grip: this.$el,
					row: this.$el.closest('tr'),
					label: this.getTitle(),
					body: this.getBody(),
					root,
					scroller: this.getScroller(root),
					edgeScroll: this.edgeScroll,
					hasInside: false,
					resolve: target => {
						slots = this.getSlots();
						return find(target)?.line ?? null;
					},
					onStart: () => {
						slots = this.getSlots();
						this.grid.setDraggingGroup(this.entry.group.key);
					},
					onDrop: target => {
						const slot = find(target);
						this.grid.setDraggingGroup(null);
						if (slot && !slot.isOrigin) {
							void dropGroup(this.grid, this.context.dataSource, slot.move);
						}
					},
					onCancel: () => {
						this.grid.setDraggingGroup(null);
						this.announceCancel();
					}
				});
			},
			handleKeydown(event) {
				if (this.handleKey(event.key)) {
					event.preventDefault();
					event.stopPropagation();
				}
			},
			handleKey(key) {
				const keyboard = this.drag.keyboard;
				if (key === ' ' || key === 'Enter') {
					if (keyboard) {
						void this.dropByKeyboard(keyboard.current());
					} else {
						this.lift();
					}
					return true;
				}
				if (keyboard === null) {
					return false;
				}
				if (key === 'ArrowUp' || key === 'ArrowDown') {
					this.moveTo(keyboard.step(key === 'ArrowUp' ? -1 : 1));
					return true;
				}
				if (key === 'Escape') {
					this.cancel();
					return true;
				}
				return false;
			},
			getPlaceText(code, slot) {
				return main_core.Loc.getMessage(code, {
					'#POSITION#': String(slot.position),
					'#COUNT#': String(slot.count)
				}) ?? '';
			},
			lift() {
				const slots = this.isDisabled ? [] : this.getSlots();
				if (slots.length < 2) {
					return;
				}
				this.drag.root = this.getRoot();
				this.drag.keyboard = new KeyboardDrag(slots);
				this.grid.setDraggingGroup(this.entry.group.key);
				const current = this.drag.keyboard.current();
				this.announcer.tell(this.getPlaceText('UI_DATA_GRID_GROUP_DRAG_LIFTED_ARIA', current));
				this.drawLine(current);
			},
			moveTo(slot) {
				this.announcer.tellPlace(this.getPlaceText('UI_DATA_GRID_GROUP_DRAG_POSITION_ARIA', slot));
				const entry = this.grid.bodyEntries[slot.line.entryIndex];
				if (entry?.kind === 'group') {
					this.grid.revealGroup(entry.group.key, {
						align: 'nearest'
					});
				}
				void ui_vue3.nextTick(() => {
					requestAnimationFrame(() => this.drawLine(slot));
				});
			},
			resyncKeyboard() {
				const keyboard = this.drag.keyboard;
				const {
					targetKey,
					position
				} = keyboard.current().move;
				const current = keyboard.resync(this.getSlots(), slot => {
					return slot.move.targetKey === targetKey && slot.move.position === position;
				});
				if (current === null) {
					this.endDrag();
					this.announcer.tell(main_core.Loc.getMessage('UI_DATA_GRID_ROW_DRAG_PLACE_GONE_ARIA') ?? '');
					return;
				}
				void ui_vue3.nextTick(() => this.drawLine(current));
			},
			async dropByKeyboard(slot) {
				const root = this.drag.root;
				const {
					key
				} = this.entry.group;
				this.endDrag();
				const {
					dataSource
				} = this.context;
				const isMoved = slot.isOrigin || (await dropGroup(this.grid, dataSource, slot.move));
				if (isMoved) {
					this.announcer.tell(this.getPlaceText('UI_DATA_GRID_GROUP_DRAG_DROPPED_ARIA', slot));
				}
				await ui_vue3.nextTick();
				root?.querySelector(`[data-testid="ui-data-grid-group-grip-${CSS.escape(key)}"]`)?.focus();
			},
			cancel() {
				this.endDrag();
				this.announceCancel();
			},
			announceCancel() {
				this.announcer.tell(main_core.Loc.getMessage('UI_DATA_GRID_GROUP_DRAG_CANCELLED_ARIA') ?? '');
			},
			handleBlur() {
				if (this.drag.keyboard !== null) {
					this.cancel();
				}
			},
			endDrag() {
				this.drag.keyboard = null;
				this.drag.entries = null;
				this.drag.slots = [];
				this.grid.setDraggingGroup(null);
				this.announcer.stop();
				this.removeLine();
			},
			drawLine(slot) {
				const root = this.drag.root;
				const body = this.getBody();
				if (!root || !body || this.drag.keyboard === null) {
					return;
				}
				if (this.drag.line === null) {
					this.drag.line = document.createElement('div');
					main_core.Dom.addClass(this.drag.line, 'ui-data-grid-row-drop-line');
					this.drag.line.setAttribute('aria-hidden', 'true');
					main_core.Dom.append(this.drag.line, root);
				}
				drawDropLine(this.drag.line, root, body, slot.line);
			},
			removeLine() {
				if (this.drag.line) {
					main_core.Dom.remove(this.drag.line);
					this.drag.line = null;
				}
			}
		},
		template: `
		<button
			type="button"
			class="ui-data-grid-row-grip ui-data-grid-group-grip"
			:class="{ '--disabled': isDisabled }"
			v-hint="hint(hintText)"
			data-ui-tooltip=""
			:aria-label="loc('UI_DATA_GRID_GROUP_DRAG_HANDLE_ARIA')"
			:aria-disabled="isDisabled ? 'true' : null"
			:aria-description="isDisabled && sortedHint ? sortedHint : null"
			:data-testid="'ui-data-grid-group-grip-' + entry.group.key"
			@pointerdown.stop="handlePointerDown"
			@mousedown.stop
			@click.stop
			@keydown="handleKeydown"
			@blur="handleBlur"
		>
			<span class="ui-icon-set ui-data-grid-row-grip__icon" :class="'--' + Outline.DRAG_S" aria-hidden="true"/>
		</button>
	`
	});

	const GroupSummary = ui_vue3.defineComponent({
		name: 'UiDataGridGroupSummary',
		directives: {
			hint: vHint
		},
		components: {
			PhotoStack
		},
		props: {
			column: {
				type: Object,
				required: true
			},
			value: {
				type: [String, Number, Boolean, Array, Object],
				default: null
			},
			collapsed: {
				type: Boolean,
				default: false
			},
			groupKey: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				getChipDesign
			};
		},
		computed: {
			users() {
				const total = this.value;
				if (this.column.aggregate !== 'people' || !main_core.Type.isPlainObject(total) || !main_core.Type.isArray(total.users)) {
					return [];
				}
				return total.users.slice(0, MAX_PHOTOS);
			},
			morePeople() {
				const total = this.value;
				if (this.users.length === 0 || !main_core.Type.isNumber(total?.count)) {
					return 0;
				}
				return Math.max(0, total.count - this.users.length);
			},
			items() {
				const total = this.value;
				if (this.column.aggregate !== 'distribution' || !main_core.Type.isPlainObject(total) || !main_core.Type.isArray(total.items)) {
					return [];
				}
				return total.items.filter(item => item.count > 0);
			},
			lines() {
				return this.items.map(item => {
					return main_core.Loc.getMessage('UI_DATA_GRID_GROUP_DISTRIBUTION_ITEM', {
						'#VALUE#': item.text,
						'#COUNT#': String(item.count)
					}) ?? '';
				});
			},
			barHint() {
				return hint(this.lines.join('\n'));
			}
		},
		template: `
		<div
			v-if="users.length > 0 || items.length > 0"
			class="ui-data-grid-cell ui-data-grid-group-summary"
			:class="{ '--shown': collapsed }"
			:data-testid="'ui-data-grid-group-summary-' + groupKey + '-' + column.id"
		>
			<span v-if="users.length > 0" class="ui-data-grid-group-summary__people">
				<PhotoStack :users="users"/>
				<span v-if="morePeople > 0" class="ui-text --2xs ui-data-grid-group-summary__more">+{{ morePeople }}</span>
			</span>
			<span
				v-else
				v-hint="barHint"
				class="ui-data-grid-group-summary__distribution"
				role="img"
				:aria-label="lines.join(', ')"
			>
				<span class="ui-data-grid-group-summary__bar">
					<span
						v-for="item in items"
						:key="item.id"
						class="ui-data-grid-group-summary__share"
						:class="'--' + getChipDesign(item.style)"
						:style="{ flexGrow: item.count }"
					/>
				</span>
			</span>
		</div>
	`
	});

	const GroupRow = ui_vue3.defineComponent({
		name: 'UiDataGridGroupRow',
		directives: {
			hint: vHint
		},
		components: {
			BMenu: ui_system_menu_vue.BMenu,
			GroupGrip,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			GridCell,
			GroupSummary,
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			entry: {
				type: Object,
				required: true
			},
			rowIndex: {
				type: Number,
				default: 0
			},
			stuck: {
				type: Boolean,
				default: false
			},
			push: {
				type: Number,
				default: 0
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				Outline: ui_iconSet_api_core.Outline,
				hint
			};
		},
		data() {
			return {
				isMenuShown: false,
				menuAnchor: null,
				tone: null
			};
		},
		computed: {
			group() {
				return this.entry.group;
			},
			column() {
				const column = this.grid.columns.find(item => item.id === this.grid.grouping?.columnId);
				return column ? {
					...column,
					lines: 1,
					wrap: false,
					editable: false
				} : null;
			},
			emptyTitle() {
				return this.column?.emptyGroupTitle ?? main_core.Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';
			},
			labelSpan() {
				const columns = this.grid.visibleColumns;
				const aggregates = this.group.aggregates ?? {};
				const first = columns.findIndex((column, index) => {
					return index > 0 && aggregates[column.id] !== undefined;
				});
				return first === -1 ? columns.length : first;
			},
			restColumns() {
				return this.grid.visibleColumns.slice(this.labelSpan);
			},
			summaryColumnIds() {
				const aggregates = this.group.aggregates ?? {};
				return this.restColumns.filter(column => column.aggregate === 'people' || column.aggregate === 'distribution').filter(column => aggregates[column.id] !== undefined).map(column => column.id);
			},
			groupPosition() {
				return this.grid.groups.findIndex(item => item.key === this.group.key) + 1;
			},
			groupSetSize() {
				return this.grid.hasMoreGroups ? -1 : this.grid.groups.length;
			},
			isSelected() {
				return this.grid.isGroupSelected(this.group.key);
			},
			isHighlighted() {
				return this.grid.highlightedGroupKeys.includes(this.group.key);
			},
			canAdd() {
				return this.context.quickAdd !== null;
			},
			labelStyle() {
				return {
					left: `calc(${this.grid.serviceColumnsWidth}px + var(--ui-data-grid-cell-padding-lr))`
				};
			},
			menuOptions() {
				const items = [{
					id: 'ui-data-grid-group-menu-select',
					title: main_core.Loc.getMessage(this.isSelected ? 'UI_DATA_GRID_DESELECT_GROUP_ROWS' : 'UI_DATA_GRID_SELECT_GROUP_ROWS') ?? '',
					onClick: () => this.grid.toggleGroupSelected(this.group.key)
				}, {
					id: 'ui-data-grid-group-menu-collapse-others',
					title: main_core.Loc.getMessage('UI_DATA_GRID_COLLAPSE_OTHER_GROUPS') ?? '',
					onClick: () => collapseOtherGroups(this.grid, this.context.dataSource, this.group.key)
				}];
				if (this.canAdd) {
					items.unshift({
						id: 'ui-data-grid-group-menu-add',
						title: main_core.Loc.getMessage('UI_DATA_GRID_ADD_TO_GROUP') ?? '',
						icon: ui_iconSet_api_core.Outline.PLUS_M,
						onClick: () => this.add()
					});
				}
				const filterItem = this.filterItem;
				if (filterItem) {
					const filter = this.column?.filter;
					const isActive = isFilterItemActive(this.grid.filterValues, filter, filterItem);
					items.push({
						id: 'ui-data-grid-group-menu-filter',
						title: main_core.Loc.getMessage(isActive ? 'UI_DATA_GRID_FILTER_GROUP_REMOVE' : 'UI_DATA_GRID_FILTER_GROUP') ?? '',
						onClick: () => {
							const {
								filterId
							} = this.context;
							toggleFilterItem(filterId, filter, filterItem).catch(() => {});
						}
					});
				}
				return {
					bindElement: this.menuAnchor,
					items
				};
			},
			filterItem() {
				const column = this.column;
				if (!column?.filter || !this.context.filterId || this.group.value === null) {
					return null;
				}
				return getFilterItem(column, this.group.value);
			}
		},
		watch: {
			'group.value': function () {
				void this.$nextTick(() => this.readTone());
			}
		},
		mounted() {
			this.readTone();
		},
		methods: {
			readTone() {
				const key = this.group.key;
				void readTone(this.$el.querySelector('.ui-data-grid-group-row__value')).then(tone => {
					if (this.group.key === key) {
						this.tone = tone;
					}
				});
			},
			toggle() {
				const isStuck = this.stuck && !this.entry.collapsed;
				toggleGroup(this.grid, this.context.dataSource, this.group.key);
				if (isStuck) {
					this.grid.revealGroup(this.group.key);
				}
			},
			add() {
				void startAdding(this.grid, this.context.dataSource, {
					group: this.group.key
				});
			},
			handleAnimationEnd(event) {
				if (event.animationName === 'ui-data-grid-group-row-highlight') {
					this.grid.forgetGroupHighlight(this.group.key);
				}
			},
			handleClick(event) {
				if (!isInteractiveTarget(event.target, this.$el)) {
					this.toggle();
				}
			},
			handleKeydown(event) {
				if (event.target !== event.currentTarget) {
					return;
				}
				const toggles = event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowLeft' && !this.entry.collapsed || event.key === 'ArrowRight' && this.entry.collapsed;
				if (toggles) {
					event.preventDefault();
					this.toggle();
				}
			},
			openMenu() {
				this.menuAnchor = getButtonNode(this.$refs.menuButton);
				this.isMenuShown = true;
			},
			handleMenuClose() {
				this.isMenuShown = false;
				this.menuAnchor = null;
				releaseMenuFocus(this.$refs.menu);
			}
		},
		template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-group-row"
			:class="{
				'--collapsed': entry.collapsed,
				'--selected': isSelected,
				'--highlighted': isHighlighted,
				'--stuck': stuck,
				'--toned': tone !== null,
				'--pushed': push > 0,
			}"
			:style="{ '--ui-data-grid-group-tone': tone ?? null, '--ui-data-grid-group-push': push > 0 ? push + 'px' : null }"
			:aria-rowindex="rowIndex + 2"
			:aria-expanded="!entry.collapsed"
			aria-level="1"
			:aria-posinset="groupPosition"
			:aria-setsize="groupSetSize"
			tabindex="0"
			:data-testid="'ui-data-grid-group-' + group.key"
			@click="handleClick"
			@keydown="handleKeydown"
			@animationend="handleAnimationEnd"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag">
				<GroupGrip v-if="grid.rowDrag?.groups" :entry="entry"/>
			</td>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox" @click.stop>
				<Checkbox
					:modelValue="isSelected"
					:size="CheckboxSize.Md"
					:aria-label="loc('UI_DATA_GRID_SELECT_GROUP')"
					:data-testid="'ui-data-grid-group-checkbox-' + group.key"
					@update:modelValue="grid.toggleGroupSelected(group.key)"
				/>
			</td>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions" @click.stop>
				<span
					ref="menu"
					v-hint="hint(loc('UI_DATA_GRID_GROUP_ACTIONS'))"
					class="ui-data-grid-group-row__menu ui-data-grid__icon-button"
					data-ui-tooltip=""
				>
					<UiButton
						ref="menuButton"
						:text="loc('UI_DATA_GRID_GROUP_ACTIONS')"
						:leftIcon="Outline.MORE_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-group-menu-' + group.key }"
						collapsed
						@click="openMenu"
					/>
					<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
				</span>
			</td>
			<td :colspan="labelSpan" class="ui-data-grid-table__cell ui-data-grid-group-row__label-cell">
				<div class="ui-data-grid-group-row__label" :style="labelStyle">
					<span class="ui-icon-set ui-data-grid-group-row__chevron" :class="'--' + Outline.CHEVRON_DOWN_L"/>
					<span class="ui-data-grid-group-row__value" :class="{ '--empty': group.value === null }">
						<GridCell v-if="group.value !== null && column" :column="column" :value="group.value" :rowId="entry.key"/>
						<template v-else>{{ emptyTitle }}</template>
					</span>
					<span class="ui-data-grid-group-row__count" data-testid="ui-data-grid-group-count">{{ group.count }}</span>
					<span
						v-if="canAdd"
						v-hint="hint(loc('UI_DATA_GRID_ADD_TO_GROUP'))"
						class="ui-data-grid-group-row__add ui-data-grid__icon-button"
						data-ui-tooltip=""
						@click.stop
					>
						<UiButton
							:text="loc('UI_DATA_GRID_ADD_TO_GROUP')"
							:leftIcon="Outline.PLUS_M"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.TINTED"
							:dataset="{ testid: 'ui-data-grid-group-add-' + group.key }"
							collapsed
							@click="add"
						/>
					</span>
				</div>
			</td>
			<td
				v-for="column in restColumns"
				:key="column.id"
				class="ui-data-grid-table__cell ui-data-grid-group-row__total"
				:data-column-id="column.id"
			>
				<GroupSummary
					v-if="summaryColumnIds.includes(column.id)"
					:column="column"
					:value="group.aggregates[column.id]"
					:collapsed="entry.collapsed"
					:groupKey="group.key"
				/>
				<GridCell
					v-else-if="group.aggregates && group.aggregates[column.id] !== undefined"
					:column="{ ...column, editable: false }"
					:value="group.aggregates[column.id]"
					:rowId="entry.key"
				/>
			</td>
		</tr>
	`
	});

	function clampDragOffset(slots, index, offset) {
		const taken = slots[index];
		const first = Math.min(...slots.map(slot => slot.left));
		const last = Math.max(...slots.map(slot => slot.left + slot.width));
		return Math.min(Math.max(offset, first - taken.left), last - taken.left - taken.width);
	}
	function getDropPlan(slots, index, offset, isRtl) {
		const taken = slots[index];
		const start = taken.left + offset;
		const end = start + taken.width;
		let passed = 0;
		slots.forEach((slot, slotIndex) => {
			const middle = slot.left + slot.width / 2;
			if (slotIndex !== index && slot.left > taken.left && middle < end) {
				passed += 1;
			} else if (slotIndex !== index && slot.left < taken.left && middle > start) {
				passed -= 1;
			}
		});
		const targetIndex = index + (isRtl ? -passed : passed);
		const aside = isRtl === index < targetIndex ? taken.width : -taken.width;
		const shifts = slots.map((slot, slotIndex) => {
			const isPassed = slotIndex > index && slotIndex <= targetIndex || slotIndex < index && slotIndex >= targetIndex;
			return isPassed ? aside : 0;
		});
		const target = slots[targetIndex];
		if (target.left > taken.left) {
			shifts[index] = target.left + target.width - taken.left - taken.width;
		} else if (target.left < taken.left) {
			shifts[index] = target.left - taken.left;
		}
		return {
			targetIndex,
			shifts
		};
	}

	const DRAG_THRESHOLD = 4;
	const EDGE_ZONE = 40;
	const DRAGGING_CLASS = '--column-dragging';
	const DRAG_ATTRIBUTE = 'data-column-drag';
	let dragCount = 0;
	class ColumnDrag {
		#options;
		#elements;
		#pointerId;
		#startX;
		#lastX;
		#isDragging = false;
		#slots = [];
		#index = -1;
		#targetIndex = -1;
		#moved = new Set();
		#startScroll = 0;
		#isRtl = false;
		#dragId = '';
		#edge = null;
		#edgeScroll = new EdgeScroll();
		#style = document.createElement('style');
		#ghost = null;
		constructor(event, options, elements) {
			this.#options = options;
			this.#elements = elements;
			this.#pointerId = event.pointerId;
			this.#startX = event.clientX;
			this.#lastX = event.clientX;
			main_core.Event.bind(document, 'pointermove', this.#handleMove);
			main_core.Event.bind(document, 'pointerup', this.#handleUp);
			main_core.Event.bind(document, 'pointercancel', this.#handleCancel);
			if (options.isImmediate) {
				event.preventDefault();
				this.#begin();
				this.#render();
			}
		}
		#begin() {
			const {
				header,
				columnId,
				partIds
			} = this.#options;
			const {
				table,
				root,
				viewport
			} = this.#elements;
			this.#isDragging = true;
			this.#slots = partIds.map(id => {
				const rect = table.querySelector(`thead [data-column-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
				return {
					id,
					left: rect?.left ?? 0,
					width: rect?.width ?? 0
				};
			});
			this.#index = partIds.indexOf(columnId);
			this.#startScroll = viewport.scrollLeft;
			this.#isRtl = getComputedStyle(table).direction === 'rtl';
			dragCount += 1;
			this.#dragId = String(dragCount);
			table.setAttribute(DRAG_ATTRIBUTE, this.#dragId);
			main_core.Dom.addClass(table, DRAGGING_CLASS);
			main_core.Dom.append(this.#style, root);
			this.#ghost = this.#createGhost();
			header.setPointerCapture(this.#pointerId);
			main_core.Event.bind(document, 'scroll', this.#handleScroll, {
				capture: true,
				passive: true
			});
		}
		#createGhost() {
			const {
				header
			} = this.#options;
			const node = document.createElement('div');
			main_core.Dom.addClass(node, 'ui-data-grid-column-ghost');
			['--numeric', '--sorted'].forEach(modifier => {
				if (main_core.Dom.hasClass(header, modifier)) {
					main_core.Dom.addClass(node, modifier);
				}
			});
			node.setAttribute('aria-hidden', 'true');
			main_core.Dom.style(node, '--ui-data-grid-cell-padding-lr', getComputedStyle(header).paddingLeft);
			main_core.Dom.style(node, {
				width: `${this.#slots[this.#index].width}px`,
				height: `${header.getBoundingClientRect().height}px`
			});
			['.ui-data-grid-header-cell__drag', '.ui-data-grid-header-cell__title'].forEach(selector => {
				const part = header.querySelector(selector);
				if (part) {
					node.append(part.cloneNode(true));
				}
			});
			main_core.Dom.append(node, this.#elements.root);
			return node;
		}
		#scrolledBy() {
			return this.#options.isPinned ? 0 : this.#elements.viewport.scrollLeft - this.#startScroll;
		}
		#render() {
			const taken = this.#slots[this.#index];
			const offset = clampDragOffset(this.#slots, this.#index, this.#lastX - this.#startX + this.#scrolledBy());
			const plan = getDropPlan(this.#slots, this.#index, offset, this.#isRtl);
			if (plan.targetIndex !== this.#targetIndex) {
				this.#targetIndex = plan.targetIndex;
				this.#writeShifts(plan.shifts);
			}
			const rootRect = this.#elements.root.getBoundingClientRect();
			const headerRect = this.#options.header.getBoundingClientRect();
			let left = taken.left + offset - this.#scrolledBy();
			if (!this.#options.isPinned) {
				const area = this.#getScrolledArea();
				left = Math.min(Math.max(left, area.left), area.right - taken.width);
			}
			const top = headerRect.top - rootRect.top;
			main_core.Dom.style(this.#ghost, 'transform', `translate(${left - rootRect.left}px, ${top}px)`);
		}
		#writeShifts(shifts) {
			const scope = `.ui-data-grid-table[${DRAG_ATTRIBUTE}="${this.#dragId}"]`;
			this.#style.textContent = this.#slots.map((slot, slotIndex) => {
				if (shifts[slotIndex] !== 0) {
					this.#moved.add(slot.id);
				}
				const taken = slotIndex === this.#index ? ' --ui-data-grid-column-taken: 1;' : '';
				const move = this.#moved.has(slot.id) ? ` --ui-data-grid-column-move: translateX(${shifts[slotIndex]}px);` : '';
				return move || taken ? `${scope} [data-column-id="${CSS.escape(slot.id)}"] {${move}${taken} }` : '';
			}).filter(Boolean).join('\n');
		}
		#getScrolledArea() {
			const area = this.#elements.viewport.getBoundingClientRect();
			let {
				left,
				right
			} = area;
			this.#elements.table.querySelectorAll('thead > tr > :is(.--pinned, .--service)').forEach(cell => {
				const rect = cell.getBoundingClientRect();
				if (rect.left - area.left < area.right - rect.right) {
					left = Math.max(left, rect.right);
				} else {
					right = Math.min(right, rect.left);
				}
			});
			return {
				left,
				right
			};
		}
		#scrollNearEdge() {
			let direction = null;
			if (!this.#options.isPinned) {
				const area = this.#getScrolledArea();
				if (this.#lastX < area.left + EDGE_ZONE) {
					direction = 'left';
				} else if (this.#lastX > area.right - EDGE_ZONE) {
					direction = 'right';
				}
			}
			if (direction === this.#edge) {
				return;
			}
			this.#edge = direction;
			if (direction === null) {
				this.#edgeScroll.stop();
			} else {
				this.#edgeScroll.start(this.#elements.viewport, direction);
			}
		}
		#handleMove = event => {
			if (event.pointerId !== this.#pointerId) {
				return;
			}
			this.#lastX = event.clientX;
			if (!this.#isDragging) {
				if (Math.abs(this.#lastX - this.#startX) < DRAG_THRESHOLD) {
					return;
				}
				this.#begin();
			}
			event.preventDefault();
			this.#scrollNearEdge();
			this.#render();
		};
		#handleScroll = () => {
			this.#render();
		};
		#handleUp = event => {
			if (event.pointerId === this.#pointerId) {
				this.#finish(true);
			}
		};
		#handleCancel = event => {
			if (event.pointerId === this.#pointerId) {
				this.#finish(false);
			}
		};
		#finish(isDropped) {
			main_core.Event.unbind(document, 'pointermove', this.#handleMove);
			main_core.Event.unbind(document, 'pointerup', this.#handleUp);
			main_core.Event.unbind(document, 'pointercancel', this.#handleCancel);
			if (!this.#isDragging) {
				return;
			}
			const {
				header,
				onDrop
			} = this.#options;
			this.#edgeScroll.stop();
			main_core.Event.unbind(document, 'scroll', this.#handleScroll, {
				capture: true
			});
			const swallowClick = event => {
				event.stopPropagation();
				event.preventDefault();
			};
			main_core.Event.bind(header, 'click', swallowClick, {
				capture: true,
				once: true
			});
			setTimeout(() => main_core.Event.unbind(header, 'click', swallowClick, {
				capture: true
			}), 0);
			if (header.hasPointerCapture(this.#pointerId)) {
				header.releasePointerCapture(this.#pointerId);
			}
			main_core.Dom.remove(this.#ghost);
			if (isDropped && this.#targetIndex !== this.#index) {
				void onDrop(this.#slots[this.#targetIndex].id).finally(() => this.#cleanUp());
				return;
			}
			this.#cleanUp();
		}
		#cleanUp() {
			const {
				table
			} = this.#elements;
			main_core.Dom.remove(this.#style);
			table.removeAttribute(DRAG_ATTRIBUTE);
			main_core.Dom.removeClass(table, DRAGGING_CLASS);
		}
	}
	function trackColumnDrag(event, options) {
		const {
			header,
			partIds
		} = options;
		const table = header.closest('table');
		const root = header.closest('.ui-data-grid');
		const viewport = header.closest('.ui-data-grid__viewport');
		if (table && root && viewport && partIds.length > 1) {
			new ColumnDrag(event, options, {
				table,
				root: root,
				viewport: viewport
			});
		}
	}

	const HEADER_CONTROLS_WIDTH = 48;
	let lastHintId = 0;
	const HeaderCell = ui_vue3.defineComponent({
		name: 'UiDataGridHeaderCell',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_system_menu_vue.BMenu,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			UiButton: ui_vue3_components_button.Button
		},
		directives: {
			'overflow-hint': vOverflowHint,
			hint: vHint
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			column: {
				type: Object,
				required: true
			}
		},
		setup() {
			return {
				hint,
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			lastHintId += 1;
			return {
				isMenuShown: false,
				isResizing: false,
				hintId: `ui-data-grid-column-hint-${lastHintId}`
			};
		},
		computed: {
			isPinned() {
				return this.grid.isPinned(this.column.id);
			},
			isLastPinned() {
				const pinned = this.grid.pinnedColumns;
				return pinned.length > 0 && pinned[pinned.length - 1].id === this.column.id;
			},
			isNumeric() {
				return getColumnMeta(this.column).align === 'right';
			},
			toolCount() {
				return this.isNumeric ? getColumnToolCount(this.column) : 0;
			},
			canGroup() {
				return Boolean(this.column.groupable) && main_core.Type.isFunction(this.context.dataSource.fetchGroups);
			},
			hasHint() {
				return main_core.Type.isStringFilled(this.column.hint);
			},
			columnHint() {
				const value = hint(this.column.hint ?? '');
				return value === '' ? '' : {
					...value,
					html: this.column.hintHtml === true
				};
			},
			hintText() {
				const text = this.column.hint ?? '';
				return this.column.hintHtml === true ? getMarkupText(text) : text;
			},
			sortDirection() {
				const sort = this.grid.shownSort;
				return sort?.columnId === this.column.id ? sort.direction : null;
			},
			ariaSort() {
				if (!this.column.sortable) {
					return null;
				}
				if (this.sortDirection === null) {
					return 'none';
				}
				return this.sortDirection === SortDirection.Asc ? 'ascending' : 'descending';
			},
			sortIcon() {
				return this.sortDirection === SortDirection.Desc ? ui_iconSet_api_vue.Outline.ARROW_DOWN_M : ui_iconSet_api_vue.Outline.ARROW_TOP_M;
			},
			cellStyle() {
				const pinnedIndex = this.grid.pinnedIndexes[this.column.id];
				const style = {
					'--ui-data-grid-tools': String(this.toolCount)
				};
				if (pinnedIndex !== undefined) {
					style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
				}
				return style;
			},
			partIds() {
				return this.grid.visibleColumns.filter(column => this.grid.isPinned(column.id) === this.isPinned).map(column => column.id);
			},
			isMovable() {
				return this.grid.features.movable && this.partIds.length > 1;
			},
			dragIconSize() {
				return this.grid.density === GridDensity.Medium ? 16 : 20;
			},
			moveMenuItems() {
				if (!this.grid.features.movable) {
					return [];
				}
				const isRtl = getComputedStyle(this.$el).direction === 'rtl';
				const sides = [{
					side: 'left',
					step: isRtl ? 1 : -1,
					phrase: 'UI_DATA_GRID_MOVE_COLUMN_LEFT',
					icon: ui_iconSet_api_vue.Outline.ARROW_LEFT_M
				}, {
					side: 'right',
					step: isRtl ? -1 : 1,
					phrase: 'UI_DATA_GRID_MOVE_COLUMN_RIGHT',
					icon: ui_iconSet_api_vue.Outline.ARROW_RIGHT_M
				}];
				return sides.flatMap(({
					side,
					step,
					phrase,
					icon
				}) => {
					const neighborId = this.grid.getColumnNeighbor(this.column.id, step);
					if (neighborId === null) {
						return [];
					}
					return [{
						id: `ui-data-grid-column-menu-move-${side}`,
						title: main_core.Loc.getMessage(phrase) ?? '',
						icon,
						onClick: () => this.grid.moveColumn(this.column.id, neighborId)
					}];
				});
			},
			sortResetItems() {
				if (this.grid.sort?.columnId !== this.column.id) {
					return [];
				}
				return [{
					id: 'ui-data-grid-column-menu-sort-reset',
					title: main_core.Loc.getMessage('UI_DATA_GRID_SORT_RESET') ?? '',
					icon: ui_iconSet_api_vue.Outline.CROSS_M,
					onClick: () => {
						void clearSort(this.grid, this.context.dataSource);
					}
				}];
			},
			menuOptions() {
				const items = [];
				if (this.column.sortable) {
					items.push({
						id: 'ui-data-grid-column-menu-sort-asc',
						title: main_core.Loc.getMessage('UI_DATA_GRID_SORT_ASC') ?? '',
						icon: ui_iconSet_api_vue.Outline.ARROW_TOP_M,
						isSelected: this.sortDirection === SortDirection.Asc,
						onClick: () => {
							void this.sort(SortDirection.Asc);
						}
					}, {
						id: 'ui-data-grid-column-menu-sort-desc',
						title: main_core.Loc.getMessage('UI_DATA_GRID_SORT_DESC') ?? '',
						icon: ui_iconSet_api_vue.Outline.ARROW_DOWN_M,
						isSelected: this.sortDirection === SortDirection.Desc,
						onClick: () => {
							void this.sort(SortDirection.Desc);
						}
					}, ...this.sortResetItems);
				}
				if (canWrapColumn(this.column)) {
					const {
						isWrapped,
						lines,
						wrap
					} = getWrapToggle(this.column);
					items.push({
						id: 'ui-data-grid-column-menu-wrap',
						title: main_core.Loc.getMessage('UI_DATA_GRID_WRAP_TEXT') ?? '',
						icon: ui_iconSet_api_vue.Outline.ALIGN_JUSTIFY,
						isSelected: isWrapped,
						onClick: () => {
							this.grid.setColumnLines(this.column.id, lines, wrap);
						}
					});
				}
				if (this.canGroup) {
					const isGrouped = this.grid.grouping?.columnId === this.column.id;
					items.push({
						id: 'ui-data-grid-column-menu-group',
						title: main_core.Loc.getMessage(isGrouped ? 'UI_DATA_GRID_UNGROUP' : 'UI_DATA_GRID_GROUP_BY') ?? '',
						icon: ui_iconSet_api_vue.Outline.LAYERS,
						isSelected: isGrouped,
						onClick: () => {
							const grouping = isGrouped ? null : {
								columnId: this.column.id,
								direction: SortDirection.Asc
							};
							void setGrouping(this.grid, this.context.dataSource, grouping);
						}
					});
				}
				items.push({
					id: 'ui-data-grid-column-menu-pin',
					title: main_core.Loc.getMessage(this.isPinned ? 'UI_DATA_GRID_UNPIN_COLUMN' : 'UI_DATA_GRID_PIN_COLUMN') ?? '',
					icon: this.isPinned ? ui_iconSet_api_vue.Outline.UNPIN : ui_iconSet_api_vue.Outline.PIN,
					onClick: () => this.grid.setColumnPinned(this.column.id, !this.isPinned)
				}, ...this.moveMenuItems);
				if (!this.grid.lockedColumnIds.includes(this.column.id)) {
					items.push({
						id: 'ui-data-grid-column-menu-hide',
						title: main_core.Loc.getMessage('UI_DATA_GRID_HIDE_COLUMN') ?? '',
						icon: ui_iconSet_api_vue.Outline.CROSSED_EYE,
						onClick: () => this.grid.toggleColumnVisibility(this.column.id)
					});
				}
				return {
					bindElement: getButtonNode(this.$refs.menuButton),
					items
				};
			}
		},
		methods: {
			handleMenuClose() {
				this.isMenuShown = false;
				releaseMenuFocus(this.$refs.menuWrapper);
			},
			sort(direction = null) {
				return sortByColumn(this.grid, this.context.dataSource, this.column.id, direction);
			},
			handleDragStart(event) {
				const target = event.target;
				const isControl = Boolean(target.closest('.ui-data-grid-header-cell__resizer, .ui-data-grid-header-cell__menu, .ui-data-grid-header-cell__hint'));
				if (!this.isMovable || event.button !== 0 || event.pointerType === 'touch' || isControl) {
					return;
				}
				trackColumnDrag(event, {
					header: this.$el,
					columnId: this.column.id,
					partIds: this.partIds,
					isPinned: this.isPinned,
					isImmediate: Boolean(target.closest('.ui-data-grid-header-cell__drag')),
					onDrop: targetId => {
						this.grid.moveColumn(this.column.id, targetId);
						return this.$nextTick();
					}
				});
			},
			getHintTarget() {
				return this.$refs.hintIcon ?? this.$refs.hintSign;
			},
			handleHintOwnerFocus(event) {
				if (event.currentTarget.matches(':focus-visible')) {
					showHint(this.getHintTarget());
				}
			},
			handleHintOwnerBlur() {
				hideHint(this.getHintTarget());
			},
			getHintWidth() {
				const sign = this.$refs.hintSign;
				if (!sign) {
					return 0;
				}
				const content = sign.parentElement;
				return sign.offsetWidth + (parseFloat(getComputedStyle(content).columnGap) || 0);
			},
			handleResizeStart(event) {
				event.preventDefault();
				const handle = event.currentTarget;
				const startX = event.clientX;
				const startWidth = this.grid.getColumnWidth(this.column.id);
				const isRtl = document.dir === 'rtl';
				const handleMove = moveEvent => {
					const delta = moveEvent.clientX - startX;
					this.grid.setColumnWidth(this.column.id, startWidth + (isRtl ? -delta : delta));
				};
				const handleEnd = () => {
					this.isResizing = false;
					main_core.Event.unbind(handle, 'pointermove', handleMove);
					main_core.Event.unbind(handle, 'pointerup', handleEnd);
					main_core.Event.unbind(handle, 'pointercancel', handleEnd);
				};
				this.isResizing = true;
				handle.setPointerCapture(event.pointerId);
				main_core.Event.bind(handle, 'pointermove', handleMove);
				main_core.Event.bind(handle, 'pointerup', handleEnd);
				main_core.Event.bind(handle, 'pointercancel', handleEnd);
			},
			handleAutofit() {
				const table = this.$el.closest('table');
				if (!table) {
					return;
				}
				const selector = `[data-column-id="${CSS.escape(this.column.id)}"] [data-autofit]`;
				main_core.Dom.addClass(table, '--measuring');
				const contentWidths = [...table.querySelectorAll(selector)].map(node => node.offsetWidth);
				main_core.Dom.removeClass(table, '--measuring');
				const style = getComputedStyle(this.$el);
				const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
				const headerWidth = (contentWidths.shift() ?? 0) + HEADER_CONTROLS_WIDTH + this.getHintWidth();
				this.grid.setColumnWidth(this.column.id, fitColumnWidth([headerWidth, ...contentWidths], padding, ColumnWidth.Min));
			}
		},
		template: `
		<th
			class="ui-data-grid-table__cell ui-data-grid-table__header-cell ui-data-grid-header-cell"
			:class="{
				'--pinned': isPinned,
				'--pinned-last': isLastPinned,
				'--numeric': isNumeric,
				'--with-tools': toolCount > 0,
				'--with-menu': grid.features.columnMenu,
				'--with-hint': hasHint,
				'--sorted': sortDirection !== null,
				'--menu-shown': isMenuShown,
				'--resizing': isResizing,
			}"
			:style="cellStyle"
			:aria-sort="ariaSort"
			:data-column-id="column.id"
			:data-testid="'ui-data-grid-header-' + column.id"
			scope="col"
			@pointerdown="handleDragStart"
		>
			<span
				v-if="isMovable"
				class="ui-data-grid-header-cell__drag"
				aria-hidden="true"
				:data-testid="'ui-data-grid-header-drag-' + column.id"
			>
				<BIcon :name="Outline.DRAG_S" :size="dragIconSize" color="var(--ui-color-accent-main-primary)"/>
			</span>
			<div class="ui-data-grid-header-cell__content">
				<button
					v-if="column.sortable"
					type="button"
					class="ui-data-grid-header-cell__sort"
					:aria-describedby="hasHint ? hintId : null"
					:data-testid="'ui-data-grid-header-sort-' + column.id"
					@click="sort()"
					@focus="handleHintOwnerFocus"
					@blur="handleHintOwnerBlur"
				>
					<Text2Xs
						v-overflow-hint
						accent
						wrap="truncate"
						className="ui-data-grid-header-cell__title"
						data-autofit
					>{{ column.title }}</Text2Xs>
					<span
						v-if="hasHint"
						ref="hintSign"
						v-hint="columnHint"
						class="ui-data-grid-header-cell__hint"
						aria-hidden="true"
						:data-testid="'ui-data-grid-header-hint-' + column.id"
						@click.stop
					>
						<BIcon :name="Outline.QUESTION" :size="16"/>
					</span>
					<BIcon :name="sortIcon" :size="16" class="ui-data-grid-header-cell__sort-icon"/>
				</button>
				<Text2Xs
					v-else
					v-overflow-hint
					accent
					wrap="truncate"
					className="ui-data-grid-header-cell__title"
					data-autofit
				>{{ column.title }}</Text2Xs>
				<button
					v-if="hasHint && !column.sortable"
					ref="hintSign"
					type="button"
					class="ui-data-grid-header-cell__hint"
					:aria-label="loc('UI_DATA_GRID_COLUMN_HINT', { '#COLUMN#': column.title })"
					:aria-describedby="hintId"
					:data-testid="'ui-data-grid-header-hint-' + column.id"
					@focus="handleHintOwnerFocus"
					@blur="handleHintOwnerBlur"
				>
					<span
						ref="hintIcon"
						v-hint="columnHint"
						class="ui-data-grid-header-cell__hint-icon"
						aria-hidden="true"
					>
						<BIcon :name="Outline.QUESTION" :size="16"/>
					</span>
				</button>
				<span v-if="hasHint" :id="hintId" hidden>{{ hintText }}</span>
				<span
					v-if="grid.features.columnMenu"
					ref="menuWrapper"
					v-hint="hint(loc('UI_DATA_GRID_COLUMN_ACTIONS', { '#COLUMN#': column.title }))"
					class="ui-data-grid-header-cell__menu ui-data-grid__icon-button"
					data-ui-tooltip=""
				>
					<UiButton
						ref="menuButton"
						:text="loc('UI_DATA_GRID_COLUMN_ACTIONS', { '#COLUMN#': column.title })"
						:leftIcon="Outline.MORE_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-header-menu-' + column.id }"
						collapsed
						@click="isMenuShown = true"
					/>
				</span>
				<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
			</div>
			<div
				v-if="grid.features.resizable"
				class="ui-data-grid-header-cell__resizer"
				aria-hidden="true"
				:data-testid="'ui-data-grid-header-resizer-' + column.id"
				@pointerdown="handleResizeStart"
				@dblclick="handleAutofit"
			/>
		</th>
	`
	});

	const SelectAllCell = ui_vue3.defineComponent({
		name: 'UiDataGridSelectAllCell',
		components: {
			Checkbox: ui_system_checkbox_vue.Checkbox
		},
		setup() {
			return {
				grid: useGridStore(),
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize
			};
		},
		template: `
		<th class="ui-data-grid-table__cell ui-data-grid-table__header-cell --service --checkbox" scope="col">
			<Checkbox
				:modelValue="grid.isPageSelected"
				:indeterminate="grid.isPagePartiallySelected"
				:disabled="grid.selectableRows.length === 0"
				:size="CheckboxSize.Md"
				:aria-label="loc('UI_DATA_GRID_SELECT_PAGE')"
				data-testid="ui-data-grid-select-page"
				@update:modelValue="grid.setPageSelected($event)"
			/>
		</th>
	`
	});

	const INITIAL_SKELETON_ROWS = 12;
	const APPEND_SKELETON_ROWS = 3;
	const GridTable = ui_vue3.defineComponent({
		name: 'UiDataGridTable',
		components: {
			BodyRow,
			ColumnSettings,
			ComposerRow,
			GroupRow,
			HeaderCell,
			NodeRow,
			SelectAllCell,
			SkeletonRow
		},
		props: {
			rowWindow: {
				type: Object,
				default: null
			},
			rowHeight: {
				type: Number,
				default: 0
			},
			rowTops: {
				type: Array,
				default: () => []
			},
			stuckGroupKey: {
				type: String,
				default: null
			},
			groupPush: {
				type: Object,
				default: null
			}
		},
		emits: ['rendered'],
		setup() {
			return {
				grid: useGridStore(),
				ServiceColumnWidth
			};
		},
		data() {
			return {
				frozenRowCount: 0,
				frozenRowHeight: null,
				frozenRoom: null,
				focusedRowIds: []
			};
		},
		computed: {
			keptRowIndexes() {
				const ids = new Set(this.focusedRowIds.map(String));
				if (this.grid.editingCell) {
					ids.add(String(this.grid.editingCell.rowId));
				}
				if (this.grid.draggingRowId !== null) {
					ids.add(String(this.grid.draggingRowId));
				}
				const indexes = [];
				const entryIndexes = this.grid.entryIndexes;
				ids.forEach(id => {
					const index = entryIndexes.get(id);
					if (index !== undefined) {
						indexes.push(index);
					}
				});
				if (this.grid.draggingGroupKey !== null) {
					const key = this.grid.draggingGroupKey;
					const header = this.grid.bodyEntries.findIndex(entry => {
						return entry.kind === 'group' && entry.group.key === key;
					});
					if (header !== -1) {
						indexes.push(header);
					}
				}
				const composer = this.grid.bodyEntries.findIndex(entry => entry.kind === 'composer');
				if (composer !== -1) {
					indexes.push(composer);
				}
				if (this.rowWindow && this.grid.grouping !== null) {
					const header = getGroupEntryIndex(this.grid.bodyEntries, this.rowWindow.start);
					if (header !== -1 && header < this.rowWindow.start) {
						indexes.push(header);
					}
				}
				return indexes.sort((a, b) => a - b);
			},
			bodyItems() {
				const entries = this.grid.bodyEntries;
				if (!this.rowWindow) {
					return entries.map((entry, index) => {
						return {
							key: entry.key,
							entry,
							index,
							height: 0
						};
					});
				}
				const {
					parts,
					after
				} = getWindowParts(this.rowWindow, this.rowTops, this.keptRowIndexes);
				const items = [];
				parts.forEach((part, partIndex) => {
					if (part.before > 0) {
						items.push({
							key: `ui-data-grid-spacer-${partIndex}`,
							entry: null,
							index: -1,
							height: part.before
						});
					}
					for (let index = part.start; index < part.end; index++) {
						items.push({
							key: entries[index].key,
							entry: entries[index],
							index,
							height: 0
						});
					}
				});
				if (after > 0) {
					items.push({
						key: 'ui-data-grid-spacer-after',
						entry: null,
						index: -1,
						height: after
					});
				}
				return items;
			},
			columnCount() {
				return this.grid.visibleColumns.length + this.grid.serviceColumnCount;
			},
			isReplacing() {
				return this.grid.loading === LoadingState.Replace;
			},
			skeletonTotal() {
				if (this.isReplacing) {
					const expected = Math.min(this.grid.pageSize, this.grid.totalCount - (this.grid.page - 1) * this.grid.pageSize);
					return expected > 0 ? expected : this.frozenRowCount || Math.min(this.grid.pageSize, INITIAL_SKELETON_ROWS);
				}
				return this.grid.loading === LoadingState.Append ? APPEND_SKELETON_ROWS : 0;
			},
			skeletonHeight() {
				return this.frozenRowHeight ?? this.rowHeight;
			},
			skeletonCount() {
				if (!this.isReplacing || this.frozenRoom === null || this.skeletonHeight <= 0) {
					return this.skeletonTotal;
				}
				return Math.min(this.skeletonTotal, Math.ceil(this.frozenRoom / this.skeletonHeight) + 1);
			},
			skeletonSpacer() {
				return (this.skeletonTotal - this.skeletonCount) * this.skeletonHeight;
			},
			tableStyle() {
				const style = {
					width: `max(100%, ${this.grid.tableWidth}px)`,
					'--ui-data-grid-drag-column-width': `${this.grid.hasDragColumn ? ServiceColumnWidth.Drag : 0}px`,
					'--ui-data-grid-checkbox-column-width': `${this.grid.hasCheckboxColumn ? ServiceColumnWidth.Checkbox : 0}px`
				};
				const offsets = this.grid.stickyOffsets;
				for (const [columnId, index] of Object.entries(this.grid.pinnedIndexes)) {
					style[getStickyOffsetVariable(index)] = `${offsets[columnId]}px`;
				}
				return style;
			},
			tableClasses() {
				return {
					[`--density-${this.grid.density}`]: true,
					'--sticky-header': this.grid.layout === GridLayout.Viewport
				};
			}
		},
		watch: {
			'grid.loading': {
				flush: 'pre',
				handler(loading) {
					if (loading !== LoadingState.Replace) {
						return;
					}
					const rows = [...(this.$el.tBodies[0]?.rows ?? [])].filter(row => main_core.Dom.hasClass(row, 'ui-data-grid-body-row'));
					const height = rows.reduce((sum, row) => sum + row.offsetHeight, 0);
					this.frozenRowCount = rows.length;
					this.frozenRowHeight = rows.length > 0 ? height / rows.length : null;
					this.frozenRoom = this.getRoom();
				}
			}
		},
		updated() {
			this.$emit('rendered');
		},
		methods: {
			getRoom() {
				const table = this.$el;
				const header = table.tHead?.offsetHeight ?? 0;
				if (this.grid.layout === GridLayout.Viewport) {
					const viewport = table.parentElement;
					return Math.max(0, viewport.clientHeight - header);
				}
				const top = table.getBoundingClientRect().top + header;
				return Math.max(0, document.documentElement.clientHeight - top);
			},
			handleRowFocus(rowId, hasFocus) {
				const rest = this.focusedRowIds.filter(id => id !== rowId);
				this.focusedRowIds = hasFocus ? [...rest, rowId] : rest;
			},
			handleBodyKeydown(event) {
				const row = event.target;
				const body = event.currentTarget;
				if (this.grid.grouping === null || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || row.parentElement !== body) {
					return;
				}
				const entries = this.grid.bodyEntries;
				const target = getGroupKeyTarget(entries, Number(row.getAttribute('aria-rowindex')) - 2, event.key, event.altKey);
				if (target === null) {
					return;
				}
				event.preventDefault();
				if (target === -1) {
					return;
				}
				const element = body.querySelector(`:scope > tr[aria-rowindex="${target + 2}"]`);
				const entry = entries[target];
				if (element) {
					element.focus({
						preventScroll: true
					});
				} else if (entry.kind === 'group') {
					this.grid.revealGroup(entry.group.key, {
						smooth: false,
						align: 'nearest',
						focus: true,
						highlight: false
					});
				}
			}
		},
		template: `
		<table
			class="ui-data-grid-table"
			:class="tableClasses"
			data-testid="ui-data-grid-table"
			:role="grid.isStructured ? 'treegrid' : null"
			:style="tableStyle"
			:aria-rowcount="grid.totalCount + 1"
			:aria-busy="grid.isLoading"
		>
			<colgroup>
				<col v-if="grid.hasDragColumn" :style="{ width: ServiceColumnWidth.Drag + 'px' }"/>
				<col v-if="grid.hasCheckboxColumn" :style="{ width: ServiceColumnWidth.Checkbox + 'px' }"/>
				<col v-if="grid.hasActionsColumn" :style="{ width: ServiceColumnWidth.Actions + 'px' }"/>
				<col
					v-for="column in grid.visibleColumns"
					:key="column.id"
					:style="column.id === grid.growColumnId ? null : { width: grid.getColumnWidth(column.id) + 'px' }"
				/>
				<col v-if="!grid.growColumnId"/>
			</colgroup>
			<thead>
				<tr class="ui-data-grid-table__row">
					<th
						v-if="grid.hasDragColumn"
						class="ui-data-grid-table__cell ui-data-grid-table__header-cell --service --drag"
						scope="col"
					/>
					<SelectAllCell v-if="grid.hasCheckboxColumn"/>
					<ColumnSettings v-if="grid.hasActionsColumn"/>
					<HeaderCell v-for="column in grid.visibleColumns" :key="column.id" :column="column"/>
					<td
						v-if="!grid.growColumnId"
						class="ui-data-grid-table__cell ui-data-grid-table__header-cell --filler"
						aria-hidden="true"
					/>
				</tr>
			</thead>
			<tbody @keydown="handleBodyKeydown">
				<template v-if="!isReplacing">
					<template v-for="item in bodyItems" :key="item.key">
						<tr v-if="!item.entry" class="ui-data-grid-table__spacer" aria-hidden="true">
							<td :colspan="columnCount" :style="{ height: item.height + 'px' }"/>
						</tr>
						<BodyRow
							v-else-if="item.entry.kind === 'row'"
							:row="item.entry.row"
							:rowIndex="item.index"
							:level="item.entry.level"
							@focusChange="handleRowFocus"
						/>
						<GroupRow
							v-else-if="item.entry.kind === 'group'"
							:entry="item.entry"
							:rowIndex="item.index"
							:stuck="item.entry.group.key === stuckGroupKey"
							:push="groupPush && groupPush.key === item.entry.group.key ? groupPush.push : 0"
						/>
						<ComposerRow v-else-if="item.entry.kind === 'composer'" :entry="item.entry" :rowIndex="item.index"/>
						<NodeRow v-else :entry="item.entry" :rowIndex="item.index"/>
					</template>
				</template>
				<SkeletonRow
					v-for="index in skeletonCount"
					:key="'skeleton-' + index"
					:index="index"
					:style="frozenRowHeight && isReplacing ? { height: frozenRowHeight + 'px' } : null"
				/>
				<tr v-if="skeletonSpacer > 0" class="ui-data-grid-table__spacer" aria-hidden="true">
					<td :colspan="columnCount" :style="{ height: skeletonSpacer + 'px' }"/>
				</tr>
			</tbody>
		</table>
	`
	});

	const InfiniteLoader = ui_vue3.defineComponent({
		name: 'UiDataGridInfiniteLoader',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		props: {
			root: {
				type: Object,
				default: null
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				watcher: {
					observer: null
				}
			};
		},
		data() {
			return {
				isNear: false
			};
		},
		computed: {
			hasFailed() {
				return this.grid.loadError === LoadingState.Append;
			}
		},
		watch: {
			root: 'observe',
			isNear(isNear) {
				if (isNear && this.hasFailed) {
					this.retry();
				}
			},
			'grid.loading': function (loading) {
				if (loading === LoadingState.Idle) {
					this.recheck();
				}
			}
		},
		mounted() {
			this.observe();
		},
		beforeUnmount() {
			this.watcher.observer?.disconnect();
		},
		methods: {
			observe() {
				this.watcher.observer?.disconnect();
				this.watcher.observer = new IntersectionObserver(entries => {
					this.isNear = entries[entries.length - 1].isIntersecting;
					this.loadIfNeeded();
				}, {
					root: this.root,
					rootMargin: '0px 0px 100% 0px'
				});
				this.watcher.observer.observe(this.$el);
			},
			recheck() {
				const mark = this.$el;
				this.watcher.observer?.unobserve(mark);
				this.watcher.observer?.observe(mark);
			},
			loadIfNeeded() {
				if (this.isNear && this.grid.hasMorePages && !this.grid.isLoading && !this.hasFailed) {
					void showMore(this.grid, this.context.dataSource);
				}
			},
			retry() {
				void retryLoad(this.grid, this.context.dataSource);
			}
		},
		template: `
		<div
			class="ui-data-grid-infinite-loader"
			:class="{ '--failed': hasFailed }"
			:aria-hidden="!hasFailed"
			data-testid="ui-data-grid-infinite-sentinel"
		>
			<UiButton
				v-if="hasFailed"
				:text="loc('UI_DATA_GRID_LOAD_RETRY')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:dataset="{ testid: 'ui-data-grid-load-retry' }"
				@click="retry"
			/>
		</div>
	`
	});

	const ScrollEar = ui_vue3.defineComponent({
		name: 'UiDataGridScrollEar',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			direction: {
				type: String,
				required: true
			},
			shown: {
				type: Boolean,
				default: false
			},
			scrollContainer: {
				type: Object,
				default: null
			},
			followWindow: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				edgeScroll: new EdgeScroll(),
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		watch: {
			shown(shown) {
				if (!shown) {
					this.edgeScroll.release();
				}
			}
		},
		beforeUnmount() {
			this.edgeScroll.stop();
		},
		methods: {
			handleEnter() {
				if (this.scrollContainer) {
					this.edgeScroll.start(this.scrollContainer, this.direction);
				}
			},
			handleLeave() {
				this.edgeScroll.release();
			},
			handleClick() {
				if (this.scrollContainer) {
					this.edgeScroll.jump(this.scrollContainer, this.direction);
				}
			}
		},
		template: `
		<div
			class="ui-data-grid-scroll-ear"
			:class="['--' + direction, { '--shown': shown, '--follow-window': followWindow }]"
			:aria-hidden="shown ? null : 'true'"
		>
			<button
				type="button"
				class="ui-data-grid-scroll-ear__tab"
				tabindex="-1"
				:aria-label="loc(direction === 'left' ? 'UI_DATA_GRID_SCROLL_TO_START' : 'UI_DATA_GRID_SCROLL_TO_END')"
				:data-testid="'ui-data-grid-ear-' + direction"
				@pointerenter="handleEnter"
				@pointerleave="handleLeave"
				@mousedown.prevent
				@click.stop="handleClick"
			>
				<BIcon
					:name="direction === 'left' ? Outline.CHEVRON_LEFT_L : Outline.CHEVRON_RIGHT_L"
					:size="24"
					color="var(--ui-color-base-3)"
				/>
			</button>
		</div>
	`
	});

	const ShowMoreRow = ui_vue3.defineComponent({
		name: 'UiDataGridShowMoreRow',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			context: {
				from: GRID_CONTEXT_KEY
			}
		},
		setup() {
			return {
				grid: useGridStore(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			isAppending() {
				return this.grid.loading === LoadingState.Append;
			},
			isReplacing() {
				return this.grid.loading === LoadingState.Replace;
			}
		},
		methods: {
			handleClick() {
				void showMore(this.grid, this.context.dataSource);
			}
		},
		template: `
		<div class="ui-data-grid-show-more-row" data-testid="ui-data-grid-show-more-row">
			<UiButton
				:text="loc('UI_DATA_GRID_SHOW_MORE')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:dataset="{ testid: 'ui-data-grid-show-more' }"
				:loading="isAppending"
				:disabled="isReplacing"
				@click="handleClick"
			/>
		</div>
	`
	});

	const EAR_MIN_ROOM = 160;
	const DEFAULT_ROW_HEIGHT = {
		[GridDensity.Large]: 63,
		[GridDensity.Medium]: 53
	};
	const FULL_RENDER_ROWS = 50;
	const MAX_RENDER_PASSES = 4;
	const GROUP_GLIDE_DURATION = 300;
	const GROUP_PLACE_TOLERANCE = 1;
	const App = ui_vue3.defineComponent({
		name: 'UiDataGridApp',
		components: {
			ActionPanel,
			EmptyState,
			GridFooter,
			GridTable,
			InfiniteLoader,
			ScrollEar,
			ShowMoreRow
		},
		provide() {
			return {
				[GRID_VIEW_KEY]: {
					getSeenGroupKey: () => this.getSeenGroupKey()
				}
			};
		},
		setup() {
			return {
				grid: useGridStore(),
				motion: new PanelMotion(),
				watcher: {
					frame: null,
					measureFrame: null,
					rowsFrame: null,
					rowsResized: false,
					revealFrame: null,
					groupRevealFrame: null,
					groupRevealCount: 0,
					readsScroll: false,
					resizeObserver: null,
					pin: null,
					panel: null,
					scroller: null,
					stopBalloons: null,
					rowHeights: new Map(),
					rowPositions: new Map(),
					isResizing: false,
					renderPasses: 0
				}
			};
		},
		data() {
			return {
				viewport: null,
				isPrinting: false,
				rowWindow: null,
				scrollDirection: 0,
				rowHeightsVersion: 0,
				rowEstimate: 0,
				isHeaderCovered: false,
				stuckGroupKey: null,
				groupPush: null,
				scrollLeft: 0,
				maxScrollLeft: 0,
				scrolledY: false,
				headerHeight: 0,
				scrollbarHeight: 0,
				viewportWidth: 0,
				viewportHeight: 0,
				windowHeight: 0,
				fillHeight: null,
				rowOffset: 0,
				rowAreaHeight: 0,
				rowHeight: 0
			};
		},
		computed: {
			isViewportLayout() {
				return this.grid.layout === GridLayout.Viewport;
			},
			hasPanel() {
				return this.grid.selectedCount > 0 || Boolean(this.grid.groupProgress);
			},
			isTopPanel() {
				return this.grid.actionPanelPosition === ActionPanelPosition.Top;
			},
			isInfinite() {
				return this.grid.paginationMode === PaginationMode.Infinite;
			},
			isWindowed() {
				return !this.isPrinting && (this.isInfinite || this.grid.rowEntryCount > FULL_RENDER_ROWS);
			},
			visibleWindow() {
				if (!this.isWindowed) {
					return null;
				}
				return getRowWindow(this.rowOffset, this.rowAreaHeight, this.rowTops, this.scrollDirection);
			},
			rowTops() {
				if (!this.isWindowed) {
					return [];
				}
				void this.rowHeightsVersion;
				const entries = this.grid.bodyEntries;
				const heights = this.watcher.rowHeights;
				const mean = this.rowEstimate || this.effectiveRowHeight;
				return getRowTops(entries.length, index => heights.get(entries[index].key) ?? mean);
			},
			effectiveRowHeight() {
				return this.rowHeight || DEFAULT_ROW_HEIGHT[this.grid.density];
			},
			isEmpty() {
				return !this.grid.isLoading && this.grid.bodyEntries.length === 0;
			},
			hasShowMore() {
				return this.grid.features.footer && !this.isInfinite && this.grid.grouping === null && this.grid.hasMorePages && !this.isEmpty;
			},
			hasEars() {
				return this.grid.features.scrollEars && this.viewportHeight - this.headerHeight - this.scrollbarHeight >= EAR_MIN_ROOM;
			},
			earsFollowWindow() {
				return !this.isViewportLayout && this.viewportHeight > this.windowHeight;
			},
			canScrollLeft() {
				return this.scrollLeft > 1;
			},
			canScrollRight() {
				return this.scrollLeft < this.maxScrollLeft - 1;
			},
			rootStyle() {
				if (!this.isViewportLayout) {
					return null;
				}
				if (this.grid.height !== null) {
					return {
						height: `${this.grid.height}px`
					};
				}
				return this.fillHeight === null ? null : {
					height: `${this.fillHeight}px`
				};
			},
			bodyStyle() {
				const panelLeft = (this.grid.hasDragColumn ? ServiceColumnWidth.Drag : 0) + (this.grid.hasCheckboxColumn ? ServiceColumnWidth.Checkbox : 0);
				return {
					'--ui-data-grid-header-height': `${this.headerHeight}px`,
					'--ui-data-grid-scrollbar-height': `${this.scrollbarHeight}px`,
					'--ui-data-grid-pinned-width': `${this.grid.pinnedWidth}px`,
					'--ui-data-grid-viewport-width': `${this.viewportWidth}px`,
					'--ui-data-grid-row-height': `${this.effectiveRowHeight}px`,
					'--ui-data-grid-top-panel-left': `${panelLeft}px`
				};
			}
		},
		watch: {
			'grid.layout': function () {
				void ui_vue3.nextTick(() => {
					this.togglePin();
					this.measure(true);
				});
			},
			'grid.selectedCount': function (count, previous) {
				this.scheduleMeasure();
				if (count > 0 && previous === 0) {
					void ui_vue3.nextTick(() => this.scheduleReveal());
				}
			},
			earsFollowWindow: 'scheduleMeasure',
			'grid.bodyEntries': function () {
				this.pruneRowHeights();
				this.scheduleMeasure();
			},
			'grid.revealRowId': function (rowId) {
				if (rowId !== null) {
					void ui_vue3.nextTick(() => this.revealRow(rowId));
				}
			},
			'grid.groupReveal': function (reveal) {
				if (reveal !== null) {
					void ui_vue3.nextTick(() => this.revealGroup(reveal));
				}
			},
			'grid.tableWidth': 'forgetRowHeights',
			'grid.density': 'forgetRowHeights',
			'grid.columns': 'forgetRowHeights',
			'grid.hiddenColumnIds': 'forgetRowHeights',
			'grid.loading': function (loading) {
				if (loading === LoadingState.Replace && this.isViewportLayout) {
					this.getViewport().scrollTop = 0;
				}
			},
			visibleWindow: {
				immediate: true,
				handler(visibleWindow) {
					const rowWindow = visibleWindow && holdRowWindow(this.rowWindow, this.rowOffset, this.rowAreaHeight, this.rowTops, this.scrollDirection);
					if (!isSameWindow(rowWindow, this.rowWindow)) {
						this.rowWindow = rowWindow;
					}
				}
			},
			isWindowed: {
				flush: 'pre',
				handler(isWindowed) {
					if (isWindowed && this.$el) {
						this.readRowOffset();
					}
				}
			}
		},
		mounted() {
			main_core.Event.bind(window, 'scroll', this.handleWindowScroll, {
				passive: true
			});
			this.viewport = this.getViewport();
			this.watcher.resizeObserver = new ResizeObserver(() => {
				this.watcher.isResizing = true;
				this.measure(true);
				requestAnimationFrame(() => {
					this.watcher.isResizing = false;
				});
			});
			this.watcher.resizeObserver.observe(this.getViewport());
			this.watcher.resizeObserver.observe(this.getTable());
			main_core.Event.bind(window, 'resize', this.handleWindowResize);
			main_core.Event.bind(window, 'beforeprint', this.handleBeforePrint);
			main_core.Event.bind(window, 'afterprint', this.handleAfterPrint);
			this.watcher.pin = new WindowPin(() => this.getPinElements());
			this.watcher.stopBalloons = watchUserBalloons(this.$el);
			this.togglePin();
			this.measure(true);
		},
		beforeUnmount() {
			this.viewport = null;
			this.watcher.resizeObserver?.disconnect();
			this.watcher.pin?.stop();
			this.motion.stop();
			this.unbindScroller();
			this.watcher.stopBalloons?.();
			main_core.Event.unbind(window, 'resize', this.handleWindowResize);
			main_core.Event.unbind(window, 'beforeprint', this.handleBeforePrint);
			main_core.Event.unbind(window, 'afterprint', this.handleAfterPrint);
			main_core.Event.unbind(window, 'scroll', this.handleWindowScroll, {
				passive: true
			});
			if (this.watcher.frame !== null) {
				cancelAnimationFrame(this.watcher.frame);
			}
			if (this.watcher.measureFrame !== null) {
				cancelAnimationFrame(this.watcher.measureFrame);
			}
			if (this.watcher.rowsFrame !== null) {
				cancelAnimationFrame(this.watcher.rowsFrame);
			}
			if (this.watcher.revealFrame !== null) {
				cancelAnimationFrame(this.watcher.revealFrame);
			}
			this.stopGroupReveal();
		},
		methods: {
			scheduleMeasure() {
				if (this.watcher.measureFrame !== null) {
					return;
				}
				this.watcher.measureFrame = requestAnimationFrame(() => {
					this.watcher.measureFrame = null;
					this.measure();
				});
			},
			scheduleRowsMeasure(isResized = false) {
				this.watcher.rowsResized ||= isResized;
				if (this.watcher.rowsFrame !== null) {
					return;
				}
				this.watcher.rowsFrame = requestAnimationFrame(() => {
					this.watcher.rowsFrame = null;
					const resized = this.watcher.rowsResized;
					this.watcher.rowsResized = false;
					this.measureRows(resized);
				});
			},
			getViewport() {
				return this.$refs.viewport;
			},
			getTable() {
				return this.$refs.table.$el;
			},
			getPinElements() {
				const root = this.$el;
				if (!root) {
					return null;
				}
				return {
					root,
					body: this.$refs.body,
					viewport: this.getViewport(),
					table: this.getTable(),
					panel: this.watcher.panel,
					ear: this.earsFollowWindow ? this.$refs.ear?.$el ?? null : null,
					moved: {
						header: [this.getTable().tHead, this.$refs.plate, this.$refs.headerShadow, this.$refs.topPanel].filter(Boolean),
						panel: this.watcher.panel ? [this.watcher.panel] : [],
						ear: [...root.querySelectorAll('.ui-data-grid-scroll-ear.--follow-window > .ui-data-grid-scroll-ear__tab')]
					}
				};
			},
			togglePin() {
				this.unbindScroller();
				if (this.isViewportLayout) {
					this.watcher.pin?.stop();
				} else {
					this.watcher.pin?.start();
					this.bindScroller();
				}
			},
			bindScroller() {
				this.watcher.scroller = findScroller(this.$el);
				if (this.watcher.scroller) {
					main_core.Event.bind(this.watcher.scroller, 'scroll', this.handleWindowScroll, {
						passive: true
					});
				}
			},
			unbindScroller() {
				if (this.watcher.scroller) {
					main_core.Event.unbind(this.watcher.scroller, 'scroll', this.handleWindowScroll, {
						passive: true
					});
					this.watcher.scroller = null;
				}
			},
			measure(withFillHeight = false) {
				const viewport = this.getViewport();
				const header = this.getTable().tHead;
				if (withFillHeight && this.grid.height === null) {
					this.fillHeight = this.isViewportLayout ? getFillHeight(this.$el) : null;
				}
				this.headerHeight = header?.offsetHeight ?? 0;
				this.scrollbarHeight = viewport.offsetHeight - viewport.clientHeight;
				this.viewportHeight = viewport.clientHeight;
				this.windowHeight = document.documentElement.clientHeight;
				this.scheduleRowsMeasure(viewport.clientWidth !== this.viewportWidth);
				this.viewportWidth = viewport.clientWidth;
				this.readScroll();
				this.watcher.pin?.update();
			},
			handleRowsRendered() {
				if (this.grid.grouping !== null) {
					this.scheduleRead(true);
				}
				if (!this.isWindowed) {
					return;
				}
				if (this.watcher.isResizing || this.watcher.renderPasses >= MAX_RENDER_PASSES) {
					this.scheduleRowsMeasure();
					return;
				}
				if (this.watcher.renderPasses === 0) {
					requestAnimationFrame(() => {
						this.watcher.renderPasses = 0;
					});
				}
				this.watcher.renderPasses++;
				this.measureRows();
			},
			measureRows(isResized = false) {
				const heights = this.watcher.rowHeights;
				let changed = isResized && heights.size > 0;
				if (changed) {
					heights.clear();
					this.rowEstimate = 0;
				}
				const entries = this.grid.bodyEntries;
				const layout = readRowLayout(this.getTable().tBodies[0], element => {
					return entries[Number(element.getAttribute('aria-rowindex')) - 2]?.key ?? null;
				}, this.rowOffset, this.watcher.rowPositions);
				for (const [id, height] of layout.heights) {
					if (Math.abs((heights.get(id) ?? -1) - height) > 0.5) {
						heights.set(id, height);
						changed = true;
					}
				}
				this.watcher.rowPositions = layout.positions;
				const shift = layout.shift ?? 0;
				if (this.isWindowed && Math.abs(shift) >= 1 && this.rowOffset > 0) {
					this.scrollRowsBy(shift);
				}
				this.rowHeight = layout.mean;
				if (this.rowEstimate === 0 && layout.mean > 0) {
					this.rowEstimate = this.rowHeight;
				}
				if (changed) {
					this.rowHeightsVersion++;
				}
			},
			revealRow(rowId) {
				this.grid.reveal(null);
				const index = this.grid.entryIndexes.get(String(rowId));
				if (index === undefined) {
					return;
				}
				const element = this.getTable().tBodies[0]?.querySelector(`[data-testid="ui-data-grid-row-${CSS.escape(String(rowId))}"]`);
				if (!element) {
					this.scrollRowsBy((this.rowTops[index] ?? 0) - this.rowOffset - this.rowAreaHeight / 2);
					return;
				}
				const bounds = element.getBoundingClientRect();
				const area = this.isViewportLayout ? this.getViewport().getBoundingClientRect() : {
					top: 0,
					bottom: document.documentElement.clientHeight
				};
				const top = area.top + (this.isViewportLayout ? this.headerHeight : 0);
				if (bounds.top < top || bounds.bottom > area.bottom) {
					this.scrollRowsBy(bounds.top - top - (area.bottom - top - bounds.height) / 2);
				}
			},
			revealGroup(reveal) {
				this.grid.forgetGroupReveal();
				this.stopGroupReveal();
				const count = this.watcher.groupRevealCount;
				const distance = this.getGroupDistance(reveal);
				if (distance === null) {
					return;
				}
				if (!reveal.smooth) {
					this.scrollRowsWithin(distance);
					void ui_vue3.nextTick(() => this.arriveAtGroup(reveal, count));
					return;
				}
				if (Math.abs(distance) <= GROUP_PLACE_TOLERANCE || matchMedia('(prefers-reduced-motion: reduce)').matches) {
					this.scrollRowsWithin(distance);
					this.settleAtGroup(reveal, count);
					return;
				}
				const area = getRowArea(this.getViewport());
				const screen = Math.max(0, area.bottom - area.top);
				if (Math.abs(distance) > 2 * screen) {
					this.scrollRowsWithin(distance - Math.sign(distance) * screen);
				}
				const start = performance.now();
				let eased = 0;
				const glide = time => {
					this.watcher.groupRevealFrame = null;
					const rest = this.getGroupDistance(reveal);
					if (count !== this.watcher.groupRevealCount || rest === null) {
						return;
					}
					const progress = Math.min(1, Math.max(0, (time - start) / GROUP_GLIDE_DURATION));
					const next = 1 - (1 - progress) ** 3;
					const step = progress < 1 ? rest * (next - eased) / (1 - eased) : rest;
					eased = next;
					const moved = this.scrollRowsWithin(step);
					if (progress < 1 && (Math.abs(step) < 1 || Math.abs(moved) >= 0.5)) {
						this.watcher.groupRevealFrame = requestAnimationFrame(glide);
						return;
					}
					this.settleAtGroup(reveal, count);
				};
				this.watcher.groupRevealFrame = requestAnimationFrame(glide);
			},
			settleAtGroup(reveal, count) {
				afterScroll(() => {
					if (count !== this.watcher.groupRevealCount) {
						return;
					}
					const distance = this.getGroupDistance(reveal);
					if (distance !== null && Math.abs(distance) > GROUP_PLACE_TOLERANCE) {
						this.scrollRowsWithin(distance);
					}
					void ui_vue3.nextTick(() => this.arriveAtGroup(reveal, count));
				});
			},
			arriveAtGroup(reveal, count, isRetry = false) {
				if (count !== this.watcher.groupRevealCount) {
					return;
				}
				const element = this.getGroupElement(this.getGroupIndex(reveal.key));
				if (!element && !isRetry) {
					this.watcher.groupRevealFrame = requestAnimationFrame(() => {
						this.watcher.groupRevealFrame = null;
						this.arriveAtGroup(reveal, count, true);
					});
					return;
				}
				if (reveal.highlight) {
					this.grid.highlightGroup(reveal.key);
				}
				if (reveal.focus) {
					element?.focus({
						preventScroll: true
					});
				}
			},
			stopGroupReveal() {
				this.watcher.groupRevealCount++;
				if (this.watcher.groupRevealFrame !== null) {
					cancelAnimationFrame(this.watcher.groupRevealFrame);
					this.watcher.groupRevealFrame = null;
				}
			},
			getGroupIndex(groupKey) {
				return this.grid.bodyEntries.findIndex(entry => {
					return entry.kind === 'group' && entry.group.key === groupKey;
				});
			},
			getGroupElement(index) {
				if (index === -1) {
					return null;
				}
				return this.getTable().tBodies[0]?.querySelector(`:scope > tr.ui-data-grid-group-row[aria-rowindex="${index + 2}"]`) ?? null;
			},
			getGroupPlace(groupKey) {
				const index = this.getGroupIndex(groupKey);
				const body = this.getTable().tBodies[0];
				if (index === -1 || !body) {
					return null;
				}
				const element = this.getGroupElement(index);
				if (element) {
					const {
						top,
						bottom
					} = element.getBoundingClientRect();
					return {
						top,
						bottom
					};
				}
				if (!this.isWindowed || index + 1 >= this.rowTops.length) {
					return null;
				}
				const bodyTop = body.getBoundingClientRect().top;
				return {
					top: bodyTop + this.rowTops[index],
					bottom: bodyTop + this.rowTops[index + 1]
				};
			},
			getGroupDistance(reveal) {
				const place = this.getGroupPlace(reveal.key);
				if (place === null) {
					return null;
				}
				const area = getRowArea(this.getViewport());
				return reveal.align === 'top' ? place.top - area.top : getRevealShift(place.top, place.bottom, area.top, area.bottom);
			},
			scrollRowsWithin(distance) {
				const before = this.getRowScroll();
				this.scrollRowsBy(distance);
				const moved = this.getRowScroll() - before;
				if (this.isWindowed) {
					this.readRowOffset();
				}
				return moved;
			},
			getRowScroll() {
				if (this.isViewportLayout) {
					return this.getViewport().scrollTop;
				}
				return this.watcher.scroller ? this.watcher.scroller.scrollTop : window.scrollY;
			},
			scrollRowsBy(distance) {
				if (this.isViewportLayout) {
					this.getViewport().scrollTop += distance;
				} else if (this.watcher.scroller) {
					this.watcher.scroller.scrollTop += distance;
				} else {
					window.scrollBy(0, distance);
				}
				this.rowOffset += distance;
			},
			forgetRowHeights() {
				this.watcher.rowHeights.clear();
				this.rowEstimate = 0;
				this.rowHeightsVersion++;
				this.scheduleMeasure();
			},
			pruneRowHeights() {
				const heights = this.watcher.rowHeights;
				const entries = this.grid.bodyEntries;
				if (heights.size <= entries.length) {
					return;
				}
				const ids = new Set(entries.map(entry => entry.key));
				for (const id of heights.keys()) {
					if (!ids.has(id)) {
						heights.delete(id);
					}
				}
			},
			readScroll() {
				const viewport = this.getViewport();
				this.scrollLeft = Math.abs(viewport.scrollLeft);
				this.maxScrollLeft = viewport.scrollWidth - viewport.clientWidth;
				this.scrolledY = viewport.scrollTop > 0;
				if (this.isWindowed) {
					this.readRowOffset();
				}
				this.readStuckGroup();
			},
			getSeenGroupKey() {
				const body = this.getTable().tBodies[0];
				if (this.grid.grouping === null || !body) {
					return null;
				}
				const seen = findSeenGroup(readGroupHeaders(body), getRowArea(this.getViewport()).top);
				const entry = seen === null ? null : this.grid.bodyEntries[seen.index];
				return entry?.kind === 'group' ? entry.group.key : null;
			},
			readStuckGroup() {
				const {
					key,
					groupPush
				} = this.readStuckHeaders();
				if (key !== this.stuckGroupKey) {
					this.stuckGroupKey = key;
				}
				if (groupPush?.key !== this.groupPush?.key || groupPush?.push !== this.groupPush?.push) {
					this.groupPush = groupPush;
				}
			},
			readStuckHeaders() {
				const body = this.getTable().tBodies[0];
				if (!this.isViewportLayout || this.grid.grouping === null || !body) {
					return {
						key: null,
						groupPush: null
					};
				}
				const line = this.getViewport().getBoundingClientRect().top + this.headerHeight;
				const headers = readGroupHeaders(body);
				const pushed = getStuckPush(headers, line);
				const pushedKey = pushed ? this.getGroupKeyAt(pushed.index) : null;
				return {
					key: this.getGroupKeyAt(findStuckGroup(headers, line)?.index ?? -1),
					groupPush: pushed && pushedKey !== null ? {
						key: pushedKey,
						push: Math.round(pushed.push)
					} : null
				};
			},
			getGroupKeyAt(index) {
				const entry = this.grid.bodyEntries[index];
				return entry?.kind === 'group' ? entry.group.key : null;
			},
			readRowOffset() {
				if (this.isViewportLayout) {
					const viewport = this.getViewport();
					this.rowOffset = viewport.scrollTop;
					this.rowAreaHeight = viewport.clientHeight - this.headerHeight;
				} else {
					const windowHeight = document.documentElement.clientHeight;
					let top = 0;
					let bottom = windowHeight;
					const scroller = this.watcher.scroller;
					if (scroller) {
						const scrollerTop = scroller.getBoundingClientRect().top + scroller.clientTop;
						top = Math.min(windowHeight, Math.max(0, scrollerTop));
						bottom = Math.max(top, Math.min(windowHeight, scrollerTop + scroller.clientHeight));
					}
					const body = this.getTable().tBodies[0];
					this.rowOffset = Math.max(0, top - (body?.getBoundingClientRect().top ?? 0));
					this.rowAreaHeight = bottom - top;
				}
				if (this.isInfinite) {
					const firstVisibleRow = getRowAt(this.rowTops, this.rowOffset);
					const page = Math.floor(firstVisibleRow / this.grid.pageSize) + 1;
					this.grid.setVisiblePage(Math.min(this.grid.lastLoadedPage, page));
				}
			},
			handleScroll() {
				this.scheduleRead(true);
			},
			handleWindowScroll() {
				if (!this.isViewportLayout && this.isWindowed) {
					this.scheduleRead(false);
				}
			},
			scheduleRead(withScroll) {
				if (this.viewport === null) {
					return;
				}
				this.watcher.readsScroll ||= withScroll;
				if (this.watcher.frame !== null) {
					return;
				}
				this.watcher.frame = requestAnimationFrame(() => {
					this.watcher.frame = null;
					const rowOffset = this.rowOffset;
					if (this.watcher.readsScroll) {
						this.watcher.readsScroll = false;
						this.readScroll();
					} else {
						this.readRowOffset();
					}
					if (this.isWindowed && this.rowOffset !== rowOffset) {
						this.scrollDirection = this.rowOffset > rowOffset ? 1 : -1;
						afterScroll(this.handleScrollRest);
					}
				});
			},
			handleScrollRest() {
				this.scrollDirection = 0;
			},
			handleWindowResize() {
				this.measure(true);
			},
			handleBeforePrint() {
				this.isPrinting = true;
			},
			handleAfterPrint() {
				this.isPrinting = false;
			},
			handleFocusIn(event) {
				if (event.target.matches(':focus-visible')) {
					this.scheduleReveal();
				}
			},
			scheduleReveal() {
				if (this.watcher.revealFrame !== null) {
					return;
				}
				this.watcher.revealFrame = requestAnimationFrame(() => {
					this.watcher.revealFrame = null;
					this.revealActive();
				});
			},
			revealActive() {
				const target = document.activeElement;
				const viewport = this.getViewport();
				if (!target || !viewport.contains(target) || !target.matches(':focus-visible')) {
					return;
				}
				this.watcher.pin?.update();
				const covers = [];
				const panel = this.$refs.panel;
				if (panel) {
					covers.push({
						side: 'bottom',
						bounds: this.getPanelBounds(panel)
					});
				}
				const root = this.$el;
				for (const side of ['left', 'right']) {
					const tab = root.querySelector(`.ui-data-grid-scroll-ear.--${side}.--shown > .ui-data-grid-scroll-ear__tab`);
					if (tab) {
						covers.push({
							side,
							bounds: getSettledBounds(tab)
						});
					}
				}
				revealFocus(target, {
					viewport,
					pinnedWidth: this.grid.pinnedWidth,
					covers
				});
			},
			getPanelBounds(panel) {
				const bounds = getSettledBounds(panel);
				if (!this.isViewportLayout) {
					return bounds;
				}
				const rest = panel.offsetHeight - this.$refs.panelSlot.getBoundingClientRect().height;
				return {
					...bounds,
					top: bounds.top - rest,
					bottom: bounds.bottom - rest
				};
			},
			getPanelShift() {
				this.watcher.pin?.update();
				return this.watcher.pin?.getShift('panel') ?? 0;
			},
			handlePanelBeforeEnter(panel) {
				this.watcher.panel = panel;
				this.watcher.resizeObserver?.observe(panel);
			},
			async handlePanelEnter(panel, done) {
				if (await this.motion.slide(this.$refs.panelSlot, panel, 1, this.getPanelShift())) {
					this.motion.stop();
					done();
				}
			},
			handlePanelBeforeLeave(panel) {
				freezePanel(panel);
			},
			async handlePanelLeave(panel, done) {
				if (await this.motion.slide(this.$refs.panelSlot, panel, 0, this.getPanelShift())) {
					done();
					this.motion.stop();
				}
			},
			handleTopPanelEnter() {
				this.watcher.pin?.update();
			},
			handleTopPanelBeforeLeave(panel) {
				this.isHeaderCovered = false;
				freezePanel(panel);
			},
			handlePanelAfterLeave(panel) {
				this.watcher.resizeObserver?.unobserve(panel);
				if (this.watcher.panel === panel) {
					this.watcher.panel = null;
				}
			}
		},
		template: `
		<div
			class="ui-data-grid"
			:class="['--layout-' + grid.layout, {
				'--windowed': isWindowed,
				'--top-panel-shown': isTopPanel && hasPanel,
				'--header-covered': isHeaderCovered,
			}]"
			data-testid="ui-data-grid"
			:style="rootStyle"
		>
			<div ref="body" class="ui-data-grid__body" :class="{ '--can-scroll-left': canScrollLeft }" :style="bodyStyle">
				<div ref="plate" class="ui-data-grid__header-plate"/>
				<Transition
					name="ui-data-grid-top-panel"
					@enter="handleTopPanelEnter"
					@after-enter="isHeaderCovered = true"
					@before-leave="handleTopPanelBeforeLeave"
				>
					<div
						v-if="isTopPanel && hasPanel"
						ref="topPanel"
						class="ui-data-grid__top-panel"
						data-testid="ui-data-grid-action-panel"
					>
						<ActionPanel v-if="grid.features.selectable" :position="grid.actionPanelPosition"/>
					</div>
				</Transition>
				<div
					ref="viewport"
					class="ui-data-grid__viewport"
					data-testid="ui-data-grid-viewport"
					@scroll.passive="handleScroll"
					@focusin="handleFocusIn"
				>
					<GridTable
						ref="table"
						:class="{ '--before-show-more': hasShowMore }"
						:rowWindow="rowWindow"
						:rowHeight="effectiveRowHeight"
						:rowTops="rowTops"
						:stuckGroupKey="stuckGroupKey"
						:groupPush="groupPush"
						@rendered="handleRowsRendered"
					/>
					<EmptyState v-if="isEmpty"/>
					<ShowMoreRow v-if="hasShowMore"/>
					<InfiniteLoader v-if="isInfinite && !isEmpty" :root="isViewportLayout ? viewport : null"/>
				</div>
				<template v-if="hasEars">
					<ScrollEar
						direction="left"
						:shown="canScrollLeft"
						:scrollContainer="viewport"
						:followWindow="earsFollowWindow"
					/>
					<ScrollEar
						ref="ear"
						direction="right"
						:shown="canScrollRight"
						:scrollContainer="viewport"
						:followWindow="earsFollowWindow"
					/>
				</template>
				<div v-if="canScrollLeft" class="ui-data-grid__edge-shadow --pinned"/>
				<div v-if="canScrollRight" class="ui-data-grid__edge-shadow --end"/>
				<div v-if="isViewportLayout && scrolledY" class="ui-data-grid__edge-shadow --header"/>
				<div
					v-if="!isViewportLayout"
					ref="headerShadow"
					class="ui-data-grid__edge-shadow --header --follow"
					data-testid="ui-data-grid-header-shadow"
				/>
			</div>
			<div ref="panelSlot" class="ui-data-grid__panel-slot">
				<Transition
					:css="false"
					@before-enter="handlePanelBeforeEnter"
					@enter="handlePanelEnter"
					@before-leave="handlePanelBeforeLeave"
					@leave="handlePanelLeave"
					@after-leave="handlePanelAfterLeave"
				>
					<div
						v-if="!isTopPanel && hasPanel"
						ref="panel"
						class="ui-data-grid__action-panel"
						data-testid="ui-data-grid-action-panel"
					>
						<ActionPanel v-if="grid.features.selectable"/>
					</div>
				</Transition>
			</div>
			<GridFooter v-if="grid.features.footer"/>
		</div>
	`
	});

	const FILTER_BEFORE_APPLY_EVENT = 'BX.Main.Filter:beforeApply';
	const FILTER_APPLY_EVENT = 'BX.Main.Filter:apply';
	const FILTER_SAVE_TIMEOUT = 15000;
	const SETTINGS_LOAD_TIMEOUT = 3000;
	function getFeatures(options) {
		return {
			selectable: options.selectable ?? true,
			columnSettings: options.columnSettings ?? true,
			columnMenu: options.columnMenu ?? true,
			resizable: options.resizable ?? true,
			movable: options.movable ?? true,
			footer: options.footer ?? true,
			rowMenu: Boolean(options.rowActions),
			tree: options.tree !== undefined,
			scrollEars: options.scrollEars ?? true
		};
	}
	function getLockedColumnIds(columns, quickColumnId) {
		const ids = columns.filter(column => column.locked === true).map(column => column.id);
		return quickColumnId === null || ids.includes(quickColumnId) ? ids : [...ids, quickColumnId];
	}
	function getRowDrag(rowDrag, dataSource) {
		if (!rowDrag || !main_core.Type.isFunction(dataSource.moveRow)) {
			return null;
		}
		const options = rowDrag === true ? {} : rowDrag;
		const isController = dataSource instanceof ControllerDataSource;
		return {
			changeParent: options.changeParent ?? true,
			changeGroup: options.changeGroup ?? true,
			groups: (options.groups ?? !isController) && main_core.Type.isFunction(dataSource.moveGroup)
		};
	}
	class DataGrid extends main_core_events.EventEmitter {
		#options;
		#pinia;
		#store;
		#application = null;
		#stopSelectionWatch = null;
		#stopColumnsWatch = null;
		#stopGroupingWatch = null;
		#filterSaveTimeout = null;
		#defaults;
		#settingsKeeper = null;
		#context = null;
		#isDestroyed = false;
		static registerCellType(renderer, definition) {
			CUSTOM_CELL_RENDERERS.set(renderer, ui_vue3.markRaw(definition.component));
			registerCustomCellMeta(renderer, {
				align: definition.align ?? 'left',
				tall: definition.tall ?? false,
				editor: null,
				skeleton: definition.skeleton ?? ((room, share) => ({
					kind: 'line',
					width: Math.round(room * share)
				})),
				lines: definition.lines,
				filterValue: definition.filterValue,
				quickAction: definition.quickAction
			});
		}
		constructor(options) {
			super();
			this.setEventNamespace('BX.UI.DataGrid');
			this.#options = options;
			this.#pinia = ui_vue3_pinia.createPinia();
			const canAdd = Boolean(options.quickAdd) && main_core.Type.isFunction(options.dataSource.create);
			const quickColumnId = canAdd ? options.quickAdd.columnId : null;
			const lockedColumnIds = getLockedColumnIds(options.columns, quickColumnId);
			this.#store = useGridStore(this.#pinia);
			this.#store.setColumns(options.columns);
			this.#store.$patch({
				layout: options.layout ?? GridLayout.Viewport,
				density: options.density ?? GridDensity.Large,
				actionPanelPosition: options.actionPanelPosition ?? ActionPanelPosition.Bottom,
				paginationMode: options.paginationMode ?? PaginationMode.Pages,
				pageSize: options.pageSize ?? 50,
				pageSizes: options.pageSizes ?? [10, 20, 50, 100],
				pinnedColumnIds: options.pinnedColumnIds ?? [],
				hiddenColumnIds: options.columns.filter(column => Boolean(column.hidden) && !lockedColumnIds.includes(column.id)).map(column => column.id),
				lockedColumnIds,
				features: getFeatures(options),
				height: options.height ?? null,
				grouping: options.grouping ?? null,
				isTree: options.tree ?? false,
				rowDrag: getRowDrag(options.rowDrag, options.dataSource)
			});
			this.#store.setDefaultSort(options.defaultSort);
			this.#store.setEmptyState(this.#withResetFilter(options.emptyState ?? {}));
			this.#defaults = {
				...getSettingsState(this.#store),
				columnWidths: {},
				sort: null,
				collapsedGroupKeys: []
			};
			if (options.settings) {
				this.#applySettings(options.settings);
			}
			this.#settingsKeeper = this.#createSettingsKeeper();
		}
		#createSettingsKeeper() {
			const {
				id,
				saveSettings,
				settingsStorage
			} = this.#options;
			if (saveSettings === false || !id) {
				return null;
			}
			return new SettingsKeeper(id, settingsStorage ?? new ControllerSettingsStorage(), this.#store, this.#defaults);
		}
		mount(container) {
			if (this.#application) {
				return;
			}
			this.#context = ui_vue3.markRaw({
				dataSource: this.#options.dataSource,
				filterId: this.#options.filterId ?? null,
				rowActions: this.#options.rowActions ?? (() => []),
				groupActions: this.#options.groupActions ?? [],
				quickAction: event => this.#runQuickAction(event),
				linkClick: event => this.#emitLinkClick(event),
				cellButton: event => {
					this.emit(DataGridEvent.CellButton, event);
				},
				refreshRow: async rowId => {
					await this.refreshRow(rowId);
				},
				resetSettings: () => this.resetSettings(),
				resetFilter: () => this.resetFilter(),
				quickAdd: this.#options.quickAdd && main_core.Type.isFunction(this.#options.dataSource.create) ? this.#options.quickAdd : null,
				rowAdded: outcome => {
					this.emit(DataGridEvent.RowAdded, outcome);
				}
			});
			this.#store.$patch({
				maxOffset: this.#options.dataSource.maxOffset ?? null
			});
			watchInput();
			this.#application = ui_vue3.BitrixVue.createApp(App);
			this.#application.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#application.provide(GRID_PINIA_KEY, this.#pinia);
			this.#application.provide(GRID_CONTEXT_KEY, this.#context);
			this.#application.mount(container);
			void this.#start();
		}
		async #start() {
			const pending = this.#settingsKeeper ? takePendingSettings(this.#options.id) : null;
			if (pending) {
				this.#applySettings(pending);
			} else if (this.#settingsKeeper && this.#options.settings === undefined) {
				this.#store.setLoading(LoadingState.Replace);
				const settings = await this.#loadSettings();
				if (this.#isDestroyed) {
					return;
				}
				if (settings) {
					this.#applySettings(settings);
				}
			}
			this.#settingsKeeper?.start(pending);
			this.#stopSelectionWatch = ui_vue3.watch(() => this.#store.selection, selection => {
				this.emit(DataGridEvent.SelectionChange, {
					selection
				});
			});
			this.#stopGroupingWatch = ui_vue3.watch(() => {
				const {
					grouping,
					isTree
				} = this.#store;
				return `${grouping?.columnId ?? ''}:${grouping?.direction ?? ''}:${isTree}`;
			}, () => {
				this.emit(DataGridEvent.GroupingChange, {
					grouping: this.#store.grouping,
					tree: this.#store.isTree
				});
			});
			this.#stopColumnsWatch = ui_vue3.watch(() => this.#store.visibleColumnIds, (shown, before) => {
				const added = shown.filter(id => !before.includes(id));
				if (added.length === 0) {
					return;
				}
				this.#store.setColumnsLoading(added, true);
				void refreshRows(this.#store, this.#options.dataSource).finally(() => {
					this.#store.setColumnsLoading(added, false);
				});
			});
			if (this.#options.filterId) {
				main_core_events.EventEmitter.subscribe(FILTER_BEFORE_APPLY_EVENT, this.#handleFilterBeforeApply);
				main_core_events.EventEmitter.subscribe(FILTER_APPLY_EVENT, this.#handleFilterApply);
			}
			await this.reload();
		}
		async #loadSettings() {
			const storage = this.#options.settingsStorage ?? new ControllerSettingsStorage(this.#getLegacyGridRequest());
			let timeout = null;
			try {
				return await Promise.race([storage.load(this.#options.id), new Promise(resolve => {
					timeout = setTimeout(() => resolve(null), SETTINGS_LOAD_TIMEOUT);
				})]);
			} catch {
				return null;
			} finally {
				if (timeout !== null) {
					clearTimeout(timeout);
				}
			}
		}
		#getLegacyGridRequest() {
			const {
				legacyGrid,
				columns
			} = this.#options;
			if (!legacyGrid?.id) {
				return null;
			}
			const ids = filter => columns.filter(column => filter(column)).map(column => column.id);
			return {
				id: legacyGrid.id,
				columnMap: legacyGrid.columnMap ?? {},
				columns: ids(() => true),
				sortable: ids(column => Boolean(column.sortable)),
				hidden: this.#defaults.hiddenColumnIds
			};
		}
		#applySettings(settings) {
			const state = applyGridSettings(this.#defaults, settings, this.#store.pageSizes);
			this.#store.setColumns(state.columns);
			this.#store.$patch({
				hiddenColumnIds: state.hiddenColumnIds,
				pinnedColumnIds: state.pinnedColumnIds,
				columnWidths: state.columnWidths,
				sort: state.sort,
				pageSize: state.pageSize
			});
			const grouping = this.#store.grouping;
			if (grouping?.columnId !== state.grouping?.columnId || grouping?.direction !== state.grouping?.direction) {
				this.#store.setGrouping(state.grouping);
			}
			if (this.#store.isTree !== state.isTree) {
				this.#store.setTree(state.isTree);
			}
			this.#store.setCollapsedGroupKeys(state.collapsedGroupKeys);
		}
		async resetSettings() {
			this.#applySettings({});
			this.#store.setPage(1);
			const reset = this.#settingsKeeper?.reset();
			await this.reload();
			await reset?.catch(() => {});
		}
		resetFilter() {
			const filterManager = main_core.Reflection.getClass('BX.Main.filterManager');
			filterManager?.getById(this.#options.filterId ?? '')?.resetFilter();
		}
		async reload(options = {}) {
			if (options.keepSelection === true) {
				this.#readFilterValues();
				await loadKeepingSelection(this.#store, () => {
					return loadRows(this.#store, this.#options.dataSource);
				});
				return;
			}
			await this.#reload();
		}
		async setDataSource(dataSource) {
			if (dataSource === this.#options.dataSource) {
				return;
			}
			this.#options = {
				...this.#options,
				dataSource
			};
			if (this.#context) {
				this.#context.dataSource = dataSource;
			}
			this.#store.$patch({
				maxOffset: dataSource.maxOffset ?? null,
				rowDrag: getRowDrag(this.#options.rowDrag, dataSource)
			});
			this.#store.setPage(1);
			await this.#reload();
		}
		async refreshRow(rowId, options = {}) {
			const {
				dataSource
			} = this.#options;
			if (dataSource.fetchRow) {
				try {
					return await refreshRow(this.#store, dataSource, rowId);
				} catch (error) {
					if (options.removeMissing && isRowNotFound(error)) {
						this.#removeShownRow(rowId);
						return RowRefreshOutcome.Removed;
					}
					if (!isActionNotSupported(error)) {
						throw error;
					}
				}
			}
			await loadRows(this.#store, dataSource);
			return RowRefreshOutcome.Reloaded;
		}
		replaceRow(row) {
			const {
				dataSource
			} = this.#options;
			return putHostRow(this.#store, dataSource.takeRow ? dataSource.takeRow(row) : row);
		}
		setCellValue(rowId, columnId, value) {
			const row = this.#findShownRow(rowId);
			return row !== null && this.replaceRow({
				...row,
				values: {
					...row.values,
					[columnId]: value
				}
			});
		}
		editCell(rowId, columnId) {
			this.#store.startEditing(rowId, columnId, true);
		}
		removeRow(rowId) {
			this.#options.dataSource.remove?.(rowId);
			this.#store.removeRow(rowId);
		}
		#findShownRow(rowId) {
			return this.#store.rows.find(row => String(row.id) === String(rowId)) ?? null;
		}
		#removeShownRow(rowId) {
			const row = this.#findShownRow(rowId);
			if (row) {
				this.removeRow(row.id);
			}
		}
		async addRow(row, placement = {}) {
			this.#options.dataSource.add?.(row, placement.parentId ?? null);
			const outcome = await addRow(this.#store, this.#options.dataSource, row, placement);
			this.emit(DataGridEvent.RowAdded, outcome);
			return outcome;
		}
		startAdding(composer = {}) {
			return startAdding(this.#store, this.#options.dataSource, composer);
		}
		async goToPage(page) {
			if (this.#isDestroyed || this.#store.paginationMode !== PaginationMode.Pages || this.#store.grouping !== null) {
				return false;
			}
			return (await goToCountedPage(this.#store, this.#options.dataSource, page)) === LoadOutcome.Loaded;
		}
		highlightRow(rowId, options = {}) {
			const key = this.#findShownRowId(rowId);
			if (key === null) {
				return false;
			}
			this.#store.highlightRow(key);
			if (options.reveal) {
				this.#store.reveal(key);
			}
			return true;
		}
		getRowIds() {
			return this.#store.bodyEntries.filter(entry => entry.kind === 'row').map(entry => entry.key);
		}
		getQuery() {
			const {
				page,
				lastLoadedPage,
				pageSize,
				sort,
				grouping,
				isTree,
				totalCount
			} = this.#store;
			return {
				page,
				lastPage: Math.max(page, lastLoadedPage),
				pageSize,
				sort: sort ? {
					...sort
				} : null,
				columns: [...this.#store.visibleColumnIds],
				grouping: grouping ? {
					...grouping
				} : null,
				tree: isTree,
				totalCount
			};
		}
		getSelection() {
			return this.#store.selection;
		}
		clearSelection() {
			this.#store.clearSelection();
		}
		deselectRows(ids) {
			this.#store.deselectRows(ids);
		}
		setGroupActionsLocked(locked, reason = '') {
			this.#store.setGroupActionsLock(locked ? {
				reason
			} : null);
		}
		isGroupActionsLocked() {
			return this.#store.groupActionsLock !== null;
		}
		setLayout(layout) {
			this.#store.setLayout(layout);
		}
		setDensity(density) {
			this.#store.setDensity(density);
		}
		setActionPanelPosition(position) {
			this.#store.setActionPanelPosition(position);
		}
		setEmptyState(emptyState) {
			this.#store.setEmptyState(this.#withResetFilter(emptyState));
		}
		setGrouping(grouping) {
			return setGrouping(this.#store, this.#options.dataSource, grouping);
		}
		getGrouping() {
			return this.#store.grouping;
		}
		setTree(isTree) {
			return setTree(this.#store, this.#options.dataSource, isTree);
		}
		isTree() {
			return this.#store.isTree;
		}
		setPaginationMode(mode) {
			this.#store.setPaginationMode(mode);
			this.#store.setPage(1);
			return this.reload();
		}
		destroy() {
			this.#isDestroyed = true;
			this.#settingsKeeper?.stop();
			this.#store.stopGroupAction();
			this.#clearFilterSaveTimeout();
			main_core_events.EventEmitter.unsubscribe(FILTER_BEFORE_APPLY_EVENT, this.#handleFilterBeforeApply);
			main_core_events.EventEmitter.unsubscribe(FILTER_APPLY_EVENT, this.#handleFilterApply);
			this.#stopSelectionWatch?.();
			this.#stopColumnsWatch?.();
			this.#stopGroupingWatch?.();
			this.#application?.unmount();
			this.#application = null;
			this.#store.$patch({
				rows: [],
				selectedIds: [],
				highlightedIds: [],
				savingCells: [],
				editingCell: null
			});
			ui_vue3_pinia.disposePinia(this.#pinia);
		}
		#reload() {
			this.#store.clearSelection();
			this.#readFilterValues();
			return loadRows(this.#store, this.#options.dataSource);
		}
		#findShownRowId(rowId) {
			const index = this.#store.entryIndexes.get(String(rowId));
			const entry = index === undefined ? null : this.#store.bodyEntries[index];
			return entry?.kind === 'row' ? entry.key : null;
		}
		#clearFilterSaveTimeout() {
			if (this.#filterSaveTimeout !== null) {
				clearTimeout(this.#filterSaveTimeout);
				this.#filterSaveTimeout = null;
			}
		}
		#readFilterValues() {
			if (this.#options.filterId) {
				const {
					filterId
				} = this.#options;
				this.#store.setFilterValues(readFilterValues(filterId), isFilterApplied(filterId));
			}
		}
		async #runQuickAction(event) {
			const handler = getColumnMeta(event.column).quickAction;
			if (!handler) {
				this.emit(DataGridEvent.QuickAction, event);
				return;
			}
			try {
				await handler(event);
			} catch {
				notifyLoadError();
			}
		}
		#emitLinkClick(event) {
			const baseEvent = new main_core_events.BaseEvent({
				data: event
			});
			this.emit(DataGridEvent.LinkClick, baseEvent);
			return baseEvent.isDefaultPrevented();
		}
		#withResetFilter(emptyState) {
			if (!this.#options.filterId || emptyState.resetFilter === false || emptyState.actionText || emptyState.component) {
				return emptyState;
			}
			return {
				...emptyState,
				actionText: main_core.Loc.getMessage('UI_DATA_GRID_RESET_FILTER') ?? '',
				onAction: () => this.resetFilter()
			};
		}
		#handleFilterBeforeApply = event => {
			const data = event.getCompatData() ?? [];
			const promise = data[3];
			if (data[0] !== this.#options.filterId) {
				return;
			}
			const release = startReplacing(this.#store);
			this.#clearFilterSaveTimeout();
			this.#filterSaveTimeout = setTimeout(() => {
				this.#filterSaveTimeout = null;
				release();
			}, FILTER_SAVE_TIMEOUT);
			promise?.then?.(null, release);
		};
		#handleFilterApply = event => {
			const data = event.getCompatData() ?? [];
			const promise = data[3];
			const applyParams = data[4];
			if (data[0] !== this.#options.filterId) {
				return;
			}
			if (applyParams) {
				applyParams.autoResolve = false;
			}
			this.#clearFilterSaveTimeout();
			this.#store.setPage(1);
			void this.#reload().then(outcome => {
				if (outcome === LoadOutcome.Failed) {
					promise?.reject();
				} else {
					promise?.fulfill();
				}
			});
		};
	}

	const EVENTS = Object.values(DataGridEvent);
	function toRawOptions(options) {
		return Object.fromEntries(Object.entries(ui_vue3.toRaw(options)).map(([key, value]) => [key, ui_vue3.toRaw(value)]));
	}
	function getChangedOptions(options, before) {
		const values = options;
		const valuesBefore = before;
		const keys = new Set([...Object.keys(values), ...Object.keys(valuesBefore)]);
		return [...keys].filter(key => values[key] !== valuesBefore[key]);
	}
	function isSameKind(source, before) {
		return Object.getPrototypeOf(source) === Object.getPrototypeOf(before) && ['create', 'fetchGroups'].every(name => {
			return main_core.Type.isFunction(source[name]) === main_core.Type.isFunction(before[name]);
		});
	}
	const DataGridComponent = ui_vue3.defineComponent({
		name: 'UiDataGrid',
		props: {
			options: {
				type: Object,
				required: true
			}
		},
		emits: ['ready', ...EVENTS],
		setup() {
			return {
				instance: {
					grid: null
				}
			};
		},
		watch: {
			options(options, before) {
				const values = toRawOptions(options);
				const valuesBefore = toRawOptions(before);
				const changed = getChangedOptions(values, valuesBefore);
				if (changed.length === 0) {
					return;
				}
				const grid = this.instance.grid;
				if (grid && changed.length === 1 && changed[0] === 'emptyState') {
					grid.setEmptyState(values.emptyState ?? {});
					return;
				}
				const isSourceOnly = changed.length === 1 && changed[0] === 'dataSource';
				if (grid && isSourceOnly && isSameKind(values.dataSource, valuesBefore.dataSource)) {
					void grid.setDataSource(values.dataSource);
					return;
				}
				this.destroyGrid();
				this.createGrid();
			}
		},
		mounted() {
			this.createGrid();
		},
		beforeUnmount() {
			this.destroyGrid();
		},
		methods: {
			getGrid() {
				return this.instance.grid;
			},
			createGrid() {
				const grid = ui_vue3.markRaw(new DataGrid(toRawOptions(this.options)));
				EVENTS.forEach(name => {
					grid.subscribe(name, event => {
						this.$emit(name, event);
					});
				});
				this.instance.grid = grid;
				grid.mount(this.$refs.container);
				this.$emit('ready', grid);
			},
			destroyGrid() {
				this.instance.grid?.unsubscribeAll();
				this.instance.grid?.destroy();
				this.instance.grid = null;
			}
		},
		template: '<div ref="container"></div>'
	});

	const PEOPLE_LIMIT = 3;
	function getDistinctValues(value) {
		const values = new Map();
		for (const item of main_core.Type.isArray(value) ? value : [value]) {
			const key = getGroupKey(item);
			if (key !== '' && !values.has(key)) {
				values.set(key, item);
			}
		}
		return values;
	}
	function countPeople(values) {
		const people = new Map();
		values.forEach(value => {
			getDistinctValues(value).forEach((user, key) => {
				const person = people.get(key);
				if (person) {
					person.rows++;
				} else if (main_core.Type.isPlainObject(user)) {
					people.set(key, {
						user: user,
						rows: 1
					});
				}
			});
		});
		if (people.size === 0) {
			return undefined;
		}
		const busiest = [...people.values()].sort((one, other) => other.rows - one.rows);
		return {
			users: busiest.slice(0, PEOPLE_LIMIT).map(person => person.user),
			count: people.size
		};
	}
	function countDistribution(values, options) {
		const items = new Map();
		values.forEach(value => {
			getDistinctValues(value).forEach((item, key) => {
				const counted = items.get(key);
				if (counted) {
					counted.count++;
					return;
				}
				const option = options.find(choice => choice.id === key);
				const shown = main_core.Type.isPlainObject(item) ? item : {};
				items.set(key, {
					id: key,
					text: shown.text ?? option?.text ?? key,
					style: shown.style ?? option?.style ?? '',
					count: 1
				});
			});
		});
		if (items.size === 0) {
			return undefined;
		}
		const places = new Map(options.map((option, index) => [option.id, index]));
		const place = item => places.get(item.id) ?? options.length;
		return {
			items: [...items.values()].sort((one, other) => place(one) - place(other))
		};
	}

	function getSortKey(value) {
		if (main_core.Type.isNumber(value)) {
			return value;
		}
		if (main_core.Type.isBoolean(value)) {
			return Number(value);
		}
		if (main_core.Type.isString(value)) {
			return value.toLocaleLowerCase();
		}
		if (main_core.Type.isArray(value)) {
			return getSortKey(value[0]);
		}
		if (main_core.Type.isPlainObject(value)) {
			const object = value;
			for (const key of ['amount', 'value', 'text', 'name', 'id']) {
				if (main_core.Type.isNumber(object[key]) || main_core.Type.isString(object[key])) {
					return getSortKey(object[key]);
				}
			}
		}
		return '';
	}
	function getGroupValue(value) {
		if (main_core.Type.isArray(value)) {
			return value.length > 0 ? [value[0]] : null;
		}
		return value ?? null;
	}
	function sumValues(values) {
		let amount = 0;
		let currency = null;
		let isMoney = false;
		let hasValue = false;
		const currencies = new Set();
		for (const value of values) {
			if (main_core.Type.isNumber(value)) {
				amount += value;
				hasValue = true;
			} else if (main_core.Type.isPlainObject(value) && main_core.Type.isNumber(value.amount)) {
				const money = value;
				amount += money.amount;
				currency ??= money.currency ?? null;
				if (money.currency) {
					currencies.add(money.currency);
				}
				isMoney = true;
				hasValue = true;
			}
		}
		if (!hasValue || currencies.size > 1) {
			return undefined;
		}
		if (!isMoney || !currency) {
			return amount;
		}
		return formatMoney(amount, currency, undefined, Number.isInteger(amount) ? 0 : undefined);
	}
	function getGroupTotal(column, values, groupedBy) {
		if (column.aggregate === 'sum') {
			return sumValues(values);
		}
		if (column.id === groupedBy) {
			return undefined;
		}
		if (column.aggregate === 'people' && (column.type === CellType.User || column.type === CellType.Users)) {
			return countPeople(values);
		}
		if (column.aggregate === 'distribution' && column.type === CellType.Enum) {
			return countDistribution(values, column.options ?? []);
		}
		return undefined;
	}
	const collator = new Intl.Collator();
	function compare(left, right) {
		if (main_core.Type.isNumber(left) && main_core.Type.isNumber(right)) {
			return left - right;
		}
		return collator.compare(String(left), String(right));
	}
	class ArrayDataSource {
		#rows;
		#columns;
		#sorted = null;
		#groupOrder = new Map();
		#shownGroupOrder = new Map();
		constructor(rows, options = {}) {
			this.#rows = [...rows];
			this.#columns = options.columns ?? [];
		}
		add(row, parentId = null) {
			const added = {
				...row,
				parentId: parentId ?? row.parentId ?? null
			};
			this.#rows = [added, ...this.#rows.filter(item => item.id !== row.id)];
			this.#sorted = null;
		}
		remove(id) {
			this.#rows = this.#rows.filter(row => row.id !== id);
			this.#sorted = null;
		}
		setRows(rows) {
			this.#rows = [...rows];
			this.#sorted = null;
		}
		fetch(query) {
			const rows = this.#getQueryRows(query);
			const start = (query.page - 1) * query.pageSize;
			return Promise.resolve({
				rows: rows.slice(start, start + query.pageSize),
				totalCount: rows.length
			});
		}
		fetchGroups(query) {
			const grouping = query.grouping;
			if (!grouping) {
				return Promise.resolve({
					groups: [],
					totalCount: 0
				});
			}
			const rows = this.#getTreeRows(this.#rows, query);
			const byKey = new Map();
			rows.forEach(row => {
				const key = getGroupKey(row.values[grouping.columnId]);
				const groupRows = byKey.get(key);
				if (groupRows) {
					groupRows.push(row);
				} else {
					byKey.set(key, [row]);
				}
			});
			const factor = grouping.direction === SortDirection.Desc ? -1 : 1;
			const getKey = this.#getGroupOrder(grouping.columnId);
			const kept = this.#groupOrder.get(grouping.columnId) ?? [];
			const groups = [...byKey.entries()].map(([key, groupRows]) => this.#makeGroup(key, groupRows, grouping.columnId)).sort((one, other) => {
				const places = [kept.indexOf(one.key), kept.indexOf(other.key)];
				if (places[0] !== -1 || places[1] !== -1) {
					return places[0] === -1 || places[1] === -1 ? places[1] - places[0] : places[0] - places[1];
				}
				if (one.key === '' || other.key === '') {
					return Number(one.key === '') - Number(other.key === '');
				}
				return compare(getKey(one), getKey(other)) * factor;
			});
			this.#shownGroupOrder.set(grouping.columnId, groups.map(group => group.key));
			const start = (query.page - 1) * query.pageSize;
			return Promise.resolve({
				groups: groups.slice(start, start + query.pageSize),
				totalCount: rows.length,
				hasMore: start + query.pageSize < groups.length
			});
		}
		#getGroupOrder(columnId) {
			const options = this.#columns.find(column => column.id === columnId)?.options ?? [];
			const places = new Map(options.map((option, index) => [option.id, index]));
			return group => places.get(group.key) ?? getSortKey(group.value ?? '');
		}
		#makeGroup(key, rows, columnId) {
			const group = {
				key,
				value: key === '' ? null : getGroupValue(rows[0].values[columnId]),
				count: rows.length
			};
			const aggregates = {};
			this.#columns.filter(column => column.aggregate !== undefined).forEach(column => {
				const values = rows.map(row => row.values[column.id]);
				const total = getGroupTotal(column, values, columnId);
				if (total !== undefined) {
					aggregates[column.id] = total;
				}
			});
			if (Object.keys(aggregates).length > 0) {
				group.aggregates = aggregates;
			}
			return group;
		}
		#getQueryRows(query) {
			let rows = this.#getTreeRows(this.#getSortedRows(query.sort), query);
			if (query.grouping && query.group !== undefined) {
				const {
					columnId
				} = query.grouping;
				rows = rows.filter(row => getGroupKey(row.values[columnId]) === query.group);
			}
			return rows;
		}
		#getTreeRows(rows, query) {
			if (!query.tree) {
				return rows;
			}
			const ids = new Set(this.#rows.map(row => String(row.id)));
			const childCounts = new Map();
			this.#rows.forEach(row => {
				const parentId = main_core.Type.isNil(row.parentId) ? null : String(row.parentId);
				if (parentId !== null && ids.has(parentId)) {
					childCounts.set(parentId, (childCounts.get(parentId) ?? 0) + 1);
				}
			});
			const parentOf = row => {
				const parentId = main_core.Type.isNil(row.parentId) ? null : String(row.parentId);
				return parentId !== null && ids.has(parentId) ? parentId : null;
			};
			const wanted = main_core.Type.isNil(query.parentId) ? null : String(query.parentId);
			return rows.filter(row => parentOf(row) === wanted).map(row => ({
				...row,
				childCount: childCounts.get(String(row.id)) ?? 0
			}));
		}
		create(draft) {
			const id = this.#getNextId();
			const values = {};
			for (const [columnId, value] of Object.entries(draft.values)) {
				const shown = draft.display?.[columnId];
				const column = this.#columns.find(item => item.id === columnId);
				if (shown === undefined) {
					values[columnId] = column ? toCellValue(column, value, null) : value;
				} else {
					values[columnId] = shown;
				}
			}
			if (draft.group && draft.group.value !== null) {
				values[draft.group.columnId] = draft.group.value;
			}
			const row = {
				id,
				values,
				parentId: draft.parentId ?? null
			};
			this.#rows = [row, ...this.#rows];
			this.#sorted = null;
			const {
				parentId,
				...shown
			} = row;
			return Promise.resolve({
				row: main_core.Type.isNil(draft.parentId) ? shown : {
					...shown,
					childCount: 0
				},
				group: draft.group?.key,
				parentId: draft.parentId ?? null,
				matchesFilter: true
			});
		}
		#getNextId() {
			const numeric = this.#rows.map(row => Number(row.id)).filter(Number.isFinite);
			if (numeric.length === this.#rows.length) {
				return Math.max(0, ...numeric) + 1;
			}
			const taken = new Set(this.#rows.map(row => String(row.id)));
			let next = this.#rows.length + 1;
			while (taken.has(`row-${next}`)) {
				next += 1;
			}
			return `row-${next}`;
		}
		moveRow(move) {
			const ids = (move.ids ?? [move.id]).map(String);
			const byId = new Map(this.#rows.map(row => [String(row.id), row]));
			const missing = ids.find(id => !byId.has(id));
			const refusal = missing === undefined ? this.#getMoveRefusal(move, ids) : `Row ${missing} not found`;
			if (refusal !== null) {
				return Promise.reject(new Error(refusal));
			}
			const block = new Set(ids);
			const rows = this.#rows.filter(row => !block.has(String(row.id)));
			const {
				group
			} = move;
			const changed = [];
			const moved = ids.map(id => {
				let row = byId.get(id);
				if (group && getGroupKey(row.values[group.columnId]) !== group.key) {
					row = {
						...row,
						values: {
							...row.values,
							[group.columnId]: group.value
						}
					};
					const {
						parentId,
						...shown
					} = row;
					changed.push(shown);
				}
				return 'parentId' in move ? {
					...row,
					parentId: move.parentId ?? null
				} : row;
			});
			rows.splice(this.#getMoveIndex(rows, move, moved[0]), 0, ...moved);
			this.#rows = rows;
			this.#sorted = null;
			return Promise.resolve(changed);
		}
		#getMoveRefusal(move, ids) {
			if (move.targetId !== null) {
				if (ids.includes(String(move.targetId))) {
					return `Row ${move.targetId} is in the block moved`;
				}
				if (!this.#rows.some(row => String(row.id) === String(move.targetId))) {
					return `Row ${move.targetId} not found`;
				}
			}
			const parentId = 'parentId' in move ? move.parentId ?? null : null;
			const under = ids.find(id => this.#isUnder(parentId, id));
			return under === undefined ? null : `Row ${under} cannot go under itself`;
		}
		moveGroup(move) {
			const keys = this.#getGroupKeys(move.columnId);
			const unknown = [move.key, move.targetKey].find(key => {
				return key !== null && !keys.includes(key);
			});
			if (unknown !== undefined) {
				return Promise.reject(new Error(`Group ${unknown} not found`));
			}
			const order = keys.filter(key => key !== move.key);
			let index = 0;
			if (move.targetKey !== null) {
				index = order.indexOf(move.targetKey) + (move.position === 'after' ? 1 : 0);
			}
			order.splice(index, 0, move.key);
			this.#groupOrder.set(move.columnId, order);
			return Promise.resolve();
		}
		#getGroupKeys(columnId) {
			const keys = this.#groupOrder.get(columnId) ?? this.#shownGroupOrder.get(columnId) ?? [];
			const values = new Map();
			this.#rows.forEach(row => {
				const key = getGroupKey(row.values[columnId]);
				if (!values.has(key)) {
					values.set(key, key === '' ? null : getGroupValue(row.values[columnId]));
				}
			});
			const known = keys.filter(key => values.has(key));
			const getKey = this.#getGroupOrder(columnId);
			const sortKey = key => getKey({
				key,
				value: values.get(key) ?? null,
				count: 0
			});
			const rest = [...values.keys()].filter(key => !known.includes(key)).sort((one, other) => {
				if (one === '' || other === '') {
					return Number(one === '') - Number(other === '');
				}
				return compare(sortKey(one), sortKey(other));
			});
			return [...known, ...rest];
		}
		#getMoveIndex(rows, move, moved) {
			if (move.targetId !== null) {
				const index = rows.findIndex(item => item.id === move.targetId);
				return move.position === 'after' ? index + 1 : index;
			}
			const {
				group
			} = move;
			const inTree = 'parentId' in move;
			const parentKey = main_core.Type.isNil(moved.parentId) ? null : String(moved.parentId);
			const first = rows.findIndex(item => {
				const isOfGroup = !group || getGroupKey(item.values[group.columnId]) === group.key;
				const isOfParent = !inTree || (main_core.Type.isNil(item.parentId) ? null : String(item.parentId)) === parentKey;
				return isOfGroup && isOfParent;
			});
			return Math.max(first, 0);
		}
		#isUnder(parentId, id) {
			const parents = new Map(this.#rows.map(row => [String(row.id), main_core.Type.isNil(row.parentId) ? null : String(row.parentId)]));
			const seen = new Set();
			let current = main_core.Type.isNil(parentId) ? null : String(parentId);
			while (current !== null && !seen.has(current)) {
				if (current === String(id)) {
					return true;
				}
				seen.add(current);
				current = parents.get(current) ?? null;
			}
			return false;
		}
		update(id, columnId, value, display) {
			const index = this.#rows.findIndex(row => row.id === id);
			if (index === -1) {
				return Promise.reject(new Error(`Row ${id} not found`));
			}
			const previous = this.#rows[index].values[columnId] ?? null;
			const column = this.#columns.find(item => item.id === columnId);
			let shown = value;
			if (display !== undefined) {
				shown = display;
			} else if (column) {
				shown = toCellValue(column, value, previous);
			} else if (main_core.Type.isPlainObject(value)) {
				const {
					amount,
					currency
				} = value;
				shown = formatMoney(amount, currency);
			}
			const row = {
				...this.#rows[index],
				values: {
					...this.#rows[index].values,
					[columnId]: shown
				}
			};
			this.#rows[index] = row;
			this.#sorted = null;
			return Promise.resolve(row);
		}
		fetchRow(id) {
			const row = this.#rows.find(item => String(item.id) === String(id));
			if (row) {
				return Promise.resolve(row);
			}
			return Promise.reject(new main_core.HttpClient.ControllerError({
				errors: [{
					code: 'NOT_FOUND',
					message: `Row ${id} not found`
				}]
			}));
		}
		takeRow(row) {
			const index = this.#rows.findIndex(item => String(item.id) === String(row.id));
			if (index !== -1) {
				const parentId = this.#rows[index].parentId ?? null;
				const kept = {
					...row,
					id: this.#rows[index].id,
					parentId
				};
				this.#rows[index] = kept;
				this.#sorted = null;
			}
			return row;
		}
		#getSortedRows(sort) {
			if (!sort) {
				return this.#rows;
			}
			const key = `${sort.columnId}:${sort.direction}`;
			if (this.#sorted?.key !== key) {
				const factor = sort.direction === SortDirection.Desc ? -1 : 1;
				const keyed = this.#rows.map(row => [getSortKey(row.values[sort.columnId]), row]);
				keyed.sort((a, b) => compare(a[0], b[0]) * factor);
				this.#sorted = {
					key,
					rows: keyed.map(item => item[1])
				};
			}
			return this.#sorted.rows;
		}
	}

	exports.ActionPanelPosition = ActionPanelPosition;
	exports.ArrayDataSource = ArrayDataSource;
	exports.CellType = CellType;
	exports.ControllerDataSource = ControllerDataSource;
	exports.DataGrid = DataGrid;
	exports.DataGridComponent = DataGridComponent;
	exports.DataGridEvent = DataGridEvent;
	exports.GridDensity = GridDensity;
	exports.GridLayout = GridLayout;
	exports.PaginationMode = PaginationMode;
	exports.PercentView = PercentView;
	exports.RowRefreshOutcome = RowRefreshOutcome;
	exports.SortDirection = SortDirection;
	exports.UserAvatar = UserAvatar;
	exports.UserView = UserView;
	exports.hint = hint;
	exports.useCellHost = useCellHost;
	exports.vHint = vHint;
	exports.vOverflowHint = vOverflowHint;

})(this.BX.UI.DataGrid = this.BX.UI.DataGrid || {}, BX, BX.Event, BX.Vue3, BX.Vue3.Mixins, BX.Vue3.Pinia, BX.UI, window, BX.UI.System.Menu, BX.UI.System.Tooltip, BX.Main, BX.UI.IconSet, BX.UI.System.Chip.Vue, BX.Main, BX.UI.IconSet.Api.Disk, BX.UI, BX.UI.Notification, BX.UI.System.Label, BX.UI.System.Label.Vue, BX.UI.IconSet, BX.UI.Vue3.Components, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.UI.System.Illustration.Vue, BX.UI, BX.UI.System.Checkbox.Vue, BX.UI.Vue3.Components, BX.UI.System.Input.Vue, BX.UI.Accessibility, BX.UI.System.Skeleton.Vue);
//# sourceMappingURL=data-grid.bundle.js.map
