export const feedPhotoBucket="agape-post-media";
export function feedPhotoError(file:{type:string;size:number}) {
 if(!["image/jpeg","image/png","image/webp"].includes(file.type))return "Escolhe uma imagem JPG, PNG ou WebP.";
 if(file.size>15*1024*1024)return "A imagem deve ter no máximo 15 MB.";
 return null;
}
export function canPublish(body:string,hasPhoto:boolean){return body.trim().length<=3000&&(body.trim().length>0||hasPhoto);}
export function feedStoragePath(value:string|null){return value?.startsWith("storage:")?value.slice(8):null;}