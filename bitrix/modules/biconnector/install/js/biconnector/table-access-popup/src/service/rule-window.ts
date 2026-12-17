import { Runtime } from 'main.core';

const ROW_RULES_EXTENSION = 'biconnector.row-rules';

/** A rule as the window of a rule hands it back once saved; only these fields are read here. */
export type SavedRule = {
	id: number,
	tableCode: string,
};

export type RuleWindowOptions = {
	// The rule to change; without it the window makes a new rule of the table.
	id?: number,
	tableCode: string,
	// The loader of extensions never settles on a failed network: past this time the window is reported not loaded.
	timeout: number,
	// The window is not opened when the one who asked for it is gone by the time it is loaded.
	isCancelled: () => boolean,
	onBeforeOpen: () => void,
	onSaved: (rule: SavedRule) => void,
	// The rule to change is deleted meanwhile.
	onGone?: () => void,
};

/**
 * Opens the window of a rule with the table locked. The window is a module of its own: it is loaded on demand, not
 * with every screen of rights. Rejects when it is not loaded in time or fails to load.
 */
export function openRuleWindow(options: RuleWindowOptions): Promise<void>
{
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((resolve, reject) => {
		timer = setTimeout(() => reject(new Error('The window of a rule is not loaded in time')), options.timeout);
	});

	return Promise.race([Runtime.loadExtension(ROW_RULES_EXTENSION), timeout])
		.then((exports: Record<string, any>) => {
			if (options.isCancelled())
			{
				return;
			}

			options.onBeforeOpen();
			exports.RowRulePopup.open({
				id: options.id,
				tableCode: options.tableCode,
				onSaved: options.onSaved,
				onGone: options.onGone,
			});
		})
		.finally(() => clearTimeout(timer))
	;
}
