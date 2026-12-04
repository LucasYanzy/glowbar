import { mascot } from './sprite';
import { drawEnderman } from './minecraft';

export default mascot(drawEnderman, { res: 2, ownOverlays: true });
