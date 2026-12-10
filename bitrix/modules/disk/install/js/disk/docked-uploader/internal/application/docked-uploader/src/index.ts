// Side-effect import: wires the pull handler, which self-subscribes to BX.PULL on load
// (P4.T1). Only the facade may import infrastructure directly (architecture.md sections
// 3/7). It lives on the internal facade rather than the public one (P17.T3): the handler
// pulls the model in behind it, so on the public entry it would drag the whole Vue graph
// onto every folder page. Pull is a delivery improvement - tabs converge through restore -
// so a page that never loads the graph loses nothing by not being subscribed.
import 'disk.docked-uploader.internal.infrastructure.pull.queue-pull-handler';

export { DockedUploader } from './docked-uploader';
export type { DockedUploaderContext, DockedUploaderSurface } from './docked-uploader';
