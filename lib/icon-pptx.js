import {XMLParser} from 'fast-xml-parser';
import {iconPaths} from '../core/icon-paths.js';
export {pathCommands} from '../core/icon-paths.js';
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@_',preserveOrder:true});
export function iconDrawing(svg,node,startId){
 return iconPaths(parser.parse(svg),node,startId);
}
