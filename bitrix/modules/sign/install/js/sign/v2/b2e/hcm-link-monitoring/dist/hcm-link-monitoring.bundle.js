/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_date) {
	'use strict';

	const BLOCK = 'sign-b2e-hcm-link-monitoring';
	const REFRESH_ACTION = 'sign.api_v1.b2e.hcmLinkMonitoring.getSummary';
	const REFRESH_COOLDOWN_MS = 30000;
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
		refreshError: `${BLOCK}-refresh-error`
	};
	const HEALTH_PHRASE = Object.freeze({
		noData: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_NO_DATA',
		ok: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_OK',
		unfinished: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_UNFINISHED',
		partial: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_PARTIAL',
		broken: 'SIGN_B2E_HCM_LINK_MONITORING_HEALTH_BROKEN'
	});
	const HEALTH_MODIFIER = Object.freeze({
		noData: '--no-data',
		ok: '--ok',
		unfinished: '--unfinished',
		partial: '--partial',
		broken: '--broken'
	});
	const COUNTER_COLUMNS = [{
		field: 'waiting',
		testId: 'waiting',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_WAITING',
		note: null
	}, {
		field: 'notPickedUp',
		testId: 'not-picked-up',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_NOT_PICKED_UP',
		note: null
	}, {
		field: 'inProgress',
		testId: 'in-progress',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_IN_PROGRESS',
		note: null
	}, {
		field: 'unfinished',
		testId: 'unfinished',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_UNFINISHED',
		note: null
	}, {
		field: 'canceled',
		testId: 'canceled',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_CANCELED',
		note: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_CANCELED_NOTE'
	}, {
		field: 'done',
		testId: 'done',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_DONE',
		note: null
	}, {
		field: 'total',
		testId: 'total',
		phrase: 'SIGN_B2E_HCM_LINK_MONITORING_COLUMN_TOTAL',
		note: null
	}];
	function phrase(code, replacements = null) {
		return main_core.Text.encode(main_core.Loc.getMessage(code, replacements) ?? '');
	}
	class HcmLinkMonitoring {
		#containerId;
		#summary;
		#body = null;
		#refreshButton = null;
		#hint = null;
		#refreshing = false;
		#cooldownUntil = 0;
		#cooldownTimer = null;
		constructor(options) {
			this.#containerId = options.containerId;
			this.#summary = options.summary;
		}
		render() {
			const container = document.getElementById(this.#containerId);
			if (container === null) {
				return;
			}
			main_core.Dom.clean(container);
			main_core.Dom.append(this.#renderRoot(), container);
		}
		async refresh() {
			if (this.#refreshing || this.#isCoolingDown()) {
				this.#updateRefreshState();
				return;
			}
			this.#refreshing = true;
			this.#updateRefreshState();
			try {
				this.#summary = await this.#readSummary();
				this.#redrawBody();
				await this.#announceHealth();
			} catch (exception) {
				await this.#notifyFailure(exception);
			} finally {
				this.#refreshing = false;
				this.#startCooldown();
			}
		}
		#renderRoot() {
			this.#body = this.#renderBody();
			return main_core.Tag.render`
			<div class="${BLOCK}" data-testid="${TESTID.root}">
				${this.#renderActions()}
				${this.#body}
			</div>
		`;
		}
		#renderBody() {
			return main_core.Tag.render`
			<div class="${BLOCK}__body">
				${this.#renderPortalLine()}
				${this.#renderCompanies()}
				${this.#renderCollectedAt()}
			</div>
		`;
		}
		#renderActions() {
			const hintId = `${this.#containerId}-refresh-hint`;
			this.#hint = main_core.Tag.render`
			<span class="${BLOCK}__refresh-hint" id="${hintId}" data-testid="${TESTID.refreshHint}"></span>
		`;
			const button = main_core.Tag.render`
			<button
				class="${BLOCK}__refresh"
				type="button"
				aria-describedby="${hintId}"
				data-testid="${TESTID.refresh}"
			>
				${phrase('SIGN_B2E_HCM_LINK_MONITORING_REFRESH')}
			</button>
		`;
			main_core.Event.bind(button, 'click', () => {
				void this.refresh();
			});
			this.#refreshButton = button;
			return main_core.Tag.render`
			<div class="${BLOCK}__actions">
				${button}
				${this.#hint}
			</div>
		`;
		}
		async #readSummary() {
			const response = await main_core.ajax.runAction(REFRESH_ACTION, {
				json: {}
			});
			const summary = response?.data;
			if (main_core.Type.isArrayFilled(response?.errors) || !main_core.Type.isPlainObject(summary) || !main_core.Type.isArray(summary.companies)) {
				throw response;
			}
			return summary;
		}
		#redrawBody() {
			const previous = this.#body;
			this.#body = this.#renderBody();
			if (previous !== null) {
				main_core.Dom.replace(previous, this.#body);
			}
		}
		async #announceHealth() {
			const health = this.#summary.portalHealth;
			const message = health === null ? main_core.Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESHED') : main_core.Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESHED_HEALTH', {
				'#HEALTH#': main_core.Loc.getMessage(HEALTH_PHRASE[health]) ?? ''
			});
			try {
				const {
					LiveAnnouncer
				} = await main_core.Runtime.loadExtension('ui.a11y');
				LiveAnnouncer.announce(message ?? '');
			} catch {
			}
		}
		async #notifyFailure(exception) {
			const errors = exception?.errors ?? [];
			const refusal = errors.find(error => main_core.Type.isStringFilled(error?.message))?.message;
			const content = refusal ?? main_core.Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESH_FAILED') ?? '';
			try {
				const {
					Center
				} = await main_core.Runtime.loadExtension('ui.notification');
				Center.notify({
					content: main_core.Text.encode(content),
					category: TESTID.refreshError,
					testId: TESTID.refreshError
				});
			} catch {
			}
		}
		#isCoolingDown() {
			return Date.now() < this.#cooldownUntil;
		}
		#startCooldown() {
			this.#cooldownUntil = Date.now() + REFRESH_COOLDOWN_MS;
			if (this.#cooldownTimer !== null) {
				clearTimeout(this.#cooldownTimer);
			}
			this.#cooldownTimer = setTimeout(() => {
				this.#cooldownTimer = null;
				this.#updateRefreshState();
			}, REFRESH_COOLDOWN_MS);
			this.#updateRefreshState();
		}
		#updateRefreshState() {
			const unavailable = this.#refreshing || this.#isCoolingDown();
			if (this.#refreshButton !== null) {
				this.#refreshButton.disabled = unavailable;
			}
			if (this.#hint !== null) {
				this.#hint.textContent = this.#refreshHint();
			}
		}
		#refreshHint() {
			if (this.#refreshing) {
				return main_core.Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESHING') ?? '';
			}
			if (this.#isCoolingDown()) {
				return main_core.Loc.getMessage('SIGN_B2E_HCM_LINK_MONITORING_REFRESH_COOLDOWN', {
					'#SECONDS#': String(Math.round(REFRESH_COOLDOWN_MS / 1000))
				}) ?? '';
			}
			return '';
		}
		#renderPortalLine() {
			const health = this.#summary.portalHealth;
			if (health === null) {
				return '';
			}
			return main_core.Tag.render`
			<div class="${BLOCK}__portal" data-testid="${TESTID.portal}">
				<span class="${BLOCK}__portal-title">
					${phrase('SIGN_B2E_HCM_LINK_MONITORING_PORTAL_TITLE')}
				</span>
				${this.#renderHealth(health, TESTID.portalHealth)}
			</div>
		`;
		}
		#renderCompanies() {
			if (this.#summary.companies.length === 0) {
				return main_core.Tag.render`
				<div class="${BLOCK}__empty" data-testid="${TESTID.empty}">
					${phrase('SIGN_B2E_HCM_LINK_MONITORING_EMPTY')}
				</div>
			`;
			}
			return main_core.Tag.render`
			<table class="${BLOCK}__table" data-testid="${TESTID.table}">
				${this.#renderTableHead()}
				<tbody>
					${this.#summary.companies.map(company => this.#renderCompany(company))}
				</tbody>
			</table>
		`;
		}
		#renderTableHead() {
			return main_core.Tag.render`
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
					${COUNTER_COLUMNS.map(column => this.#renderCounterColumn(column))}
				</tr>
			</thead>
		`;
		}
		#renderCounterColumn(column) {
			const note = column.note;
			if (note === null) {
				return main_core.Tag.render`
				<th class="${BLOCK}__column --counter" scope="col">
					<span class="${BLOCK}__column-title">${phrase(column.phrase)}</span>
				</th>
			`;
			}
			return this.#renderExplainedColumn(column, note);
		}
		#renderExplainedColumn(column, note) {
			const noteId = `${this.#containerId}-${column.testId}-note`;
			return main_core.Tag.render`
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
		#renderCompany(company) {
			return main_core.Tag.render`
			<tr class="${BLOCK}__company" data-testid="${TESTID.company}">
				<th class="${BLOCK}__cell --title" scope="row" data-testid="${TESTID.companyTitle}">
					${main_core.Text.encode(company.title)}
				</th>
				<td class="${BLOCK}__cell --text" data-testid="${TESTID.lastAnswer}">
					${this.#renderLastAnswer(company.lastAnswerAt)}
				</td>
				<td class="${BLOCK}__cell --text">
					${this.#renderHealth(company.health, TESTID.companyHealth)}
				</td>
				${COUNTER_COLUMNS.map(column => this.#renderCounter(company, column))}
			</tr>
		`;
		}
		#renderCounter(company, column) {
			return main_core.Tag.render`
			<td class="${BLOCK}__cell --counter" data-testid="${TESTID.counter}-${column.testId}">
				${String(company[column.field])}
			</td>
		`;
		}
		#renderHealth(health, testId) {
			return main_core.Tag.render`
			<span class="${BLOCK}__health ${HEALTH_MODIFIER[health]}" data-testid="${testId}">
				<span class="${BLOCK}__health-mark"></span>
				${phrase(HEALTH_PHRASE[health])}
			</span>
		`;
		}
		#renderLastAnswer(lastAnswerAt) {
			if (lastAnswerAt === null) {
				return phrase('SIGN_B2E_HCM_LINK_MONITORING_LAST_ANSWER_NEVER');
			}
			return main_core.Text.encode(this.#formatMoment(lastAnswerAt));
		}
		#renderCollectedAt() {
			return main_core.Tag.render`
			<div class="${BLOCK}__collected-at" data-testid="${TESTID.collectedAt}">
				${phrase('SIGN_B2E_HCM_LINK_MONITORING_COLLECTED_AT', {
			'#TIME#': this.#formatMoment(this.#summary.collectedAt)
		})}
			</div>
		`;
		}
		#formatMoment(moment) {
			const instant = new Date(moment);
			if (!main_core.Type.isNumber(instant.getTime())) {
				return '';
			}
			const format = [main_date.DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT')].filter(part => main_core.Type.isStringFilled(part)).join(' ');
			if (!main_core.Type.isStringFilled(format)) {
				return '';
			}
			return main_date.DateTimeFormat.format(format, main_date.Timezone.UserTime.getDate(Math.floor(instant.getTime() / 1000)));
		}
	}

	exports.HcmLinkMonitoring = HcmLinkMonitoring;
	exports.REFRESH_COOLDOWN_MS = REFRESH_COOLDOWN_MS;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Main);
//# sourceMappingURL=hcm-link-monitoring.bundle.js.map
