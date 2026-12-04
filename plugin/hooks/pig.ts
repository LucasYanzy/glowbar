import { mascot } from './sprite';
import { drawPig } from './minecraft';

export default mascot(drawPig, { res: 2, ownOverlays: true });
