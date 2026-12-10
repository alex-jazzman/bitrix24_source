import { ajax, Dom, Event, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { DateTimeFormat, Timezone } from 'main.date';

import './style.css';

export type Health = 'noData' | 'ok' | 'unfinished' | 'partial' | 'broken';

export type CompanySummary = {
	id: number,
	title: string,
	health: Health,
	lastAnswerAt: string | null,
	waiting: number,
	notPickedUp: number,
	inProgress: number,
	unfinished: number,
	canceled: number,
	done: number,
	total: number,
};

export type Summary = {
	portalHealth: Health | null,
	collectedAt: string,
	companies: CompanySummary[],
};

export type HcmLinkMonitoringOptions = {
	containerId: string,
	summary: Summary,
};

type CounterField = 'waiting' | 'notPickedUp' | 'inProgress' | 'unfinished' | 'canceled' | 'done' | 'total';

/**
 * The two extensions the refresh needs and the first drawing of the page does not: the announcer speaks
 * only after a refresh brought something new, the balloon only after one was refused. Both are fetched
 * at that moment, so a person who never presses the button pays for neither.
 *
 * Both are read through `unknown`: loadExtension is declared as returning a list of exports while it
 * merges the namespaces of the asked extensions into one object.
 */
type Announcer = { announce(message: string, politeness?: string): void };
type NotificationCenter = { notify(options: { content: string, category: string, testId: string }): unknown };

type CounterColumn = {
	field: CounterField,
	testId: string,
	phrase: string,
	note: string | null,
};

const BLOCK = 'sign-b2e-hcm-link-monitoring';

const REFRESH_ACTION = 'sign.api_v1.b2e.hcmLinkMonitoring.getSummary';

/**
 * How long the button stays out of reach after an answer. The summary is an aggregate over a month of
 * jobs and is cached on the server for a minute, so a button held down would buy nothing but a stream
 * of those aggregates.
 */
export const REFRESH_COOLDOWN_MS: number = 30000;

const TESTID = {
	root: BLOCK,
	table: `${BLOCK}-table`,
	empty: `${BLOCK}-empty`,
	portal: `${BLOCK}-portal`,
	portalHealth: `${BLOCK}-portal-health`,
	company: `${BLOCK}-company`,
	companyTitle: `${BLOCK}-company-title`,
	companyHealth: `${BLOCK}-company-health`,
	lastAnswer: `${BLOCK}-company-last-answer`,
	counter: `${BLOCK}-counter`,
	canceledNote: `${BLOCK}-canceled-note`,
	canceledTitle: `${BLOCK}-canceled-title`,
	collectedAt: `${BLOCK}-collected-at`,
	countersCaption: `${BLOCK}-counters-caption`,
	verdictCaption: `${BLOCK}-verdict-caption`,
	refresh: `${BLOCK}-refresh`,
	refreshHint: `${BLOCK}-refresh-hint`,
	refreshError: `${BLOCK}-refresh-error`,
};

const HEALTH_PHRASE: Record<Health, string> = Object.freeze({
	noData: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_NO_DATA',
	ok: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_OK',
	unfinished: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_UNFINISHED',
	partial: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_PARTIAL',
	broken: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_BROKEN',
});

const HEALTH_MODIFIER: Record<Health, string> = Object.freeze({
	noData: '--no-data',
	ok: '--ok',
	unfinished: '--unfinished',
	partial: '--partial',
	broken: '--broken',
});

/**
 * The counter of the canceled jobs carries a note of its own: a job 1C never came for is canceled by the
 * portal in about six hours, so on a broken exchange it is this column that fills up while "not picked up"
 * stays near zero - and an administrator would otherwise look for the breakage in the wrong column.
 */
const COUNTER_COLUMNS: CounterColumn[] = [
	{
		field: 'waiting',
		testId: 'waiting',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_WAITING',
		note: null,
	},
	{
		field: 'notPickedUp',
		testId: 'not-picked-up',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_NOT_PICKED_UP',
		note: null,
	},
	{
		field: 'inProgress',
		testId: 'in-progress',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_IN_PROGRESS',
		note: null,
	},
	{
		field: 'unfinished',
		testId: 'unfinished',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_UNFINISHED',
		note: null,
	},
	{
		field: 'canceled',
		testId: 'canceled',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_CANCELED',
		note: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_CANCELED_NOTE',
	},
	{
		field: 'done',
		testId: 'done',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_DONE',
		note: null,
	},
	{
		field: 'total',
		testId: 'total',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_TOTAL',
		note: null,
	},
];

function phrase(code: string, replacements: Record<string, string> | null = null): string
{
	return Text.encode(Loc.getMessage(code, replacements) ?? '');
}

/**
 * The summary of the exchange of KEDO with 1C, as the page of the monitoring draws it.
 *
 * The page carries no grid: both the table of the companies with their counters and the block of the
 * verdict are drawn out of one structure, so stale numbers can never stand next to a fresh verdict. The
 * first drawing costs no request - the server puts the same structure into the constructor.
 */
export class HcmLinkMonitoring
{
	#containerId: string;
	#summary: Summary;
	#body: HTMLElement | null = null;
	#refreshButton: HTMLButtonElement | null = null;
	#hint: HTMLElement | null = null;
	#refreshing: boolean = false;
	#cooldownUntil: number = 0;
	#cooldownTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(options: HcmLinkMonitoringOptions)
	{
		this.#containerId = options.containerId;
		this.#summary = options.summary;
	}

	render(): void
	{
		const container = document.getElementById(this.#containerId);
		if (container === null)
		{
			return;
		}

		Dom.clean(container);
		Dom.append(this.#renderRoot(), container);
	}

	/**
	 * Reads the summary anew and puts the whole of it on the screen: the verdict and the counters are
	 * redrawn as one piece, so numbers of the previous answer can never stand next to a fresh verdict.
	 *
	 * A press the request or the cooldown has not let through asks for nothing and leaves the screen as
	 * it is - and so does a refusal: the data already read stay, and the person is told in a balloon.
	 */
	async refresh(): Promise<void>
	{
		if (this.#refreshing || this.#isCoolingDown())
		{
			this.#updateRefreshState();

			return;
		}

		this.#refreshing = true;
		this.#updateRefreshState();

		try
		{
			this.#summary = await this.#readSummary();
			this.#redrawBody();
			await this.#announceHealth();
		}
		catch (exception)
		{
			await this.#notifyFailure(exception);
		}
		finally
		{
			this.#refreshing = false;
			this.#startCooldown();
		}
	}

	#renderRoot(): HTMLElement
	{
		this.#body = this.#renderBody();

		return Tag.render`
			<div class="${BLOCK}" data-testid="${TESTID.root}">
				${this.#renderActions()}
				${this.#body}
			</div>
		`;
	}

	/**
	 * Everything the answer of the server rules lives here and nowhere else, so a refresh replaces this
	 * one node and the button above it keeps the state it counts its cooldown by.
	 */
	#renderBody(): HTMLElement
	{
		return Tag.render`
			<div class="${BLOCK}__body">
				${this.#renderPortalLine()}
				${this.#renderCompanies()}
				${this.#renderCollectedAt()}
			</div>
		`;
	}

	/**
	 * The button is drawn out of the tokens of the design system rather than built by its extension of
	 * buttons: that extension carries the popups, the counters and two whole sets of icons behind it, and
	 * a screen that only reads a summary would pay half a megabyte for one button.
	 */
	#renderActions(): HTMLElement
	{
		const hintId = `${this.#containerId}-refresh-hint`;

		this.#hint = Tag.render`
			<span class="${BLOCK}__refresh-hint" id="${hintId}" data-testid="${TESTID.refreshHint}"></span>
		`;

		// the hint next to the button is what says why the button is out of reach
		const button: HTMLButtonElement = Tag.render`
			<button
				class="${BLOCK}__refresh"
				type="button"
				aria-describedby="${hintId}"
				data-testid="${TESTID.refresh}"
			>
				${phrase('SIGN_B2E_HCM_LINK_MONITORING_REFRESH')}
			</button>
		`;

		Event.bind(button, 'click', () => {
			void this.refresh();
		});
		this.#refreshButton = button;

		return Tag.render`
			<div class="${BLOCK}__actions">
				${button}
				${this.#hint}
			</div>
		`;
	}

	/**
	 * The answer of the action is the same structure the constructor was given - one presenter on the
	 * server writes both - so anything shaped otherwise is a refusal and not a summary of an exchange
	 * nobody has.
	 */
	async #readSummary(): Promise<Summary>
	{
		// the action asks for no parameters, but every controller of the module stands behind a prefilter
		// of the content type: `json` is what puts the header of JSON on the request, and the empty object
		// is the whole of its body
		const response = await ajax.runAction(REFRESH_ACTION, { json: {} });
		const summary = response?.data;

		if (Type.isArrayFilled(response?.errors) || !Type.isPlainObject(summary) || !Type.isArray(summary.companies))
		{
			throw response;
		}

		return summary as Summary;
	}

	#redrawBody(): void
	{
		const previous = this.#body;
		this.#body = this.#renderBody();

		if (previous !== null)
		{
			Dom.replace(previous, this.#body);
		}
	}

	async #announceHealth(): Promise<void>
	{
		const health = this.#summary.portalHealth;
		const message = health === null
			? Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESHED')
			: Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESHED_HEALTH', {
				'#HEALTH#': Loc.getMessage(HEALTH_PHRASE[health]) ?? '',
			});

		try
		{
			const { LiveAnnouncer } = await Runtime.loadExtension('ui.a11y') as unknown as { LiveAnnouncer: Announcer };
			LiveAnnouncer.announce(message ?? '');
		}
		catch
		{
			// the summary is already on the screen; an announcement that never arrived does not undo it
		}
	}

	/**
	 * The refusal is told in the words of the server, and where it brought none - in ours: a balloon
	 * without a text says nothing about what went wrong. A series of refusals keeps refreshing that one
	 * balloon instead of stacking identical ones.
	 */
	async #notifyFailure(exception: unknown): Promise<void>
	{
		const errors = (exception as { errors?: Array<{ message?: string }> })?.errors ?? [];
		const refusal = errors.find((error: { message?: string }) => Type.isStringFilled(error?.message))?.message;
		const content = refusal ?? Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESH_FAILED') ?? '';

		try
		{
			const { Center } = await Runtime.loadExtension('ui.notification') as unknown as { Center: NotificationCenter };
			Center.notify({
				content: Text.encode(content),
				category: TESTID.refreshError,
				testId: TESTID.refreshError,
			});
		}
		catch
		{
			// nothing is left to tell the refusal with, and the data on the screen stay as they were
		}
	}

	#isCoolingDown(): boolean
	{
		return Date.now() < this.#cooldownUntil;
	}

	#startCooldown(): void
	{
		this.#cooldownUntil = Date.now() + REFRESH_COOLDOWN_MS;

		if (this.#cooldownTimer !== null)
		{
			clearTimeout(this.#cooldownTimer);
		}

		this.#cooldownTimer = setTimeout(() => {
			this.#cooldownTimer = null;
			this.#updateRefreshState();
		}, REFRESH_COOLDOWN_MS);

		this.#updateRefreshState();
	}

	#updateRefreshState(): void
	{
		const unavailable = this.#refreshing || this.#isCoolingDown();
		if (this.#refreshButton !== null)
		{
			this.#refreshButton.disabled = unavailable;
		}

		if (this.#hint !== null)
		{
			this.#hint.textContent = this.#refreshHint();
		}
	}

	#refreshHint(): string
	{
		if (this.#refreshing)
		{
			return Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESHING') ?? '';
		}

		if (this.#isCoolingDown())
		{
			return Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESH_COOLDOWN', {
				'#SECONDS#': String(Math.round(REFRESH_COOLDOWN_MS / 1000)),
			}) ?? '';
		}

		return '';
	}

	/**
	 * The portal gets a line of its own only when the server gave it a verdict: while at least one company
	 * still exchanges, the portal has nothing to say above the table, and every company keeps its own line
	 * there anyway.
	 */
	#renderPortalLine(): HTMLElement | string
	{
		const health = this.#summary.portalHealth;
		if (health === null)
		{
			return '';
		}

		return Tag.render`
			<div class="${BLOCK}__portal" data-testid="${TESTID.portal}">
				<span class="${BLOCK}__portal-title">
					${phrase('SIGN_B2E_HCM_LINK_MONITORING_PORTAL_TITLE')}
				</span>
				${this.#renderHealth(health, TESTID.portalHealth)}
			</div>
		`;
	}

	#renderCompanies(): HTMLElement
	{
		if (this.#summary.companies.length === 0)
		{
			return Tag.render`
				<div class="${BLOCK}__empty" data-testid="${TESTID.empty}">
					${phrase('SIGN_B2E_HCM_LINK_MONITORING_EMPTY')}
				</div>
			`;
		}

		return Tag.render`
			<table class="${BLOCK}__table" data-testid="${TESTID.table}">
				${this.#renderTableHead()}
				<tbody>
					${this.#summary.companies.map((company: CompanySummary) => this.#renderCompany(company))}
				</tbody>
			</table>
		`;
	}

	/**
	 * The two windows of the summary differ, so each is named over the columns it rules: the verdict is read
	 * over the last day, the counters over the last month.
	 */
	#renderTableHead(): HTMLElement
	{
		return Tag.render`
			<thead class="${BLOCK}__head">
				<tr>
					<th class="${BLOCK}__column --text" scope="col" rowspan="2">
						${phrase('SIGN_B2E_HCM_LINK_MONITORING_COLUMN_COMPANY')}
					</th>
					<th class="${BLOCK}__column --text" scope="col" rowspan="2">
						${phrase('SIGN_B2E_HCM_LINK_MONITORING_COLUMN_LAST_ANSWER')}
					</th>
					<th
						class="${BLOCK}__column --text"
						scope="col"
						rowspan="2"
						data-testid="${TESTID.verdictCaption}"
					>
						${phrase('SIGN_B2E_HCM_LINK_MONITORING_COLUMN_VERDICT')}
					</th>
					<th
						class="${BLOCK}__column --group"
						scope="colgroup"
						colspan="${String(COUNTER_COLUMNS.length)}"
						data-testid="${TESTID.countersCaption}"
					>
						${phrase('SIGN_B2E_HCM_LINK_MONITORING_COLUMN_COUNTERS')}
					</th>
				</tr>
				<tr>
					${COUNTER_COLUMNS.map((column: CounterColumn) => this.#renderCounterColumn(column))}
				</tr>
			</thead>
		`;
	}

	#renderCounterColumn(column: CounterColumn): HTMLElement
	{
		const note = column.note;
		if (note === null)
		{
			return Tag.render`
				<th class="${BLOCK}__column --counter" scope="col">
					<span class="${BLOCK}__column-title">${phrase(column.phrase)}</span>
				</th>
			`;
		}

		return this.#renderExplainedColumn(column, note);
	}

	/**
	 * A column that explains itself carries its explanation in a hint: ten lines of text standing under
	 * the header used to grow the head of the whole table. The note keeps its place in the markup and the
	 * header keeps being described by it, so a person reading the screen with a keyboard or a screen
	 * reader meets the explanation where the eye finds it by the icon.
	 */
	#renderExplainedColumn(column: CounterColumn, note: string): HTMLElement
	{
		const noteId = `${this.#containerId}-${column.testId}-note`;

		return Tag.render`
			<th class="${BLOCK}__column --counter --explained" scope="col">
				<div
					class="${BLOCK}__column-title --with-note"
					tabindex="0"
					aria-describedby="${noteId}"
					data-testid="${TESTID.canceledTitle}"
				>
					${phrase(column.phrase)}
				</div>
				<span class="${BLOCK}__column-note" id="${noteId}" data-testid="${TESTID.canceledNote}">
					${phrase(note)}
				</span>
			</th>
		`;
	}

	#renderCompany(company: CompanySummary): HTMLElement
	{
		return Tag.render`
			<tr class="${BLOCK}__company" data-testid="${TESTID.company}">
				<th class="${BLOCK}__cell --title" scope="row" data-testid="${TESTID.companyTitle}">
					${Text.encode(company.title)}
				</th>
				<td class="${BLOCK}__cell --text" data-testid="${TESTID.lastAnswer}">
					${this.#renderLastAnswer(company.lastAnswerAt)}
				</td>
				<td class="${BLOCK}__cell --text">
					${this.#renderHealth(company.health, TESTID.companyHealth)}
				</td>
				${COUNTER_COLUMNS.map((column: CounterColumn) => this.#renderCounter(company, column))}
			</tr>
		`;
	}

	#renderCounter(company: CompanySummary, column: CounterColumn): HTMLElement
	{
		return Tag.render`
			<td class="${BLOCK}__cell --counter" data-testid="${TESTID.counter}-${column.testId}">
				${String(company[column.field])}
			</td>
		`;
	}

	#renderHealth(health: Health, testId: string): HTMLElement
	{
		return Tag.render`
			<span class="${BLOCK}__health ${HEALTH_MODIFIER[health]}" data-testid="${testId}">
				<span class="${BLOCK}__health-mark"></span>
				${phrase(HEALTH_PHRASE[health])}
			</span>
		`;
	}

	#renderLastAnswer(lastAnswerAt: string | null): string
	{
		if (lastAnswerAt === null)
		{
			return phrase('SIGN_B2E_HCM_LINK_MONITORING_LAST_ANSWER_NEVER');
		}

		return Text.encode(this.#formatMoment(lastAnswerAt));
	}

	#renderCollectedAt(): HTMLElement
	{
		return Tag.render`
			<div class="${BLOCK}__collected-at" data-testid="${TESTID.collectedAt}">
				${phrase('SIGN_B2E_HCM_LINK_MONITORING_COLLECTED_AT', {
					'#TIME#': this.#formatMoment(this.#summary.collectedAt),
				})}
			</div>
		`;
	}

	/**
	 * The moments come from the server as ISO-8601, which fixes the instant but not the clock it is read by:
	 * on this product the clock of a person is the timezone of their profile and not the one of the device,
	 * so the instant is moved into it before the culture of the portal writes it down. A culture that gave
	 * neither format leaves the moment unwritten rather than printed in a shape nobody on the portal reads.
	 */
	#formatMoment(moment: string): string
	{
		const instant = new Date(moment);
		if (!Type.isNumber(instant.getTime()))
		{
			return '';
		}

		const format = [
			DateTimeFormat.getFormat('SHORT_DATE_FORMAT'),
			DateTimeFormat.getFormat('SHORT_TIME_FORMAT'),
		]
			.filter((part: string | null) => Type.isStringFilled(part))
			.join(' ');

		if (!Type.isStringFilled(format))
		{
			return '';
		}

		return DateTimeFormat.format(format, Timezone.UserTime.getDate(Math.floor(instant.getTime() / 1000)));
	}
}
