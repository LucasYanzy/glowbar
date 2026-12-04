import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawSpider } from './minecraft';

export default mascot(drawSpider, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
