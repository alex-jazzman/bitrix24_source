import {
	isConfirmRequiredError,
	isDeniedError,
	isInUseError,
	isInUseLockedError,
	isNotFoundError,
	RuleError,
} from '../../const/rule-error/rule-error';
import { rowRuleService } from '../../infrastructure/service/row-rule-service/row-rule-service';
import { mapField, mapRuleFields } from '../../infrastructure/service/row-rule-service/mappers';
import type { FieldDto } from '../../infrastructure/service/row-rule-service/types';
import { useCatalogStore } from '../../model/catalog/catalog';
import { useRuleDraftStore } from '../../model/rule-draft/rule-draft';
import type {
	DraftErrorField,
	DraftErrors,
	Field,
	Rule,
	RuleOperator,
} from '../../model/rule/types';
import { normalizeValues, validateDraft } from '../validate-rule/validate-rule';

export type SaveResult = {
	status: 'saved',
	rule: Rule,
} | {
	status: 'invalid',
} | {
	status: 'duplicate',
	existingId: number,
} | {
	status: 'failed',
	error: RuleError,
} | {
	// The right or the feature is gone: a retry fails the same way.
	status: 'denied',
	error: RuleError,
} | {
	// The rule was deleted while the window was open.
	status: 'gone',
	error: RuleError,
} | {
	// The rule is used: it is saved again with the token once the user confirms.
	status: 'confirm',
	usageCount: number,
	confirmToken: string,
} | {
	// The rule became used while it was edited and the user may not edit table rights.
	status: 'readOnly',
	error: RuleError,
} | {
	// The rule became used while its table or field was changed: it is loaded again as it is stored.
	status: 'locked',
	usageCount: number,
};

const DUPLICATE_CODE = 'ROW_RULE_DUPLICATE';
const IN_USE_TOO_FEW_VALUES_CODE = 'ROW_RULE_IN_USE_TOO_FEW_VALUES';
const DRAFT_ERROR_FIELDS: ReadonlySet<string> = new Set<DraftErrorField>([
	'tableCode',
	'fieldCode',
	'operator',
	'values',
	'description',
]);

function isDraftErrorField(field: string | null): field is DraftErrorField
{
	return field !== null && DRAFT_ERROR_FIELDS.has(field);
}

export class RuleEditFeature
{
	readonly #draft: ReturnType<typeof useRuleDraftStore>;
	readonly #catalog: ReturnType<typeof useCatalogStore>;

	constructor()
	{
		this.#draft = useRuleDraftStore();
		this.#catalog = useCatalogStore();
	}

	/**
	 * Fills the draft: empty for a new rule, from the server for an existing one.
	 * Rejects with RuleError when the rule cannot be loaded.
	 */
	async open(id: number | null): Promise<void>
	{
		this.#draft.reset();
		this.#catalog.setField(null);
		if (id === null)
		{
			return;
		}

		await this.#loadRule(id);
	}

	/**
	 * Fills the draft of a new rule with the definition of the rule `id`.
	 * Rejects with RuleError when the rule cannot be loaded.
	 */
	async openCopy(id: number): Promise<void>
	{
		this.#draft.reset();
		this.#catalog.setField(null);
		await this.#loadRule(id, true);
	}

	selectTable(code: string): void
	{
		this.#draft.setTable(code);
		this.#catalog.setField(null);
	}

	/**
	 * Takes the column chosen in its selector together with the descriptor of the column provider.
	 * The column of the open rule comes back the same way once its selector loads it, and keeps the values.
	 */
	selectField(code: string, descriptor: Record<string, unknown> | null): void
	{
		if (code !== this.#draft.fieldCode)
		{
			this.#draft.setField(code);
		}

		this.#catalog.setField(descriptor === null ? null : mapField({ ...descriptor, code } as FieldDto));
	}

	/**
	 * @param confirmToken Token of the confirmation of a used rule, from the `confirm` result.
	 */
	async save(confirmToken?: string): Promise<SaveResult>
	{
		const draft = this.#draft;
		const field = this.#currentField();
		const values = normalizeValues(draft.values, field);
		const errors = validateDraft({
			tableCode: draft.tableCode,
			fieldCode: draft.fieldCode,
			operator: draft.operator,
			values,
			isUsed: draft.isUsed,
		}, field);
		draft.errors = errors;
		if (Object.keys(errors).length > 0)
		{
			return { status: 'invalid' };
		}

		const fields = mapRuleFields({
			tableCode: draft.tableCode,
			fieldCode: draft.fieldCode,
			operator: draft.operator as RuleOperator,
			values,
			description: draft.description,
		});

		let rule: Rule;
		try
		{
			rule = draft.id === null
				? await rowRuleService.add(fields)
				: await rowRuleService.update(draft.id, fields, confirmToken);
		}
		catch (reason)
		{
			return this.#handleSaveError(RuleError.from(reason));
		}

		draft.loadFrom(rule);

		return { status: 'saved', rule };
	}

	async #handleSaveError(error: RuleError): Promise<SaveResult>
	{
		if (isConfirmRequiredError(error) && error.confirmToken !== null)
		{
			this.#draft.markUsed(error.usageCount);

			return {
				status: 'confirm',
				usageCount: error.usageCount ?? this.#draft.usageCount,
				confirmToken: error.confirmToken,
			};
		}

		// The window turns into the view of the rule: it shows the stored rule, as its copy does, not the refused input.
		if (isInUseError(error))
		{
			if (this.#draft.id !== null)
			{
				try
				{
					await this.#loadRule(this.#draft.id);
				}
				catch (reason)
				{
					return this.#failure(RuleError.from(reason));
				}
			}
			this.#draft.markReadOnly(error.usageCount);

			return { status: 'readOnly', error };
		}

		// The values were entered for another table or field, so the stored rule replaces the whole draft.
		if (isInUseLockedError(error) && this.#draft.id !== null)
		{
			try
			{
				await this.#loadRule(this.#draft.id);
			}
			catch (reason)
			{
				return this.#failure(RuleError.from(reason));
			}
			this.#draft.markUsed(error.usageCount);

			return { status: 'locked', usageCount: this.#draft.usageCount };
		}

		if (error.code === DUPLICATE_CODE && error.existingId !== null)
		{
			try
			{
				await this.#loadRule(error.existingId);
			}
			catch (reason)
			{
				return this.#failure(RuleError.from(reason));
			}

			return { status: 'duplicate', existingId: error.existingId };
		}

		// The rule may have been assigned to a cell while it was edited: the window turns to the used rule.
		if (error.code === IN_USE_TOO_FEW_VALUES_CODE)
		{
			this.#draft.markUsed(error.usageCount);
		}

		if (isDraftErrorField(error.field))
		{
			const errors: DraftErrors = { ...this.#draft.errors };
			errors[error.field] = {
				code: 'server',
				message: error.message,
				...(error.index === null ? {} : { index: error.index }),
			};
			this.#draft.errors = errors;

			return { status: 'invalid' };
		}

		return this.#failure(error);
	}

	#failure(error: RuleError): SaveResult
	{
		if (isNotFoundError(error))
		{
			return { status: 'gone', error };
		}

		return isDeniedError(error) ? { status: 'denied', error } : { status: 'failed', error };
	}

	// A copy is detached in the same step as it is loaded: the form renders its selectors once for both changes.
	async #loadRule(id: number, isCopy: boolean = false): Promise<void>
	{
		const rule = await rowRuleService.get(id);
		const { tableCode, fieldCode } = this.#draft;
		this.#draft.loadFrom(rule);
		if (isCopy)
		{
			this.#draft.detach();
		}

		// The selectors stay as they are for the same column (a duplicate), so its descriptor is not sent again.
		if (this.#draft.tableCode !== tableCode || this.#draft.fieldCode !== fieldCode)
		{
			this.#catalog.setField(null);
		}
	}

	#currentField(): Field | null
	{
		return this.#catalog.findField(this.#draft.fieldCode);
	}
}
