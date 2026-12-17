/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, main_popup, ui_hint) {
	'use strict';

	function mapScenario(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const dto = value;
		if (!main_core.Type.isBoolean(dto.allowed) || !main_core.Type.isArray(dto.reasons) || !main_core.Type.isArray(dto.missingPermissions)) {
			return null;
		}
		const reasons = dto.reasons;
		const permissions = dto.missingPermissions;
		const validEntry = (entry, first, second) => {
			if (!main_core.Type.isPlainObject(entry)) {
				return false;
			}
			const fields = entry;
			return main_core.Type.isStringFilled(fields[first]) && main_core.Type.isStringFilled(fields[second]);
		};
		if (!reasons.every(reason => validEntry(reason, 'code', 'message')) || !permissions.every(permission => validEntry(permission, 'id', 'name')) || dto.allowed && (reasons.length > 0 || permissions.length > 0) || !dto.allowed && reasons.length === 0) {
			return null;
		}
		return {
			allowed: dto.allowed,
			reasons: reasons.map(reason => {
				const entry = reason;
				return {
					code: entry.code,
					message: entry.message
				};
			}),
			missingPermissions: permissions.map(permission => {
				const entry = permission;
				return {
					id: entry.id,
					name: entry.name
				};
			})
		};
	}
	function mapResponse(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const dto = value;
		if (dto.version !== 1 || !main_core.Type.isPlainObject(dto.scenarios)) {
			return null;
		}
		const entries = Object.entries(dto.scenarios);
		if (entries.length === 0) {
			return null;
		}
		const scenarios = Object.create(null);
		for (const [name, scenarioValue] of entries) {
			const scenario = mapScenario(scenarioValue);
			if (!main_core.Type.isStringFilled(name) || !scenario) {
				return null;
			}
			scenarios[name] = scenario;
		}
		return {
			version: 1,
			scenarios
		};
	}
	function mapError(error) {
		if (!main_core.Type.isPlainObject(error)) {
			return null;
		}
		const customData = error.customData;
		if (!main_core.Type.isPlainObject(customData)) {
			return null;
		}
		const dto = customData;
		const availability = mapScenario({
			...dto,
			allowed: false
		});
		if (dto.version !== 1 || !main_core.Type.isStringFilled(dto.scenario) || !availability) {
			return null;
		}
		return {
			scenario: dto.scenario,
			availability
		};
	}

	class LaunchAvailability {
		#requestId = 0;
		#disposed = false;
		static isEnabled() {
			return main_core.Extension.getSettings('crm.ai.launch-availability').get('isPermissionsEnabled', false) === true;
		}
		async load(context) {
			const requestId = ++this.#requestId;
			if (this.#disposed) {
				throw new Error('Launch availability is disposed.');
			}
			if (!LaunchAvailability.isEnabled()) {
				const scenarios = {};
				for (const scenario of ['full', 'transcribe_record', 'summarize', 'fill_fields', 'call_scoring', 'call_scoring_v2', 'analyze_communication']) {
					scenarios[scenario] = {
						allowed: true,
						reasons: [],
						missingPermissions: []
					};
				}
				return {
					version: 1,
					scenarios
				};
			}
			const {
				activityId,
				ownerTypeId,
				ownerId,
				assessmentSettingsId,
				mode = 'launch'
			} = context;
			if (![activityId, ownerTypeId, ownerId].every(id => main_core.Type.isInteger(id) && id > 0) || !main_core.Type.isUndefined(assessmentSettingsId) && (!main_core.Type.isInteger(assessmentSettingsId) || assessmentSettingsId <= 0) || !['launch', 'reassess'].includes(mode)) {
				throw new Error('Invalid launch availability context.');
			}
			const data = {
				activityId,
				ownerTypeId,
				ownerId,
				mode
			};
			if (!main_core.Type.isUndefined(assessmentSettingsId)) {
				data.assessmentSettingsId = assessmentSettingsId;
			}
			const response = await main_core.ajax.runAction('crm.copilot.manualLaunchAvailability.get', {
				data
			});
			if (this.#disposed || requestId !== this.#requestId) {
				throw new Error('Launch availability request is no longer current.');
			}
			const availability = mapResponse(response.data);
			if (!availability) {
				throw new Error('Invalid launch availability response.');
			}
			return availability;
		}
		fromErrors(errors) {
			if (!LaunchAvailability.isEnabled() || this.#disposed || !main_core.Type.isArrayFilled(errors)) {
				return null;
			}
			const entries = errors.map(error => mapError(error));
			if (entries.some(entry => !entry)) {
				return null;
			}
			const parsed = entries;
			if (new Set(parsed.map(entry => entry.scenario)).size !== 1) {
				return null;
			}
			const reasons = parsed.flatMap(entry => entry.availability.reasons);
			const permissions = parsed.flatMap(entry => entry.availability.missingPermissions);
			return {
				allowed: false,
				reasons: reasons.filter((reason, index) => reasons.findIndex(item => item.code === reason.code && item.message === reason.message) === index),
				missingPermissions: permissions.filter((permission, index) => permissions.findIndex(item => item.id === permission.id && item.name === permission.name) === index)
			};
		}
		dispose() {
			this.#disposed = true;
			this.#requestId++;
		}
	}

	class LaunchControl {
		#bindings = new Map();
		#disposed = false;
		apply(element, availability = null) {
			if (this.#disposed) {
				return element;
			}
			this.#bindings.get(element)?.release();
			this.#bindings.delete(element);
			const validated = mapScenario(availability);
			if (!LaunchAvailability.isEnabled() || validated?.allowed) {
				return element;
			}
			const description = this.describe(validated);
			const id = `crm-ai-launch-availability-${main_core.Text.getRandom(16)}`;
			const wrapper = main_core.Tag.render`<span class="crm-ai-launch-availability__wrapper" tabindex="0" role="group"></span>`;
			const status = main_core.Tag.render`<span class="crm-ai-launch-availability__description"></span>`;
			status.id = `${id}-description`;
			status.textContent = description;
			wrapper.setAttribute('aria-label', element.getAttribute('aria-label') || element.textContent || description);
			wrapper.setAttribute('aria-disabled', 'true');
			wrapper.setAttribute('aria-describedby', status.id);
			if (element.parentNode) {
				main_core.Dom.insertBefore(wrapper, element);
			}
			main_core.Dom.append(element, wrapper);
			main_core.Dom.append(status, wrapper);
			const changes = [];
			const setAttribute = (name, value) => {
				changes.push({
					name,
					before: element.getAttribute(name),
					applied: value
				});
				element.setAttribute(name, value);
			};
			setAttribute('aria-disabled', 'true');
			setAttribute('tabindex', '-1');
			setAttribute('aria-describedby', [element.getAttribute('aria-describedby'), status.id].filter(Boolean).join(' '));
			if (element.matches('button, input')) {
				setAttribute('disabled', '');
			}
			this.#bindings.set(element, this.#bind(element, wrapper, changes, description, id));
			return wrapper;
		}
		#bind(element, wrapper, changes, description, id) {
			const hint = ui_hint.Hint.createInstance({
				id
			});
			let active = true;
			const show = () => {
				if (active && !this.#disposed) {
					hint.show(wrapper, main_core.Text.encode(description).replaceAll(/\r?\n/g, '<br>'), false);
				}
			};
			const hide = () => hint.hide();
			const blockClick = event => {
				event.preventDefault();
				event.stopImmediatePropagation();
			};
			const blockKey = event => {
				if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
					event.preventDefault();
					event.stopImmediatePropagation();
				} else if (event.key === 'Escape') {
					hide();
				}
			};
			main_core.Event.bind(wrapper, 'click', blockClick, true);
			main_core.Event.bind(wrapper, 'keydown', blockKey, true);
			main_core.Event.bind(wrapper, 'keyup', blockKey, true);
			main_core.Event.bind(wrapper, 'mouseenter', show);
			main_core.Event.bind(wrapper, 'mouseleave', hide);
			main_core.Event.bind(wrapper, 'focusin', show);
			main_core.Event.bind(wrapper, 'focusout', hide);
			return {
				release: () => {
					active = false;
					main_core.Event.unbind(wrapper, 'click', blockClick, true);
					main_core.Event.unbind(wrapper, 'keydown', blockKey, true);
					main_core.Event.unbind(wrapper, 'keyup', blockKey, true);
					main_core.Event.unbind(wrapper, 'mouseenter', show);
					main_core.Event.unbind(wrapper, 'mouseleave', hide);
					main_core.Event.unbind(wrapper, 'focusin', show);
					main_core.Event.unbind(wrapper, 'focusout', hide);
					const popup = main_popup.PopupManager.getPopupById(id);
					popup?.setAnimation(false);
					hint.hide();
					setTimeout(() => popup?.destroy(), 0);
					this.#restore(element, wrapper, changes, `${id}-description`);
				}
			};
		}
		#restore(element, wrapper, changes, descriptionId) {
			for (const change of changes) {
				this.#restoreAttribute(element, change, descriptionId);
			}
			if (element.parentNode === wrapper) {
				if (wrapper.parentNode) {
					main_core.Dom.insertBefore(element, wrapper);
				} else {
					main_core.Dom.remove(element);
				}
			}
			main_core.Dom.remove(wrapper);
		}
		#restoreAttribute(element, change, descriptionId) {
			const current = element.getAttribute(change.name);
			if (change.name === 'aria-describedby' && current !== change.applied) {
				const remaining = (current || '').split(/\s+/).filter(token => token !== descriptionId).join(' ');
				if (remaining) {
					element.setAttribute(change.name, remaining);
				} else {
					element.removeAttribute(change.name);
				}
				return;
			}
			if (current !== change.applied) {
				return;
			}
			if (main_core.Type.isNull(change.before)) {
				element.removeAttribute(change.name);
			} else {
				element.setAttribute(change.name, change.before);
			}
		}
		describe(availability = null) {
			const validated = mapScenario(availability);
			if (validated?.allowed) {
				return '';
			}
			const messages = [...new Set(validated?.reasons.map(reason => reason.message) || [])];
			for (const permission of validated?.missingPermissions || []) {
				if (!messages.some(message => message.includes(permission.name))) {
					messages.push(permission.name);
				}
			}
			return messages.join('\n') || main_core.Loc.getMessage('CRM_AI_LAUNCH_AVAILABILITY_ARIA_STATUS') || '';
		}
		dispose() {
			this.#disposed = true;
			for (const binding of this.#bindings.values()) {
				binding.release();
			}
			this.#bindings.clear();
		}
	}

	exports.LaunchAvailability = LaunchAvailability;
	exports.LaunchControl = LaunchControl;

})(this.BX.Crm.AI = this.BX.Crm.AI || {}, BX, BX.Main, BX.UI);
//# sourceMappingURL=launch-availability.bundle.js.map
