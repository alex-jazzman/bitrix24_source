/** Public entry of the automatic diagram layout feature. */

export { DiagramLayoutButton, NOTICE_MESSAGE_IDS } from './ui/diagram-layout-button';
export { RUN_FAILED_MESSAGE_ID, runWithFailureNotice } from './ui/run-with-failure-notice';
export { useDiagramLayout } from './model/use-diagram-layout';
export type { LayoutNoticeReason, UseDiagramLayout, UseDiagramLayoutOptions } from './model/use-diagram-layout';
export { useFrameContentLayout } from './model/use-frame-content-layout';
export type { UseFrameContentLayout, UseFrameContentLayoutOptions } from './model/use-frame-content-layout';
export { LAYOUT_REJECTED_REASON, LAYOUT_STATUS, LAYOUT_UNCHANGED_REASON } from './model/types';
export type { LayoutRejectedReason, LayoutResult, LayoutUnchangedReason } from './model/types';
