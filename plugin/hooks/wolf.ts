import { mascot } from './sprite';
import { drawWolf } from './minecraft';

export default mascot(drawWolf, { res: 2, ownOverlays: true });
