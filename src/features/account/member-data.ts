export type MemberForm = {
 display_name:string; gender:string; occupation:string; denomination:string;
 church_name:string; ministry_area:string; location:string; country:string;
 province:string; neighborhood:string; bio:string; relationship_goal:string;
 has_children:string; children_count:string; height_cm:string;
};

export function memberValues(form:MemberForm) {
 const {has_children,children_count,height_cm,...fields}=form;
 const count=has_children==="sim"?Number(children_count):null;
 const height=height_cm.trim()===""?null:Number(height_cm);
 if(!fields.display_name.trim())throw new Error("Indica o nome a apresentar.");
 if(!fields.church_name.trim())throw new Error("Indica a igreja que frequentas.");
 if(count!==null&&(!Number.isInteger(count)||count<1||count>20))throw new Error("Indica um número válido de filhos.");
 if(height!==null&&(!Number.isInteger(height)||height<100||height>250))throw new Error("A altura deve estar entre 100 e 250 cm.");
 return {...fields,display_name:fields.display_name.trim(),location:[form.neighborhood,form.province,form.country].map(x=>x.trim()).filter(Boolean).join(", "),has_children:has_children==="sim",children_count:count,height_cm:height};
}