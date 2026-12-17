/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
this.BX.Mail.Label = this.BX.Mail.Label || {};
(function (exports, main_core) {
	'use strict';

	class ApiClient {
		#controller = 'mail.label';
		#ruleController = 'mail.labelrule';
		async list(mailboxId = null) {
			const config = {
				method: 'GET'
			};
			if (mailboxId !== null) {
				config.getParameters = {
					mailboxId
				};
			}
			const response = await main_core.ajax.runAction(`${this.#controller}.list`, config);
			return response.data.labels;
		}
		async messageLabels(id) {
			const response = await main_core.ajax.runAction(`${this.#controller}.messageLabels`, {
				method: 'GET',
				getParameters: {
					id
				}
			});
			return response.data.labelIds;
		}
		async commonMessageLabels(ids) {
			const response = await main_core.ajax.runAction(`${this.#controller}.commonMessageLabels`, {
				data: {
					ids
				}
			});
			return response.data.labelIds;
		}
		async add(name, mailboxId = 0, color = '', rules = []) {
			const response = await main_core.ajax.runAction(`${this.#controller}.add`, {
				data: {
					name,
					mailboxId,
					color,
					rules
				}
			});
			return response.data.label;
		}
		async update(id, name, color = null) {
			const data = {
				id,
				name
			};
			if (color !== null) {
				data.color = color;
			}
			const response = await main_core.ajax.runAction(`${this.#controller}.update`, {
				data
			});
			return response.data.label;
		}
		async delete(id) {
			await main_core.ajax.runAction(`${this.#controller}.delete`, {
				data: {
					id
				}
			});
		}
		async assign(labelIds, ids) {
			const response = await main_core.ajax.runAction(`${this.#controller}.assign`, {
				data: {
					labelIds,
					ids
				}
			});
			return response.data.processedIds;
		}
		async unassign(labelIds, ids) {
			const response = await main_core.ajax.runAction(`${this.#controller}.unassign`, {
				data: {
					labelIds,
					ids
				}
			});
			return response.data.processedIds;
		}
		async rules(labelId) {
			const response = await main_core.ajax.runAction(`${this.#ruleController}.list`, {
				method: 'GET',
				getParameters: {
					labelId
				}
			});
			return response.data.rules;
		}
		async saveRule(labelId, conditions, id = 0) {
			const response = await main_core.ajax.runAction(`${this.#ruleController}.save`, {
				data: {
					labelId,
					conditions,
					id
				}
			});
			return response.data.rule;
		}
		async deleteRule(id) {
			await main_core.ajax.runAction(`${this.#ruleController}.delete`, {
				data: {
					id
				}
			});
		}
		async ruleConditionTypes() {
			const response = await main_core.ajax.runAction(`${this.#ruleController}.conditionTypes`, {
				method: 'GET'
			});
			return response.data.types;
		}
	}
	const apiClient = new ApiClient();

	const LABEL_COLOR_PHRASE_KEYS = Object.freeze({
		green: 'MAIL_LABEL_CORE_COLOR_GREEN',
		blue: 'MAIL_LABEL_CORE_COLOR_BLUE',
		cyan: 'MAIL_LABEL_CORE_COLOR_CYAN',
		teal: 'MAIL_LABEL_CORE_COLOR_TEAL',
		orange: 'MAIL_LABEL_CORE_COLOR_ORANGE',
		brown: 'MAIL_LABEL_CORE_COLOR_BROWN',
		red: 'MAIL_LABEL_CORE_COLOR_RED',
		pink: 'MAIL_LABEL_CORE_COLOR_PINK',
		violet: 'MAIL_LABEL_CORE_COLOR_VIOLET',
		gray: 'MAIL_LABEL_CORE_COLOR_GRAY'
	});
	const FALLBACK_LABEL_COLOR = 'var(--ui-color-base-3)';
	const DEFAULT_LABEL_COLOR = 'blue';
	function getLabelColorCodes() {
		return Object.keys(LABEL_COLOR_PHRASE_KEYS);
	}
	function resolveLabelColor(code) {
		return `var(--mail-label-color-${resolveCode(code)}, ${FALLBACK_LABEL_COLOR})`;
	}
	function getLabelColorPhraseKey(code) {
		return LABEL_COLOR_PHRASE_KEYS[resolveCode(code)];
	}
	function resolveCode(code) {
		return Object.prototype.hasOwnProperty.call(LABEL_COLOR_PHRASE_KEYS, code) ? code : DEFAULT_LABEL_COLOR;
	}

	function renderColorIndicator(code) {
		const indicator = main_core.Tag.render`<span class="mail-label-color-indicator" aria-hidden="true"></span>`;
		main_core.Dom.style(indicator, 'background-color', resolveLabelColor(code));
		return indicator;
	}

	class LabelCollection {
		#labels = new Map();
		constructor(labels = []) {
			this.setAll(labels);
		}
		setAll(labels) {
			this.#labels = new Map(labels.map(label => [label.id, {
				...label
			}]));
		}
		getAll() {
			return [...this.#labels.values()].sort((first, second) => {
				if (first.sort !== second.sort) {
					return first.sort - second.sort;
				}
				return first.id - second.id;
			});
		}
		getById(id) {
			const label = this.#labels.get(id);
			return label ? {
				...label
			} : null;
		}
		upsert(label) {
			this.#labels.set(label.id, {
				...label
			});
		}
		remove(id) {
			this.#labels.delete(id);
		}
		updateCounters(counters) {
			for (const [id, unread] of Object.entries(counters)) {
				const label = this.#labels.get(Number(id));
				if (label) {
					label.unread = unread;
				}
			}
		}
		isEmpty() {
			return this.#labels.size === 0;
		}
	}

	exports.DEFAULT_LABEL_COLOR = DEFAULT_LABEL_COLOR;
	exports.LabelCollection = LabelCollection;
	exports.apiClient = apiClient;
	exports.getLabelColorCodes = getLabelColorCodes;
	exports.getLabelColorPhraseKey = getLabelColorPhraseKey;
	exports.renderColorIndicator = renderColorIndicator;
	exports.resolveLabelColor = resolveLabelColor;

})(this.BX.Mail.Label.Core = this.BX.Mail.Label.Core || {}, BX);
//# sourceMappingURL=core.bundle.js.map
