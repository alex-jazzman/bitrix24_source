import { Type, Loc, parseDate, getNumMonth } from 'main.core';
import { type TaskField, type TaskFieldError } from './types';

export class ValidateHelper
{
	static #NEED_PATTERN = new Set([
		'S:HTML',
		'email',
		'phone',
		'web',
		'im',
		'E:EList',
	]);

	static #MULTIPLE_WITH_NO_BRACKETS = new Set([
		...ValidateHelper.#NEED_PATTERN,
		'user',
		'S:employee',
		'sms_sender',
		'mail_sender',
	]);

	static checkRequiredFieldsFilled(formData: FormData, requiredFields: Array<TaskField>): Array<TaskFieldError>
	{
		const errors = [];

		for (const requiredField of requiredFields)
		{
			const fieldId = this.#getFieldId(requiredField);
			const values = this.#getFieldValues(formData, requiredField, fieldId);

			if (!Type.isArrayFilled(values))
			{
				const originalFieldId = requiredField.FieldId ?? requiredField.Id;
				if (!formData.keys().every((key) => !key.includes(originalFieldId)))
				{
					continue;
				}
			}

			if (this.#isFieldEmpty(requiredField, values))
			{
				errors.push({
					message: Loc.getMessage('BPWFI_SLIDER_ARGUMENT_NULL', { '#PARAM#': requiredField.Name }),
					fieldId: requiredField.Id,
				});
			}
		}

		return errors;
	}

	static validateFields(formData: FormData, fields: Array<TaskField>, options = {})
	{
		const errors = [];
		const required = new Set((options.requiredFields ?? fields.filter((field) => field.Required))
			.map((field) => field.Id));
		const aliases = {
			B: 'bool',
			'UF:boolean': 'bool',
			'UF:date': 'date',
			'S:Date': 'date',
			'S:DateTime': 'datetime',
			L: 'select',
			T: 'text',
			N: 'double',
			S: 'string',
			F: 'file',
			'S:DiskFile': 'file',
			'UF:iblock_element': 'int',
			'E:EList': 'int',
			'S:HTML': 'text',
			'S:employee': 'user',
			sms_sender: 'string',
			mail_sender: 'string',
			email: 'string',
			phone: 'string',
			web: 'string',
			im: 'string',
		};
		let canFastClose = !options.isBulk;
		for (const field of fields ?? [])
		{
			const type = aliases[field.Type] ?? field.Type;
			const filled = this.#getValidationValues(formData, field, type);

			const supported = ['bool', 'date', 'datetime', 'double', 'file', 'int', 'select', 'string', 'text',
				'user', 'internalselect', 'entityselector', 'conditiongroup', 'time', 'document_type', 'nodereference']
				.includes(type);
			canFastClose = canFastClose && supported && type !== 'file';
			let message = null;
			if (required.has(field.Id) && (supported
				? filled.length === 0
				: this.checkRequiredFieldsFilled(formData, [field]).length > 0))
			{
				message = 'BPWFI_SLIDER_ARGUMENT_NULL';
			}
			else if (supported && (options.validateValues !== false || field.Id === 'task_comment')
				&& filled.some((value) => !this.#isValidValue(value, type, field, options)))
			{
				message = 'BPWFI_SLIDER_ARGUMENT_INVALID_FORMAT';
			}

			if (message)
			{
				errors.push({ fieldId: field.Id, message: Loc.getMessage(message, { '#PARAM#': field.Name }) });
			}
		}

		return { errors, canFastClose: canFastClose && errors.length === 0 };
	}

	static #getValidationValues(formData, field, type)
	{
		const id = field.FieldId ?? field.Id;
		let values = this.#getFieldValues(formData, field, this.#getFieldId(field));
		const expressions = formData.getAll(`${id}_text`).filter((value) => value !== '');
		values = [...values, ...expressions];
		if (type === 'entityselector' || type === 'document_type')
		{
			const pairs = new Map();
			for (const [key, value] of formData.entries())
			{
				if (!key.startsWith(`${id}[`))
				{
					continue;
				}
				const match = key.slice(id.length).match(/^(\[\d+])?\[(id|entityId)]$/);
				if (match)
				{
					const row = pairs.get(match[1] ?? '') ?? {};
					row[match[2]] = value;
					pairs.set(match[1] ?? '', row);
				}
			}
			values = [...values, ...pairs.values()];
		}

		if (type === 'user')
		{
			values = values.flatMap((value) => (this.#isExpression(String(value))
				? [value]
				: String(value).split(/[,;]/).map((part) => part.trim())));
		}

		return values.filter((value) => (Type.isFile(value) ? value.name !== '' : value !== '' && !Type.isNil(value)));
	}

	static #isValidValue(value, type, field, options): boolean
	{
		if (Type.isString(value) && this.#isExpression(value))
		{
			return type !== 'nodereference';
		}
		const rule = field.Settings?.ValueRule ?? {};
		const text = String(value);
		switch (type)
		{
			case 'int':
			{
				const number = text.replaceAll(' ', '');
				if (!/^[\d-]+$/.test(number))
				{
					return false;
				}
				const integer = BigInt(number.match(/^-?\d+/)?.[0] ?? '0');

				return (Type.isNil(rule.Min) || integer >= BigInt(rule.Min))
					&& (Type.isNil(rule.Max) || integer <= BigInt(rule.Max));
			}
			case 'double':
				return /^[\t\n\v\f\r]*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?[\t\n\v\f\r]*$/
					.test(text.replaceAll(' ', '').replaceAll(',', '.'));
			case 'bool': return /^(?:y|n|yes|no|true|false|1|0)$/i.test(text);
			case 'string':
			case 'text': return Type.isNil(rule.MaxLength) || [...text].length <= Number(rule.MaxLength);
			case 'date':
			case 'datetime': return this.#isValidDate(text, type, options);
			case 'time': return this.#isValidTime(text, options.shortTimeFormat);
			case 'select':
			case 'internalselect':
			{
				let choices = field.Options;
				if (!choices || !Type.isPlainObject(choices))
				{
					choices = {};
					for (const control of options.formElement?.elements ?? [])
					{
						if (control.name === this.#getFieldId(field))
						{
							for (const option of control.options ?? [control])
							{
								choices[option.value] = option.text;
							}
						}
					}
				}

				return Object.hasOwn(choices, text) || Object.values(choices).includes(text);
			}
			case 'user':
				return /^(?:\d+|user_\d+|group_[\da-z]+)$/i.test(text)
					|| /\[\d+]/.test(text)
					|| /\[([a-z]+\w+)]$/i.test(text)
					|| Object.entries(options.userGroups ?? field.Options ?? {})
						.some(([key, label]) => text.toLowerCase() === key.toLowerCase()
							|| text.toLowerCase() === String(label).toLowerCase());
			case 'entityselector':
			case 'document_type': return Type.isString(value) || Boolean(value.id && value.entityId);
			case 'nodereference': return !field.SourceUnavailable;
			default: return true;
		}
	}

	static #isExpression(value): boolean
	{
		return /{[=~][^}]+}/.test(value) || /^\s*(?:=[\S\s]*|{{.*?}})\s*$/.test(value);
	}

	static #isValidTime(value, shortTimeFormat): boolean
	{
		const format = shortTimeFormat ?? 'H:i';
		const tokens = [];
		const pattern = format.replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&')
			.replaceAll(/[AGHag-i]/g, (token) => {
				tokens.push(token);

				return /[Aa]/.test(token) ? '(am|pm)' : '(\\d{1,2})';
			});
		const culture = value.trim().match(new RegExp(`^${pattern}$`, 'i'));
		if (culture)
		{
			const parts = {};
			tokens.forEach((token, index) => {
				parts[token] = culture[index + 1];
			});
			const hour = Number(parts.H ?? parts.G ?? parts.h ?? parts.g);

			return Number(parts.i) < 60 && (parts.a || parts.A ? hour >= 1 && hour <= 12 : hour < 24);
		}
		const native = value.trim().match(/^(\d{1,2}):(\d{2})(?: \[-?\d+])?$/);

		return native !== null && Number(native[1]) < 24 && Number(native[2]) < 60;
	}

	static #isValidDate(value, type, options): boolean
	{
		if (type === 'datetime' && this.#isValidDate(value, 'date', options))
		{
			return true;
		}

		const mask = type === 'date' ? options.dateFormat ?? Loc.getMessage('FORMAT_DATE')
			: options.dateTimeFormat ?? Loc.getMessage('FORMAT_DATETIME');
		const tokens = [];
		const pattern = String(mask).replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&')
			.replaceAll(/YYYY|MMMM|DD|MI|MM|HH|SS|TT|GG|M|H|T|G/g, (token) => {
				tokens.push(token);

				return token === 'M' || token === 'MMMM' ? '(.+?)' : (token === 'T' || token === 'TT' ? '(am|pm|AM|PM)' : '(\\d{1,4})');
			});
		const datePattern = mask.endsWith(':SS') ? `${pattern.slice(0, -10)}(?::(\\d{1,4}))?` : pattern;
		const match = value.match(new RegExp(`^${datePattern}$`));
		if (!match)
		{
			return false;
		}
		const parts = {};
		tokens.forEach((token, index) => {
			parts[token] = match[index + 1];
		});
		const month = parts.MM ? Number(parts.MM) - 1 : Number(getNumMonth(parts.M ?? parts.MMMM)) - 1;
		const year = Number(parts.YYYY);
		const day = Number(parts.DD);
		const hours = Number(parts.HH ?? parts.GG ?? parts.H ?? parts.G ?? 0);
		const minute = Number(parts.MI ?? 0);
		const second = Number(parts.SS ?? 0);
		if (minute > 59 || second > 59 || hours > 24)
		{
			return false;
		}
		const marker = parts.T ?? parts.TT;
		if ((parts.H || parts.G) && (hours < 1 || hours > 12 || !marker))
		{
			return false;
		}
		const hour = marker ? (hours % 12) + (marker.toLowerCase() === 'pm' ? 12 : 0) : hours;
		const validationValue = `${day}.${month + 1}.${year} ${hour}:${minute}:${second}`;
		const date = parseDate(validationValue, true, 'DD.MM.YYYY', 'DD.MM.YYYY HH:MI:SS');
		const calendar = new Date(Date.UTC(year, month, day));

		return date !== null && Number.isFinite(date.getTime()) && calendar.getUTCFullYear() === year
			&& calendar.getUTCMonth() === month && calendar.getUTCDate() === day;
	}

	static #getFieldId(field: TaskField): string
	{
		let fieldId = Type.isNil(field.FieldId) ? field.Id : field.FieldId;
		if (field.Multiple || field.Type === 'S:DiskFile')
		{
			fieldId = ValidateHelper.#MULTIPLE_WITH_NO_BRACKETS.has(field.Type)
				? fieldId
				: `${fieldId}[]`;
		}

		return fieldId;
	}

	static #getFieldValues(formData: FormData, field: TaskField, fieldId: string): Array
	{
		if (field.Type === 'conditiongroup')
		{
			const prefix = String(field.Settings?.Prefix ?? '');

			return formData.getAll(`${prefix === '' ? 'condition_' : prefix}field[]`).filter((value) => value !== '');
		}

		return ValidateHelper.#NEED_PATTERN.has(field.Type)
			? this.#getPatternValues(formData, this.#getPattern(field, fieldId))
			: formData.getAll(fieldId);
	}

	static #isFieldEmpty(field: TaskField, values: any): boolean
	{
		if (field.Multiple || field.Type === 'S:DiskFile' || ValidateHelper.#NEED_PATTERN.has(field.Type))
		{
			return !Type.isArrayFilled(values) || values.every((value) => this.#isValueEmpty(field, value));
		}

		return this.#isValueEmpty(field, values[0]);
	}

	/**
	 * A file field carries its value as a string: the uploader submits the identifier of every attached
	 * file in a hidden input, and an upload still running has no input yet. A File object comes from the
	 * legacy control, drawn where the card has no uploader to mount; there an empty name means no pick.
	 */
	static #isValueEmpty(field: TaskField, value: any): boolean
	{
		if (field.Type === 'file' && Type.isFile(value))
		{
			return value.name === '';
		}

		return !Type.isStringFilled(value);
	}

	static #getPattern(field: TaskField, fieldId: string): string
	{
		if (field.Type === 'S:HTML')
		{
			return field.Multiple ? `${fieldId}\\[n\\d+\\]\\[TEXT\\]` : `${fieldId}\\[TEXT\\]`;
		}

		if (field.Type === 'E:EList')
		{
			return `${fieldId}(?:\\[n?\\d+\\]\\[VALUE\\])?$`;
		}

		if (field.Type === 'email' || field.Type === 'phone' || field.Type === 'web' || field.Type === 'im')
		{
			return `${fieldId}\\[[^\\]]+\\]\\[n\\d+\\]\\[VALUE\\]`;
		}

		return '';
	}

	static #getPatternValues(formData: FormData, pattern: string): []
	{
		const values = [];
		for (const [key, value] of formData.entries())
		{
			if (new RegExp(pattern).test(key))
			{
				values.push(value);
			}
		}

		return values;
	}
}
