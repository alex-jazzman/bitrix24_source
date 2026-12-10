import { type Component } from 'ui.vue3';

import { CellType, PercentView } from '../../const/const';
import { getViewKey } from '../../lib/cell-type/cell-type';
import { AvatarsCell } from '../cell/avatars-cell/avatars-cell';
import { ButtonsCell } from '../cell/buttons-cell/buttons-cell';
import { DeadlineCell } from '../cell/deadline-cell/deadline-cell';
import { FileCell } from '../cell/file-cell/file-cell';
import { ImageCell } from '../cell/image-cell/image-cell';
import { PercentRingCell } from '../cell/percent-ring-cell/percent-ring-cell';
import { ProgressCell } from '../cell/progress-cell/progress-cell';
import { StageCell } from '../cell/stage-cell/stage-cell';
import { SwitchCell } from '../cell/switch-cell/switch-cell';
import { TitleCell } from '../cell/title-cell/title-cell';
import { TwoLinesCell } from '../cell/two-lines-cell/two-lines-cell';
import { UserCell } from '../cell/user-cell/user-cell';
import { UsersCell } from '../cell/users-cell/users-cell';

/**
 * Cells with a component of their own, by column type, or by the type and the look of the column
 * (getViewKey) for a look drawn its own way. A renderer takes the props `column`, `value`, `rowId`,
 * `editable` and `lines`, the same as the generic cell.
 */
export const CELL_RENDERERS: { [type: string]: Component } = {
	[CellType.Title]: TitleCell,
	[CellType.User]: UserCell,
	[CellType.Users]: UsersCell,
	[CellType.Stage]: StageCell,
	[CellType.Deadline]: DeadlineCell,
	[CellType.File]: FileCell,
	[CellType.Image]: ImageCell,
	[CellType.Progress]: ProgressCell,
	[CellType.Avatars]: AvatarsCell,
	[CellType.Buttons]: ButtonsCell,
	[CellType.Switch]: SwitchCell,
	[CellType.TwoLines]: TwoLinesCell,
	[getViewKey(CellType.Percent, PercentView.Ring)]: PercentRingCell,
};

/** Cells modules register for the custom type, by the renderer id of the column. */
export const CUSTOM_CELL_RENDERERS: Map<string, Component> = new Map();
