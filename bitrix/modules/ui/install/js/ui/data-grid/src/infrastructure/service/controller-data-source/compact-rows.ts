import { Type } from 'main.core';

import { CellType } from '../../../const/const';
import {
	type CellAction,
	type CellValue,
	type EnumOption,
	type GridColumn,
	type UserValue,
} from '../../../model/grid/types';
import { type CellActionDto, type CompactCellAction, type CompactDictionariesDto, type GridRowDto } from './types';

/** The format of Bitrix\UI\DataGrid\CompactFormat. */
export const COMPACT_FORMAT = 2;

type Shared<T> = {
	json: string,
	value: T,
};

type ActionDefinition = {
	key: string,
	definition: CellActionDto,
};

type AnswerDictionaries = {
	users: Map<number, UserValue>,
	options: Map<string, Map<string, EnumOption>>,
	actions: ActionDefinition[],
};

/**
 * Expands the rows of an answer in format 2 back into the values the cells take: an enum cell gets
 * the option of its column, a person the user of the answer, a cell action its title and icon. A person,
 * an option or an action met again, in this answer or an earlier one, is the same object, so the rows
 * share it rather than hold copies of it. An answer of a server that does not know the format is taken
 * as it is.
 */
export class CompactRows
{
	#columns: Map<string, GridColumn> = new Map();
	#columnOptions: Map<string, Map<string, EnumOption>> = new Map();
	#users: Map<number, Shared<UserValue>> = new Map();
	#options: Map<string, Shared<EnumOption>> = new Map();
	#actions: Map<string, CellAction> = new Map();

	/** The rows are expanded by the types and the options of the columns of the schema. */
	setColumns(columns: GridColumn[]): void
	{
		this.#columns = new Map(columns.map((column: GridColumn): [string, GridColumn] => [column.id, column]));
		this.#columnOptions = new Map(columns.map((column: GridColumn): [string, Map<string, EnumOption>] => [
			column.id,
			new Map((column.options ?? []).map((option: EnumOption): [string, EnumOption] => [option.id, option])),
		]));
	}

	hasColumns(): boolean
	{
		return this.#columns.size > 0;
	}

	expand(rows: GridRowDto[], answer: CompactDictionariesDto): GridRowDto[]
	{
		if (answer.format !== COMPACT_FORMAT)
		{
			return rows;
		}

		const dictionaries = this.#readDictionaries(answer);

		return rows.map((row: GridRowDto): GridRowDto => this.#expandRow(row, dictionaries));
	}

	/**
	 * A row given as Row::toArray() gives it, as by a pull event, with the values of format 2 expanded as well: an option
	 * id gets the option of its column and a person id the one met in an earlier answer, as in a compact answer
	 * without them. Its cell actions are taken as they are.
	 */
	expandKnown(row: GridRowDto): GridRowDto
	{
		const users = new Map([...this.#users].map(([id, user]: [number, Shared<UserValue>]): [number, UserValue] => {
			return [id, user.value];
		}));

		return { ...row, values: this.#expandValues(row, { users, options: new Map(), actions: [] }) };
	}

	#readDictionaries(answer: CompactDictionariesDto): AnswerDictionaries
	{
		const users = new Map((answer.users ?? []).map((user: UserValue): [number, UserValue] => {
			return [user.id, this.#share(this.#users, user.id, user)];
		}));
		const options = new Map(Object.entries(answer.options ?? {}).map(
			([columnId, items]: [string, EnumOption[]]): [string, Map<string, EnumOption>] => [
				columnId,
				new Map(items.map((option: EnumOption): [string, EnumOption] => {
					return [option.id, this.#share(this.#options, `${columnId}\n${option.id}`, option)];
				})),
			],
		));

		const actions = (answer.cellActions ?? []).map((definition: CellActionDto): ActionDefinition => {
			return { key: JSON.stringify(definition), definition };
		});

		return { users, options, actions };
	}

	#share<K, T>(cache: Map<K, Shared<T>>, key: K, value: T): T
	{
		const json = JSON.stringify(value);
		const known = cache.get(key);
		if (known?.json === json)
		{
			return known.value;
		}

		cache.set(key, { json, value });

		return value;
	}

	#expandValues(row: GridRowDto, dictionaries: AnswerDictionaries): { [columnId: string]: CellValue }
	{
		const values: { [columnId: string]: CellValue } = {};
		Object.entries(row.values ?? {}).forEach(([columnId, value]: [string, CellValue]): void => {
			const column = this.#columns.get(columnId);
			values[columnId] = column ? this.#expandValue(column, value, dictionaries) : value;
		});

		return values;
	}

	#expandRow(row: GridRowDto, dictionaries: AnswerDictionaries): GridRowDto
	{
		const result: GridRowDto = { ...row, values: this.#expandValues(row, dictionaries) };
		if (row.actions)
		{
			result.actions = Object.fromEntries(Object.entries(row.actions).map(
				([columnId, actions]: [string, CompactCellAction[]]): [string, CellAction[]] => [
					columnId,
					actions.map((action: CompactCellAction): CellAction => {
						return Type.isArray(action) ? this.#getAction(dictionaries.actions, action[0], action[1]) : action;
					}),
				],
			));
		}

		return result;
	}

	#expandValue(column: GridColumn, value: CellValue, dictionaries: AnswerDictionaries): CellValue
	{
		if (value === null || value === undefined)
		{
			return value;
		}

		switch (column.type)
		{
			case CellType.Enum:
				return Type.isArray(value)
					? value.map((option: CellValue): CellValue => this.#getOption(column.id, option, dictionaries)) as CellValue
					: this.#getOption(column.id, value, dictionaries);
			case CellType.User:
			case CellType.Users:
				return Type.isArray(value) ? this.#getUsers(value, dictionaries) : this.#getUser(value, dictionaries);
			case CellType.Avatars:
				return this.#expandUserLists(value, ['heads', 'members'], dictionaries);
			case CellType.TwoLines:
				return this.#expandUserLists(value, ['users'], dictionaries);
			default:
				return value;
		}
	}

	#getOption(columnId: string, option: CellValue, dictionaries: AnswerDictionaries): CellValue
	{
		if (!Type.isString(option))
		{
			return option;
		}

		return dictionaries.options.get(columnId)?.get(option)
			?? this.#columnOptions.get(columnId)?.get(option)
			?? { id: option, text: option, style: 'tinted' };
	}

	#getUser(user: CellValue, dictionaries: AnswerDictionaries): CellValue
	{
		if (!Type.isNumber(user))
		{
			return user;
		}

		return dictionaries.users.get(user) ?? { id: user, name: `#${user}` };
	}

	#getUsers(users: CellValue[], dictionaries: AnswerDictionaries): CellValue
	{
		return users.map((user: CellValue): CellValue => this.#getUser(user, dictionaries)) as CellValue;
	}

	#expandUserLists(value: CellValue, keys: string[], dictionaries: AnswerDictionaries): CellValue
	{
		if (!Type.isPlainObject(value))
		{
			return value;
		}

		const result = { ...value as { [key: string]: unknown } };
		keys.forEach((key: string): void => {
			if (Type.isArray(result[key]))
			{
				result[key] = this.#getUsers(result[key] as CellValue[], dictionaries);
			}
		});

		return result;
	}

	/** An action and its state are one object for all the rows: none of them changes it in place. */
	#getAction(actions: ActionDefinition[], index: number, active: boolean): CellAction
	{
		const { key, definition } = actions[index] ?? { key: '', definition: { id: '', title: '' } };
		let action = this.#actions.get(`${key}\n${active}`);
		if (!action)
		{
			action = { ...definition, active };
			this.#actions.set(`${key}\n${active}`, action);
		}

		return action;
	}
}
