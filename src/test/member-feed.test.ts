import {describe,it,expect} from "vitest";
import {canPublish,feedPhotoError,feedStoragePath} from "@/features/agape/feed-data";
import {memberValues,type MemberForm} from "@/features/account/member-data";
const form:MemberForm={display_name:" Ana ",gender:"Feminino",occupation:"Professora",denomination:"Baptista",church_name:"Igreja Baptista",ministry_area:"",location:"",country:"Moçambique",province:"Maputo",neighborhood:"Costa do Sol",bio:"",relationship_goal:"Amizade cristã",has_children:"nao",children_count:"2",height_cm:"170"};
describe("Publicações e dados pessoais",()=>{
 it("permite publicar só uma foto",()=>{expect(canPublish("",true)).toBe(true);expect(canPublish(" ",false)).toBe(false);});
 it("aceita fotografias JPG, PNG e WebP até 15 MB",()=>{for(const type of ["image/jpeg","image/png","image/webp"])expect(feedPhotoError({type,size:15*1024*1024})).toBeNull();expect(feedPhotoError({type:"image/jpeg",size:15*1024*1024+1})).not.toBeNull();expect(feedPhotoError({type:"video/mp4",size:1})).not.toBeNull();});
 it("exige a indicação da igreja",()=>{expect(()=>memberValues({...form,church_name:"  "})).toThrow("Indica a igreja que frequentas.");});
 it("preserva os dados pessoais e a localização ao guardar",()=>{expect(memberValues(form)).toMatchObject({display_name:"Ana",occupation:"Professora",location:"Costa do Sol, Maputo, Moçambique",height_cm:170,has_children:false,children_count:null});});
 it("guarda o número de filhos quando indicado",()=>{expect(memberValues({...form,has_children:"sim",children_count:"2"}).children_count).toBe(2);expect(()=>memberValues({...form,has_children:"sim",children_count:""})).toThrow();});
 it("reconhece fotos privadas sem alterar URLs antigas",()=>{expect(feedStoragePath("storage:member/photo.png")).toBe("member/photo.png");expect(feedStoragePath("https://example.com/photo.png")).toBeNull();});
});