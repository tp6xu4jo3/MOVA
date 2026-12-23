import {createClient} from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase=url&&key?createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true}}):null;
export const configured=!!supabase;
let session=null, inventory=null, loadedAt=0, inflight=null, generation=0;
export function setSession(s){if(session?.user?.id!==s?.user?.id){inventory=null;loadedAt=0;inflight=null;generation++}session=s;}
export function currentUser(){return session?.user??null}
async function rpc(name,args={}){if(!supabase)throw Error('Supabase not configured');const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);try{const {data,error}=await supabase.rpc(name,args).abortSignal(controller.signal);if(error)throw Error(controller.signal.aborted?'Network timeout; refresh rental status before retrying':error.message);return data}finally{clearTimeout(timer)}}
export async function snapshot(force=false){if(!force&&inventory&&Date.now()-loadedAt<60000)return inventory;if(inflight)return inflight;const g=generation;const request=rpc('mova_v2_snapshot').then(data=>{if(g===generation){inventory=data;loadedAt=Date.now()}return data}).finally(()=>{if(inflight===request)inflight=null});inflight=request;return request}
export async function transition(action,args={}){if(!currentUser())throw Error('Sign in first');const g=generation;const data=await rpc('mova_v2_transition',{p_action:action,p_payload:args});if(g===generation){inventory=data;loadedAt=Date.now()}return data}
export async function history(){return rpc('mova_v2_history',{p_limit:20,p_before:null})}

