import {raster} from './core/brand.js';

// The worker decodes image bytes more strictly than an HTML img. Use its exact
// decoder before allowing a photo or a reusable brand to be saved.
export async function inspectArtwork(src,limit=3145728){
 const [header,encoded]=raster(src,limit).split(',');
 const type=header.slice(5,header.indexOf(';'));
 const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
 const bitmap=await createImageBitmap(new Blob([bytes],{type}),{imageOrientation:'none'});
 const {width,height}=bitmap;
 bitmap.close();
 if(width*height>20000000)throw new Error('Use an image up to 20 megapixels');
 return width/height;
}
