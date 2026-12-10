import {
	type MarkdownToBBCodeInput,
	type MarkdownToBBCodeOptions,
	type MarkdownToBBCodeResult,
} from '../../model/result/result';
import { type ConversionLimits } from '../../const/limits';
import { settings } from '../validate/validate';
import { Conversion } from './conversion';

export class MarkdownToBBCodeConverter
{
	#limits: ConversionLimits;
	#rejectLoss: boolean;

	constructor(options: MarkdownToBBCodeOptions = {})
	{
		const configured = settings(options);
		this.#limits = configured.limits;
		this.#rejectLoss = configured.rejectLoss;
	}

	getLimits(): ConversionLimits
	{
		return this.#limits;
	}

	convert(input: MarkdownToBBCodeInput): MarkdownToBBCodeResult
	{
		return new Conversion(input, this.#limits, this.#rejectLoss).run();
	}
}
