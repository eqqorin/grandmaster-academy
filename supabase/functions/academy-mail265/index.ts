// Deploy with gateway JWT verification enabled. No scheduler is registered.
// Keep GMA_MAIL_ARMED unset until delivery and suppression are approved.
// OAuth scopes for the dedicated sender are openid, email and gmail.send.
import {mailJob265} from '../../../mailer265.mjs';

export const handle=(request:Request):Promise<Response> =>
  mailJob265(request,(name:string)=>Deno.env.get(name),fetch);

if(import.meta.main)Deno.serve(handle);
