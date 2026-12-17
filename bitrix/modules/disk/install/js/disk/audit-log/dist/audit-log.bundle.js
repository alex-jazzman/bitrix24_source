/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_core_events, ui_analytics, ui_dialogs_messagebox, ui_notification, ui_infoHelper, ui_system_illustration_vue, ui_system_alert_vue, ui_system_alert, ui_system_typography_vue, ui_buttons, ui_sidepanel, ui_vue3, ui_vue3_components_button, ui_vue3_mixins_locMixin, clipboard, main_date, ui_iconSet_api_vue, ui_iconSet_disk, ui_iconSet_outline, ui_system_skeleton_vue, ui_vue3_components_avatar, main_popup, ui_system_dialog, ui_system_chip_vue, ui_system_typography) {
	'use strict';

	const VALUE_KEY_PREFIX = 'DISK_AUDIT_LOG_VALUE_';
	function getMessageOr(key, fallback) {
		const message = main_core.Loc.getMessage(key);
		return main_core.Type.isStringFilled(message) ? message : fallback;
	}
	function loc(key) {
		return getMessageOr(key, key);
	}
	function localizeValue(value) {
		const key = `${VALUE_KEY_PREFIX}${value.replaceAll(/[^\da-z]+/gi, '_').toUpperCase()}`;
		return getMessageOr(key, value);
	}
	function stringifyValue(value) {
		if (main_core.Type.isNil(value)) {
			return loc('DISK_AUDIT_LOG_CARD_EMPTY_VALUE');
		}
		if (main_core.Type.isBoolean(value)) {
			return loc(value ? 'DISK_AUDIT_LOG_CARD_YES' : 'DISK_AUDIT_LOG_CARD_NO');
		}
		return String(value);
	}
	function getDetailLabel(key) {
		const localizationKey = `DISK_AUDIT_LOG_CARD_DETAIL_${key.replaceAll(/[A-Z]/g, '_$&').toUpperCase()}`;
		return getMessageOr(localizationKey, loc('DISK_AUDIT_LOG_CARD_DETAIL_FALLBACK').replace('#KEY#', () => key));
	}
	const DELETED_TYPE_LABELS = {
		4: 'DISK_AUDIT_LOG_CARD_DELETED_TYPE_CHILD'
	};
	const LINK_ACCESS_LABELS = {
		0: 'DISK_AUDIT_LOG_CARD_ACCESS_VIEW',
		2: 'DISK_AUDIT_LOG_CARD_ACCESS_EDIT'
	};
	const TASK_ACCESS_LABELS = {
		disk_access_read: 'DISK_AUDIT_LOG_CARD_ACCESS_VIEW',
		disk_access_add: 'DISK_AUDIT_LOG_CARD_ACCESS_ADD',
		disk_access_edit: 'DISK_AUDIT_LOG_CARD_ACCESS_EDIT',
		disk_access_sharing: 'DISK_AUDIT_LOG_CARD_ACCESS_SHARING',
		disk_access_full: 'DISK_AUDIT_LOG_CARD_ACCESS_FULL',
		disk_access_read_sharing: 'DISK_AUDIT_LOG_CARD_ACCESS_READ_SHARING'
	};
	const UNIFIED_LINK_ACCESS_LABELS = {
		R: 'DISK_AUDIT_LOG_CARD_ACCESS_VIEW',
		W: 'DISK_AUDIT_LOG_CARD_ACCESS_EDIT_DELETE',
		D: 'DISK_AUDIT_LOG_CARD_ACCESS_DENIED'
	};
	const ACCESS_LABELS_BY_KEY = {
		accessRight: LINK_ACCESS_LABELS,
		oldAccessRight: LINK_ACCESS_LABELS,
		newAccessRight: LINK_ACCESS_LABELS,
		oldTaskName: TASK_ACCESS_LABELS,
		newTaskName: TASK_ACCESS_LABELS,
		oldAccessLevel: UNIFIED_LINK_ACCESS_LABELS,
		newAccessLevel: UNIFIED_LINK_ACCESS_LABELS
	};
	const DELETE_SCOPE_LABELS = {
		bypass: 'DISK_AUDIT_LOG_CARD_DELETE_SCOPE_BYPASS'
	};
	function formatLabelled(labels) {
		return value => labels[String(value)] ? loc(labels[String(value)]) : null;
	}
	const FILE_SIZE_BASE = 1024;
	function formatSize(value) {
		if (!main_core.Type.isNumber(value) || value < 0) {
			return null;
		}
		const units = loc('DISK_AUDIT_LOG_CARD_FILE_SIZE_UNITS').split('|');
		let size = value;
		let unit = 0;
		while (size >= FILE_SIZE_BASE && unit < units.length - 1) {
			size /= FILE_SIZE_BASE;
			unit++;
		}
		return (Number.isInteger(size) ? String(size) : size.toFixed(1)) + (units[unit] ?? '');
	}
	function formatTtl(value) {
		return main_core.Type.isNumber(value) ? formatTimestamp(value * 1000) : loc('DISK_AUDIT_LOG_CARD_TTL_UNLIMITED');
	}
	function formatFlag(onKey, offKey) {
		return value => main_core.Type.isBoolean(value) ? loc(value ? onKey : offKey) : null;
	}
	function formatLocalized(value) {
		return localizeValue(String(value));
	}
	const VALUE_FORMATTERS = {
		...Object.fromEntries(Object.entries(ACCESS_LABELS_BY_KEY).map(([key, labels]) => [key, formatLabelled(labels)])),
		oldSize: formatSize,
		newSize: formatSize,
		oldTtl: formatTtl,
		newTtl: formatTtl,
		deletedType: formatLabelled(DELETED_TYPE_LABELS),
		deleteScope: formatLabelled(DELETE_SCOPE_LABELS),
		passwordEnabled: formatFlag('DISK_AUDIT_LOG_CARD_PASSWORD_SET', 'DISK_AUDIT_LOG_CARD_PASSWORD_NOT_SET'),
		ttlSet: formatFlag('DISK_AUDIT_LOG_CARD_TTL_LIMITED', 'DISK_AUDIT_LOG_CARD_TTL_UNLIMITED'),
		canEditSettings: formatFlag('DISK_AUDIT_LOG_CARD_SETTINGS_EDITABLE', 'DISK_AUDIT_LOG_CARD_SETTINGS_LOCKED'),
		canDownloadWithReadAccess: formatFlag('DISK_AUDIT_LOG_CARD_DOWNLOAD_ALLOWED', 'DISK_AUDIT_LOG_CARD_DOWNLOAD_FORBIDDEN'),
		objectType: formatLocalized,
		oldMode: formatLocalized,
		newMode: formatLocalized,
		oldRetentionPeriod: value => getMessageOr(`DISK_AUDIT_LOG_RETENTION_${String(value)}`, stringifyValue(value)),
		newRetentionPeriod: value => getMessageOr(`DISK_AUDIT_LOG_RETENTION_${String(value)}`, stringifyValue(value))
	};
	function formatDetailValue(key, value) {
		return VALUE_FORMATTERS[key]?.(value) ?? stringifyValue(value);
	}
	function formatDateTime(value, options = {}) {
		const timestamp = Date.parse(value);
		return Number.isFinite(timestamp) ? formatTimestamp(timestamp, options) : value;
	}
	function formatTimestamp(timestamp, {
		withSeconds = false
	} = {}) {
		const showYear = new Date(timestamp).getFullYear() !== new Date().getFullYear();
		const dateFormat = main_date.DateTimeFormat.getFormat(showYear ? 'LONG_DATE_FORMAT' : 'DAY_MONTH_FORMAT');
		const timeFormat = main_date.DateTimeFormat.getFormat(withSeconds ? 'LONG_TIME_FORMAT' : 'SHORT_TIME_FORMAT');
		return main_date.DateTimeFormat.format(`${dateFormat} ${timeFormat}`, Math.floor(timestamp / 1000));
	}
	function createRow(id, label, value, options = {}) {
		if (main_core.Type.isNil(value) || value === '') {
			return null;
		}
		return {
			id,
			label,
			value: stringifyValue(value),
			icon: options.icon ?? null,
			avatar: options.avatar ?? null,
			avatarOptions: options.avatarOptions ?? null,
			avatarType: options.avatarType ?? null,
			mark: options.mark ?? null,
			glyph: options.glyph ?? null,
			person: options.person === true,
			machine: options.machine ?? null,
			profileId: options.profileId ?? null
		};
	}
	function createSection(id, title, icon, rows, options = {}) {
		const availableRows = rows.filter(row => row !== null);
		const detailGroups = options.detailGroups ?? [];
		const path = options.path ?? [];
		if (options.persistent !== true && availableRows.length === 0 && detailGroups.length === 0 && path.length === 0) {
			return null;
		}
		return {
			id,
			title,
			icon,
			rows: availableRows,
			detailGroups,
			path,
			meta: options.meta ?? ''
		};
	}
	const HIDDEN_DETAIL_KEYS = new Set(['targetParentId', 'restoredParentId', 'cascadeRootObjectId', 'oldDomain', 'newDomain', 'oldNegative', 'newNegative', 'sourceGroupId', 'targetGroupId']);
	const LINK_SETTING_KEYS = Object.freeze(['accessRight', 'ttlSet', 'passwordEnabled', 'canEditSettings', 'canDownloadWithReadAccess', 'disabled']);
	const KEYS_NAMED_BY_EVENT = {
		'disk.audit.public_link.password.enabled': ['passwordEnabled'],
		'disk.audit.public_link.password.disabled': ['passwordEnabled'],
		'disk.audit.public_link.disabled': ['disabled'],
		'disk.audit.trashcan.emptied': ['storageId'],
		'disk.audit.object.created': ['objectType'],
		'disk.audit.enabled': ['oldEnabled', 'newEnabled'],
		'disk.audit.rights.cascade.changed': ['addedCount', 'changedCount', 'removedCount'],
		'disk.audit.disabled': ['oldEnabled', 'newEnabled']
	};
	const STORAGE_ID_KEYS = new Set(['oldStorageId', 'newStorageId']);
	const DELETED_TYPE_ROOT = 3;
	function isDefaultDetail(key, value) {
		return key === 'deletedType' && value === DELETED_TYPE_ROOT || key === 'deleteScope' && value === 'object';
	}
	function formatRight(right) {
		return right.negative ? loc('DISK_AUDIT_LOG_CARD_ACCESS_DENIED') : formatDetailValue('newTaskName', right.taskName);
	}
	function formatRightsDetails(card) {
		const details = {};
		for (const [key, value] of Object.entries(card.details)) {
			if (main_core.Type.isArray(value)) {
				if (value.length > 0) {
					const taskKey = key === 'oldRights' ? 'oldTaskName' : 'newTaskName';
					details[taskKey] = value.map(right => formatRight(right)).join(', ');
				}
			} else {
				details[key] = value;
			}
		}
		return details;
	}
	function getShownDetails(card) {
		const namedByEvent = new Set(KEYS_NAMED_BY_EVENT[card.eventCode] ?? []);
		const details = formatRightsDetails(card);
		for (const side of ['old', 'new']) {
			const taskKey = `${side}TaskName`;
			if (Object.hasOwn(details, taskKey) && card.details[`${side}Negative`] === true) {
				details[taskKey] = loc('DISK_AUDIT_LOG_CARD_ACCESS_DENIED');
			}
		}
		return Object.fromEntries(Object.entries(details).filter(([key, value]) => !HIDDEN_DETAIL_KEYS.has(key) && !namedByEvent.has(key) && !isDefaultDetail(key, value)).map(([key, value]) => {
			const storageName = STORAGE_ID_KEYS.has(key) ? card.storageNames[String(value)] : undefined;
			return [key, storageName ?? value];
		}));
	}
	function buildLinkSettingRows(card) {
		const details = getShownDetails(card);
		return LINK_SETTING_KEYS.filter(key => Object.hasOwn(details, key)).map(key => createRow(key, getDetailLabel(key), formatDetailValue(key, details[key])));
	}
	const ACCESS_SCOPE_LABELS = {
		department: 'DISK_AUDIT_LOG_CARD_ACCESS_SCOPE_DEPARTMENT',
		department_tree: 'DISK_AUDIT_LOG_CARD_ACCESS_SCOPE_DEPARTMENT_TREE'
	};
	const ACCESS_SUBJECT_LABELS = {
		'disk.audit.rights.subject.added': 'DISK_AUDIT_LOG_CARD_ACCESS_SUBJECT_ADDED',
		'disk.audit.rights.subject.changed': 'DISK_AUDIT_LOG_CARD_ACCESS_SUBJECT_CHANGED',
		'disk.audit.rights.subject.removed': 'DISK_AUDIT_LOG_CARD_ACCESS_SUBJECT_REMOVED'
	};
	const ACCESS_LEVEL_KEYS = ['oldTaskName', 'newTaskName'];
	function buildAccessLevelRows(details) {
		const shownKeys = ACCESS_LEVEL_KEYS.filter(key => Object.hasOwn(details, key));
		if (shownKeys.length === 0) {
			return [];
		}
		const [oldKey, newKey] = ACCESS_LEVEL_KEYS;
		const isChange = shownKeys.length === ACCESS_LEVEL_KEYS.length;
		const shownKey = isChange ? newKey : shownKeys[0];
		return [{
			id: 'taskName',
			label: getDetailLabel('taskName'),
			value: formatDetailValue(shownKey, details[shownKey]),
			previous: isChange ? formatDetailValue(oldKey, details[oldKey]) : null
		}];
	}
	function buildAccessSubjectGroup(card, details) {
		const subject = card.accessSubject;
		if (subject === null) {
			return null;
		}
		const scopeLabelKey = ACCESS_SCOPE_LABELS[subject.scope ?? ''] ?? null;
		return {
			id: 'accessSubject',
			title: '',
			rows: [{
				id: 'accessSubject',
				label: loc(ACCESS_SUBJECT_LABELS[card.eventCode] ?? 'DISK_AUDIT_LOG_CARD_FIELD_ACCESS_SUBJECT'),
				value: subject.name ?? subject.code,
				caption: scopeLabelKey === null ? null : loc(scopeLabelKey),
				avatar: subject.avatar,
				person: subject.userId !== null,
				profileId: subject.userId === null ? null : String(subject.userId)
			}, ...buildAccessLevelRows(details)]
		};
	}
	const CASCADE_CHANGES = [{
		key: 'addedCount',
		icon: ui_iconSet_api_vue.Outline.ADD_PERSON,
		color: 'var(--ui-color-accent-main-success)',
		message: 'DISK_AUDIT_LOG_CARD_CASCADE_ADDED'
	}, {
		key: 'changedCount',
		icon: ui_iconSet_api_vue.Outline.PERSON_SETTINGS,
		color: 'var(--ui-color-accent-main-primary)',
		message: 'DISK_AUDIT_LOG_CARD_CASCADE_CHANGED'
	}, {
		key: 'removedCount',
		icon: ui_iconSet_api_vue.Outline.REMOVE_PERSON,
		color: 'var(--ui-color-accent-main-alert)',
		message: 'DISK_AUDIT_LOG_CARD_CASCADE_REMOVED'
	}];
	function buildCascadeGroup(card) {
		if (card.eventCode !== 'disk.audit.rights.cascade.changed') {
			return null;
		}
		const items = CASCADE_CHANGES.filter(({
			key
		}) => main_core.Type.isNumber(card.details[key]) && card.details[key] > 0).map(({
			key,
			icon,
			color,
			message
		}) => ({
			id: key,
			icon,
			color,
			text: loc(message)
		}));
		return items.length === 0 ? null : {
			id: 'cascade',
			title: '',
			rows: [],
			note: loc('DISK_AUDIT_LOG_CARD_CASCADE_SCOPE'),
			items
		};
	}
	function createPathRow(id, label, value, previous = null) {
		return {
			id,
			label,
			value: value.join(' / '),
			valuePath: value,
			previous: previous === null ? null : previous.join(' / '),
			previousPath: previous,
			stacked: previous !== null
		};
	}
	function buildTrashLocationRow(card) {
		const folder = buildPath(card).slice(0, -1);
		const trashcan = [localizeValue('trashcan')];
		const places = {
			'disk.audit.object.marked_deleted': [folder, trashcan],
			'disk.audit.object.restored': [trashcan, folder],
			'disk.audit.object.permanently_deleted': [card.details.deleteScope === 'bypass' ? folder : trashcan, [loc('DISK_AUDIT_LOG_CARD_PERMANENTLY_DELETED')]]
		};
		const [previous, value] = places[card.eventCode] ?? [[], []];
		if (previous.length === 0 || value.length === 0) {
			return null;
		}
		return createPathRow('location', loc('DISK_AUDIT_LOG_CARD_DETAIL_LOCATION'), value, previous);
	}
	function buildLocationRows(card) {
		const trashRow = buildTrashLocationRow(card);
		return trashRow === null ? [] : [trashRow];
	}
	function formatInheritanceMode(value, card) {
		if (value === 'custom') {
			return loc('DISK_AUDIT_LOG_CARD_RIGHTS_CUSTOM');
		}
		if (value !== 'inherited') {
			return null;
		}
		const parentName = buildPath(card).at(-2);
		return parentName === undefined ? loc('DISK_AUDIT_LOG_CARD_RIGHTS_INHERITED_PARENT') : loc('DISK_AUDIT_LOG_CARD_RIGHTS_INHERITED').replace('#FOLDER#', () => parentName);
	}
	const CARD_VALUE_FORMATTERS = {
		oldMode: formatInheritanceMode,
		newMode: formatInheritanceMode
	};
	function formatCardDetailValue(key, value, card) {
		return CARD_VALUE_FORMATTERS[key]?.(value, card) ?? formatDetailValue(key, value);
	}
	const DETAIL_CAPTIONS = {
		deleteScope: {
			bypass: 'DISK_AUDIT_LOG_CARD_DELETE_SCOPE_BYPASS_CAPTION'
		}
	};
	function getDetailCaption(key, value) {
		const captionKey = DETAIL_CAPTIONS[key]?.[String(value)] ?? null;
		return captionKey === null ? null : loc(captionKey);
	}
	const STACKED_PAIRS = new Set(['name']);
	const STORAGE_PAIR_KEYS = ['oldStorageId', 'newStorageId'];
	const SOURCE_OBJECT_ICONS = {
		file: ui_iconSet_api_vue.Outline.FILE,
		folder: ui_iconSet_api_vue.Outline.FOLDER
	};
	function getDetailIcon(key, card) {
		if (key === 'oldParentId' && card.eventCode === 'disk.audit.object.moved') {
			return ui_iconSet_api_vue.Outline.FOLDER;
		}
		if (key === 'sourceObjectId' && card.eventCode === 'disk.audit.object.copied') {
			return SOURCE_OBJECT_ICONS[card.target.type] ?? null;
		}
		return null;
	}
	function buildDetailGroups(card) {
		const details = getShownDetails(card);
		const subjectGroup = buildAccessSubjectGroup(card, details);
		const locationRows = buildLocationRows(card);
		const skippedKeys = new Set([...(subjectGroup === null ? [] : ['accessCode', ...ACCESS_LEVEL_KEYS]), ...(locationRows.length === 0 ? [] : STORAGE_PAIR_KEYS)]);
		const entries = Object.entries(details).filter(([key]) => {
			return !LINK_SETTING_KEYS.includes(key) && !skippedKeys.has(key);
		});
		const values = new Map(entries);
		const handledKeys = new Set();
		const groups = subjectGroup === null ? [] : [subjectGroup];
		const changeRows = [...locationRows];
		const cascadeGroup = buildCascadeGroup(card);
		if (cascadeGroup !== null) {
			groups.push(cascadeGroup);
		}
		const format = key => {
			return values.has(key) ? formatCardDetailValue(key, values.get(key) ?? null, card) : null;
		};
		for (const [key] of entries) {
			const match = /^(old|new)(.+)$/.exec(key);
			if (match === null) {
				continue;
			}
			const baseName = `${match[2].charAt(0).toLowerCase()}${match[2].slice(1)}`;
			const oldKey = `old${match[2]}`;
			const newKey = `new${match[2]}`;
			if (handledKeys.has(oldKey) || handledKeys.has(newKey)) {
				continue;
			}
			handledKeys.add(oldKey);
			handledKeys.add(newKey);
			const [oldValue, newValue] = [format(oldKey), format(newKey)];
			changeRows.push({
				id: baseName,
				label: getDetailLabel(baseName),
				value: newValue ?? oldValue ?? '',
				previous: newValue === null ? null : oldValue,
				stacked: STACKED_PAIRS.has(baseName),
				icon: getDetailIcon(oldKey, card)
			});
		}
		const remainingRows = entries.filter(([key]) => !handledKeys.has(key)).map(([key, value]) => ({
			id: key,
			label: getDetailLabel(key),
			value: formatCardDetailValue(key, value, card),
			caption: getDetailCaption(key, value),
			icon: getDetailIcon(key, card)
		}));
		if (changeRows.length > 0 || remainingRows.length > 0) {
			groups.push({
				id: 'other',
				title: '',
				rows: [...changeRows, ...remainingRows]
			});
		}
		return groups;
	}
	const NAMELESS_TARGET_TYPE_KEYS = {
		trashcan: 'DISK_AUDIT_LOG_CARD_OBJECT_TYPE_SECTION',
		audit_log: 'DISK_AUDIT_LOG_CARD_OBJECT_TYPE_SECTION',
		audit_settings: 'DISK_AUDIT_LOG_CARD_OBJECT_TYPE_SETTINGS'
	};
	const NAMELESS_TARGETS = new Set(Object.keys(NAMELESS_TARGET_TYPE_KEYS));
	const PERSON_INITIATORS = new Set(['employee', 'external_user']);
	const MACHINE_INITIATORS = {
		system: 'system',
		application: 'application'
	};
	const MACHINE_INITIATOR_ICONS = {
		system: ui_iconSet_api_vue.Outline.SETTINGS,
		application: ui_iconSet_api_vue.Outline.ROBOT
	};
	const GLYPH_COLORS = {
		system: 'var(--ui-color-accent-soft-element-violet)',
		application: 'var(--ui-color-accent-soft-element-blue)',
		warning: 'var(--ui-color-design-tinted-warning-content-icon)',
		violet: 'var(--ui-color-design-tinted-violet-content-icon)'
	};
	const SERVICE_TARGET_ICONS = {
		rights: ui_iconSet_api_vue.Outline.LOCK_M,
		public_link: ui_iconSet_api_vue.Outline.LINK,
		unified_link: ui_iconSet_api_vue.Outline.LINK,
		trashcan: ui_iconSet_api_vue.Outline.TRASHCAN,
		audit_settings: ui_iconSet_api_vue.Outline.SETTINGS,
		audit_log: ui_iconSet_api_vue.Outline.LOGIN_HISTORY
	};
	const FILE_ICON_CLASSES = {
		doc: 'doc',
		docx: 'docx',
		xls: 'xls',
		xlsx: 'xlsx',
		ppt: 'ppt',
		pptx: 'pptx',
		pdf: 'pdf',
		txt: 'txt',
		zip: 'zip',
		rar: 'rar',
		psd: 'psd',
		php: 'php',
		board: 'board',
		odt: 'odt',
		ods: 'ods',
		odp: 'odp',
		odf: 'odf',
		jpg: 'image',
		jpeg: 'image',
		png: 'image',
		gif: 'image',
		webp: 'image',
		svg: 'image',
		mp4: 'video',
		avi: 'video',
		mov: 'video',
		mkv: 'video',
		mp3: 'audio',
		wav: 'audio',
		ogg: 'audio'
	};
	function getIconSetClass(type) {
		return `--fixed-color --${type}`;
	}
	const FOLDER_ICON_CLASS = getIconSetClass('folder');
	const OBJECT_ICON_SIZE = 24;
	const PATH_ICON_SIZE = 20;
	const ROW_AVATAR_SIZE = 24;
	const OBJECT_NAMED_TARGETS = new Set(['rights', 'public_link', 'unified_link']);
	function getServiceTargetIcon(card) {
		const icon = SERVICE_TARGET_ICONS[card.target.type] ?? null;
		if (icon === null || !OBJECT_NAMED_TARGETS.has(card.target.type)) {
			return icon;
		}
		return Object.hasOwn(FILE_ICON_CLASSES, getFileExtension(card.target.name)) ? null : icon;
	}
	function getFileExtension(name) {
		return name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : '';
	}
	function getEventTitle(card) {
		const title = localizeValue(card.eventCode);
		if (card.target.type !== 'file' && card.target.type !== 'folder') {
			return title;
		}
		const key = `${VALUE_KEY_PREFIX}${card.eventCode.replaceAll(/[^\da-z]+/gi, '_').toUpperCase()}_${card.target.type.toUpperCase()}`;
		return getMessageOr(key, title);
	}
	function getObjectIconClass(card) {
		if (card.target.type === 'folder') {
			return 'folder';
		}
		return FILE_ICON_CLASSES[getFileExtension(card.target.name)] ?? 'empty';
	}
	function buildPath(card) {
		return main_core.Type.isStringFilled(card.pathSnapshot) ? splitPath(card.pathSnapshot) : [];
	}
	function splitPath(path) {
		return path.split('/').map(segment => segment.trim()).filter(segment => segment !== '');
	}
	const COPY_PATH_BUTTON_SELECTOR = '[data-testid="disk-audit-log-event-card-copy-path"]';
	const COPY_ID_BUTTON_SELECTOR = '[data-testid="disk-audit-log-event-card-copy-id"]';
	const COPY_EVENT_ID_BUTTON_SELECTOR = '[data-testid="disk-audit-log-event-card-copy-event-id"]';
	const LOADING_SECTION_ROWS = Object.freeze([5, 2, 2]);
	const CARD_STATE_ILLUSTRATIONS = Object.freeze({
		not_found: ui_system_illustration_vue.IllustrationName.SEARCH_FILE,
		access_denied: ui_system_illustration_vue.IllustrationName.LOCK__WARNING,
		license_unavailable: ui_system_illustration_vue.IllustrationName.LOCK__WARNING,
		temporary_error: ui_system_illustration_vue.IllustrationName.REFRESH_ISSUE
	});
	const COPY_BALLOON_ID = 'disk-audit-log-event-card-copy-path';
	const COPY_BALLOON_DELAY = 1500;
	let copyBalloonTimeout = 0;
	function showCopyBalloon(ownerWindow, button, message) {
		const manager = ownerWindow.BX?.PopupWindowManager;
		if (!manager || !button) {
			return;
		}
		manager.getPopupById(COPY_BALLOON_ID)?.destroy();
		const balloon = manager.create(COPY_BALLOON_ID, button, {
			content: message,
			darkMode: true,
			autoHide: true,
			angle: true,
			offsetLeft: 5,
			bindOptions: {
				position: 'top'
			},
			focusTrap: false
		});
		balloon.show();
		ownerWindow.clearTimeout(copyBalloonTimeout);
		copyBalloonTimeout = ownerWindow.setTimeout(() => balloon.close(), COPY_BALLOON_DELAY);
	}
	const OBJECT_ID_LABELS = {
		file: 'DISK_AUDIT_LOG_CARD_META_ID_FILE',
		folder: 'DISK_AUDIT_LOG_CARD_META_ID_FOLDER'
	};
	function buildObjectMeta(card) {
		if (NAMELESS_TARGETS.has(card.target.type)) {
			return '';
		}
		const label = loc(OBJECT_ID_LABELS[card.target.type] ?? 'DISK_AUDIT_LOG_CARD_META_ID');
		return `${label}: ${card.target.id}`;
	}
	const TINT_COUNT = 4;
	function buildStorageMark(card) {
		const name = getStorageName(card);
		if (!main_core.Type.isStringFilled(name)) {
			return null;
		}
		const words = name.split(/[\s,]/).filter(word => /[\p{L}\p{N}]/u.test(word.charAt(0)));
		const initials = words.length > 1 ? words[0].charAt(0) + words[1].charAt(0) : words[0]?.charAt(0) ?? '';
		return {
			tint: Math.abs(card.storage.id ?? 0) % TINT_COUNT + 1,
			initials: initials.toUpperCase()
		};
	}
	function getStorageName(card) {
		return main_core.Type.isStringFilled(card.storageName) ? card.storageName : card.storage.name;
	}
	function getProfileId(card) {
		return card.initiator.type === 'employee' && /^[1-9]\d*$/.test(card.initiator.id) ? card.initiator.id : null;
	}
	const SPECIAL_CHAT_PICTURES = {
		general: '/bitrix/js/im/v2/component/elements/avatar/dist/images/components/base/css/images/chat-type/general.png'
	};
	const CONTEXT_GLYPHS = {
		crm: {
			icon: ui_iconSet_api_vue.Outline.CRM,
			tone: 'warning'
		},
		bizproc: {
			icon: ui_iconSet_api_vue.Outline.BUSINESS_PROCESS,
			tone: 'violet'
		}
	};
	const DEAL_ENTITY_ID_PATTERN = /^D_[1-9]\d*$/;
	function getContextLabel(type, entityId) {
		return type === 'crm' && DEAL_ENTITY_ID_PATTERN.test(entityId ?? '') ? loc('DISK_AUDIT_LOG_CARD_CONTEXT_DEAL') : localizeValue(type);
	}
	function buildContextRow(card) {
		const type = main_core.Type.isStringFilled(card.context.entityType) ? card.context.entityType : card.context.type;
		const entity = card.contextEntity;
		const entityId = card.context.entityId;
		const snapshotName = card.context.entityName;
		if (!main_core.Type.isStringFilled(entity?.name) && !main_core.Type.isStringFilled(snapshotName)) {
			return main_core.Type.isStringFilled(type) && main_core.Type.isStringFilled(entityId) ? {
				...createRow('context', loc('DISK_AUDIT_LOG_CARD_FIELD_CONTEXT'), `${loc('DISK_AUDIT_LOG_CARD_META_ID')} ${entityId}`, {
					glyph: CONTEXT_GLYPHS[type] ?? null
				}),
				caption: getContextLabel(type, entityId)
			} : null;
		}
		const name = main_core.Type.isStringFilled(entity?.name) ? entity?.name : snapshotName;
		const glyph = CONTEXT_GLYPHS[type] ?? null;
		const specialPicture = SPECIAL_CHAT_PICTURES[entity?.special ?? ''] ?? null;
		const mark = glyph === null ? {
			avatarOptions: buildAvatarOptions(ROW_AVATAR_SIZE, name, {
				color: entity?.color,
				avatar: specialPicture ?? entity?.avatar
			}),
			avatarType: specialPicture === null ? null : 'square'
		} : {
			glyph
		};
		const row = createRow('context', loc('DISK_AUDIT_LOG_CARD_FIELD_CONTEXT'), name, mark);
		return row === null ? null : {
			...row,
			caption: getContextLabel(type, card.context.entityId)
		};
	}
	const CHANNEL_ICONS = {
		web: ui_iconSet_api_vue.Outline.BROWSER,
		mobile: ui_iconSet_api_vue.Outline.MOBILE,
		desktop: ui_iconSet_api_vue.Outline.SCREEN,
		api: ui_iconSet_api_vue.Outline.WEBHOOK,
		bizproc: ui_iconSet_api_vue.Outline.BUSINESS_PROCESS
	};
	const HIDDEN_CHANNELS = new Set(['system']);
	function buildChannelRow(card) {
		if (HIDDEN_CHANNELS.has(card.channel)) {
			return null;
		}
		return {
			id: 'channel',
			label: loc('DISK_AUDIT_LOG_CARD_FIELD_CHANNEL'),
			value: localizeValue(card.channel),
			icon: CHANNEL_ICONS[card.channel] ?? ui_iconSet_api_vue.Outline.BROWSER,
			tag: true,
			caption: main_core.Type.isStringFilled(card.ip) ? loc('DISK_AUDIT_LOG_CARD_CHANNEL_IP').replace('#IP#', () => card.ip) : null
		};
	}
	function buildAvatarOptions(size, title, {
		color,
		avatar
	}) {
		return {
			size,
			title,
			...(main_core.Type.isStringFilled(color) ? {
				baseColor: color
			} : {}),
			...(main_core.Type.isStringFilled(avatar) ? {
				picPath: avatar
			} : {})
		};
	}
	function getInitiatorName(card) {
		const name = card.initiator.name;
		return name === '' || card.initiator.type === 'system' ? localizeValue(card.initiator.type) : name;
	}
	function getTargetDisplayName(card) {
		return NAMELESS_TARGETS.has(card.target.type) ? localizeValue(card.target.type) : card.target.name;
	}
	function getTargetTypeLabel(card) {
		const key = NAMELESS_TARGET_TYPE_KEYS[card.target.type];
		return key ? loc(key) : localizeValue(card.target.type);
	}
	function separateWhereFrom(first, second) {
		const [leading, ...rest] = second.filter(row => row !== null);
		return leading === undefined ? first : [...first, {
			...leading,
			separated: true
		}, ...rest];
	}
	function buildSections(card) {
		return [createSection('summary', '', '', separateWhereFrom([createRow('date', loc('DISK_AUDIT_LOG_CARD_FIELD_DATE'), formatDateTime(card.occurredAt, {
			withSeconds: true
		}), {
			icon: ui_iconSet_api_vue.Outline.CALENDAR_WITH_SLOTS
		}), createRow('initiator', loc('DISK_AUDIT_LOG_CARD_FIELD_INITIATOR'), getInitiatorName(card), {
			avatar: card.initiator.avatar ?? null,
			person: PERSON_INITIATORS.has(card.initiator.type),
			machine: MACHINE_INITIATORS[card.initiator.type] ?? null,
			profileId: getProfileId(card)
		}), createRow('storage', loc('DISK_AUDIT_LOG_CARD_FIELD_STORAGE'), getStorageName(card), {
			mark: buildStorageMark(card)
		})], [buildContextRow(card), buildChannelRow(card)])), createSection('object', getTargetDisplayName(card), '', [], {
			persistent: true,
			meta: buildObjectMeta(card),
			path: buildPath(card)
		}), createSection('details', loc('DISK_AUDIT_LOG_CARD_SECTION_DETAILS'), ui_iconSet_api_vue.Outline.REFRESH, [], {
			detailGroups: buildDetailGroups(card)
		}), createSection('link-settings', loc('DISK_AUDIT_LOG_CARD_SECTION_LINK_SETTINGS'), ui_iconSet_api_vue.Outline.LINK, buildLinkSettingRows(card))].filter(section => section !== null);
	}
	const AuditCardPathText = ui_vue3.defineComponent({
		name: 'DiskAuditEventCardPathText',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			segments: {
				type: Array,
				required: true
			}
		},
		computed: {
			arrowIcon() {
				return ui_iconSet_api_vue.Outline.CHEVRON_RIGHT_S;
			}
		},
		template: `
		<span class="disk-audit-log-event-card__place">
			<template v-for="(segment, index) in segments" :key="index">
				<template v-if="index > 0">
					<BIcon
						class="disk-audit-log-event-card__place-arrow"
						:name="arrowIcon"
						:size="16"
						color="var(--ui-color-base-3)"
						aria-hidden="true"
					/>
					<span class="disk-audit-log-event-card__assistive">/</span>
				</template>
				<span class="disk-audit-log-event-card__place-segment">{{ segment }}</span>
			</template>
		</span>
	`
	});
	const AuditCardRowValue = ui_vue3.defineComponent({
		name: 'DiskAuditEventCardRowValue',
		components: {
			AuditCardPathText,
			BIcon: ui_iconSet_api_vue.BIcon,
			Text3Xs: ui_system_typography_vue.Text3Xs,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			UiAvatar: ui_vue3_components_avatar.Avatar
		},
		props: {
			row: {
				type: Object,
				required: true
			}
		},
		computed: {
			machineIcon() {
				return MACHINE_INITIATOR_ICONS[this.row.machine ?? ''] ?? '';
			},
			avatarOptions() {
				return buildAvatarOptions(ROW_AVATAR_SIZE, this.row.value, {
					avatar: this.row.avatar
				});
			},
			hasPrevious() {
				return main_core.Type.isStringFilled(this.row.previous);
			},
			changeArrowIcon() {
				return ui_iconSet_api_vue.Outline.ARROW_RIGHT_S;
			}
		},
		methods: {
			glyphColor(tone) {
				return GLYPH_COLORS[tone ?? ''] ?? null;
			}
		},
		template: `
		<div
			class="disk-audit-log-event-card__row-content"
			:class="{ '--person': row.profileId }"
			:bx-tooltip-user-id="row.profileId"
			:bx-tooltip-context="row.profileId ? 'b24' : null"
		>
			<span
				v-if="row.machine"
				class="disk-audit-log-event-card__row-machine"
				:class="'--' + row.machine"
				aria-hidden="true"
			>
				<BIcon :name="machineIcon" :size="14" :color="glyphColor(row.machine)"/>
			</span>
			<span
				v-else-if="row.glyph"
				class="disk-audit-log-event-card__row-machine"
				:class="'--tone-' + row.glyph.tone"
				aria-hidden="true"
			>
				<BIcon :name="row.glyph.icon" :size="14" :color="glyphColor(row.glyph.tone)"/>
			</span>
			<UiAvatar
				v-else-if="row.person || row.avatarOptions"
				class="disk-audit-log-event-card__row-avatar"
				:type="row.avatarType ?? 'round'"
				:options="row.avatarOptions ?? avatarOptions"
				aria-hidden="true"
			/>
			<span
				v-else-if="row.mark"
				class="disk-audit-log-event-card__mark"
				:class="'--tint-' + row.mark.tint"
				aria-hidden="true"
			><Text3Xs class="disk-audit-log-event-card__mark-initials" accent>{{ row.mark.initials }}</Text3Xs></span>
			<BIcon
				v-else-if="row.icon && !row.tag"
				class="disk-audit-log-event-card__row-icon"
				:name="row.icon"
				:size="24"
				color="var(--ui-color-accent-main-primary)"
				aria-hidden="true"
			/>
			<span v-if="row.tag" class="disk-audit-log-event-card__tag-line">
				<span class="disk-audit-log-event-card__tag">
					<BIcon
						:name="row.icon"
						:size="16"
						color="var(--ui-color-design-tinted-content-icon)"
						aria-hidden="true"
					/>
					<TextSm class="disk-audit-log-event-card__tag-text">{{ row.value }}</TextSm>
				</span>
				<TextSm v-if="row.caption" class="disk-audit-log-event-card__row-caption">{{ row.caption }}</TextSm>
			</span>
			<span
				v-else-if="hasPrevious"
				class="disk-audit-log-event-card__row-change"
				:class="{ '--stacked': row.stacked }"
			>
				<span class="disk-audit-log-event-card__assistive">{{ loc('DISK_AUDIT_LOG_CARD_DETAIL_BEFORE') }}:</span>
				<TextMd class="disk-audit-log-event-card__row-previous">
					<AuditCardPathText v-if="row.previousPath" :segments="row.previousPath"/>
					<template v-else>{{ row.previous }}</template>
				</TextMd>
				<span class="disk-audit-log-event-card__row-next">
					<BIcon
						class="disk-audit-log-event-card__change-arrow"
						:name="changeArrowIcon"
						:size="16"
						color="var(--ui-color-base-3)"
						aria-hidden="true"
					/>
					<span class="disk-audit-log-event-card__assistive">{{ loc('DISK_AUDIT_LOG_CARD_DETAIL_AFTER') }}:</span>
					<TextMd class="disk-audit-log-event-card__row-text">
						<AuditCardPathText v-if="row.valuePath" :segments="row.valuePath"/>
						<template v-else>{{ row.value }}</template>
					</TextMd>
				</span>
			</span>
			<span v-else-if="row.caption" class="disk-audit-log-event-card__row-text-block">
				<TextMd class="disk-audit-log-event-card__row-text">
					<AuditCardPathText v-if="row.valuePath" :segments="row.valuePath"/>
					<template v-else>{{ row.value }}</template>
				</TextMd>
				<TextSm class="disk-audit-log-event-card__row-caption">{{ row.caption }}</TextSm>
			</span>
			<TextMd v-else class="disk-audit-log-event-card__row-text">
				<AuditCardPathText v-if="row.valuePath" :segments="row.valuePath"/>
				<template v-else>{{ row.value }}</template>
			</TextMd>
		</div>
	`
	});
	const AuditEventCardComponent = ui_vue3.defineComponent({
		name: 'DiskAuditEventCard',
		components: {
			AuditCardRowValue,
			BIcon: ui_iconSet_api_vue.BIcon,
			BLine: ui_system_skeleton_vue.BLine,
			HeadlineLg: ui_system_typography_vue.HeadlineLg,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextLg: ui_system_typography_vue.TextLg,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			UiAvatar: ui_vue3_components_avatar.Avatar,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			result: {
				type: Object,
				default: null
			}
		},
		emits: ['retry'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				LOADING_SECTION_ROWS,
				FOLDER_ICON_CLASS,
				OBJECT_ICON_SIZE,
				Outline: ui_iconSet_api_vue.Outline,
				PATH_ICON_SIZE
			};
		},
		computed: {
			card() {
				return this.result?.state === 'ok' ? this.result.card : null;
			},
			sections() {
				return this.card === null ? [] : buildSections(this.card);
			},
			state() {
				return this.result?.state ?? 'loading';
			},
			stateIllustration() {
				return CARD_STATE_ILLUSTRATIONS[this.state] ?? ui_system_illustration_vue.IllustrationName.WARNING_GENERIC;
			},
			stateTitle() {
				return loc(`DISK_AUDIT_LOG_CARD_STATE_${this.state.toUpperCase()}_TITLE`);
			},
			stateDescription() {
				return loc(`DISK_AUDIT_LOG_CARD_STATE_${this.state.toUpperCase()}_DESCRIPTION`);
			},
			serviceTargetIcon() {
				return this.card === null ? null : getServiceTargetIcon(this.card);
			},
			objectTypeLabel() {
				return this.card === null ? '' : getTargetTypeLabel(this.card);
			},
			objectIconClass() {
				return this.card === null ? '' : getIconSetClass(getObjectIconClass(this.card));
			},
			eventTitle() {
				return this.card === null ? '' : getEventTitle(this.card);
			},
			eventMeta() {
				return this.card === null ? '' : `${loc('DISK_AUDIT_LOG_CARD_FIELD_ID')}: ${this.card.id}`;
			}
		},
		mounted() {
			this.nameCopyAction();
		},
		updated() {
			this.nameCopyAction();
		},
		methods: {
			nameCopyAction() {
				const actions = [[COPY_PATH_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_COPY_PATH_HINT'], [COPY_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_COPY_ID_HINT'], [COPY_EVENT_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_COPY_EVENT_ID_HINT']];
				for (const [selector, labelKey] of actions) {
					const button = this.$el?.querySelector?.(selector);
					const text = selector === COPY_PATH_BUTTON_SELECTOR ? '' : button?.textContent?.trim() ?? '';
					button?.setAttribute('aria-label', text === '' ? loc(labelKey) : `${text}, ${loc(labelKey)}`);
					button?.setAttribute('title', loc(labelKey));
				}
			},
			handleCopyPath(path) {
				this.copyText(path.join(' / '), COPY_PATH_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_PATH_COPIED', 'DISK_AUDIT_LOG_CARD_PATH_COPY_FAILED');
			},
			handleCopyEventId() {
				this.copyText(String(this.card?.id ?? ''), COPY_EVENT_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_EVENT_ID_COPIED', 'DISK_AUDIT_LOG_EVENT_ID_COPY_FAILED');
			},
			handleCopyId() {
				this.copyText(String(this.card?.target.id ?? ''), COPY_ID_BUTTON_SELECTOR, 'DISK_AUDIT_LOG_CARD_ID_COPIED', 'DISK_AUDIT_LOG_CARD_ID_COPY_FAILED');
			},
			copyText(text, buttonSelector, copiedKey, failedKey) {
				const button = this.$el?.querySelector?.(buttonSelector) ?? null;
				const ownerWindow = button?.ownerDocument?.defaultView ?? window;
				const showResult = copied => {
					showCopyBalloon(ownerWindow, button, loc(copied ? copiedKey : failedKey));
				};
				if (ownerWindow.BX?.clipboard?.copy?.(text) === true) {
					showResult(true);
					return;
				}
				const systemClipboard = ownerWindow.navigator.clipboard;
				if (!systemClipboard) {
					showResult(false);
					return;
				}
				systemClipboard.writeText(text).then(() => showResult(true)).catch(() => showResult(false));
			},
			handleRetry() {
				this.$emit('retry');
			},
			localizeValue
		},
		template: `
		<div
			class="disk-audit-log-event-card --ui-context-content-light"
			:class="{ '--state': !card && state !== 'loading' }"
			:data-state="state"
			:data-testid="'disk-audit-log-event-card'"
			:role="card ? 'region' : (state === 'temporary_error' ? 'alert' : 'status')"
			:aria-busy="state === 'loading' ? 'true' : 'false'"
			:aria-label="state === 'loading' ? loc('DISK_AUDIT_LOG_CARD_LOADING') : null"
			:aria-labelledby="card ? 'disk-audit-log-event-card-title' : null"
			aria-atomic="true"
			:aria-live="card ? 'off' : (state === 'temporary_error' ? 'assertive' : 'polite')"
			tabindex="-1"
		>
			<template v-if="state === 'loading'">
				<header class="disk-audit-log-event-card__header --skeleton" aria-hidden="true">
					<div class="disk-audit-log-event-card__title">
						<BLine :width="240" :height="24" :radius="8"/>
					</div>
					<BLine :width="110" :height="12"/>
				</header>
				<div class="disk-audit-log-event-card__content" aria-hidden="true">
					<section
						v-for="(rowCount, sectionIndex) in LOADING_SECTION_ROWS"
						:key="sectionIndex"
						class="disk-audit-log-event-card__section"
					>
						<dl class="disk-audit-log-event-card__rows">
							<div v-for="rowIndex in rowCount" :key="rowIndex" class="disk-audit-log-event-card__row --skeleton">
								<dt class="disk-audit-log-event-card__row-label"><BLine :width="96" :height="12"/></dt>
								<dd class="disk-audit-log-event-card__row-value"><BLine :width="180" :height="12"/></dd>
							</div>
						</dl>
					</section>
				</div>
			</template>
			<template v-else-if="card">
				<header class="disk-audit-log-event-card__header">
					<div class="disk-audit-log-event-card__title">
						<HeadlineLg
							id="disk-audit-log-event-card-title"
							tag="h1"
							wrap="break-words"
						>
							{{ eventTitle }}
						</HeadlineLg>
					</div>
					<div class="disk-audit-log-event-card__event-id">
						<UiButton
							:dataset="{ testid: 'disk-audit-log-event-card-copy-event-id' }"
							:text="eventMeta"
							:left-icon="Outline.COPY"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.PLAIN_NO_ACCENT"
							no-caps
							@click="handleCopyEventId"
						/>
					</div>
				</header>
				<div class="disk-audit-log-event-card__content">
					<section
						v-for="(section, sectionIndex) in sections"
						:key="section.id"
						class="disk-audit-log-event-card__section"
						:class="{ '--marked': section.id === 'object' }"
						:role="section.title ? 'region' : null"
						:aria-labelledby="section.title ? 'disk-audit-log-event-card-section-' + sectionIndex : null"
					>
						<div v-if="section.title" class="disk-audit-log-event-card__section-header">
							<template v-if="section.id === 'object'">
								<BIcon
									v-if="serviceTargetIcon"
									:name="serviceTargetIcon"
									:size="OBJECT_ICON_SIZE"
									color="var(--ui-color-design-plain-content-icon)"
									role="img"
									:aria-label="objectTypeLabel"
								/>
								<span
									v-else
									class="disk-audit-log-event-card__object-icon ui-icon-set"
									:class="objectIconClass"
									role="img"
									:aria-label="objectTypeLabel"
								></span>
							</template>
							<BIcon
								v-if="section.icon"
								:name="section.icon"
								:size="24"
								color="var(--ui-color-accent-main-primary)"
								aria-hidden="true"
							/>
							<HeadlineSm
								class="disk-audit-log-event-card__section-title"
								:id="'disk-audit-log-event-card-section-' + sectionIndex"
								tag="h2"
							>
								{{ section.title }}
							</HeadlineSm>
						</div>
						<div
							v-for="group in section.detailGroups"
							:key="group.id"
							class="disk-audit-log-event-card__detail-group"
						>
							<TextLg
								v-if="group.title !== ''"
								class="disk-audit-log-event-card__detail-title"
								tag="h3"
								accent
								wrap="break-words"
							>
								{{ group.title }}
							</TextLg>
							<TextSm v-if="group.note" class="disk-audit-log-event-card__detail-note">{{ group.note }}</TextSm>
							<ul v-if="group.items" class="disk-audit-log-event-card__change-list">
								<li
									v-for="item in group.items"
									:key="item.id"
									class="disk-audit-log-event-card__change-item"
								>
									<BIcon :name="item.icon" :size="20" :color="item.color" aria-hidden="true"/>
									<TextMd>{{ item.text }}</TextMd>
								</li>
							</ul>
							<dl v-if="group.rows.length > 0" class="disk-audit-log-event-card__rows">
								<div
									v-for="row in group.rows"
									:key="row.id"
									class="disk-audit-log-event-card__row"
								>
									<TextSm tag="dt" class="disk-audit-log-event-card__row-label">{{ row.label }}</TextSm>
									<dd class="disk-audit-log-event-card__row-value">
										<AuditCardRowValue :row="row"/>
									</dd>
								</div>
							</dl>
						</div>
						<div v-if="section.meta" class="disk-audit-log-event-card__meta">
							<UiButton
								:dataset="{ testid: 'disk-audit-log-event-card-copy-id' }"
								:text="section.meta"
								:left-icon="Outline.COPY"
								:size="ButtonSize.SMALL"
								:style="AirButtonStyle.PLAIN_NO_ACCENT"
								no-caps
								@click="handleCopyId"
							/>
						</div>
						<div v-if="section.path.length > 0" class="disk-audit-log-event-card__path">
							<div class="disk-audit-log-event-card__path-header">
								<HeadlineXs :id="'disk-audit-log-event-card-path-title-' + card.id" tag="h3">
									{{ loc('DISK_AUDIT_LOG_CARD_FIELD_PATH') }}
								</HeadlineXs>
								<div class="disk-audit-log-event-card__path-copy">
									<UiButton
										:dataset="{ testid: 'disk-audit-log-event-card-copy-path' }"
										:text="loc('DISK_AUDIT_LOG_CARD_COPY_PATH')"
										:left-icon="Outline.COPY"
										:size="ButtonSize.SMALL"
										:style="AirButtonStyle.PLAIN_NO_ACCENT"
										@click="handleCopyPath(section.path)"
									/>
								</div>
							</div>
							<ol
								class="disk-audit-log-event-card__path-tree"
								:aria-labelledby="'disk-audit-log-event-card-path-title-' + card.id"
							>
								<li
									v-for="(segment, segmentIndex) in section.path"
									:key="segmentIndex"
									class="disk-audit-log-event-card__path-level"
									:style="{ '--disk-audit-log-path-level': segmentIndex }"
								>
									<BIcon
										v-if="segmentIndex === section.path.length - 1 && serviceTargetIcon"
										class="disk-audit-log-event-card__path-icon"
										:name="serviceTargetIcon"
										:size="PATH_ICON_SIZE"
										color="var(--ui-color-design-plain-content-icon)"
										aria-hidden="true"
									/>
									<span
										v-else
										class="disk-audit-log-event-card__path-icon ui-icon-set"
										:class="segmentIndex === section.path.length - 1 ? objectIconClass : FOLDER_ICON_CLASS"
										aria-hidden="true"
									></span>
									<TextSm class="disk-audit-log-event-card__path-name" wrap="break-words">{{ segment }}</TextSm>
								</li>
							</ol>
						</div>
						<dl v-if="section.rows.length > 0" class="disk-audit-log-event-card__rows">
							<div
								v-for="row in section.rows"
								:key="row.id"
								class="disk-audit-log-event-card__row"
								:class="{ '--separated': row.separated }"
							>
								<TextSm tag="dt" class="disk-audit-log-event-card__row-label">{{ row.label }}</TextSm>
								<dd class="disk-audit-log-event-card__row-value">
									<AuditCardRowValue :row="row"/>
								</dd>
							</div>
						</dl>
					</section>
				</div>
			</template>
			<div v-else class="disk-audit-log-event-card__state">
				<UiIllustration
					class="disk-audit-log-event-card__state-illustration"
					:name="stateIllustration"
					:size="112"
				/>
				<HeadlineMd align="center">{{ stateTitle }}</HeadlineMd>
				<TextMd class="disk-audit-log-event-card__state-description" align="center">
					{{ stateDescription }}
				</TextMd>
				<div v-if="state === 'temporary_error'" class="disk-audit-log-event-card__state-action">
					<UiButton
						:dataset="{ testid: 'disk-audit-log-event-card-retry' }"
						:text="loc('DISK_AUDIT_LOG_CARD_RETRY')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.FILLED"
						@click="handleRetry"
					/>
				</div>
			</div>
		</div>
	`
	});
	class AuditEventCardView {
		#container;
		#vueApplication = null;
		#disposed = false;
		constructor() {
			this.#container = document.createElement('div');
			this.#container.className = 'disk-audit-log-event-card-view';
			this.showLoading();
		}
		getContainer() {
			return this.#container;
		}
		focus() {
			this.#container.querySelector('[data-testid="disk-audit-log-event-card"]')?.focus();
		}
		showLoading() {
			this.#render(null, () => {});
		}
		showResult(result, onRetry) {
			this.#render(result, onRetry);
		}
		dispose() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#vueApplication?.unmount();
			this.#vueApplication = null;
			main_core.Dom.clean(this.#container);
		}
		#render(result, onRetry) {
			if (this.#disposed) {
				return;
			}
			const hadFocus = this.#container.contains(this.#container.ownerDocument.activeElement);
			this.#vueApplication?.unmount();
			main_core.Dom.clean(this.#container);
			this.#vueApplication = ui_vue3.BitrixVue.createApp(AuditEventCardComponent, {
				result,
				onRetry
			});
			this.#vueApplication.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#vueApplication.mount(this.#container);
			if (hadFocus) {
				this.focus();
			}
		}
	}

	const AUDIT_RETENTION_PERIODS = Object.freeze(['P1M', 'P3M', 'P6M', 'P1Y', 'P2Y', 'P3Y']);
	const auditRetentionPeriods = new Set(AUDIT_RETENTION_PERIODS);
	const auditStates = new Set(['ok', 'empty', 'disabled', 'license_unavailable', 'access_denied', 'temporary_error']);
	function getDto$1(value, field) {
		if (!main_core.Type.isPlainObject(value)) {
			throw new TypeError(`Invalid audit DTO field: ${field}.`);
		}
		return value;
	}
	function getString$1(value, field) {
		if (!main_core.Type.isString(value)) {
			throw new TypeError(`Invalid audit DTO field: ${field}.`);
		}
		return value;
	}
	function getNullableString$1(value, field) {
		if (main_core.Type.isNil(value)) {
			return null;
		}
		return getString$1(value, field);
	}
	function getInteger$1(value, field, minimum) {
		if (!main_core.Type.isInteger(value) || value < minimum) {
			throw new TypeError(`Invalid audit DTO field: ${field}.`);
		}
		return value;
	}
	function getNullableInteger$1(value, field) {
		if (main_core.Type.isNil(value)) {
			return null;
		}
		return getInteger$1(value, field, 1);
	}
	function getBoolean(value, field) {
		if (!main_core.Type.isBoolean(value)) {
			throw new TypeError(`Invalid audit DTO field: ${field}.`);
		}
		return value;
	}
	function getStringArray(value, field) {
		if (!main_core.Type.isArray(value) || value.some(item => !main_core.Type.isStringFilled(item))) {
			throw new TypeError(`Invalid audit DTO field: ${field}.`);
		}
		return [...value];
	}
	function getAuditState(value, field) {
		if (!main_core.Type.isStringFilled(value) || !auditStates.has(value)) {
			throw new TypeError(`Invalid audit DTO field: ${field}.`);
		}
		return value;
	}
	function getAuditRetentionPeriod(value) {
		if (!main_core.Type.isStringFilled(value) || !auditRetentionPeriods.has(value)) {
			throw new TypeError('Invalid audit DTO field: retentionPeriod.');
		}
		return value;
	}
	function mapInitiator$1(value) {
		const dto = getDto$1(value, 'initiator');
		return {
			type: getString$1(dto.type, 'initiator.type'),
			id: getString$1(dto.id, 'initiator.id'),
			name: getString$1(dto.name, 'initiator.name')
		};
	}
	function mapContext$1(value) {
		const dto = getDto$1(value, 'context');
		return {
			type: getString$1(dto.type, 'context.type'),
			entityType: getNullableString$1(dto.entityType, 'context.entityType'),
			entityId: getNullableString$1(dto.entityId, 'context.entityId'),
			entityName: getNullableString$1(dto.entityName, 'context.entityName')
		};
	}
	function mapTarget$1(value) {
		const dto = getDto$1(value, 'target');
		return {
			type: getString$1(dto.type, 'target.type'),
			id: getString$1(dto.id, 'target.id'),
			name: getString$1(dto.name, 'target.name')
		};
	}
	function mapStorage$1(value) {
		const dto = getDto$1(value, 'storage');
		return {
			id: getNullableInteger$1(dto.id, 'storage.id'),
			name: getNullableString$1(dto.name, 'storage.name')
		};
	}
	function mapAuditListItemDto(value) {
		const dto = getDto$1(value, 'item');
		const occurredAt = getString$1(dto.occurredAt, 'occurredAt');
		if (!main_core.Type.isNumber(Date.parse(occurredAt))) {
			throw new TypeError('Invalid audit DTO field: occurredAt.');
		}
		return {
			id: getInteger$1(dto.id, 'id', 1),
			eventCode: getString$1(dto.eventCode, 'eventCode'),
			occurredAt,
			initiator: mapInitiator$1(dto.initiator),
			channel: getString$1(dto.channel, 'channel'),
			context: mapContext$1(dto.context),
			target: mapTarget$1(dto.target),
			result: getString$1(dto.result, 'result'),
			storage: mapStorage$1(dto.storage)
		};
	}
	function mapAuditPageDto(value) {
		const dto = getDto$1(value, 'page');
		const state = getAuditState(dto.state, 'state');
		if (!main_core.Type.isArray(dto.items) || !main_core.Type.isBoolean(dto.hasNext)) {
			throw new TypeError('Invalid audit page DTO.');
		}
		const page = getInteger$1(dto.page, 'page', 1);
		const pageSize = getInteger$1(dto.pageSize, 'pageSize', 1);
		const total = getInteger$1(dto.total, 'total', 0);
		if (dto.hasNext !== page * pageSize < total) {
			throw new TypeError('Invalid audit page metadata.');
		}
		return {
			state,
			items: dto.items.map(item => mapAuditListItemDto(item)),
			page,
			pageSize,
			total,
			hasNext: dto.hasNext
		};
	}
	function mapAuditFilterOptionsDto(value) {
		const dto = getDto$1(value, 'filterOptions');
		return {
			state: getAuditState(dto.state, 'state'),
			eventCode: getStringArray(dto.eventCode, 'eventCode'),
			targetType: getStringArray(dto.targetType, 'targetType'),
			channel: getStringArray(dto.channel, 'channel'),
			result: getStringArray(dto.result, 'result'),
			initiatorType: getStringArray(dto.initiatorType, 'initiatorType')
		};
	}
	function mapAuditSettingsDto(value) {
		const dto = getDto$1(value, 'settings');
		return {
			enabled: getBoolean(dto.enabled, 'enabled'),
			retentionPeriod: getAuditRetentionPeriod(dto.retentionPeriod),
			wasEverEnabled: getBoolean(dto.wasEverEnabled, 'wasEverEnabled'),
			canCollect: getBoolean(dto.canCollect, 'canCollect'),
			canView: getBoolean(dto.canView, 'canView'),
			canEditSettings: getBoolean(dto.canEditSettings, 'canEditSettings'),
			licenseAvailable: getBoolean(dto.licenseAvailable, 'licenseAvailable'),
			blockedReason: getNullableString$1(dto.blockedReason, 'blockedReason')
		};
	}

	const RETENTION_PERIOD_MONTHS = Object.freeze({
		P1M: 1,
		P3M: 3,
		P6M: 6,
		P1Y: 12,
		P2Y: 24,
		P3Y: 36
	});
	function isTerminalUpdateState(state) {
		return state === 'access_denied' || state === 'license_unavailable';
	}
	function getRetentionChangeDirection(settings, selectedRetentionPeriod) {
		if (settings === null || selectedRetentionPeriod === null) {
			return 'invalid';
		}
		if (selectedRetentionPeriod === settings.retentionPeriod) {
			return 'current';
		}
		return AUDIT_RETENTION_PERIODS.indexOf(selectedRetentionPeriod) > AUDIT_RETENTION_PERIODS.indexOf(settings.retentionPeriod) ? 'increase' : 'decrease';
	}
	function makeDialogButton(textKey, style, onclick) {
		return new ui_buttons.Button({
			text: main_core.Loc.getMessage(textKey) ?? '',
			size: ui_vue3_components_button.ButtonSize.LARGE,
			style,
			useAirDesign: true,
			onclick
		});
	}
	const RetentionSettingsDialogComponent = ui_vue3.defineComponent({
		name: 'DiskAuditRetentionSettingsDialog',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			BLine: ui_system_skeleton_vue.BLine,
			Chip: ui_system_chip_vue.Chip,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			model: {
				type: Object,
				required: true
			}
		},
		emits: ['cancel', 'retry', 'save', 'select'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ChipSize: ui_system_chip_vue.ChipSize,
				IllustrationName: ui_system_illustration_vue.IllustrationName,
				Outline: ui_iconSet_api_vue.Outline,
				periods: AUDIT_RETENTION_PERIODS
			};
		},
		computed: {
			settings() {
				return this.model.settings;
			},
			controlsDisabled() {
				return this.model.state !== 'ready' || this.model.saving || isTerminalUpdateState(this.model.errorState) || this.settings?.licenseAvailable !== true || this.settings?.canEditSettings !== true;
			},
			isUnchanged() {
				return this.model.selectedRetentionPeriod === this.settings?.retentionPeriod;
			},
			retentionChangeDirection() {
				return getRetentionChangeDirection(this.settings, this.model.selectedRetentionPeriod);
			},
			saveDisabled() {
				return this.controlsDisabled || this.isUnchanged || this.model.selectedRetentionPeriod === null;
			},
			showDecreaseWarning() {
				return this.retentionChangeDirection === 'decrease';
			},
			saveButtonTextKey() {
				return this.showDecreaseWarning ? 'DISK_AUDIT_LOG_RETENTION_DIALOG_PROCEED' : 'DISK_AUDIT_LOG_RETENTION_DIALOG_SAVE';
			},
			summaryCaptionKey() {
				return this.isUnchanged ? 'DISK_AUDIT_LOG_RETENTION_DIALOG_CURRENT' : 'DISK_AUDIT_LOG_RETENTION_DIALOG_CHANGE';
			},
			decreaseTitle() {
				const period = this.model.selectedRetentionPeriod;
				if (period === null) {
					return '';
				}
				const cutoff = new Date();
				cutoff.setMonth(cutoff.getMonth() - RETENTION_PERIOD_MONTHS[period]);
				const date = main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT'), Math.floor(cutoff.getTime() / 1000));
				return main_core.Loc.getMessage('DISK_AUDIT_LOG_RETENTION_DIALOG_DECREASE_DATE_TITLE', {
					'#DATE#': date
				}) ?? '';
			},
			saveButtonStyle() {
				return this.showDecreaseWarning ? ui_vue3_components_button.AirButtonStyle.FILLED_ALERT : ui_vue3_components_button.AirButtonStyle.FILLED;
			},
			statusMessageKey() {
				if (this.model.errorState !== null) {
					return `DISK_AUDIT_LOG_SETTINGS_ERROR_${this.model.errorState.toUpperCase()}`;
				}
				if (this.settings?.licenseAvailable === false) {
					return 'DISK_AUDIT_LOG_SETTINGS_ERROR_LICENSE_UNAVAILABLE';
				}
				if (this.settings?.canEditSettings === false) {
					return 'DISK_AUDIT_LOG_SETTINGS_ERROR_ACCESS_DENIED';
				}
				return null;
			}
		},
		methods: {
			periodLabel(period) {
				return main_core.Loc.getMessage(`DISK_AUDIT_LOG_RETENTION_${period}`) ?? period;
			},
			periodShortLabel(period) {
				return main_core.Loc.getMessage(`DISK_AUDIT_LOG_RETENTION_SHORT_${period}`) ?? period;
			},
			periodDesign(period) {
				if (period === this.model.selectedRetentionPeriod) {
					return ui_system_chip_vue.ChipDesign.Filled;
				}
				return this.controlsDisabled ? ui_system_chip_vue.ChipDesign.Disabled : ui_system_chip_vue.ChipDesign.OutlineAccent;
			},
			isTabStop(period) {
				return period === (this.model.selectedRetentionPeriod ?? AUDIT_RETENTION_PERIODS[0]);
			},
			handleSelect(period) {
				if (!this.controlsDisabled) {
					this.$emit('select', period);
				}
			},
			handleKeydown(event, period) {
				if (event.key === ' ') {
					event.preventDefault();
					this.handleSelect(period);
					return;
				}
				const periods = AUDIT_RETENTION_PERIODS;
				const index = periods.indexOf(period);
				const lastIndex = periods.length - 1;
				const targetIndex = {
					ArrowRight: index === lastIndex ? 0 : index + 1,
					ArrowDown: index === lastIndex ? 0 : index + 1,
					ArrowLeft: index === 0 ? lastIndex : index - 1,
					ArrowUp: index === 0 ? lastIndex : index - 1,
					Home: 0,
					End: lastIndex
				}[event.key];
				if (targetIndex === undefined) {
					return;
				}
				event.preventDefault();
				const target = periods[targetIndex];
				this.$el.querySelector(`[data-testid="${this.periodTestId(target)}"]`)?.focus();
				this.handleSelect(target);
			},
			periodTestId(period) {
				return `disk-audit-log-retention-dialog-period-${period.toLowerCase()}`;
			}
		},
		template: `
		<div
			class="disk-audit-log-retention-dialog"
			data-testid="disk-audit-log-retention-dialog"
			:data-state="model.state"
			:aria-busy="model.state === 'loading' || model.saving"
		>
			<div
				v-if="model.state === 'loading'"
				class="disk-audit-log-retention-dialog__skeleton"
				data-testid="disk-audit-log-retention-dialog-skeleton"
				role="status"
			>
				<span class="disk-audit-log-retention-dialog__visually-hidden">
					{{ loc('DISK_AUDIT_LOG_SETTINGS_LOADING') }}
				</span>
				<div class="disk-audit-log-retention-dialog__summary" aria-hidden="true">
					<div class="disk-audit-log-retention-dialog__summary-head">
						<div class="disk-audit-log-retention-dialog__summary-text">
							<BLine :width="96" :height="12"/>
							<BLine :width="140" :height="24"/>
						</div>
						<BLine :width="72" :height="72" :radius="16"/>
					</div>
					<div class="disk-audit-log-retention-dialog__period-list">
						<BLine v-for="period in periods" :key="period" :height="34" :radius="10"/>
					</div>
				</div>
				<div class="disk-audit-log-retention-dialog__note" aria-hidden="true">
					<BLine :width="20" :height="20" :radius="10"/>
					<BLine :width="320" :height="12"/>
				</div>
			</div>
			<Alert
				v-else-if="model.state === 'access_denied'"
				:design="AlertDesign.tintedAlert"
				aria-atomic="true"
				role="alert"
			>
				<HeadlineXs>{{ loc('DISK_AUDIT_LOG_SETTINGS_ACCESS_DENIED_TITLE') }}</HeadlineXs>
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_ACCESS_DENIED_DESCRIPTION') }}</TextSm>
			</Alert>
			<Alert
				v-else-if="model.state === 'license_unavailable'"
				:design="AlertDesign.tintedWarning"
				aria-atomic="true"
				role="status"
			>
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_ERROR_LICENSE_UNAVAILABLE') }}</TextSm>
			</Alert>
			<Alert
				v-else-if="model.state !== 'ready'"
				:design="AlertDesign.tintedAlert"
				aria-atomic="true"
				role="alert"
			>
				<HeadlineXs>{{ loc('DISK_AUDIT_LOG_SETTINGS_LOAD_ERROR_TITLE') }}</HeadlineXs>
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_LOAD_ERROR_DESCRIPTION') }}</TextSm>
				<UiButton
					v-if="model.state === 'temporary_error'"
					:text="loc('DISK_AUDIT_LOG_SETTINGS_RETRY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="$emit('retry')"
				/>
			</Alert>
			<Alert v-else-if="settings?.licenseAvailable === false"
				:design="AlertDesign.tintedWarning" role="status">
				<TextSm>{{ loc('DISK_AUDIT_LOG_SETTINGS_ERROR_LICENSE_UNAVAILABLE') }}</TextSm>
			</Alert>
			<template v-else-if="settings">
				<Alert
					v-if="statusMessageKey"
					:design="AlertDesign.tintedWarning"
					aria-atomic="true"
					aria-live="polite"
					role="status"
				>
					<TextSm>{{ loc(statusMessageKey) }}</TextSm>
				</Alert>
				<div class="disk-audit-log-retention-dialog__summary">
					<div class="disk-audit-log-retention-dialog__summary-head">
						<div class="disk-audit-log-retention-dialog__summary-text">
							<TextSm class="disk-audit-log-retention-dialog__summary-caption">
								{{ loc(summaryCaptionKey) }}
							</TextSm>
							<div class="disk-audit-log-retention-dialog__summary-value">
								<HeadlineMd class="disk-audit-log-retention-dialog__current-label">
									{{ periodLabel(settings.retentionPeriod) }}
								</HeadlineMd>
								<template v-if="!isUnchanged && model.selectedRetentionPeriod">
									<BIcon
										class="disk-audit-log-retention-dialog__summary-arrow"
										:name="Outline.ARROW_RIGHT_L"
										:size="24"
										aria-hidden="true"
									/>
									<HeadlineMd>{{ periodLabel(model.selectedRetentionPeriod) }}</HeadlineMd>
								</template>
							</div>
						</div>
						<div class="disk-audit-log-retention-dialog__summary-picture" aria-hidden="true"></div>
					</div>
					<div
						class="disk-audit-log-retention-dialog__period-list"
						:aria-label="loc('DISK_AUDIT_LOG_SETTINGS_RETENTION_ARIA_GROUP')"
						role="radiogroup"
					>
						<Chip
							v-for="period in periods"
							:key="period"
							class="disk-audit-log-retention-dialog__period"
							:text="periodShortLabel(period)"
							:design="periodDesign(period)"
							:size="ChipSize.Lg"
							:compact="false"
							role="radio"
							:aria-checked="period === model.selectedRetentionPeriod ? 'true' : 'false'"
							:aria-disabled="controlsDisabled ? 'true' : 'false'"
							:aria-label="loc('DISK_AUDIT_LOG_RETENTION_ARIA_' + period)"
							:tabindex="isTabStop(period) ? 0 : -1"
							:data-testid="periodTestId(period)"
							@click="handleSelect(period)"
							@keydown="handleKeydown($event, period)"
						/>
					</div>
				</div>
				<div
					v-if="showDecreaseWarning"
					class="disk-audit-log-retention-dialog__decrease-warning"
					data-testid="disk-audit-log-retention-dialog-decrease-warning"
					aria-atomic="true"
					:role="model.announceDecrease ? 'alert' : null"
				>
					<UiIllustration
						class="disk-audit-log-retention-dialog__notice-picture"
						:name="IllustrationName.WARNING_GENERIC"
						:size="56"
					/>
					<div class="disk-audit-log-retention-dialog__notice-text">
						<HeadlineXs>{{ decreaseTitle }}</HeadlineXs>
						<TextSm class="disk-audit-log-retention-dialog__notice-description">
							{{ loc('DISK_AUDIT_LOG_RETENTION_DIALOG_DECREASE_DESCRIPTION') }}
						</TextSm>
					</div>
				</div>
				<div class="disk-audit-log-retention-dialog__note">
					<BIcon
						class="disk-audit-log-retention-dialog__note-icon"
						:name="Outline.INFO_CIRCLE"
						:size="20"
						aria-hidden="true"
					/>
					<TextMd class="disk-audit-log-retention-dialog__note-text">
						{{ loc('DISK_AUDIT_LOG_RETENTION_DIALOG_AUTO_DELETE') }}
					</TextMd>
				</div>
			</template>
			<div class="disk-audit-log-retention-dialog__actions">
				<UiButton
					:dataset="{ testid: 'disk-audit-log-retention-dialog-cancel' }"
					:text="loc('DISK_AUDIT_LOG_RETENTION_DIALOG_CANCEL')"
					:disabled="model.saving"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.OUTLINE"
					@click="$emit('cancel')"
				/>
				<UiButton
					:dataset="{ testid: 'disk-audit-log-retention-dialog-save' }"
					:text="loc(saveButtonTextKey)"
					:disabled="saveDisabled"
					:loading="model.saving"
					:size="ButtonSize.LARGE"
					:style="saveButtonStyle"
					@click="$emit('save')"
				/>
			</div>
		</div>
	`
	});
	class RetentionSettingsDialogView {
		#container = document.createElement('div');
		#dialog = null;
		#loadSettings;
		#updateSettings;
		#callbacks;
		#application = null;
		#model = {
			state: 'loading',
			settings: null,
			selectedRetentionPeriod: null,
			saving: false,
			errorState: null,
			announceDecrease: false
		};
		#requestId = 0;
		#disposed = false;
		#confirmationDialog = null;
		#confirmationResolve = null;
		#heightAnimation = null;
		constructor(loadSettings, updateSettings, callbacks) {
			this.#loadSettings = loadSettings;
			this.#updateSettings = updateSettings;
			this.#callbacks = callbacks;
			this.#dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('DISK_AUDIT_LOG_RETENTION_DIALOG_TITLE') ?? '',
				content: this.#container,
				hasOverlay: true,
				background: ui_system_dialog.DialogBackground.default,
				events: {
					onShow: () => {},
					onAfterShow: () => this.#nameDialog(),
					onHide: () => {},
					onAfterHide: () => this.#dispose(false)
				}
			});
			this.#render();
			this.#dialog.show();
			void this.#load();
		}
		getContainer() {
			return this.#container;
		}
		close() {
			this.#dialog?.hide();
		}
		dispose() {
			this.#dispose(true);
		}
		#dispose(hideDialog) {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#requestId++;
			this.#heightAnimation?.cancel();
			this.#heightAnimation = null;
			this.#confirmationResolve?.(false);
			this.#confirmationResolve = null;
			this.#confirmationDialog?.hide();
			this.#confirmationDialog = null;
			this.#application?.unmount();
			this.#application = null;
			main_core.Dom.clean(this.#container);
			const dialog = this.#dialog;
			this.#dialog = null;
			if (hideDialog) {
				dialog?.hide();
			}
			this.#callbacks.onClose();
		}
		async #load() {
			const requestId = ++this.#requestId;
			this.#model = {
				state: 'loading',
				settings: null,
				selectedRetentionPeriod: null,
				saving: false,
				errorState: null,
				announceDecrease: false
			};
			this.#render();
			const result = await this.#loadSettings.execute();
			if (this.#disposed || requestId !== this.#requestId) {
				return;
			}
			this.#model = {
				state: result.state,
				settings: result.settings,
				selectedRetentionPeriod: result.settings?.retentionPeriod ?? null,
				saving: false,
				errorState: null,
				announceDecrease: false
			};
			this.#render();
			this.#moveFocusInside();
		}
		async #save() {
			const settings = this.#model.settings;
			const retentionPeriod = this.#model.selectedRetentionPeriod;
			if (this.#disposed || this.#model.state !== 'ready' || this.#model.saving || isTerminalUpdateState(this.#model.errorState) || settings?.licenseAvailable !== true || settings.canEditSettings !== true || !main_core.Type.isStringFilled(retentionPeriod) || retentionPeriod === settings.retentionPeriod || !AUDIT_RETENTION_PERIODS.includes(retentionPeriod)) {
				return;
			}
			const requestId = ++this.#requestId;
			this.#model = {
				...this.#model,
				saving: true,
				errorState: null,
				announceDecrease: false
			};
			this.#render();
			const confirmsRetentionDecrease = getRetentionChangeDirection(settings, retentionPeriod) === 'decrease';
			if (confirmsRetentionDecrease && !(await this.#confirmDecrease())) {
				if (!this.#disposed && requestId === this.#requestId) {
					this.#model = {
						...this.#model,
						saving: false,
						announceDecrease: false
					};
					this.#render();
					this.#moveFocusInside();
				}
				return;
			}
			if (this.#disposed || requestId !== this.#requestId) {
				return;
			}
			const result = await this.#updateSettings.execute({
				retentionPeriod,
				...(confirmsRetentionDecrease ? {
					confirmRetentionDecrease: true
				} : {})
			});
			if (this.#disposed || requestId !== this.#requestId) {
				return;
			}
			if (result.state === 'saved' && result.settings !== null) {
				const callbacks = this.#callbacks;
				this.close();
				callbacks.onSaved(result.settings);
				return;
			}
			this.#model = {
				...this.#model,
				saving: false,
				errorState: result.state,
				announceDecrease: false
			};
			this.#render();
			this.#moveFocusInside();
		}
		#confirmDecrease() {
			return new Promise(resolve => {
				let dialog = null;
				const finish = answer => {
					if (this.#confirmationResolve === resolve) {
						this.#confirmationResolve = null;
						this.#confirmationDialog = null;
						resolve(answer);
					}
				};
				const answer = confirmed => {
					finish(confirmed);
					dialog?.hide();
				};
				const content = ui_system_typography.Text.render(main_core.Loc.getMessage('DISK_AUDIT_LOG_RETENTION_CONFIRM_DESCRIPTION') ?? '', {
					size: 'md',
					tag: 'p',
					className: 'disk-audit-log-retention-confirmation__text'
				});
				const cancelButton = makeDialogButton('DISK_AUDIT_LOG_RETENTION_DIALOG_CANCEL', ui_vue3_components_button.AirButtonStyle.OUTLINE, () => answer(false));
				this.#confirmationResolve = resolve;
				dialog = new ui_system_dialog.Dialog({
					title: main_core.Loc.getMessage('DISK_AUDIT_LOG_RETENTION_CONFIRM_TITLE') ?? '',
					content,
					hasOverlay: true,
					background: ui_system_dialog.DialogBackground.default,
					leftButtons: [makeDialogButton('DISK_AUDIT_LOG_RETENTION_DIALOG_CONTINUE', ui_vue3_components_button.AirButtonStyle.FILLED_ALERT, () => answer(true)), cancelButton],
					events: {
						onShow: () => {},
						onAfterShow: () => {
							const popupContainer = content.closest('.popup-window');
							if (popupContainer) {
								main_core.Dom.attr(popupContainer, {
									'data-testid': 'disk-audit-log-retention-confirmation',
									'aria-label': main_core.Loc.getMessage('DISK_AUDIT_LOG_RETENTION_CONFIRM_TITLE')
								});
								cancelButton.getContainer()?.focus();
							}
						},
						onHide: () => finish(false),
						onAfterHide: () => {}
					}
				});
				this.#confirmationDialog = dialog;
				dialog.show();
			});
		}
		#render() {
			if (this.#disposed) {
				return;
			}
			const focusedTestId = this.#container.contains(document.activeElement) ? document.activeElement.dataset.testid : null;
			const previousHeight = this.#container.isConnected ? this.#container.offsetHeight : 0;
			this.#application?.unmount();
			this.#application = ui_vue3.BitrixVue.createApp(RetentionSettingsDialogComponent, {
				model: this.#model,
				onCancel: () => this.close(),
				onRetry: () => {
					void this.#load();
				},
				onSave: () => {
					void this.#save();
				},
				onSelect: retentionPeriod => {
					if (!this.#model.saving && AUDIT_RETENTION_PERIODS.includes(retentionPeriod)) {
						const wasDecrease = getRetentionChangeDirection(this.#model.settings, this.#model.selectedRetentionPeriod) === 'decrease';
						const isDecrease = getRetentionChangeDirection(this.#model.settings, retentionPeriod) === 'decrease';
						this.#model = {
							...this.#model,
							selectedRetentionPeriod: retentionPeriod,
							announceDecrease: isDecrease && !wasDecrease
						};
						this.#render();
					}
				}
			});
			this.#application.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#application.mount(this.#container);
			if (focusedTestId) {
				const target = this.#container.querySelector(`[data-testid="${focusedTestId}"]`);
				if (target && !target.matches(':disabled')) {
					target.focus();
				} else {
					this.#moveFocusInside();
				}
			}
			this.#animateHeight(previousHeight);
			this.#centerDialog();
		}
		#animateHeight(fromHeight) {
			this.#heightAnimation?.cancel();
			const toHeight = this.#container.offsetHeight;
			if (fromHeight === 0 || Math.abs(toHeight - fromHeight) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
				return;
			}
			main_core.Dom.style(this.#container, 'overflow', 'hidden');
			const animation = this.#container.animate([{
				height: `${fromHeight}px`
			}, {
				height: `${toHeight}px`
			}], {
				duration: 220,
				easing: 'cubic-bezier(0.2, 0, 0, 1)'
			});
			this.#heightAnimation = animation;
			const followDialog = () => {
				if (this.#heightAnimation === animation && animation.playState === 'running') {
					this.#centerDialog();
					requestAnimationFrame(followDialog);
				}
			};
			requestAnimationFrame(followDialog);
			const finish = () => {
				if (this.#heightAnimation === animation) {
					this.#heightAnimation = null;
					main_core.Dom.style(this.#container, 'overflow', null);
					this.#centerDialog();
				}
			};
			animation.onfinish = finish;
			animation.oncancel = finish;
		}
		#moveFocusInside() {
			if (this.#disposed) {
				return;
			}
			const target = this.#container.querySelector('[role="radio"][tabindex="0"]') ?? this.#container.querySelector('button:not(:disabled)');
			target?.focus();
		}
		#nameDialog() {
			const popupContainer = this.#container.closest('.popup-window');
			if (popupContainer) {
				main_core.Dom.attr(popupContainer, {
					'aria-label': main_core.Loc.getMessage('DISK_AUDIT_LOG_RETENTION_DIALOG_TITLE')
				});
			}
		}
		#centerDialog() {
			const popupId = this.#container.closest('.popup-window')?.id;
			if (main_core.Type.isStringFilled(popupId)) {
				main_popup.PopupManager.getPopupById(popupId)?.adjustPosition();
			}
		}
	}

	function collectErrorCodes$2(value) {
		if (!main_core.Type.isObjectLike(value)) {
			return [];
		}
		const source = value;
		if (main_core.Type.isArray(source.errors)) {
			return source.errors.map(error => main_core.Type.isObjectLike(error) ? error.code : null).filter(code => main_core.Type.isStringFilled(code));
		}
		return collectErrorCodes$2(source.response);
	}
	class LoadAuditSettings {
		#service;
		constructor(service) {
			this.#service = service;
		}
		async execute() {
			try {
				return {
					state: 'ready',
					settings: await this.#service.getSettings()
				};
			} catch (error) {
				const errorCodes = collectErrorCodes$2(error);
				let state = 'temporary_error';
				if (errorCodes.includes('ACCESS_DENIED')) {
					state = 'access_denied';
				} else if (errorCodes.includes('AUDIT_LICENSE_UNAVAILABLE')) {
					state = 'license_unavailable';
				}
				return {
					state,
					settings: null
				};
			}
		}
	}

	const ERROR_STATE_MAP$1 = Object.freeze({
		AUDIT_EVENT_NOT_FOUND: 'not_found',
		ACCESS_DENIED: 'access_denied',
		AUDIT_LICENSE_UNAVAILABLE: 'license_unavailable'
	});
	function getDto(value, field) {
		if (!main_core.Type.isPlainObject(value)) {
			throw new TypeError(`Invalid audit card field: ${field}.`);
		}
		return value;
	}
	function getString(value, field) {
		if (!main_core.Type.isString(value)) {
			throw new TypeError(`Invalid audit card field: ${field}.`);
		}
		return value;
	}
	function getNullableString(value, field) {
		return main_core.Type.isNil(value) ? null : getString(value, field);
	}
	function getInteger(value, field) {
		if (!main_core.Type.isInteger(value) || value < 1) {
			throw new TypeError(`Invalid audit card field: ${field}.`);
		}
		return value;
	}
	function getNullableInteger(value, field) {
		return main_core.Type.isNil(value) ? null : getInteger(value, field);
	}
	function mapInitiator(value) {
		const dto = getDto(value, 'initiator');
		return {
			type: getString(dto.type, 'initiator.type'),
			id: getString(dto.id, 'initiator.id'),
			name: getString(dto.name, 'initiator.name'),
			avatar: getNullableString(dto.avatar, 'initiator.avatar')
		};
	}
	function mapContext(value) {
		const dto = getDto(value, 'context');
		return {
			type: getString(dto.type, 'context.type'),
			entityType: getNullableString(dto.entityType, 'context.entityType'),
			entityId: getNullableString(dto.entityId, 'context.entityId'),
			entityName: getNullableString(dto.entityName, 'context.entityName')
		};
	}
	function mapTarget(value) {
		const dto = getDto(value, 'target');
		return {
			type: main_core.Type.isNil(dto.type) ? '' : getString(dto.type, 'target.type'),
			id: getString(dto.id, 'target.id'),
			name: getString(dto.name, 'target.name')
		};
	}
	function mapStorage(value) {
		const dto = getDto(value, 'storage');
		return {
			id: getNullableInteger(dto.id, 'storage.id'),
			name: getNullableString(dto.name, 'storage.name')
		};
	}
	function mapRights(value, field) {
		if (!main_core.Type.isArray(value)) {
			throw new TypeError(`Invalid audit card field: ${field}.`);
		}
		return value.map((right, index) => {
			const rowField = `${field}.${index}`;
			const dto = getDto(right, rowField);
			if (Object.keys(dto).length !== 4 || !main_core.Type.isBoolean(dto.negative)) {
				throw new TypeError(`Invalid audit card field: ${rowField}.`);
			}
			return {
				domain: getString(dto.domain, `${rowField}.domain`),
				taskId: getInteger(dto.taskId, `${rowField}.taskId`),
				taskName: getString(dto.taskName, `${rowField}.taskName`),
				negative: dto.negative
			};
		});
	}
	function mapDetails(value) {
		if (main_core.Type.isArray(value) && value.length === 0) {
			return {};
		}
		const dto = getDto(value, 'details');
		const details = {};
		for (const [key, detail] of Object.entries(dto)) {
			if (key === 'oldRights' || key === 'newRights') {
				details[key] = mapRights(detail, `details.${key}`);
				continue;
			}
			if (!main_core.Type.isString(detail) && !main_core.Type.isNumber(detail) && !main_core.Type.isBoolean(detail) && !main_core.Type.isNil(detail)) {
				throw new TypeError(`Invalid audit card field: details.${key}.`);
			}
			details[key] = main_core.Type.isNil(detail) ? null : detail;
		}
		return details;
	}
	function mapObjectLink(value) {
		const dto = getDto(value, 'objectLink');
		if (!main_core.Type.isBoolean(dto.available)) {
			throw new TypeError('Invalid audit card field: objectLink.available.');
		}
		return {
			available: dto.available,
			url: getNullableString(dto.url, 'objectLink.url'),
			reason: getNullableString(dto.reason, 'objectLink.reason')
		};
	}
	function mapAccessSubject(value) {
		if (main_core.Type.isNil(value)) {
			return null;
		}
		const dto = getDto(value, 'accessSubject');
		return {
			code: getString(dto.code, 'accessSubject.code'),
			name: getNullableString(dto.name, 'accessSubject.name'),
			userId: getNullableInteger(dto.userId, 'accessSubject.userId'),
			avatar: getNullableString(dto.avatar, 'accessSubject.avatar'),
			scope: getNullableString(dto.scope, 'accessSubject.scope')
		};
	}
	function mapContextEntity(value) {
		if (main_core.Type.isNil(value)) {
			return null;
		}
		const dto = getDto(value, 'contextEntity');
		return {
			name: getNullableString(dto.name, 'contextEntity.name'),
			color: getNullableString(dto.color, 'contextEntity.color'),
			avatar: getNullableString(dto.avatar, 'contextEntity.avatar'),
			special: getNullableString(dto.special, 'contextEntity.special')
		};
	}
	function mapStorageNames(value) {
		if (main_core.Type.isNil(value)) {
			return {};
		}
		const dto = getDto(value, 'storageNames');
		return Object.fromEntries(Object.entries(dto).map(([storageId, name]) => [storageId, getString(name, `storageNames.${storageId}`)]));
	}
	function mapAuditEventCard(value) {
		const dto = getDto(value, 'card');
		if (!main_core.Type.isBoolean(dto.canOpenObject)) {
			throw new TypeError('Invalid audit card field: canOpenObject.');
		}
		return {
			id: getInteger(dto.id, 'id'),
			eventCode: getString(dto.eventCode, 'eventCode'),
			occurredAt: getString(dto.occurredAt, 'occurredAt'),
			initiator: mapInitiator(dto.initiator),
			channel: getString(dto.channel, 'channel'),
			context: mapContext(dto.context),
			target: mapTarget(dto.target),
			result: getString(dto.result, 'result'),
			storage: mapStorage(dto.storage),
			ip: getNullableString(dto.ip, 'ip'),
			details: mapDetails(dto.details),
			objectLink: mapObjectLink(dto.objectLink),
			pathSnapshot: getNullableString(dto.pathSnapshot, 'pathSnapshot'),
			storageName: getNullableString(dto.storageName, 'storageName'),
			parentId: getNullableString(dto.parentId, 'parentId'),
			canOpenObject: dto.canOpenObject,
			accessSubject: mapAccessSubject(dto.accessSubject),
			contextEntity: mapContextEntity(dto.contextEntity),
			storageNames: mapStorageNames(dto.storageNames)
		};
	}
	function collectErrorCodes$1(value) {
		if (!main_core.Type.isObjectLike(value)) {
			return [];
		}
		const source = value;
		if (main_core.Type.isArray(source.errors)) {
			return source.errors.map(error => main_core.Type.isObjectLike(error) ? error.code : null).filter(code => main_core.Type.isStringFilled(code));
		}
		return collectErrorCodes$1(source.response);
	}
	function resolveErrorState$1(error) {
		for (const code of collectErrorCodes$1(error)) {
			if (code in ERROR_STATE_MAP$1) {
				return ERROR_STATE_MAP$1[code];
			}
		}
		return 'temporary_error';
	}
	class LoadAuditEventCard {
		#service;
		constructor(service) {
			this.#service = service;
		}
		async execute(id) {
			try {
				return {
					state: 'ok',
					card: mapAuditEventCard(await this.#service.getById(id))
				};
			} catch (error) {
				return {
					state: resolveErrorState$1(error),
					card: null
				};
			}
		}
	}

	const ERROR_STATE_MAP = Object.freeze({
		ACCESS_DENIED: 'access_denied',
		AUDIT_LICENSE_UNAVAILABLE: 'license_unavailable',
		AUDIT_SETTINGS_UPDATE_LOCK_FAILED: 'blocked',
		INVALID_RETENTION_PERIOD: 'invalid_retention_period',
		RETENTION_DECREASE_CONFIRMATION_REQUIRED: 'blocked'
	});
	function collectErrorCodes(value) {
		if (!main_core.Type.isObjectLike(value)) {
			return [];
		}
		const source = value;
		if (main_core.Type.isArray(source.errors)) {
			return source.errors.map(error => main_core.Type.isObjectLike(error) ? error.code : null).filter(code => main_core.Type.isStringFilled(code));
		}
		return collectErrorCodes(source.response);
	}
	function resolveErrorState(error) {
		for (const code of collectErrorCodes(error)) {
			if (code in ERROR_STATE_MAP) {
				return ERROR_STATE_MAP[code];
			}
		}
		return 'temporary_error';
	}
	class UpdateAuditSettings {
		#service;
		#pending = false;
		constructor(service) {
			this.#service = service;
		}
		async execute(request) {
			if (this.#pending) {
				return {
					state: 'blocked',
					settings: null
				};
			}
			this.#pending = true;
			try {
				return {
					state: 'saved',
					settings: await this.#service.updateSettings(request)
				};
			} catch (error) {
				return {
					state: resolveErrorState(error),
					settings: null
				};
			} finally {
				this.#pending = false;
			}
		}
	}

	class AuditService {
		#endpoints;
		constructor(endpoints) {
			this.#endpoints = Object.freeze({
				...endpoints
			});
		}
		async list(filter) {
			const response = await main_core.ajax.runAction(this.#getEndpoint('list'), {
				data: {
					filter
				}
			});
			return mapAuditPageDto(response.data);
		}
		async getById(id) {
			const response = await main_core.ajax.runAction(this.#getEndpoint('get'), {
				data: {
					id
				}
			});
			return response.data;
		}
		async getFilterOptions() {
			const response = await main_core.ajax.runAction(this.#getEndpoint('getFilterOptions'), {
				data: {}
			});
			return mapAuditFilterOptionsDto(response.data);
		}
		async getSettings() {
			const response = await main_core.ajax.runAction(this.#getEndpoint('getSettings'), {
				method: 'GET'
			});
			return mapAuditSettingsDto(response.data);
		}
		async updateSettings(settings) {
			const response = await main_core.ajax.runAction(this.#getEndpoint('updateSettings'), {
				data: {
					settings
				}
			});
			return mapAuditSettingsDto(response.data);
		}
		async recordPageOpened(pageInstanceId) {
			const endpoint = this.#endpoints.recordPageOpened;
			if (!main_core.Type.isStringFilled(endpoint)) {
				return;
			}
			await main_core.ajax.runAction(endpoint, {
				data: {
					pageInstanceId
				}
			});
		}
		#getEndpoint(name) {
			const endpoint = this.#endpoints[name];
			if (!main_core.Type.isStringFilled(endpoint)) {
				throw new TypeError(`Audit endpoint is unavailable: ${name}.`);
			}
			return endpoint;
		}
	}

	const STYLESHEET_PATH = '/bitrix/js/disk/audit-log/dist/audit-log.bundle.css';
	const STYLESHEET_MARKER_SELECTOR = '.disk-audit-log-event-card__section';
	const ICON_SET_PATHS = ['/bitrix/js/ui/icon-set/dist/icon-set.bundle.css', '/bitrix/js/ui/icon-set/disk/dist/disk.bundle.css', '/bitrix/js/ui/icon-set/outline/dist/outline.bundle.css', '/bitrix/js/ui/system/illustration/dist/illustration.bundle.css', '/bitrix/js/ui/system/skeleton/dist/skeleton.bundle.css', '/bitrix/js/ui/avatar/dist/avatar.bundle.css', '/bitrix/js/ui/system/typography/dist/typography.bundle.css', '/bitrix/js/ui/buttons/dist/ui.buttons.bundle.css'];
	function getStylesheetPaths(targetDocument) {
		const paths = new Set();
		for (const stylesheet of targetDocument.styleSheets) {
			if (stylesheet.href === null) {
				continue;
			}
			paths.add(new URL(stylesheet.href, targetDocument.baseURI).pathname);
		}
		return paths;
	}
	function hasCurrentStylesheet(targetDocument) {
		return [...targetDocument.styleSheets].some(stylesheet => {
			if (stylesheet.href === null || new URL(stylesheet.href, targetDocument.baseURI).pathname !== STYLESHEET_PATH) {
				return false;
			}
			try {
				return [...stylesheet.cssRules].some(rule => {
					return rule.selectorText === STYLESHEET_MARKER_SELECTOR;
				});
			} catch {
				return false;
			}
		});
	}
	function createStylesheet(targetDocument, href) {
		const link = targetDocument.createElement('link');
		link.rel = 'stylesheet';
		link.href = href;
		return link;
	}
	const LIBRARY_MARKER = 'diskAuditLogLibrary';
	function getAddedLibraryPaths(targetDocument) {
		return new Set([...targetDocument.querySelectorAll('link[data-disk-audit-log-library]')].map(link => link.dataset[LIBRARY_MARKER] ?? ''));
	}
	function ensureAuditLogStylesheet(targetDocument = document) {
		if (targetDocument !== document) {
			const presentPaths = getStylesheetPaths(targetDocument);
			const addedPaths = getAddedLibraryPaths(targetDocument);
			const missingPaths = ICON_SET_PATHS.filter(path => !presentPaths.has(path) && !addedPaths.has(path));
			const links = missingPaths.map(path => {
				const link = createStylesheet(targetDocument, path);
				link.dataset[LIBRARY_MARKER] = path;
				return link;
			});
			targetDocument.head.prepend(...links);
		}
		if (!hasCurrentStylesheet(targetDocument)) {
			targetDocument.head.append(createStylesheet(targetDocument, `${STYLESHEET_PATH}?fallback=${Date.now()}`));
		}
	}

	function ensureUserProfileTooltip(targetDocument = document) {
		const runtime = targetDocument.defaultView?.BX?.Runtime;
		runtime?.loadExtension?.('ui.tooltip')?.catch(() => {});
	}

	const MAX_PAGE_INSTANCE_ID_LENGTH = 1024;
	const MAX_ENDPOINT_NAME_LENGTH = 160;
	const MAX_ENDPOINT_KEY_LENGTH = 64;
	const ENDPOINT_KEY_PATTERN = /^[a-z][\dA-Za-z]*$/;
	const ENDPOINT_PATTERN = /^[a-z][\w.]*$/i;
	const GRID_BEFORE_REQUEST_EVENT = 'Grid::beforeRequest';
	const GRID_UPDATED_EVENT = 'Grid::updated';
	const SLIDER_CLOSED_EVENT = 'SidePanel.Slider:onCloseComplete';
	const SLIDER_OPENED_EVENT = 'SidePanel.Slider:onOpenComplete';
	const FILTER_REQUEST_FIELDS = ['PERIOD_from', 'PERIOD_to', 'INITIATOR_USER', 'INITIATOR_TYPE', 'INITIATOR_ID', 'EVENT_CODE', 'TARGET_TYPE', 'STORAGE_ID', 'CHANNEL', 'FIND'];
	const SETTINGS_MENU_BUTTON_SELECTOR = '[data-testid="disk-audit-log-settings-menu-open"]';
	const TOGGLE_AUDIT_EVENT = 'Disk.AuditLog:toggle';
	const CHANGE_RETENTION_EVENT = 'Disk.AuditLog:changeRetention';
	const AUDIT_LOG_FEATURE_ID = 'disk_audit_log';
	const instances = new WeakMap();
	const pageStates = new Set(['ok', 'empty', 'disabled', 'license_unavailable', 'access_denied', 'temporary_error']);
	const successfulInitialStates = new Set(['ok', 'empty', 'disabled']);
	function normalizeEndpoints(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const endpoints = {};
		for (const [name, endpoint] of Object.entries(value)) {
			if (!main_core.Type.isStringFilled(name) || name.length > MAX_ENDPOINT_KEY_LENGTH || !ENDPOINT_KEY_PATTERN.test(name) || !main_core.Type.isStringFilled(endpoint) || endpoint.length > MAX_ENDPOINT_NAME_LENGTH || !ENDPOINT_PATTERN.test(endpoint)) {
				return null;
			}
			Object.defineProperty(endpoints, name, {
				value: endpoint,
				enumerable: true
			});
		}
		return Object.freeze(endpoints);
	}
	function normalizePageInstanceId(value) {
		return main_core.Type.isStringFilled(value) && value.length <= MAX_PAGE_INSTANCE_ID_LENGTH ? value : null;
	}
	function normalizeInitialPage(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const page = value;
		if (!main_core.Type.isStringFilled(page.state) || !pageStates.has(page.state) || !main_core.Type.isInteger(page.page) || page.page < 1 || !main_core.Type.isInteger(page.pageSize) || page.pageSize < 1) {
			return null;
		}
		return Object.freeze({
			state: page.state,
			page: page.page,
			pageSize: page.pageSize,
			historyAvailable: page.historyAvailable === true
		});
	}
	function normalizeSettingsMenu(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const settingsMenu = value;
		if (!main_core.Type.isBoolean(settingsMenu.enabled) || !main_core.Type.isPlainObject(settingsMenu.labels)) {
			return null;
		}
		const labels = settingsMenu.labels;
		if (!main_core.Type.isStringFilled(labels.enable) || !main_core.Type.isStringFilled(labels.disable)) {
			return null;
		}
		return Object.freeze({
			enabled: settingsMenu.enabled,
			labels: Object.freeze({
				enable: labels.enable,
				disable: labels.disable
			})
		});
	}
	function normalizeParams(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const params = value;
		const endpoints = normalizeEndpoints(params.endpoints);
		const pageInstanceId = normalizePageInstanceId(params.pageInstanceId);
		const initialPage = normalizeInitialPage(params.initialPage);
		const settingsMenu = normalizeSettingsMenu(params.settingsMenu);
		if (!main_core.Type.isStringFilled(params.mountId) || !main_core.Type.isStringFilled(params.gridId) || !main_core.Type.isStringFilled(params.filterId) || !main_core.Type.isStringFilled(params.pageUrl) || endpoints === null || pageInstanceId === null || initialPage === null || settingsMenu === null) {
			return null;
		}
		return Object.freeze({
			mountId: params.mountId,
			noticeMountId: main_core.Type.isStringFilled(params.noticeMountId) ? params.noticeMountId : null,
			gridId: params.gridId,
			filterId: params.filterId,
			pageUrl: params.pageUrl,
			pageInstanceId,
			endpoints,
			initialPage,
			settingsMenu
		});
	}
	function getEventBus() {
		const bx = main_core.Reflection.getClass('BX');
		if (!bx || !main_core.Type.isFunction(bx.addCustomEvent) || !main_core.Type.isFunction(bx.removeCustomEvent)) {
			return null;
		}
		return bx;
	}
	function getGridInstance(gridId) {
		const manager = main_core.Reflection.getClass('BX.Main.gridManager');
		if (!manager || !main_core.Type.isFunction(manager.getById)) {
			return null;
		}
		return manager.getById(gridId)?.instance ?? null;
	}
	function getFilterById(filterId) {
		const manager = main_core.Reflection.getClass('BX.Main.filterManager');
		if (!manager || !main_core.Type.isFunction(manager.getById)) {
			return null;
		}
		return manager.getById(filterId) ?? null;
	}
	function isFilterValueFilled(value) {
		if (main_core.Type.isArray(value)) {
			return value.length > 0;
		}
		if (main_core.Type.isPlainObject(value)) {
			return Object.keys(value).length > 0;
		}
		return !main_core.Type.isNil(value) && value !== '';
	}
	function isAppliedFilterEntry([name, value]) {
		return !(name === 'PERIOD_datesel' && value === 'NONE') && isFilterValueFilled(value);
	}
	function resolveAuditFilterContext(values) {
		return {
			applied: Object.entries(values).some(entry => isAppliedFilterEntry(entry))
		};
	}
	function getFilterContext(filterId) {
		const filter = getFilterById(filterId);
		if (filter === null || !main_core.Type.isFunction(filter.getFilterFieldsValues)) {
			return {
				applied: false
			};
		}
		return resolveAuditFilterContext(filter.getFilterFieldsValues());
	}
	function getFilterRequestData(filterId) {
		const filter = getFilterById(filterId);
		if (filter === null || !main_core.Type.isFunction(filter.getFilterFieldsValues)) {
			return null;
		}
		const values = filter.getFilterFieldsValues();
		const requestData = {};
		for (const field of FILTER_REQUEST_FIELDS) {
			if (Object.prototype.hasOwnProperty.call(values, field) && isFilterValueFilled(values[field])) {
				requestData[field] = values[field];
			}
		}
		return requestData;
	}
	function resolveEmptyListViewState(context) {
		return context.filterApplied ? 'filtered_empty' : 'empty_history';
	}
	function resolveAuditListViewState(context) {
		const {
			state,
			itemCount,
			historyAvailable,
			filterApplied
		} = context;
		if (state === 'ok') {
			return itemCount > 0 ? 'grid' : 'filtered_empty';
		}
		if (state === 'empty') {
			return resolveEmptyListViewState(context);
		}
		if (state === 'disabled') {
			if (historyAvailable !== true) {
				return 'disabled';
			}
			if (itemCount > 0) {
				return 'grid';
			}
			return filterApplied ? 'filtered_empty' : 'disabled';
		}
		if (state === 'license_unavailable' || state === 'access_denied') {
			return state;
		}
		return 'temporary_error';
	}
	const listStateMessages = Object.freeze({
		filtered_empty: {
			title: 'DISK_AUDIT_LOG_LIST_STATE_FILTERED_EMPTY_TITLE',
			description: 'DISK_AUDIT_LOG_LIST_STATE_FILTERED_EMPTY_DESCRIPTION'
		},
		empty_history: {
			title: 'DISK_AUDIT_LOG_LIST_STATE_EMPTY_TITLE',
			description: 'DISK_AUDIT_LOG_LIST_STATE_EMPTY_DESCRIPTION'
		},
		disabled: {
			title: 'DISK_AUDIT_LOG_LIST_STATE_DISABLED_TITLE',
			description: 'DISK_AUDIT_LOG_LIST_STATE_DISABLED_DESCRIPTION'
		},
		license_unavailable: {
			title: 'DISK_AUDIT_LOG_LIST_STATE_LICENSE_TITLE',
			description: 'DISK_AUDIT_LOG_LIST_STATE_LICENSE_DESCRIPTION'
		},
		access_denied: {
			title: 'DISK_AUDIT_LOG_LIST_STATE_ACCESS_TITLE',
			description: 'DISK_AUDIT_LOG_LIST_STATE_ACCESS_DESCRIPTION'
		},
		temporary_error: {
			title: 'DISK_AUDIT_LOG_LIST_STATE_ERROR_TITLE',
			description: 'DISK_AUDIT_LOG_LIST_STATE_ERROR_DESCRIPTION'
		}
	});
	const PICTURE_STATES = new Set(['disabled', 'license_unavailable']);
	const GRID_STUB_ILLUSTRATIONS = Object.freeze({
		filtered_empty: ui_system_illustration_vue.IllustrationName.EMPTY_SEARCH
	});
	const GRID_STUB_PICTURES = new Set(['empty_history']);
	const STATE_ILLUSTRATIONS = Object.freeze({
		access_denied: ui_system_illustration_vue.IllustrationName.LOCK__WARNING,
		temporary_error: ui_system_illustration_vue.IllustrationName.REFRESH_ISSUE
	});
	const AuditListStateView = ui_vue3.defineComponent({
		name: 'DiskAuditListStateView',
		components: {
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration
		},
		props: {
			state: {
				type: String,
				required: true
			},
			canEnable: {
				type: Boolean,
				default: false
			}
		},
		emits: ['enable', 'retry', 'reset'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				IllustrationName: ui_system_illustration_vue.IllustrationName
			};
		},
		computed: {
			message() {
				return listStateMessages[this.state];
			},
			hasPicture() {
				return PICTURE_STATES.has(this.state);
			},
			gridStubIllustration() {
				return GRID_STUB_ILLUSTRATIONS[this.state] ?? null;
			},
			hasGridStubPicture() {
				return GRID_STUB_PICTURES.has(this.state);
			},
			illustration() {
				return STATE_ILLUSTRATIONS[this.state] ?? null;
			},
			headlineComponent() {
				return this.hasPicture || this.illustration !== null ? 'HeadlineMd' : 'HeadlineXs';
			},
			textComponent() {
				return this.hasPicture || this.illustration !== null ? 'TextMd' : 'TextSm';
			},
			role() {
				return this.state === 'temporary_error' ? 'alert' : 'status';
			}
		},
		methods: {
			showLicense() {
				ui_infoHelper.FeaturePromotersRegistry.getPromoter({
					featureId: AUDIT_LOG_FEATURE_ID
				}).show();
			}
		},
		template: `
		<div
			class="disk-audit-log-list-state"
			:data-state="state"
			:data-testid="'disk-audit-log-state'"
			:role="role"
			aria-live="polite"
		>
			<div v-if="gridStubIllustration !== null || hasGridStubPicture" class="disk-audit-log-list-state__content">
				<div
					v-if="hasGridStubPicture"
					class="disk-audit-log-list-state__picture"
					:class="'--' + state.replaceAll('_', '-')"
					aria-hidden="true"
				></div>
				<UiIllustration
					v-else
					class="disk-audit-log-list-state__illustration"
					:name="gridStubIllustration"
					:size="112"
				/>
				<HeadlineMd align="center">{{ loc(message.title) }}</HeadlineMd>
				<TextMd class="disk-audit-log-list-state__description" align="center">
					{{ loc(message.description) }}
				</TextMd>
				<div v-if="state === 'filtered_empty'" class="disk-audit-log-list-state__action">
					<UiButton
						:dataset="{ testid: 'disk-audit-log-reset-filter' }"
						:text="loc('DISK_AUDIT_LOG_LIST_STATE_FILTERED_RESET')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.OUTLINE_NO_ACCENT"
						@click="$emit('reset')"
					/>
				</div>
			</div>
			<div v-else class="disk-audit-log-list-state__content">
				<div
					v-if="hasPicture"
					class="disk-audit-log-list-state__picture"
					:class="'--' + state.replaceAll('_', '-')"
					aria-hidden="true"
				></div>
				<UiIllustration
					v-else-if="illustration !== null"
					class="disk-audit-log-list-state__illustration"
					:name="illustration"
					:size="112"
				/>
				<component :is="headlineComponent" align="center">{{ loc(message.title) }}</component>
				<component :is="textComponent" class="disk-audit-log-list-state__description" align="center">
					{{ loc(message.description) }}
				</component>
				<UiButton
					v-if="state === 'disabled'"
					:dataset="{ testid: 'disk-audit-log-enable' }"
					:disabled="!canEnable"
					:text="loc('DISK_AUDIT_LOG_LIST_ENABLE')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="$emit('enable')"
				/>
				<UiButton
					v-if="state === 'temporary_error'"
					:dataset="{ testid: 'disk-audit-log-retry' }"
					:text="loc('DISK_AUDIT_LOG_LIST_STATE_ERROR_RETRY')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="$emit('retry')"
				/>
				<UiButton
					v-if="state === 'license_unavailable'"
					:dataset="{ testid: 'disk-audit-log-license' }"
					:text="loc('DISK_AUDIT_LOG_LIST_STATE_LICENSE_BUTTON')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="showLicense"
				/>
				<TextSm
					v-if="state === 'license_unavailable'"
					class="disk-audit-log-list-state__hint"
					align="center"
				>
					{{ loc('DISK_AUDIT_LOG_LIST_STATE_LICENSE_HINT') }}
				</TextSm>
			</div>
		</div>
	`
	});
	function getSidePanelInstanceFromWindow(targetWindow) {
		try {
			const bx = targetWindow.BX;
			const instance = bx?.SidePanel?.Instance ?? null;
			return instance && main_core.Type.isFunction(instance.open) ? instance : null;
		} catch {
			return null;
		}
	}
	function resolveSidePanelInstance(currentWindow = window) {
		const windows = [];
		let parentWindow = null;
		let topWindow = null;
		try {
			parentWindow = currentWindow.parent;
		} catch {
			parentWindow = null;
		}
		try {
			topWindow = currentWindow.top;
		} catch {
			topWindow = null;
		}
		if (parentWindow !== null && parentWindow !== currentWindow) {
			windows.push(parentWindow);
		}
		if (topWindow !== null && topWindow !== currentWindow && !windows.includes(topWindow)) {
			windows.push(topWindow);
		}
		windows.push(currentWindow);
		for (const candidate of windows) {
			const instance = getSidePanelInstanceFromWindow(candidate);
			if (instance !== null) {
				return instance;
			}
		}
		return null;
	}
	function getSidePanelInstance() {
		const instance = main_core.Reflection.getClass('BX.SidePanel.Instance');
		if (instance && main_core.Type.isFunction(instance.open)) {
			return instance;
		}
		return resolveSidePanelInstance();
	}
	function reloadCurrentAuditView(pageUrl, currentWindow = window) {
		const sidePanel = currentWindow === window ? getSidePanelInstance() : resolveSidePanelInstance(currentWindow);
		const currentSlider = sidePanel?.getSliderByWindow?.(currentWindow);
		if (currentSlider !== null && main_core.Type.isFunction(currentSlider?.reload)) {
			currentSlider.reload();
			return;
		}
		main_core.Page.redirect(pageUrl);
	}
	function getGridId(grid) {
		if (!main_core.Type.isObjectLike(grid)) {
			return null;
		}
		const candidate = grid;
		const id = main_core.Type.isFunction(candidate.getId) ? candidate.getId() : main_core.Type.isFunction(candidate.getContainerId) ? candidate.getContainerId() : null;
		return main_core.Type.isStringFilled(id) ? id : null;
	}
	const AuditHistoryNoticeView = ui_vue3.defineComponent({
		name: 'DiskAuditHistoryNotice',
		components: {
			Alert: ui_system_alert_vue.Alert,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			canEnable: {
				type: Boolean,
				default: false
			}
		},
		emits: ['enable'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		template: `
		<Alert :design="AlertDesign.tintedWarning">
			<div
				class="disk-audit-log__notice-content"
				data-testid="disk-audit-log-history-notice"
				role="status"
			>
				<div class="disk-audit-log__notice-picture" aria-hidden="true"></div>
				<div class="disk-audit-log__notice-text">
					<HeadlineXs>{{ loc('DISK_AUDIT_LOG_LIST_HISTORY_NOTICE_TITLE') }}</HeadlineXs>
					<TextSm>{{ loc('DISK_AUDIT_LOG_LIST_HISTORY_NOTICE_DESCRIPTION') }}</TextSm>
				</div>
				<UiButton
					v-if="canEnable"
					:dataset="{ testid: 'disk-audit-log-enable' }"
					:text="loc('DISK_AUDIT_LOG_LIST_HISTORY_NOTICE_ENABLE')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="$emit('enable')"
				/>
			</div>
		</Alert>
	`
	});
	class AuditLogApplication {
		#mount;
		#params;
		#service;
		#loadEventCard;
		#eventCardView = null;
		#eventBus = null;
		#currentPageState;
		#latestRequestId = 0;
		#latestRequestUrl;
		#analyticsRequest = null;
		#disposed = false;
		#eventCardRequestId = 0;
		#beforeRequestHandler = null;
		#updatedHandler = null;
		#ownSlider = null;
		#sliderClosedHandler = null;
		#sliderOpenedHandler = null;
		#sliderWasClosed = false;
		#pageHideHandler = null;
		#rowClickHandler = null;
		#rowKeydownHandler = null;
		#eventCardTrigger = null;
		#toggleAuditHandler = null;
		#changeRetentionHandler = null;
		#retentionDialogView = null;
		#disableConfirmationDialog = null;
		#disableConfirmationResolve = null;
		#settingsActionPending = false;
		#stateMount = null;
		#stateApplication = null;
		#historyAvailable = false;
		#noticeMount = null;
		#noticeApplication = null;
		constructor(mount, params) {
			this.#mount = mount;
			this.#params = params;
			this.#service = new AuditService(params.endpoints);
			this.#loadEventCard = new LoadAuditEventCard(this.#service);
			this.#latestRequestUrl = params.pageUrl;
			this.#currentPageState = params.initialPage.state;
			this.#historyAvailable = params.initialPage.historyAvailable;
		}
		start() {
			this.#renderInitialListState();
			this.#bindSettingsAction();
			this.#subscribe();
			const viewState = this.#refreshListState();
			if (this.#params.settingsMenu.enabled) {
				this.#reportListOpening(viewState);
			}
			void this.#recordPageOpened();
		}
		dispose() {
			this.#destroy();
		}
		#destroy() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			if (this.#eventBus) {
				if (this.#beforeRequestHandler) {
					this.#eventBus.removeCustomEvent(window, GRID_BEFORE_REQUEST_EVENT, this.#beforeRequestHandler);
				}
				if (this.#updatedHandler) {
					this.#eventBus.removeCustomEvent(window, GRID_UPDATED_EVENT, this.#updatedHandler);
				}
				if (this.#ownSlider && this.#sliderClosedHandler && this.#sliderOpenedHandler) {
					this.#eventBus.removeCustomEvent(this.#ownSlider, SLIDER_CLOSED_EVENT, this.#sliderClosedHandler);
					this.#eventBus.removeCustomEvent(this.#ownSlider, SLIDER_OPENED_EVENT, this.#sliderOpenedHandler);
				}
			}
			if (this.#pageHideHandler) {
				main_core.Event.unbind(window, 'pagehide', this.#pageHideHandler);
			}
			if (this.#rowClickHandler) {
				main_core.Event.unbind(this.#mount, 'click', this.#rowClickHandler);
			}
			if (this.#rowKeydownHandler) {
				main_core.Event.unbind(this.#mount, 'keydown', this.#rowKeydownHandler);
			}
			if (this.#toggleAuditHandler) {
				main_core_events.EventEmitter.unsubscribe(TOGGLE_AUDIT_EVENT, this.#toggleAuditHandler);
			}
			if (this.#changeRetentionHandler) {
				main_core_events.EventEmitter.unsubscribe(CHANGE_RETENTION_EVENT, this.#changeRetentionHandler);
			}
			this.#eventCardRequestId++;
			this.#eventCardView?.dispose();
			this.#eventCardView = null;
			this.#closeDisableConfirmation();
			this.#retentionDialogView?.dispose();
			this.#retentionDialogView = null;
			this.#disposeStateView();
			this.#disposeHistoryNotice();
			this.#eventBus = null;
			this.#beforeRequestHandler = null;
			this.#updatedHandler = null;
			this.#ownSlider = null;
			this.#sliderClosedHandler = null;
			this.#sliderOpenedHandler = null;
			this.#pageHideHandler = null;
			this.#rowClickHandler = null;
			this.#eventCardTrigger = null;
			this.#toggleAuditHandler = null;
			this.#changeRetentionHandler = null;
			instances.delete(this.#mount);
		}
		#renderInitialListState() {
			if (this.#params.initialPage.state === 'disabled' && !this.#historyAvailable || this.#params.initialPage.state === 'temporary_error' || this.#params.initialPage.state === 'license_unavailable' || this.#params.initialPage.state === 'access_denied') {
				this.#renderListState(this.#params.initialPage.state);
			}
		}
		#renderListState(state) {
			this.#mount.dataset.auditUiState = state;
			const isGridState = state === 'grid' || state === 'filtered_empty' || state === 'empty_history';
			const grid = this.#mount.querySelector('[data-role="disk-audit-log-grid"]');
			if (main_core.Type.isElementNode(grid)) {
				grid.hidden = !isGridState;
			}
			this.#stateApplication?.unmount();
			this.#stateApplication = null;
			this.#mount.querySelectorAll('.disk-audit-log__state').forEach(node => main_core.Dom.remove(node));
			const isGridStubState = state === 'filtered_empty' || state === 'empty_history';
			const nativeEmptyState = main_core.Type.isElementNode(grid) ? grid.querySelector('.disk-audit-log__empty') : null;
			if (main_core.Type.isElementNode(nativeEmptyState)) {
				nativeEmptyState.hidden = false;
				nativeEmptyState.querySelectorAll('.disk-audit-log__empty_title, .disk-audit-log__empty_description').forEach(node => {
					node.toggleAttribute('hidden', isGridStubState);
				});
			}
			if (state === 'grid') {
				if (this.#stateMount !== null) {
					main_core.Dom.remove(this.#stateMount);
					this.#stateMount = null;
				}
				return;
			}
			if (this.#stateMount === null) {
				this.#stateMount = document.createElement('div');
				this.#stateMount.className = 'disk-audit-log__vue-state';
			}
			if (isGridStubState && main_core.Type.isElementNode(nativeEmptyState)) {
				main_core.Dom.append(this.#stateMount, nativeEmptyState);
			} else if (isGridStubState && main_core.Type.isElementNode(grid)) {
				main_core.Dom.append(this.#stateMount, grid);
			} else {
				main_core.Dom.prepend(this.#stateMount, this.#mount);
			}
			this.#stateApplication = ui_vue3.BitrixVue.createApp(AuditListStateView, {
				state,
				canEnable: main_core.Type.isStringFilled(this.#params.endpoints.updateSettings),
				onEnable: () => this.#requestEnableAudit(),
				onRetry: () => this.#retryList(),
				onReset: () => this.#resetFilter()
			});
			this.#stateApplication.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#stateApplication.mount(this.#stateMount);
		}
		#resetFilter() {
			const filter = getFilterById(this.#params.filterId);
			if (filter === null || !main_core.Type.isFunction(filter.resetFilter)) {
				return;
			}
			filter.resetFilter();
			filter.getSearch?.()?.getInput?.()?.focus();
		}
		#disposeStateView() {
			this.#stateApplication?.unmount();
			this.#stateApplication = null;
			if (this.#stateMount !== null) {
				main_core.Dom.remove(this.#stateMount);
				this.#stateMount = null;
			}
		}
		#retryList() {
			if (getGridInstance(this.#params.gridId) === null) {
				main_core.Page.redirect(this.#params.pageUrl);
				return;
			}
			this.#reloadLatestPage();
		}
		#requestEnableAudit() {
			void this.#toggleAudit({
				onlyEnable: true
			});
		}
		#bindSettingsAction() {
			const button = this.#mount.ownerDocument.querySelector(SETTINGS_MENU_BUTTON_SELECTOR);
			const title = main_core.Loc.getMessage('DISK_AUDIT_LOG_SETTINGS_OPEN');
			if (main_core.Type.isElementNode(button) && main_core.Type.isStringFilled(title)) {
				button.setAttribute('title', title);
				button.setAttribute('aria-label', title);
			}
			this.#toggleAuditHandler = () => {
				if (this.#leaveIfDetached()) {
					return;
				}
				void this.#toggleAudit();
			};
			main_core_events.EventEmitter.subscribe(TOGGLE_AUDIT_EVENT, this.#toggleAuditHandler);
			this.#changeRetentionHandler = () => this.#openRetentionDialog();
			main_core_events.EventEmitter.subscribe(CHANGE_RETENTION_EVENT, this.#changeRetentionHandler);
			this.#updateSettingsMenu(this.#params.settingsMenu.enabled);
		}
		async #toggleAudit({
			onlyEnable = false
		} = {}) {
			if (this.#disposed || this.#settingsActionPending) {
				return;
			}
			this.#settingsActionPending = true;
			try {
				const settings = await this.#loadEditableSettings();
				if (settings === null || this.#disposed) {
					return;
				}
				if (settings.enabled && onlyEnable) {
					this.#updateSettingsMenu(settings.enabled);
					this.#refreshAuditView();
					return;
				}
				if (settings.enabled && !(await this.#confirmAuditDisable())) {
					return;
				}
				if (this.#disposed) {
					return;
				}
				const updateResult = await new UpdateAuditSettings(this.#service).execute({
					enabled: !settings.enabled
				});
				if (this.#disposed) {
					return;
				}
				if (updateResult.state === 'saved' && updateResult.settings !== null) {
					this.#handleSettingsSaved(updateResult.settings);
					return;
				}
				this.#notifySettingsError(updateResult.state);
			} finally {
				this.#settingsActionPending = false;
			}
		}
		async #loadEditableSettings() {
			const loadResult = await new LoadAuditSettings(this.#service).execute();
			if (this.#disposed) {
				return null;
			}
			if (loadResult.state !== 'ready' || loadResult.settings === null) {
				this.#notifySettingsError(loadResult.state === 'ready' ? 'temporary_error' : loadResult.state);
				return null;
			}
			const settings = loadResult.settings;
			if (settings.licenseAvailable === false) {
				this.#notifySettingsError('license_unavailable');
				return null;
			}
			if (settings.canEditSettings !== true) {
				this.#notifySettingsError('access_denied');
				return null;
			}
			return settings;
		}
		#confirmAuditDisable() {
			if (this.#disposed || this.#disableConfirmationDialog !== null) {
				return Promise.resolve(false);
			}
			return new Promise(resolve => {
				const finish = answer => {
					if (this.#disableConfirmationResolve === resolve) {
						this.#disableConfirmationResolve = null;
						this.#disableConfirmationDialog = null;
						resolve(answer);
					}
				};
				this.#disableConfirmationResolve = resolve;
				const dialog = new ui_dialogs_messagebox.MessageBox({
					title: main_core.Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_TITLE'),
					message: main_core.Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_DESCRIPTION'),
					modal: true,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					okCaption: main_core.Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_OK'),
					cancelCaption: main_core.Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_CANCEL'),
					useAirDesign: true,
					onOk: () => {
						finish(true);
						return true;
					},
					onCancel: () => {
						finish(false);
						return true;
					},
					popupOptions: {
						events: {
							onPopupClose: () => finish(false),
							onPopupAfterClose: () => this.#restoreSettingsMenuFocus()
						}
					}
				});
				dialog.getOkButton().setStyle(ui_buttons.AirButtonStyle.FILLED_ALERT);
				this.#disableConfirmationDialog = dialog;
				dialog.show();
				const popupContainer = dialog.getPopupWindow().getPopupContainer();
				if (main_core.Type.isElementNode(popupContainer)) {
					main_core.Dom.addClass(popupContainer, 'disk-audit-log-disable-confirmation');
					main_core.Dom.attr(popupContainer, {
						'aria-modal': 'true',
						'data-testid': 'disk-audit-log-disable-confirmation'
					});
				}
			});
		}
		#closeDisableConfirmation() {
			const resolve = this.#disableConfirmationResolve;
			const dialog = this.#disableConfirmationDialog;
			this.#disableConfirmationResolve = null;
			this.#disableConfirmationDialog = null;
			resolve?.(false);
			dialog?.close();
		}
		#restoreSettingsMenuFocus() {
			if (this.#disposed) {
				return;
			}
			setTimeout(() => {
				const button = this.#mount.ownerDocument.querySelector(SETTINGS_MENU_BUTTON_SELECTOR);
				button?.focus();
			}, 0);
		}
		#updateSettingsMenu(enabled) {
			const buttonNode = this.#mount.ownerDocument.querySelector(SETTINGS_MENU_BUTTON_SELECTOR);
			const buttonUniqid = main_core.Type.isElementNode(buttonNode) ? buttonNode.dataset.btnUniqid : null;
			const button = main_core.Type.isStringFilled(buttonUniqid) ? ui_buttons.ButtonManager.getByUniqid(buttonUniqid) : null;
			if (button === null) {
				return;
			}
			const labels = this.#params.settingsMenu.labels;
			const options = {
				id: 'disk-audit-log-settings-menu',
				items: [{
					title: main_core.Loc.getMessage('DISK_AUDIT_LOG_SETTINGS_RETENTION') ?? '',
					onClick: () => {
						main_core_events.EventEmitter.emit(CHANGE_RETENTION_EVENT);
					},
					dataset: {
						testid: 'disk-audit-log-change-retention'
					}
				}, {
					title: enabled ? labels.disable : labels.enable,
					onClick: () => {
						main_core_events.EventEmitter.emit(TOGGLE_AUDIT_EVENT);
					},
					dataset: {
						testid: 'disk-audit-log-toggle'
					},
					...(enabled ? {
						design: 'alert'
					} : {})
				}]
			};
			button.setSystemMenu(options);
		}
		#notifySettingsError(state) {
			const supportedState = ['access_denied', 'license_unavailable', 'blocked', 'temporary_error'].includes(state) ? state : 'temporary_error';
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage(`DISK_AUDIT_LOG_SETTINGS_ERROR_${supportedState.toUpperCase()}`) ?? ''
			});
		}
		#openRetentionDialog() {
			if (this.#disposed || this.#settingsActionPending || this.#retentionDialogView !== null || !main_core.Type.isStringFilled(this.#params.endpoints.getSettings) || !main_core.Type.isStringFilled(this.#params.endpoints.updateSettings)) {
				return;
			}
			this.#retentionDialogView = new RetentionSettingsDialogView(new LoadAuditSettings(this.#service), new UpdateAuditSettings(this.#service), {
				onSaved: settings => {
					this.#updateSettingsMenu(settings.enabled);
					ui_notification.Center.notify({
						content: main_core.Loc.getMessage('DISK_AUDIT_LOG_SETTINGS_SAVED_SUCCESS') ?? ''
					});
					this.#refreshAuditView();
				},
				onClose: () => {
					this.#retentionDialogView = null;
					this.#restoreSettingsMenuFocus();
				}
			});
		}
		#handleSettingsSaved(settings) {
			this.#updateSettingsMenu(settings.enabled);
			this.#historyAvailable = !settings.enabled && settings.wasEverEnabled;
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage(settings.enabled ? 'DISK_AUDIT_LOG_SETTINGS_ENABLED_SUCCESS' : 'DISK_AUDIT_LOG_SETTINGS_DISABLED_SUCCESS') ?? ''
			});
			this.#refreshAuditView();
		}
		#refreshAuditView() {
			if (getGridInstance(this.#params.gridId) === null) {
				reloadCurrentAuditView(this.#params.pageUrl);
				return;
			}
			this.#reloadLatestPage();
		}
		#subscribe() {
			this.#pageHideHandler = () => this.#destroy();
			this.#rowClickHandler = event => this.#handleRowClick(event);
			this.#rowKeydownHandler = event => this.#handleRowKeydown(event);
			main_core.Event.bind(window, 'pagehide', this.#pageHideHandler);
			main_core.Event.bind(this.#mount, 'click', this.#rowClickHandler);
			main_core.Event.bind(this.#mount, 'keydown', this.#rowKeydownHandler);
			const eventBus = getEventBus();
			if (eventBus === null) {
				return;
			}
			this.#eventBus = eventBus;
			this.#beforeRequestHandler = (grid, request) => {
				if (this.#leaveIfDetached()) {
					return;
				}
				this.#handleBeforeRequest(grid, request);
			};
			this.#updatedHandler = grid => {
				if (this.#leaveIfDetached()) {
					return;
				}
				this.#handleGridUpdated(grid);
			};
			eventBus.addCustomEvent(window, GRID_BEFORE_REQUEST_EVENT, this.#beforeRequestHandler);
			eventBus.addCustomEvent(window, GRID_UPDATED_EVENT, this.#updatedHandler);
			const slider = resolveSidePanelInstance()?.getSliderByWindow?.(window);
			if (slider) {
				this.#ownSlider = slider;
				this.#sliderClosedHandler = () => {
					this.#sliderWasClosed = true;
					this.#analyticsRequest = null;
				};
				this.#sliderOpenedHandler = () => {
					if (!this.#sliderWasClosed || this.#leaveIfDetached()) {
						return;
					}
					this.#sliderWasClosed = false;
					this.#reloadLatestPage('opening');
				};
				eventBus.addCustomEvent(slider, SLIDER_CLOSED_EVENT, this.#sliderClosedHandler);
				eventBus.addCustomEvent(slider, SLIDER_OPENED_EVENT, this.#sliderOpenedHandler);
			}
		}
		#leaveIfDetached() {
			if (this.#mount.isConnected) {
				return false;
			}
			this.#destroy();
			return true;
		}
		#handleRowClick(event) {
			if (this.#disposed || !main_core.Type.isElementNode(event.target)) {
				return;
			}
			if (event.target.closest('a, button, input, select, textarea') !== null) {
				return;
			}
			const row = event.target.closest('[data-audit-event-row-id]');
			if (!main_core.Type.isElementNode(row)) {
				return;
			}
			this.#openEventCardFromRow(row);
		}
		#handleRowKeydown(event) {
			if (this.#disposed || event.key !== 'Enter' && event.key !== ' ') {
				return;
			}
			if (!main_core.Type.isElementNode(event.target)) {
				return;
			}
			if (event.target.closest('a, button, input, select, textarea') !== null) {
				return;
			}
			const row = event.target.closest('[data-audit-event-row-id]');
			if (!main_core.Type.isElementNode(row)) {
				return;
			}
			event.preventDefault();
			this.#openEventCardFromRow(row);
		}
		#openEventCardFromRow(row) {
			const eventId = Number.parseInt(row.dataset.auditEventRowId ?? '', 10);
			if (!main_core.Type.isInteger(eventId) || eventId < 1) {
				return;
			}
			this.#eventCardTrigger = row;
			this.#openEventCard(eventId);
		}
		#openEventCard(eventId) {
			const endpoint = this.#params.endpoints.get;
			const sidePanel = getSidePanelInstance();
			if (!main_core.Type.isStringFilled(endpoint) || sidePanel === null) {
				return;
			}
			const sliderUrl = `disk-audit-event-${eventId}`;
			const topSlider = sidePanel.getTopSlider?.();
			if (sidePanel.isOpen?.() && topSlider?.getUrl?.() === sliderUrl) {
				return;
			}
			sidePanel.open(sliderUrl, {
				width: 520,
				cacheable: false,
				allowChangeHistory: false,
				contentCallback: slider => {
					this.#eventCardRequestId++;
					this.#eventCardView?.dispose();
					const targetDocument = slider.getContentContainer?.().ownerDocument ?? document;
					ensureAuditLogStylesheet(targetDocument);
					ensureUserProfileTooltip(targetDocument);
					const view = new AuditEventCardView();
					this.#eventCardView = view;
					void this.#loadEventCardContent(view, eventId, this.#eventCardRequestId);
					setTimeout(() => {
						if (view === this.#eventCardView) {
							view.focus();
						}
					}, 0);
					return view.getContainer();
				},
				events: {
					onCloseComplete: () => {
						this.#eventCardRequestId++;
						this.#eventCardView?.dispose();
						this.#eventCardView = null;
						if (this.#eventCardTrigger?.isConnected) {
							this.#eventCardTrigger.focus();
						}
						this.#eventCardTrigger = null;
					}
				}
			});
		}
		async #loadEventCardContent(view, eventId, requestId) {
			view.showLoading();
			const result = await this.#loadEventCard.execute(eventId);
			if (this.#disposed || requestId !== this.#eventCardRequestId || view !== this.#eventCardView) {
				return;
			}
			view.showResult(result, () => {
				this.#eventCardRequestId++;
				void this.#loadEventCardContent(view, eventId, this.#eventCardRequestId);
			});
			if (result.state === 'ok' && !this.#sliderWasClosed && this.#mount.isConnected) {
				this.#reportListInspection('event_card');
			}
		}
		#handleBeforeRequest(grid, request) {
			const requestGridId = main_core.Type.isStringFilled(request.gridId) ? request.gridId : getGridId(grid);
			if (this.#disposed || requestGridId !== this.#params.gridId) {
				return;
			}
			const data = main_core.Type.isPlainObject(request.data) ? {
				...request.data
			} : {};
			this.#latestRequestId++;
			this.#latestRequestUrl = main_core.Type.isStringFilled(request.url) ? request.url : this.#params.pageUrl;
			this.#analyticsRequest = !this.#sliderWasClosed && data.apply_filter === 'Y' && getFilterById(this.#params.filterId)?.isSetOutside?.() !== true ? {
				id: this.#latestRequestId,
				kind: 'filter'
			} : null;
			data.auditRequestId = this.#latestRequestId;
			const filterRequestData = getFilterRequestData(this.#params.filterId);
			if (filterRequestData !== null) {
				data.auditFilter = filterRequestData;
			}
			request.data = data;
		}
		#handleGridUpdated(grid) {
			if (this.#disposed || getGridId(grid) !== this.#params.gridId) {
				return;
			}
			const metadataElement = this.#mount.querySelector('[data-audit-event-row-id][data-audit-request-id], .disk-audit-log__empty[data-audit-request-id]');
			if (!main_core.Type.isElementNode(metadataElement)) {
				this.#refreshListState();
				return;
			}
			const metadata = metadataElement;
			const requestId = Number.parseInt(metadata.dataset.auditRequestId ?? '', 10);
			if (requestId !== this.#latestRequestId) {
				this.#reloadLatestPage(this.#analyticsRequest?.kind);
				return;
			}
			const state = metadata.dataset.auditState;
			const hasCurrentState = main_core.Type.isStringFilled(state) && pageStates.has(state);
			if (hasCurrentState) {
				this.#currentPageState = state;
			}
			if (this.#currentPageState === 'disabled' && this.#mount.querySelector('[data-audit-event-row-id]') !== null) {
				this.#historyAvailable = true;
			}
			const viewState = this.#refreshListState();
			this.#reportListUpdate(requestId, hasCurrentState ? viewState : null);
		}
		#reportListUpdate(requestId, viewState) {
			const request = this.#analyticsRequest;
			if (request?.id !== requestId) {
				return;
			}
			this.#analyticsRequest = null;
			if (viewState === null) {
				return;
			}
			if (request.kind === 'opening') {
				this.#reportListOpening(viewState);
				return;
			}
			if (viewState === 'grid' || viewState === 'filtered_empty' || viewState === 'empty_history') {
				this.#reportListInspection('filter');
			}
		}
		#reloadLatestPage(analyticsKind) {
			const previousRequestId = this.#latestRequestId;
			const grid = getGridInstance(this.#params.gridId);
			grid?.reloadTable?.('POST', {}, false, this.#latestRequestUrl);
			if (analyticsKind !== undefined && this.#latestRequestId !== previousRequestId) {
				this.#analyticsRequest = {
					id: this.#latestRequestId,
					kind: analyticsKind
				};
			}
		}
		async #recordPageOpened() {
			if (!successfulInitialStates.has(this.#params.initialPage.state)) {
				return;
			}
			try {
				await this.#service.recordPageOpened(this.#params.pageInstanceId);
			} catch {
				console.error('The audit page opening could not be recorded.');
			}
		}
		#reportListOpening(viewState) {
			if (this.#currentPageState !== 'ok' && this.#currentPageState !== 'empty') {
				return;
			}
			if (viewState === 'grid' || viewState === 'empty_history') {
				ui_analytics.sendData({
					tool: 'files',
					category: 'audit_log',
					event: 'open_audit_log',
					status: 'success',
					p1: viewState === 'grid' ? 'state_rows' : 'state_empty'
				});
			}
		}
		#reportListInspection(element) {
			ui_analytics.sendData({
				tool: 'files',
				category: 'audit_log',
				event: 'inspect_audit_log',
				status: 'success',
				c_element: element
			});
		}
		#refreshListState() {
			const filter = getFilterContext(this.#params.filterId);
			const itemCount = this.#mount.querySelectorAll('[data-audit-event-row-id]').length;
			const viewState = resolveAuditListViewState({
				state: this.#currentPageState,
				itemCount,
				filterApplied: filter.applied,
				historyAvailable: this.#historyAvailable
			});
			this.#renderListState(viewState);
			this.#renderHistoryNotice(this.#currentPageState === 'disabled' && this.#historyAvailable && viewState !== 'disabled');
			return viewState;
		}
		#renderHistoryNotice(visible) {
			if (!visible) {
				this.#disposeHistoryNotice();
				return;
			}
			if (this.#noticeApplication !== null) {
				return;
			}
			this.#noticeMount = document.createElement('div');
			this.#noticeMount.className = 'disk-audit-log__notice --ui-context-content-light';
			const slot = this.#params.noticeMountId === null ? null : this.#mount.ownerDocument.getElementById(this.#params.noticeMountId);
			if (main_core.Type.isElementNode(slot)) {
				main_core.Dom.append(this.#noticeMount, slot);
			} else {
				main_core.Dom.prepend(this.#noticeMount, this.#mount);
			}
			this.#noticeApplication = ui_vue3.BitrixVue.createApp(AuditHistoryNoticeView, {
				canEnable: main_core.Type.isStringFilled(this.#params.endpoints.updateSettings),
				onEnable: () => this.#requestEnableAudit()
			});
			this.#noticeApplication.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#noticeApplication.mount(this.#noticeMount);
		}
		#disposeHistoryNotice() {
			this.#noticeApplication?.unmount();
			this.#noticeApplication = null;
			if (this.#noticeMount !== null) {
				main_core.Dom.remove(this.#noticeMount);
				this.#noticeMount = null;
			}
		}
	}
	function copyEventId$1(eventId) {
		if (!main_core.Type.isInteger(eventId) || eventId < 1) {
			return;
		}
		const text = String(eventId);
		const notify = copied => {
			const message = main_core.Loc.getMessage(copied ? 'DISK_AUDIT_LOG_EVENT_ID_COPIED' : 'DISK_AUDIT_LOG_EVENT_ID_COPY_FAILED');
			ui_notification.Center.notify({
				content: main_core.Type.isStringFilled(message) ? message : text,
				autoHideDelay: 3000
			});
		};
		const clipboard = main_core.Reflection.getClass('BX.clipboard');
		if (clipboard?.copy?.(text) === true) {
			notify(true);
			return;
		}
		const systemClipboard = navigator.clipboard;
		if (!systemClipboard) {
			notify(false);
			return;
		}
		systemClipboard.writeText(text).then(() => notify(true)).catch(() => notify(false));
	}
	function init$1(params) {
		const normalizedParams = normalizeParams(params);
		if (normalizedParams === null) {
			return;
		}
		const mount = document.getElementById(normalizedParams.mountId);
		if (!main_core.Type.isElementNode(mount) || instances.has(mount)) {
			return;
		}
		const application = new AuditLogApplication(mount, normalizedParams);
		instances.set(mount, application);
		application.start();
	}

	ensureAuditLogStylesheet();
	function init(params) {
		ensureAuditLogStylesheet();
		init$1(params);
	}
	function copyEventId(eventId) {
		copyEventId$1(eventId);
	}

	exports.copyEventId = copyEventId;
	exports.init = init;

})(this.BX.Disk.AuditLog = this.BX.Disk.AuditLog || {}, BX, BX.Event, BX.UI.Analytics, BX.UI.Dialogs, BX.UI.Notification, BX.UI, BX.UI.System.Illustration.Vue, BX.UI.System.Alert.Vue, BX.UI.System.Alert, BX.UI.System.Typography.Vue, BX.UI, BX, BX.Vue3, BX.Vue3.Components, BX.Vue3.Mixins, BX, BX.Main, BX.UI.IconSet, window, window, BX.UI.System.Skeleton.Vue, BX.UI.Vue3.Components, BX.Main, BX.UI.System, BX.UI.System.Chip.Vue, BX.UI.System.Typography);
//# sourceMappingURL=audit-log.bundle.js.map
