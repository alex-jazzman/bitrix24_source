jn.define('invitation-counter', (require, exports, module) => {
	const projectInvitationCounters = (currentCounters = {}, updates = {}) => {
		const counters = { ...currentCounters, ...updates };
		const approvals = Number(counters.wait_confirmation);
		counters.total_invitation = Number.isFinite(approvals) && approvals > 0 ? approvals : 0;

		return counters;
	};

	module.exports = { projectInvitationCounters };
});
