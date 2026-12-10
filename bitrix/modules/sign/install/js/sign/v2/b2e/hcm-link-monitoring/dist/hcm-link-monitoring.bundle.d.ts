/* eslint-disable */
type Health = 'noData' | 'ok' | 'unfinished' | 'partial' | 'broken';

type CompanySummary = {
	id: number;
	title: string;
	health: Health;
	lastAnswerAt: string | null;
	waiting: number;
	notPickedUp: number;
	inProgress: number;
	unfinished: number;
	canceled: number;
	done: number;
	total: number;
};

type Summary = {
	portalHealth: Health | null;
	collectedAt: string;
	companies: CompanySummary[];
};

type HcmLinkMonitoringOptions = {
	containerId: string;
	summary: Summary;
};

declare namespace BX.Sign.V2.B2e {
	/**
	 * How long the button stays out of reach after an answer. The summary is an aggregate over a month of
	 * jobs and is cached on the server for a minute, so a button held down would buy nothing but a stream
	 * of those aggregates.
	 */
	const REFRESH_COOLDOWN_MS: number;

	/**
	 * The summary of the exchange of KEDO with 1C, as the page of the monitoring draws it.
	 *
	 * The page carries no grid: both the table of the companies with their counters and the block of the
	 * verdict are drawn out of one structure, so stale numbers can never stand next to a fresh verdict. The
	 * first drawing costs no request - the server puts the same structure into the constructor.
	 */
	class HcmLinkMonitoring {
		constructor(options: HcmLinkMonitoringOptions);
		render(): void;
		/**
		 * Reads the summary anew and puts the whole of it on the screen: the verdict and the counters are
		 * redrawn as one piece, so numbers of the previous answer can never stand next to a fresh verdict.
		 *
		 * A press the request or the cooldown has not let through asks for nothing and leaves the screen as
		 * it is - and so does a refusal: the data already read stay, and the person is told in a balloon.
		 */
		refresh(): Promise<void>;
	}
}
