import type {Profile} from "./model";
export type ProfileRow={user_id:string;name:string;phone:string;address:string;contact_email:string;emergency_name:string;emergency_phone:string;share_contact:number;revision:number};
export const fromRow=(r:ProfileRow):Profile=>({name:r.name,contact:{phone:r.phone,address:r.address,email:r.contact_email,emergencyName:r.emergency_name,emergencyPhone:r.emergency_phone},shareContact:r.share_contact===1,revision:r.revision});
