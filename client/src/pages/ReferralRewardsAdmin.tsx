import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { money,dateLabel,rewardRequest } from "./ReferralRewardsPanel";

type Person={id:number;first_name:string;last_name:string;email:string;amount_cents:number};
type Settlement=Person & {member_id:number;kind:"cash"|"renewal";status:string;requested_at:string;verified_at:string|null;completed_at:string|null;method:string|null;reference:string|null;note:string|null;flagged_count:number;referral_count:number;stripe_customer_id:string|null};
type AdminData={settlements:Settlement[];annual:Person[];legacy:(Person&{count:number})[]};
const endpoint="/api/admin/referral-rewards";
const settlementTitles:Record<string,string>={requested:"Needs verification",approved:"Approved — awaiting processing",completed:"Completed",rejected:"Rejected"};

function SettlementCard({s,busy,run}:{s:Settlement;busy:boolean;run:(path:string,body:unknown)=>void}) {
  const [show,setShow]=useState<"complete"|"reject"|null>(null);
  const [method,setMethod]=useState(s.kind==="renewal"?"Stripe renewal credit":"");
  const [reference,setReference]=useState("");
  const [note,setNote]=useState("");
  const open=s.status==="requested"||s.status==="approved";
  const eligible=s.flagged_count===0;
  return <div className="border border-border rounded-lg p-4 space-y-3">
    <div className="flex flex-wrap justify-between gap-2">
      <div className="min-w-0"><p className="font-bold">{s.first_name} {s.last_name} • {money(s.amount_cents)}</p><p className="text-sm break-all text-muted-foreground">{s.email}</p><p className="text-xs text-muted-foreground">#{s.id} · {s.kind==="cash"?"Founder cash payout":"Annual renewal credit"} · {s.referral_count} referrals · Requested {dateLabel(s.requested_at)}</p></div>
      <Badge variant={s.status==="completed"?"default":"secondary"}>{settlementTitles[s.status]||s.status}</Badge>
    </div>
    {s.flagged_count>0&&<p role="alert" className="text-sm text-destructive font-semibold">{s.flagged_count} source payment(s) flagged. Do not send a payout or credit. If already sent, record the completed payment for reconciliation; otherwise reject the request.</p>}
    {s.verified_at&&<p className="text-xs text-muted-foreground">Stripe verified {new Date(s.verified_at).toLocaleString()}</p>}
    {open&&<>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy||!eligible} onClick={()=>run(endpoint+"/"+s.id+"/verify",{})}>{s.status==="approved"?"Recheck Stripe":"Verify & approve"}</Button>
        {s.status==="approved"&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>setShow(show==="complete"?null:"complete")}>{s.kind==="cash"?"Record payment sent":"Record credit applied"}</Button>}
        <Button size="sm" variant="outline" disabled={busy} onClick={()=>setShow(show==="reject"?null:"reject")}>Reject unpaid request</Button>
      </div>
      {s.status==="approved"&&eligible&&<p className="text-xs text-muted-foreground">Recheck Stripe immediately before {s.kind==="cash"?"sending payment outside the site":"manually applying the renewal credit in Stripe"}. {s.kind==="cash"?"Contact the member privately to coordinate the payment method.":"Confirm the annual subscription and apply the credit only to the correct member."} No money is transferred by these buttons.</p>}
      {s.kind==="renewal"&&s.stripe_customer_id&&<a href={"https://dashboard.stripe.com/customers/"+encodeURIComponent(s.stripe_customer_id)} target="_blank" rel="noopener noreferrer" className="text-primary underline text-sm">Open Stripe customer for manual credit</a>}
      {show==="complete"&&<form className="space-y-2 border rounded-lg p-3" onSubmit={e=>{e.preventDefault();if(window.confirm("Confirm the exact "+money(s.amount_cents)+" has ALREADY been sent/applied externally to "+s.email+". This records the payment and does not send money."))run(endpoint+"/"+s.id+"/complete",{method,reference});}}>
        <p className="text-xs text-muted-foreground">Only enter an external transaction or receipt reference. Never enter bank/card details.</p>
        <Label>Method</Label><Input value={method} onChange={e=>setMethod(e.target.value)} required maxLength={50} placeholder={s.kind==="cash"?"e.g. Check or PayPal":"Stripe renewal credit"}/>
        <Label>External transaction / receipt reference</Label><Input value={reference} onChange={e=>setReference(e.target.value)} required maxLength={120} placeholder="Transaction reference"/>
        <Button type="submit" disabled={busy}>Confirm completed {s.kind==="cash"?"payout":"credit"}</Button>
      </form>}
      {show==="reject"&&<form className="space-y-2 border rounded-lg p-3" onSubmit={e=>{e.preventDefault();if(window.confirm("Confirm no money or credit has been sent. Eligible earnings will become available again."))run(endpoint+"/"+s.id+"/reject",{note});}}>
        <Label>Reason (visible to member)</Label><Input required maxLength={240} value={note} onChange={e=>setNote(e.target.value)} placeholder="Reason for rejection"/>
        <Button type="submit" variant="outline" disabled={busy}>Confirm rejection</Button>
      </form>}
    </>}
    {s.completed_at&&<p className="text-xs text-muted-foreground">Recorded {dateLabel(s.completed_at)} · {s.method} · Ref: {s.reference}</p>}
    {s.note&&<p className="text-xs text-muted-foreground">{s.note}</p>}
  </div>;
}

export default function ReferralRewardsAdmin() {
  const client=useQueryClient();
  const {toast}=useToast();
  const {data,isLoading,isError}=useQuery<AdminData>({queryKey:[endpoint],queryFn:()=>rewardRequest("GET",endpoint),staleTime:0,refetchOnWindowFocus:true});
  const mutation=useMutation({
    mutationFn:({path,body}:{path:string;body:unknown})=>rewardRequest("POST",path,body),
    onSuccess:()=>{toast({title:"Referral record updated"});client.invalidateQueries({queryKey:[endpoint]});client.invalidateQueries({queryKey:["/api/referral-rewards/me"]});},
    onError:e=>{toast({title:"Unable to complete",description:e.message,variant:"destructive"});client.invalidateQueries({queryKey:[endpoint]});},
  });
  const run=(path:string,body:unknown)=>mutation.mutate({path,body});
  const open=data?.settlements.filter(s=>["requested","approved"].includes(s.status))||[];
  const closed=data?.settlements.filter(s=>!["requested","approved"].includes(s.status))||[];
  return <Card className="mb-8 border-primary/40">
    <CardHeader><CardTitle>Referral Earnings & Payouts</CardTitle></CardHeader>
    <CardContent className="space-y-5">
      <p className="text-sm text-muted-foreground">Monthly manual processing. Founders: $4.99 cash per qualifying paid signup; $24.95 minimum and 30-day hold. Annual Members: $4.99 renewal credit. Verify the underlying payments before sending cash or applying credit; record a receipt reference only after completion. This panel never initiates money transfers.</p>
      {isLoading?<p>Loading earnings…</p>:isError?<p className="text-destructive text-sm">Unable to load payout records. Reload to try again.</p>:data&&<>
        <div className="rounded-md border p-3">Open requests: <strong>{open.length}</strong> · Cash requested: <strong>{money(open.filter(s=>s.kind==="cash").reduce((sum,s)=>sum+s.amount_cents,0))}</strong></div>
        <h3 className="font-semibold">Open requests</h3>
        {!open.length&&<p className="text-sm text-muted-foreground">No open payout or credit requests.</p>}
        {open.map(s=><SettlementCard key={s.id} s={s} busy={mutation.isPending} run={run}/>)}
        <h3 className="font-semibold border-t pt-4">Available annual renewal credits</h3>
        {!data.annual.length?<p className="text-sm text-muted-foreground">No annual credits ready for review.</p>:data.annual.map(m=><div key={m.id} className="flex flex-wrap gap-3 items-center justify-between border p-3 rounded-lg"><div><p className="font-semibold">{m.first_name} {m.last_name} · {money(m.amount_cents)}</p><p className="text-xs break-all">{m.email}</p></div><Button size="sm" variant="outline" disabled={mutation.isPending} onClick={()=>run(endpoint+"/prepare-renewal",{memberId:m.id})}>Prepare renewal credit</Button></div>)}
        <h3 className="font-semibold border-t pt-4">Completed or rejected requests</h3>
        {!closed.length?<p className="text-sm text-muted-foreground">No completed requests.</p>:closed.map(s=><SettlementCard key={s.id} s={s} busy={mutation.isPending} run={run}/>)}
        {data.legacy.length>0&&<div className="border-t pt-4 space-y-2"><h3 className="font-semibold">Prior referral records — reconciliation needed</h3><p className="text-xs text-muted-foreground">These older credits lack verified payment IDs and cannot automatically be withdrawn. Verify the original sales in Stripe before arranging any adjustment.</p>{data.legacy.map(m=><div key={m.id} className="p-3 border rounded-lg"><p>{m.first_name} {m.last_name} · {money(m.amount_cents)} ({m.count} records)</p><p className="text-xs break-all">{m.email}</p></div>)}</div>}
      </>}
    </CardContent>
  </Card>;
}
