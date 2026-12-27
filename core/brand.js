// Artwork stays in its original encoding. Accept raster sources only, never SVG, URLs or CSS.
export function raster(value,limit=3*1024*1024){
 if(typeof value!=='string'||value.length>limit||value.length<64||!/^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]+={0,2}$/.test(value)||value.split(',')[1].length%4)throw new Error('Expected a PNG or JPEG file within the image limit');
 return value;
}

export function validateBrand(value){
 if(!value||typeof value.name!=='string'||!value.name.trim()||value.name.length>64||
    typeof value.theme!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value.theme)||
    typeof value.font!=='string'||!value.font.trim()||!/^[\p{L}\p{N} ._-]{1,80}$/u.test(value.font))throw new Error('Invalid brand name, style or font');
 const brand={name:value.name.trim(),theme:value.theme,font:value.font.trim()};
 for(const field of ['background','foreground','accent']){
  if(typeof value[field]!=='string'||!/^#[0-9a-f]{6}$/i.test(value[field]))throw new Error('Invalid brand color');
  brand[field]=value[field].toUpperCase();
 }
 if(brand.background===brand.foreground||brand.background===brand.accent)throw new Error('Brand text and accent must be visible on the background');
 for(const [key,min,max] of [['titlePt',12,72],['bodyPt',8,36],['captionPt',6,16]]){
  if(!Number.isInteger(value[key])||value[key]<min||value[key]>max)throw new Error('Invalid brand font size');
  brand[key]=value[key];
 }
 if(value.logo!==undefined)brand.logo=raster(value.logo,512*1024);
 if(value.master!==undefined)brand.master=raster(value.master);
 return brand;
}

// Never mix a stock illustration or an inherited font into a locked identity.
export function brandTheme(base,brand){
 return brand?{id:brand.theme,background:brand.background,foreground:brand.foreground,accent:brand.accent,
  name:brand.name,font:brand.font,brand}:base;
}
