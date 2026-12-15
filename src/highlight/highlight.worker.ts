import './setPrismGlobal';
import Prism from 'prismjs';
import exposeWorkerActions from '../utils/exposeWorkerActions';
import { renderLines } from './lines';

exposeWorkerActions({
  highlight: (source: string): string =>
    renderLines(Prism.tokenize(source, Prism.languages.markup)),
});
