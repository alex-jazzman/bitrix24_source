/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Const {
		/**
		 * Transport timing thresholds (P2.T2 / AC-074).
		 *
		 * offlineEscalationThreshold is the grace period an offline transfer waits before
		 * its "waiting for network" sub-state escalates to a terminal transport error. It is
		 * sized by what AC-074 is actually about: an everyday network break - switching Wi-Fi
		 * to LTE, changing an access point - has to end BEFORE the escalation, or the branch
		 * that waits for the network and resumes from the last confirmed chunk is never
		 * observed in practice. That is what the earlier 10 s failed to do, and 60 s is the
		 * top of the ~45-60 s the ADR calls normative for it.
		 *
		 * It stays strictly below the ownership dead threshold (P4/Q-F2, 90 s) so that a live
		 * owner's network stall is never mistaken for its death by a peer tab. Raising it
		 * delays nothing else: a quota refusal is a terminal server answer, not a lost
		 * network, and travels the reportTransportError branch at once (ALG-F2).
		 */
		const Thresholds: Readonly<{
			offlineEscalationThreshold: 60000;
			autoHideCompletedMs: 10000;
			commitJoinWindow: 4500;
			commitBatchSize: 25;
			initialAdmission: 8;
			onlineResumeJitter: 30000;
			coreLoadTimeout: 30000;
			rateLimitRetryDelay: 5000;
			rateLimitRetryMaxDelay: 60000;
		}>;

		/**
		 * OS bookkeeping files a folder always drags along, which `ui.uploader.core` refuses
		 * to transfer: `Uploader#addFile()` returns null for them, silently and without an
		 * event (see `ui/install/js/ui/uploader/core/src/uploader.ts`, `#ignoredFileNames`).
		 *
		 * They are never a user's choice - the picker drops them before enqueue, so they do
		 * not inflate the element count, the byte total or the queue with work that can
		 * never be transferred. Matching is case-insensitive, as it is in the uploader.
		 *
		 * This mirrors the platform default. A portal that widens `ignoredFileNames`
		 * globally is not read here (a const carries no dependency): such a file simply
		 * reaches the transport, where a refused addFile() is reported as a terminal
		 * error - so it can never hang the queue either way.
		 */
		const IgnoredFileNames: readonly string[];

		function isIgnoredFileName(name: string): boolean;
	}
}

export {};
