/**
 * @module settings-v2/notification-schedule/runtime/src/scoped-service
 */
jn.define('settings-v2/notification-schedule/runtime/src/scoped-service', (require, exports, module) => {
	class ScopedNotificationScheduleService
	{
		constructor(options)
		{
			this.scopeResolver = options.scopeResolver;
			this.serviceFactory = options.serviceFactory;
			this.services = new Map();
			this.unscopedService = null;
		}

		getService()
		{
			const resolvedScope = this.scopeResolver();
			const scope = typeof resolvedScope === 'string' && resolvedScope !== '' ? resolvedScope : null;
			if (scope === null)
			{
				if (this.unscopedService === null)
				{
					this.unscopedService = this.serviceFactory(null);
				}

				return this.unscopedService;
			}

			if (!this.services.has(scope))
			{
				this.services.set(scope, this.serviceFactory(scope));
			}

			return this.services.get(scope);
		}

		getState()
		{
			return this.getService().getState();
		}

		open()
		{
			return this.getService().open();
		}

		refreshAvailability()
		{
			return this.getService().refreshAvailability();
		}

		refresh()
		{
			return this.getService().refresh();
		}

		startEditing()
		{
			return this.getService().startEditing();
		}

		setDraft(draft)
		{
			return this.getService().setDraft(draft);
		}

		save()
		{
			return this.getService().save();
		}

		saveParams(params)
		{
			return this.getService().saveParams(params);
		}

		retrySave()
		{
			return this.getService().retrySave();
		}

		rebaseAndSave()
		{
			return this.getService().rebaseAndSave();
		}

		claimVacationPopup()
		{
			return this.getService().claimVacationPopup();
		}

		confirmVacationPopup(absenceId)
		{
			return this.getService().confirmVacationPopup(absenceId);
		}

		discard()
		{
			this.getService().discard();
		}
	}

	module.exports = { ScopedNotificationScheduleService };
});
