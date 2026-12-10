import { Fragment } from '@tiptap/pm/model';
import { Step, StepMap, StepResult } from '@tiptap/pm/transform';

const STEP_TYPE = 'noteCellWidths';
const CELL_TYPES = new Set(['tableCell', 'tableHeader']);

// Whether a sorted position lies strictly between `from` and `to`.
function hasPositionBetween(positions, from, to)
{
	let low = 0;
	let high = positions.length;
	while (low < high)
	{
		const middle = Math.floor((low + high) / 2);
		if (positions[middle] <= from)
		{
			low = middle + 1;
		}
		else
		{
			high = middle;
		}
	}

	return low < positions.length && positions[low] < to;
}

function withWidths(node, widths, positions, offset)
{
	const children = [];
	let changed = false;
	let position = offset;
	node.forEach((child) => {
		let next = child;
		if (hasPositionBetween(positions, position, position + child.nodeSize))
		{
			next = withWidths(child, widths, positions, position + 1);
		}

		if (widths.has(position))
		{
			if (!CELL_TYPES.has(child.type.name))
			{
				throw new RangeError(`No table cell at ${position}`);
			}

			next = child.type.create({ ...child.attrs, colwidth: widths.get(position) }, next.content, child.marks);
		}

		changed = changed || next !== child;
		children.push(next);
		position += child.nodeSize;
	});

	return changed ? node.copy(Fragment.from(children)) : node;
}

// The column widths of many table cells as one step: [position of the cell, colwidth] pairs.
// Widths move no position, so the step maps nothing and the collaboration binding carries every
// position over as is, while a step per cell made it index the whole document once per cell —
// gigabytes on a large import of tables.
export class CellWidthsStep extends Step
{
	constructor(widths)
	{
		super();
		this.widths = widths;
	}

	apply(doc)
	{
		const widths = new Map(this.widths);
		const positions = [...widths.keys()].sort((a, b) => a - b);
		try
		{
			return StepResult.ok(withWidths(doc, widths, positions, 0));
		}
		catch (error)
		{
			return StepResult.fail(error.message);
		}
	}

	getMap()
	{
		return StepMap.empty;
	}

	invert(doc)
	{
		const widths = this.widths.map(([position]) => [position, doc.nodeAt(position)?.attrs.colwidth ?? null]);

		return new CellWidthsStep(widths);
	}

	map(mapping)
	{
		const widths = [];
		for (const [position, colwidth] of this.widths)
		{
			const result = mapping.mapResult(position, 1);
			if (!result.deletedAfter)
			{
				widths.push([result.pos, colwidth]);
			}
		}

		return widths.length > 0 ? new CellWidthsStep(widths) : null;
	}

	toJSON()
	{
		return { stepType: STEP_TYPE, widths: this.widths };
	}

	static fromJSON(schema, json)
	{
		return new CellWidthsStep(json.widths);
	}
}

Step.jsonID(STEP_TYPE, CellWidthsStep);
