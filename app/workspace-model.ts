export type Role="owner"|"editor"|"viewer";
export type Workspace={id:string;name:string;role:Role};
export type Member={email:string;role:"editor"|"viewer"};
export type Identity={name:string;email:string;legacyOwner:boolean};
export const emptyState=()=>({version:1 as const,trips:[],visited:[],ideas:[],stays:[]});
export const workspaceQuery=(id:string)=>"?workspace="+encodeURIComponent(id);
