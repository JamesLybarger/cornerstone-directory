import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Copy, Gift } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { referralLandingPath } from "../lib/referral-link-params";

export type RewardSummary = {
  amounts:{pending:number;available:number;requested:number;completed:number;voided:number};
  items:Array<{id:number;kind:string;amountCents:number;earnedAt:string;availableAt:string;status:string;voidReason:string|null;review:boolean}>;
  settlements:Array<{id:number;kind:string;amount_cents:number;status:string;requested_at:string;completed_at:string|null;method:string|null;reference:string|null;note:string|null}>;
  legacy:{count:number;amountCents:number};count:number;minCents:number;holdDays:number;
};
export const money = (cents:number) => (cents/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
export const dateLabel = (value:string|null) => value?new Date(value).toLocaleDateString():"—";
export async function rewardRequest<T>(method:string,url:string,body?:unknown):Promise<T> {
  const res=await fetch(url,{method,credentials:"include",headers:{"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||"Unable to complete this request.");
  return data as T;
}
export function useReferralRewards(user:{id:number;membershipTier:string;isActive?:boolean}|null){
  return useQuery<RewardSummary>({
    queryKey:["/api/referral-rewards/me",user?.id],queryFn:()=>rewardRequest("GET","/api/referral-rewards/me"),
    enabled:!!user&&["founding","annual"].includes(user.membershipTier)&&user.isActive!==false,
    staleTime:0,refetchOnWindowFocus:true,
  });
}
const labels:Record<string,string>={pending:"30-day hold",available:"Available*",requested:"In review",completed:"Completed",voided:"Not eligible"};
const settleLabels:Record<string,string>={requested:"Requested",approved:"Approved — awaiting manual processing",completed:"Completed",rejected:"Rejected"};

export default function ReferralRewardsPanel({user,summary,loading,failed}:{user:{id:number;membershipTier:string;referralCode?:string};summary?:RewardSummary;loading:boolean;failed:boolean}) {
  const cash=user.membershipTier==="founding";
  const queryClient=useQueryClient();
  const {toast}=useToast();
  const link=user.referralCode?"https://cornerstonedirectory.com/#"+referralLandingPath(user.referralCode):"";
  const mutation=useMutation({
    mutationFn:()=>rewardRequest<{id:number;amount_cents:number}>("POST","/api/referral-rewards/request-payout",{}),
    onSuccess:r=>{toast({title:"Payout requested",description:money(r.amount_cents)+" is reserved for review and monthly processing."});queryClient.invalidateQueries({queryKey:["/api/referral-rewards/me",user.id]});},
    onError:e=>toast({title:"Unable to request payout",description:e.message,variant:"destructive"}),
  });
  const balances=summary?.amounts;
  const open=summary?.settlements?.some(s=>s.status==="requested"||s.status==="approved");
  async function copy(){
    try{await navigator.clipboard.writeText(link);toast({title:"Referral link copied"});}catch{toast({title:"Select and copy the link manually",variant:"destructive"});}
  }
  return <div className="space-y-6">
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-sm flex items-center gap-2"><Gift className="w-4 h-4 text-primary"/> Your referral link</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">Earn <strong className="text-foreground">$4.99 {cash?"in cash rewards":"in renewal credit"}</strong> for each qualifying new paid membership that joins through your link. No rewards for free accounts, complimentary signups, self-referrals, or refunded or disputed payments.</p>
        {link&&<div className="flex gap-2 items-center"><input className="min-w-0 flex-1 h-10 rounded-md bg-muted border px-3 text-xs font-mono" aria-label="Your referral link" readOnly value={link} onFocus={e=>e.target.select()}/><Button variant="outline" size="sm" onClick={copy}><Copy className="w-4 h-4 mr-1"/> Copy</Button></div>}
        <p className="text-xs text-muted-foreground">Your code: <strong>{user.referralCode||"Not assigned"}</strong></p>
      </CardContent>
    </Card>
    {loading?<p>Loading referral earnings…</p>:failed?<p role="alert" className="text-sm text-destructive">Could not load referral earnings. Reload the page to try again.</p>:summary&&balances&&<>
      <Card className="border-primary/30">
        <CardHeader className="pb-3"><CardTitle>{cash?"Founder Cash Rewards":"Annual Renewal Credits"}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[["Pending (30-day hold)",balances.pending],["Available for review",balances.available],["Requested / in review",balances.requested],[cash?"Previously paid":"Credits applied",balances.completed]].map(([label,value])=><div key={String(label)} className="rounded-lg p-3 border bg-muted/30"><div className="text-lg sm:text-xl font-black text-primary">{money(Number(value))}</div><div className="text-xs text-muted-foreground">{label}</div></div>)}
          </div>
          {cash?<div className="space-y-2">
            <p className="text-sm">Minimum payout: <strong>{money(summary.minCents)}</strong> (five qualifying referrals). Earnings mature after 30 days; approved payouts are processed manually each month. Available earnings are subject to Stripe payment verification. We will contact you using your registered email to arrange payment.</p>
            <Button disabled={mutation.isPending||open||balances.available<summary.minCents} onClick={()=>{if(window.confirm("Request a manual payout of your available matured earnings? No transfer happens until the administrator approves and processes it."))mutation.mutate();}}>{mutation.isPending?"Submitting…":open?"Payout request in progress":"Request payout"}</Button>
            {balances.available<summary.minCents&&!open&&<p className="text-xs text-muted-foreground">{money(Math.max(0,summary.minCents-balances.available))} more available earnings needed to request payout.</p>}
          </div>:<p className="text-sm text-muted-foreground">Credits mature after 30 days and are reviewed monthly. Cornerstone applies approved credits toward your annual renewal and records the adjustment here. Annual credits are not cash payouts.</p>}
          {balances.voided>0&&<p className="text-xs text-muted-foreground">{money(balances.voided)} in referred payments did not qualify or were reversed.</p>}
        </CardContent>
      </Card>
      {summary.legacy.count>0&&<Card><CardContent className="p-4 text-sm"><strong>Prior referral records: {money(summary.legacy.amountCents)}</strong><p className="text-xs text-muted-foreground mt-1">Older credits are retained for manual reconciliation and are not included in available or paid balances until the original payments are verified. Contact Cornerstone for review.</p></CardContent></Card>}
      <Card>
        <CardHeader><CardTitle className="text-base">{cash?"Payout history":"Renewal credit history"}</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {!summary.settlements.length?<p className="text-sm text-muted-foreground">No {cash?"payout requests":"credit adjustments"} yet.</p>:summary.settlements.map(s=><div key={s.id} className="flex flex-wrap gap-2 justify-between items-center border rounded-lg p-3"><div><p className="font-bold">{money(s.amount_cents)} <span className="text-xs text-muted-foreground">#{s.id}</span></p><p className="text-xs text-muted-foreground">{dateLabel(s.requested_at)}{s.completed_at?" • Completed "+dateLabel(s.completed_at):""}</p>{s.note&&<p className="text-xs">{s.note}</p>}</div><Badge variant={s.status==="completed"?"default":"secondary"}>{settleLabels[s.status]||s.status}</Badge></div>)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Referral history ({summary.count})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {!summary.items.length?<p className="text-sm text-muted-foreground">No qualifying paid referrals yet. Copy your link to get started.</p>:summary.items.map(e=><div key={e.id} className="flex flex-wrap justify-between items-center gap-2 border rounded-lg p-3"><div><p className="font-semibold text-sm">Qualifying membership referral</p><p className="text-xs text-muted-foreground">Earned {dateLabel(e.earnedAt)}{e.status==="pending"?" • Matures "+dateLabel(e.availableAt):""}</p>{e.voidReason&&<p className="text-xs text-destructive">{e.voidReason}{e.review?" (after processing; under review)":""}</p>}</div><div className="text-right"><div className="font-bold">{money(e.amountCents)}</div><Badge variant="secondary">{labels[e.status]||e.status}</Badge></div></div>)}
          <p className="text-xs text-muted-foreground">*Available means the hold period has elapsed, subject to payment verification.</p>
        </CardContent>
      </Card>
    </>}
  </div>;
}
