import { mascot } from './sprite';
import { drawSpider } from './minecraft';

export default mascot(drawSpider, { res: 2, ownOverlays: true });
