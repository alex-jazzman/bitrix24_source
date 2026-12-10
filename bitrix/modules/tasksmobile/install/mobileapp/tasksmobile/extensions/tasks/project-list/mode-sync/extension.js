/**
 * @module tasks/project-list/mode-sync
 */
jn.define('tasks/project-list/mode-sync', (require, exports, module) => {
	/**
	 * Brings the mode of a project list screen in line with the answer of the server.
	 *
	 * A screen is built in the mode mirrored on the device (`UnifiedFiltersFeature.isEnabled()`), so
	 * that it does not wait for the network before its first render. That mirrored value can be a
	 * generation behind: a start right after the flag of the module was switched has the old value, or
	 * nothing at all. The window that leaves open is the one the list cannot recover from on its own -
	 * the drawer of the unified filter shows conditions the server already throws away
	 * (`ProjectFilterState::resolveFieldValues`), so the list stays wide until the screen is opened
	 * again.
	 *
	 * The mode is asked for at the moment the answer arrives and not captured when the question was
	 * asked: every list of the module waits on one request, so a screen that has switched in between
	 * must not be switched a second time.
	 */
	class ProjectListModeSync
	{
		/**
		 * @param {ProjectListModeSyncParams} params
		 */
		constructor({ resolveMode, getCurrentMode, onSwitch })
		{
			this.resolveMode = resolveMode;
			this.getCurrentMode = getCurrentMode;
			this.onSwitch = onSwitch;
		}

		/**
		 * @return {Promise<void>} resolved once the answer has been weighed, so that a caller who
		 *         wants to wait for it can; a screen does not and lets it run.
		 */
		run()
		{
			return this.resolveMode()
				.then((enabled) => {
					if (enabled === this.getCurrentMode())
					{
						return;
					}

					this.onSwitch(enabled);
				})
				// an answer that never came leaves the screen in the mode it started in: the mirrored
				// value is the best one available, and the next start asks again
				.catch(console.error);
		}
	}

	module.exports = { ProjectListModeSync };
});
